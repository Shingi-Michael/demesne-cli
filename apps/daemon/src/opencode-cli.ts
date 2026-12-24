/// OpenCode's models in the picker. OpenCode keeps its own providers and
/// sign-ins (OpenAI, OpenRouter, its own Zen models, a model
/// server on another computer), so Demesne doesn't copy any of them: it
/// lists what OpenCode lists and, for a chat on one of those models, runs
/// `opencode run` headless in the chat's folder, one run per turn, carrying
/// on the same OpenCode session from turn to turn (as agent chats run,
/// agent-cli.ts). Its Claude and Gemini models are left out: those answer
/// only as the Claude Code and Antigravity agents.
///
/// OpenCode runs its own tools under your own OpenCode permissions. A
/// headless run can't ask, so a rule set to "ask" is turned down and the
/// turn goes on without that step.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { isClaudeOrGeminiModel, type ProviderMessage, type ProviderStreamEvent } from "@demesne/providers";
import { defaultThinkingLevel, type ModelDescriptor } from "@demesne/protocol";
import type { TurnInference } from "./processor.ts";
import { agentPrompt, chatsFolder, lines, short, stepLine, tail, toolChatKey, type AgentLine, type AgentProcess } from "./agent-cli.ts";
import { toolDirs, toolPath } from "./tool-dirs.ts";

export const OPENCODE_PREFIX = "opencode/";
export const OPENCODE_NAME = "OpenCode";

/// A turn's answer is capped like a model's output.
const OUTPUT_TOKENS = 32_000;
/// The list is asked again after this long, in the background.
const LIST_FRESH_MS = 5 * 60_000;
const PART = /^[A-Za-z0-9~][A-Za-z0-9._:@+~-]*$/;

/// A picker model OpenCode runs: its OpenCode provider and model, or null.
/// Ids read `opencode/<provider>/<model>`; the model may hold slashes of its
/// own (OpenRouter's `qwen/qwen3.8-27b`).
export function opencodeOf(model: string | null | undefined): { provider: string; model: string } | null {
  if (!model?.startsWith(OPENCODE_PREFIX)) return null;
  const rest = model.slice(OPENCODE_PREFIX.length), slash = rest.indexOf("/");
  if (slash <= 0) return null;
  const provider = rest.slice(0, slash), id = rest.slice(slash + 1);
  return PART.test(provider) && id.split("/").every((part) => PART.test(part)) ? { provider, model: id } : null;
}

interface ListedModel {
  id?: unknown; providerID?: unknown; name?: unknown; enabled?: unknown; status?: unknown;
  limit?: { context?: unknown; output?: unknown }; variants?: unknown; capabilities?: { tools?: unknown };
}

/// `opencode api get /api/model`'s answer as picker rows: the models
/// OpenCode offers for chats that can use tools, in its own order. A name
/// two providers share says whose each one is.
export function opencodeModelList(output: string): ModelDescriptor[] {
  let listed: unknown;
  try { listed = (JSON.parse(output) as { data?: unknown }).data; } catch { return []; }
  if (!Array.isArray(listed)) return [];
  const usable = (listed as ListedModel[]).filter((model) => typeof model.id === "string" && typeof model.providerID === "string"
    && model.enabled !== false && (model.status === undefined || model.status === "active" || model.status === "beta") && model.capabilities?.tools !== false
    && opencodeOf(`${OPENCODE_PREFIX}${model.providerID}/${model.id}`)
    // Claude and Gemini answer only as agents, through their own tools.
    && !isClaudeOrGeminiModel(`${model.providerID}/${model.id}`));
  const named = new Map<string, number>();
  for (const model of usable) { const name = String(model.name || model.id); named.set(name, (named.get(name) ?? 0) + 1); }
  return usable.map((model) => {
    const name = String(model.name || model.id);
    const levels = Array.isArray(model.variants) ? model.variants.map((variant) => (variant as { id?: unknown }).id).filter((id): id is string => typeof id === "string" && PART.test(id)) : [];
    const context = Number(model.limit?.context), output = Number(model.limit?.output);
    return {
      id: `${OPENCODE_PREFIX}${model.providerID}/${model.id}`,
      displayName: (named.get(name) ?? 0) > 1 ? `${name} · ${model.providerID}` : name,
      provider: OPENCODE_NAME,
      ownedBy: String(model.providerID),
      ...(context > 0 ? { contextWindow: context } : {}),
      ...(output > 0 ? { maxOutputTokens: output } : {}),
      ...(levels.length ? { reasoningLevels: levels, defaultReasoningLevel: defaultThinkingLevel(levels)! } : {}),
    };
  });
}

/// One run's command line. `session` is OpenCode's session to carry on;
/// the prompt comes after `--`, so words that start with a dash stay words.
export function opencodeArgs(prompt: string, model: { provider: string; model: string }, variant: string | null, session: string | null): string[] {
  return ["run", "--format", "json", "-m", `${model.provider}/${model.model}${variant ? `#${variant}` : ""}`, ...(session ? ["-s", session] : []), "--", prompt];
}

/// Reads one JSON line from `opencode run --format json`. Every event names
/// its session; tools say their state once done; `text` is what it said.
export function parseOpencodeLine(line: string, cwd: string): AgentLine[] {
  let event: Record<string, unknown>;
  try { event = JSON.parse(line) as Record<string, unknown>; } catch { return []; }
  if (!event || typeof event !== "object") return [];
  const out: AgentLine[] = typeof event.sessionID === "string" ? [{ session: event.sessionID }] : [];
  const part = (event.part ?? {}) as Record<string, unknown>;
  if (event.type === "tool_use") {
    const state = (part.state ?? {}) as Record<string, unknown>;
    const input = (state.input ?? {}) as Record<string, unknown>;
    const step = stepLine(String(part.tool ?? "tool"), input && typeof input === "object" ? input : {}, cwd);
    if (state.status === "completed") out.push({ step });
    else if (state.status === "error") out.push({ step: `${step} (${/permission|cannot ask|rejected|denied|not allowed/i.test(String(state.error ?? "")) ? "not allowed" : "failed"})` });
  }
  if (event.type === "text" && typeof part.text === "string" && part.text.trim()) out.push({ said: part.text });
  if (event.type === "error") {
    const error = (event.error ?? {}) as Record<string, unknown>;
    out.push({ error: String(error.message ?? (error.data as Record<string, unknown> | undefined)?.message ?? error.type ?? "OpenCode failed") });
  }
  return out;
}

export interface OpencodeCliOptions {
  /// Where `opencode` is, or null (Bun.which, then where tools install themselves).
  which?: (command: string) => string | null;
  spawn?: (argv: string[], cwd: string) => AgentProcess;
  /// `opencode api get /api/model`'s output (runs the tool by default).
  list?: (path: string) => Promise<string>;
  home?: string;
  now?: () => number;
}

function defaultSpawn(argv: string[], cwd: string): AgentProcess {
  // OpenCode takes its folder from PWD, not the process's own folder.
  const child = Bun.spawn(argv, { cwd, stdin: "ignore", stdout: "pipe", stderr: "pipe", env: { ...process.env, PWD: cwd, PATH: toolPath(), NO_COLOR: "1" } });
  return { stdout: child.stdout, stderr: child.stderr, exited: child.exited, kill: () => child.kill() };
}

async function defaultList(path: string): Promise<string> {
  const child = Bun.spawn([path, "api", "get", "/api/model"], { stdin: "ignore", stdout: "pipe", stderr: "ignore", env: { ...process.env, PATH: toolPath(), NO_COLOR: "1" } });
  const timer = setTimeout(() => child.kill(), 15_000);
  try { return await new Response(child.stdout).text(); } finally { clearTimeout(timer); }
}

export class OpencodeCli {
  private readonly which: (command: string) => string | null;
  private readonly whichGiven: boolean;
  private readonly spawn: (argv: string[], cwd: string) => AgentProcess;
  private readonly list: (path: string) => Promise<string>;
  private readonly home: string;
  private readonly now: () => number;
  private readonly sessionsPath: string;
  private listed: ModelDescriptor[] = [];
  private listedAt = Number.NEGATIVE_INFINITY;
  private loading: Promise<void> | null = null;

  constructor(dataDirectory: string, options: OpencodeCliOptions = {}) {
    this.which = options.which ?? ((command) => Bun.which(command));
    this.whichGiven = Boolean(options.which);
    this.spawn = options.spawn ?? defaultSpawn;
    this.list = options.list ?? defaultList;
    this.home = options.home ?? homedir();
    this.now = options.now ?? Date.now;
    this.sessionsPath = join(dataDirectory, "opencode-sessions.json");
  }

  /// `opencode` on PATH, or where tools install themselves: an app-started
  /// daemon's PATH has none of Homebrew, npm or ~/.local/bin. Looked up each
  /// time, so one installed later shows up without a restart.
  find(): string | null {
    const found = this.which("opencode");
    if (found || this.whichGiven) return found;
    for (const dir of toolDirs(this.home)) {
      const candidate = join(dir, process.platform === "win32" ? "opencode.cmd" : "opencode");
      if (existsSync(candidate)) return candidate;
    }
    return null;
  }

  /// The picker rows. The first look waits at most `wait` ms; after that the
  /// last list answers at once and a stale one is asked again behind it.
  async models(wait = 3_000): Promise<ModelDescriptor[]> {
    const path = this.find();
    if (!path) return [];
    if (!this.loading && this.now() - this.listedAt > LIST_FRESH_MS) {
      this.loading = (async () => {
        try {
          const rows = opencodeModelList(await this.list(path));
          // An empty answer (the service starting, a hiccup) keeps the last list.
          if (rows.length) { this.listed = rows; this.listedAt = this.now(); }
        } catch { /* no list: the rows wait for the next look */ }
        finally { this.loading = null; }
      })();
    }
    if (!this.listed.length && this.loading) await Promise.race([this.loading, Bun.sleep(wait)]);
    return this.listed;
  }

  private sessions(): Record<string, string> {
    try { return existsSync(this.sessionsPath) ? JSON.parse(readFileSync(this.sessionsPath, "utf8")) : {}; } catch { return {}; }
  }

  /// OpenCode's session behind a chat, if it has one.
  sessionFor(chatId: string): string | null { return this.sessions()[chatId] ?? null; }

  private remember(chatId: string, session: string) {
    const all = this.sessions();
    if (all[chatId] === session) return;
    all[chatId] = session;
    mkdirSync(dirname(this.sessionsPath), { recursive: true });
    const temporary = `${this.sessionsPath}.${process.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify(all, null, 2));
    renameSync(temporary, this.sessionsPath);
  }

  /// A chat's turn on one of OpenCode's models, at its thinking level (an
  /// OpenCode variant). Null for any other model.
  inference(model: string, level: string | null | undefined, chatId: string, cwd: string | undefined): TurnInference | null {
    const target = opencodeOf(model);
    if (!target) return null;
    const known = this.listed.find((row) => row.id === model);
    const levels = known?.reasoningLevels;
    const variant = level && (!levels || levels.includes(level)) ? level : defaultThinkingLevel(levels) ?? null;
    return Object.freeze({
      providerId: OPENCODE_NAME,
      modelId: model,
      profile: null,
      thinkingEnabled: true,
      preservesPromptCache: false,
      maxOutputTokens: OUTPUT_TOKENS,
      external: true,
      stream: (messages: ProviderMessage[], _tools: unknown, signal: AbortSignal) => this.run(target, variant, chatId, cwd, messages, signal),
    });
  }

  private async *run(target: { provider: string; model: string }, variant: string | null, chatId: string, project: string | undefined, messages: ProviderMessage[], signal: AbortSignal): AsyncGenerator<ProviderStreamEvent> {
    const path = this.find();
    if (!path) throw new Error("OpenCode isn't installed on this machine (no `opencode` on PATH).");
    const cwd = project ?? chatsFolder(dirname(this.sessionsPath)), key = toolChatKey(chatId, project);
    const known = this.sessionFor(key);
    const child = this.spawn([path, ...opencodeArgs(agentPrompt(messages, !known), target, variant, known)], cwd);
    const stop = () => child.kill();
    signal.addEventListener("abort", stop, { once: true });
    const stderr = tail(child.stderr);
    let said = "", error: string | null = null;
    try {
      // The first event comes at once: a model may think a long while.
      yield { type: "reasoning_delta", delta: `OpenCode is working${project ? ` in ${project}` : ""}\n` };
      for await (const line of lines(child.stdout)) {
        if (signal.aborted) throw signal.reason;
        for (const item of parseOpencodeLine(line, cwd)) {
          if (item.session) this.remember(key, item.session);
          if (item.step) yield { type: "reasoning_delta", delta: `${item.step}\n` };
          if (item.said) {
            // Words between steps are its narration; the last ones are its answer.
            if (said) yield { type: "reasoning_delta", delta: `${short(said, 200)}\n` };
            said = item.said;
          }
          if (item.error) error = item.error;
        }
      }
      const code = await child.exited;
      if (signal.aborted) throw signal.reason;
      const final = said.trim();
      if (error || (code !== 0 && !final)) throw new Error(`OpenCode stopped${code ? ` (exit ${code})` : ""}: ${error ?? (await stderr || "no output")}`);
      yield { type: "text_delta", delta: final || "OpenCode finished without a message." };
      yield { type: "finish", reason: "stop" };
    } finally {
      signal.removeEventListener("abort", stop);
      child.kill();
    }
  }
}
