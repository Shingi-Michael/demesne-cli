/// Agents that live in Demesne: the agent tools installed on this machine
/// (Claude Code, Codex, and Gemini through Google's Antigravity CLI `agy`)
/// run as ordinary chats. Demesne starts the
/// tool itself, headless, in the chat's folder, one run per turn, and keeps
/// the tool's own session going from turn to turn. Nobody opens a terminal:
/// Heartbeat mail to the chat starts its next turn like any other chat's.
///
/// A chat is an agent's when its model is `agent:<id>`. The tool runs its own
/// tools under its own rules; Demesne shows what it did as the turn's
/// working lines and its last message as the answer.
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { homedir } from "node:os";
import { randomUUID } from "node:crypto";
import type { ProviderMessage, ProviderStreamEvent } from "@demesne/providers";
import type { ModelDescriptor } from "@demesne/protocol";
import type { TurnInference } from "./processor.ts";

export const AGENT_MODEL_PREFIX = "agent:";

export type AgentId = "claude" | "codex" | "gemini";

export interface AgentKind { id: AgentId; name: string; command: string }

export const AGENT_KINDS: readonly AgentKind[] = [
  { id: "claude", name: "Claude Code", command: "claude" },
  { id: "codex", name: "Codex", command: "codex" },
  // Google stopped serving the Gemini CLI to personal accounts (2026-06-18);
  // Gemini now lives in the Antigravity CLI.
  { id: "gemini", name: "Gemini", command: "agy" },
];

export interface FoundAgent { id: AgentId; name: string; model: string; path: string }

export function agentModel(id: AgentId): string { return `${AGENT_MODEL_PREFIX}${id}`; }

export function agentIdOf(model: string | null | undefined): AgentId | null {
  if (!model?.startsWith(AGENT_MODEL_PREFIX)) return null;
  const id = model.slice(AGENT_MODEL_PREFIX.length);
  return AGENT_KINDS.some((kind) => kind.id === id) ? id as AgentId : null;
}

/// Pass 281: Claude Code's and Antigravity's models in the main picker. A
/// chat on one runs that tool (as an agent chat does) with that model, on
/// your own plan: Anthropic allows Claude plan sign-ins only in Claude Code
/// and claude.ai, and Google has none for other apps, so their own tools are
/// how a plan reaches Demesne. Their ids carry the tool's name first.
export const HARNESS_PREFIX: Readonly<Partial<Record<AgentId, string>>> = { claude: "claude-code/", gemini: "antigravity/" };
export const HARNESS_NAME: Readonly<Partial<Record<AgentId, string>>> = { claude: "Claude Code", gemini: "Antigravity" };
/// Claude Code's `--effort` levels.
export const CLAUDE_EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
/// The Claude models Claude Code runs (platform.claude.com models overview,
/// December 2026). Claude Code has no command that lists them.
export const CLAUDE_CODE_MODELS: readonly { id: string; name: string; effort: string }[] = [
  { id: "claude-fable-5-2", name: "Claude Fable 5.2", effort: "high" },
  { id: "claude-opus-5-5", name: "Claude Opus 5.5", effort: "medium" },
  { id: "claude-sonnet-5-5", name: "Claude Sonnet 5.5", effort: "high" },
  { id: "claude-haiku-5-5", name: "Claude Haiku 5.5", effort: "medium" },
];

/// A picker model that runs through an agent tool: which tool, and the
/// model it is given. Null for any other model.
export function harnessOf(model: string | null | undefined): { id: AgentId; model: string } | null {
  for (const [id, prefix] of Object.entries(HARNESS_PREFIX) as [AgentId, string][]) {
    if (model?.startsWith(prefix)) {
      const rest = model.slice(prefix.length);
      return MODEL_NAME.test(rest) ? { id, model: rest } : null;
    }
  }
  return null;
}

/// Antigravity bakes the thinking level into its ids ("gemini-4-argon-high"):
/// one picker row per model, its levels on the Thinking groove.
const AGY_LEVELS = ["minimal", "low", "medium", "high"] as const;
export function agyGroups(options: AgentModelOption[]): { base: string; name: string; levels: string[] }[] {
  const groups = new Map<string, { base: string; name: string; levels: string[] }>();
  for (const option of options) {
    const match = /^(.*)-(minimal|low|medium|high)$/.exec(option.id);
    const base = match ? match[1]! : option.id;
    const name = option.label === option.id ? option.id : option.label.replace(/\s*\((?:minimal|low|medium|high)\)\s*$/i, "").trim();
    const group = groups.get(base) ?? { base, name, levels: [] };
    if (match) group.levels.push(match[2]!);
    groups.set(base, group);
  }
  for (const group of groups.values()) group.levels.sort((a, b) => AGY_LEVELS.indexOf(a as never) - AGY_LEVELS.indexOf(b as never));
  return [...groups.values()];
}

/// What one turn passes to the tool for a picker model and its thinking level.
export function harnessChoice(id: AgentId, model: string, level: string | null | undefined, agyIds: string[] = []): AgentChoice {
  if (id === "claude") return { model, ...(level && (CLAUDE_EFFORTS as readonly string[]).includes(level) ? { level } : {}) };
  const withLevel = level ? `${model}-${level}` : "";
  return { model: withLevel && agyIds.includes(withLevel) ? withLevel : model };
}

/// How far back a chat's earlier words go when an agent joins it without a
/// session of its own (its first turn, or a tool that can't resume).
const TRANSCRIPT_CHARS = 12_000;
/// A turn's answer and working lines are capped like a model's output.
const AGENT_OUTPUT_TOKENS = 32_000;

export interface AgentProcess {
  stdout: ReadableStream<Uint8Array>;
  stderr: ReadableStream<Uint8Array>;
  exited: Promise<number>;
  kill(): void;
}

export interface AgentCliOptions {
  /// Where a command is on PATH, or null (Bun.which by default).
  which?: (command: string) => string | null;
  spawn?: (argv: string[], cwd: string) => AgentProcess;
  /// Where the tools keep their own settings (your home folder by default).
  home?: string;
  /// Folders searched for a tool that isn't on PATH (toolDirs by default).
  dirs?: string[];
  /// `agy models` output, for Gemini's model picker (runs the tool by default).
  agyModels?: (path: string) => string;
  /// Demesne's own tools served to a Claude Code or Codex chat's run
  /// (computer-bridge.ts): the chat's address and the tools it may call.
  /// Null where there are none.
  bridge?: (chatId: string) => { url: string; allow: string[] } | null;
}

/// The model you picked for an agent (pass 143 B), saved per agent and
/// passed to its tool on every turn. Nothing picked: the tool's own default.
/// The tools' own config files are only read, never changed.
export type AgentEffort = "low" | "medium" | "high";
export const AGENT_EFFORTS: readonly AgentEffort[] = ["low", "medium", "high"];
export interface AgentChoice { model?: string; effort?: AgentEffort;
  /// Claude Code's own effort (`--effort`), for a chat on one of its models (pass 281).
  level?: string }
export interface AgentModelOption { id: string; label: string; note: string }
/// What an agent runs on, for its profile: your pick, the tool's own
/// default, the line to show, and what you can pick from.
export interface AgentRunsOn {
  model: string | null;
  effort: AgentEffort | null;
  toolModel: string | null;
  toolEffort: string | null;
  label: string;
  options: AgentModelOption[];
  /// Thinking levels, for the tools that take one (Codex).
  efforts: AgentEffort[] | null;
}

const MODEL_NAME = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,79}$/;
const ALIASES: Record<AgentId, AgentModelOption[]> = {
  claude: [{ id: "opus", label: "Opus", note: "the strongest" }, { id: "sonnet", label: "Sonnet", note: "balanced" }, { id: "haiku", label: "Haiku", note: "quickest" }],
  codex: [],
  gemini: [],
};
const capital = (text: string) => text ? text[0]!.toUpperCase() + text.slice(1) : text;

function modelLabel(id: AgentId, model: string): string {
  return ALIASES[id].find((option) => option.id === model.toLowerCase())?.label ?? model;
}

/// The model each tool runs when Demesne passes none, read from its own
/// settings: Claude Code's settings.json, Codex's config.toml, Gemini's
/// settings.json. Unreadable or unset: null.
export function toolDefault(id: AgentId, home: string): { model: string | null; effort: string | null } {
  const read = (...parts: string[]) => { try { return readFileSync(join(home, ...parts), "utf8"); } catch { return ""; } };
  if (id === "codex") {
    // Only top-level keys: they end at the first [table].
    const top = read(".codex", "config.toml").split(/^\s*\[/m)[0] ?? "";
    const key = (name: string) => top.match(new RegExp(`^\\s*${name}\\s*=\\s*["']([^"']+)["']`, "m"))?.[1] ?? null;
    return { model: key("model"), effort: key("model_reasoning_effort") };
  }
  let settings: { model?: unknown } = {};
  try { settings = JSON.parse((id === "claude" ? read(".claude", "settings.json") : read(".gemini", "antigravity-cli", "settings.json")) || "{}"); } catch { /* unreadable */ }
  const model = typeof settings.model === "string" ? settings.model
    : settings.model && typeof settings.model === "object" && typeof (settings.model as { name?: unknown }).name === "string" ? (settings.model as { name: string }).name : null;
  return { model, effort: null };
}

/// `agy models` lines: a model id, then its label ("gemini-4-argon-high  Gemini 4 Argon (High)").
export function agyModelList(output: string): AgentModelOption[] {
  return output.split("\n").flatMap((line) => {
    const match = line.trim().match(/^([a-z0-9][a-z0-9._-]*[a-z0-9])(?:\s+(.+))?$/);
    return match && /\d|-/.test(match[1]!) ? [{ id: match[1]!, label: match[2]?.trim() || match[1]!, note: match[2] ? match[1]! : "" }] : [];
  });
}

/// One run's command line: the prompt is the last argument, and `resume` is
/// the tool's session to carry on (or, for Claude Code, the id to start).
/// `choice` is the model (and Codex thinking level) you picked, if any.
/// `allow` is Antigravity's permission rules for this run (agyAllow).
export function agentArgs(id: AgentId, prompt: string, resume: { id: string; fresh: boolean } | null, choice: AgentChoice = {}, allow: string[] = [], bridgeUrl?: string, pluginDir?: string): string[] {
  const mcpConfig = bridgeUrl ? JSON.stringify({ mcpServers: { demesne: { type: "http", url: bridgeUrl } } }) : undefined;
  const model = choice.model && MODEL_NAME.test(choice.model) ? choice.model : null;
  // --allowedTools takes several values: one comma-joined value, before the other flags.
  const level = id === "claude" && choice.level && (CLAUDE_EFFORTS as readonly string[]).includes(choice.level) ? choice.level : null;
  // --mcp-config takes several values too: one, followed by another flag.
  if (id === "claude") return ["-p", ...(allow.length ? ["--allowedTools", allow.join(",")] : []), ...(mcpConfig ? ["--mcp-config", mcpConfig] : []), "--output-format", "stream-json", "--verbose", "--permission-mode", "acceptEdits",
    ...(model ? ["--model", model] : []), ...(level ? ["--effort", level] : []), ...(resume ? [resume.fresh ? "--session-id" : "--resume", resume.id] : []), prompt];
  if (id === "codex") {
    // Config overrides (-c) hold for `exec resume` too.
    const effort = choice.effort && AGENT_EFFORTS.includes(choice.effort) ? choice.effort : null;
    // Demesne's computer tool (computer-bridge.ts): Codex calls it without
    // asking, since nobody can answer in exec; Demesne asks per app itself.
    const bridge = bridgeUrl ? ["-c", `mcp_servers.demesne.url="${bridgeUrl}"`, "-c", `mcp_servers.demesne.default_tools_approval_mode="approve"`] : [];
    const overrides = [...(model ? ["-c", `model="${model}"`] : []), ...(effort ? ["-c", `model_reasoning_effort="${effort}"`] : []), ...bridge];
    return ["exec", "--json", "--sandbox", "workspace-write", "--skip-git-repo-check", ...overrides, ...(resume ? ["resume", resume.id] : []), prompt];
  }
  const guided = "You are running headlessly in the project folder. Prefer list_dir, grep_search and view_file for inspection and the project's file tools for edits. If you need a permitted command, run it directly, one command at a time, without a shell wrapper, pipes or chaining. If the task needs a command you lack permission for, report what remains instead of attempting it.\n\n" + prompt;
  // Antigravity takes Demesne's computer tool as a plugin in a folder of
  // Demesne's own (agyBridgePlugin), added to the run; its server is then
  // demesne_demesne, and that rule lets it call the tool without asking.
  const rules = bridgeUrl && pluginDir ? [...allow, AGY_BRIDGE_RULE] : allow;
  return ["-p", guided, "--output-format", "stream-json", "--mode", "accept-edits", ...(rules.length ? ["--settings", JSON.stringify({ permissions: { allow: rules } })] : []),
    ...(bridgeUrl && pluginDir ? ["--add-dir", pluginDir] : []),
    ...(model ? ["--model", model] : []), ...(resume ? ["--conversation", resume.id] : [])];
}

/// A read-only run, for a sub-agent of another chat's turn: Claude Code in
/// plan mode, Codex in its read-only sandbox, Antigravity allowed to read
/// the project and nothing else. No session: each sub-agent starts fresh.
export function subagentArgs(id: AgentId, prompt: string, choice: AgentChoice = {}, root = ""): string[] {
  const model = choice.model && MODEL_NAME.test(choice.model) ? choice.model : null;
  if (id === "claude") return ["-p", "--output-format", "stream-json", "--verbose", "--permission-mode", "plan", ...(model ? ["--model", model] : []), prompt];
  if (id === "codex") {
    const effort = choice.effort && AGENT_EFFORTS.includes(choice.effort) ? choice.effort : null;
    const overrides = [...(model ? ["-c", `model="${model}"`] : []), ...(effort ? ["-c", `model_reasoning_effort="${effort}"`] : [])];
    return ["exec", "--json", "--sandbox", "read-only", "--skip-git-repo-check", ...overrides, prompt];
  }
  return ["-p", prompt, "--output-format", "stream-json", ...(root ? ["--settings", JSON.stringify({ permissions: { allow: [`read_file(${root})`, ...AGY_LOOK_COMMANDS] } })] : []), ...(model ? ["--model", model] : [])];
}

/// A research run (research.ts): read-only as a sub-agent, with the tool's
/// own web search on. Claude Code may search and fetch pages in plan mode;
/// Codex gets live web search in its read-only sandbox; Antigravity reads
/// the project and uses whatever web tools its own settings allow.
export function researchArgs(id: AgentId, prompt: string, choice: AgentChoice = {}, root = ""): string[] {
  const model = choice.model && MODEL_NAME.test(choice.model) ? choice.model : null;
  if (id === "claude") return ["-p", "--allowedTools", "WebSearch,WebFetch", "--output-format", "stream-json", "--verbose", "--permission-mode", "plan", ...(model ? ["--model", model] : []), prompt];
  if (id === "codex") {
    const effort = choice.effort && AGENT_EFFORTS.includes(choice.effort) ? choice.effort : null;
    const overrides = [...(model ? ["-c", `model="${model}"`] : []), ...(effort ? ["-c", `model_reasoning_effort="${effort}"`] : []), "-c", `web_search="live"`];
    return ["exec", "--json", "--sandbox", "read-only", "--skip-git-repo-check", ...overrides, prompt];
  }
  return subagentArgs(id, AGY_RESEARCH + prompt, choice, root);
}

/// Antigravity as a researcher: like AGY_READ_ONLY, but the web is the point.
const AGY_RESEARCH = "You are a read-only researcher. Use your web search and page reading tools. Run no shell commands, never edit or create files, never start subagents. Always finish with a text answer.\n\n";

/// Commands that only look, as Antigravity rules. Since agy 1.5.2 a
/// headless run starts with `ls -la` even when told to use its read tools,
/// and one denied command ends the turn with no answer. A bare
/// command(<name>) allows that command with any arguments; agy denies the
/// same command chained (&&, ;) with anything else. Nothing here can write:
/// no find (-delete, -exec), sed (-i) or tee.
export const AGY_LOOK_COMMANDS: readonly string[] = ["ls", "cat", "head", "tail", "wc", "grep", "rg", "pwd", "tree", "file", "git status", "git diff", "git log", "git show", "git branch", "git ls-files"]
  .map((command) => `command(${command})`);

/// Antigravity ends its turn with no answer the moment a headless run is
/// denied anything (a command, a write, a read outside the project), so as
/// a sub-agent it is pointed at its own read tools and told never to try
/// the rest. The read_file(<root>) rule alone is what keeps it read-only.
const AGY_READ_ONLY = "You are a read-only helper working in the current folder. To see what is there, call list_dir on the folder (or run ls); to search, use grep_search (or grep); to read, use view_file (or cat). Run no other shell commands, never chain commands, never edit or create files, never start subagents, and never search the web. If the request asks for changes, do not attempt them: describe the change in your answer instead. Always finish with a text answer.\n\n";

/// The brief a CLI sub-agent is given around the main agent's own prompt.
export function subagentBrief(prompt: string, root: string, id?: AgentId): string {
  return `${id === "gemini" ? AGY_READ_ONLY : ""}You are a read-only sub-agent working for another coding agent in ${root}. Do not change any files or run anything that changes state.
Investigate the task below with your read and search tools, and stop as soon as the evidence answers it.
Your final message is returned verbatim to the other agent, which cannot see your steps. Make it a self-contained report: the answer first, then the supporting facts with workspace-relative file paths and line numbers, and anything you could not determine.

Task:
${prompt}`;
}

/// A CLI step as a sub-agent's guide line: "read x", "search x", "list x"
/// (the window's own verbs), anything else as the tool said it.
export function subagentStep(line: string): string {
  const match = /^(Read|Searched|Listed) (.*)$/.exec(line);
  if (!match) return line;
  return `${match[1] === "Read" ? "read" : match[1] === "Searched" ? "search" : "list"} ${match[2]}`;
}

/// What Antigravity may do in a headless run, where it can't ask: like
/// Claude Code's accept-edits, read and change files in the project, and
/// run only commands that look (AGY_LOOK_COMMANDS) and the ones your own
/// Antigravity settings already allow.
/// Rules take the folder's real path (agy checks /private/var, not /var)
/// and a bare folder covers what's inside it; globs don't work.
export const AGY_BRIDGE_RULE = "mcp(demesne_demesne/computer)";

/// The plugin folder an Antigravity run finds Demesne's computer tool in
/// (.agents/plugins/demesne), one per chat under Demesne's own data folder,
/// so nothing is written into your project or Antigravity's own settings.
export function agyBridgePlugin(dataDirectory: string, chatId: string, url: string): string {
  const root = join(dataDirectory, "agy-bridge", chatId.replace(/[^A-Za-z0-9_-]/g, "_"));
  const plugin = join(root, ".agents", "plugins", "demesne");
  mkdirSync(plugin, { recursive: true });
  writeFileSync(join(plugin, "plugin.json"), JSON.stringify({ name: "demesne" }));
  writeFileSync(join(plugin, "mcp_config.json"), JSON.stringify({ mcpServers: { demesne: { url } } }));
  return root;
}

export function agyAllow(root: string, home: string): string[] {
  let own: unknown = [];
  try { own = (JSON.parse(readFileSync(join(home, ".gemini", "antigravity-cli", "settings.json"), "utf8")) as { permissions?: { allow?: unknown } }).permissions?.allow ?? []; } catch { /* none */ }
  const yours = Array.isArray(own) ? own.filter((rule): rule is string => typeof rule === "string") : [];
  return [...new Set([`read_file(${root})`, `write_file(${root})`, ...AGY_LOOK_COMMANDS, ...yours])];
}

/// The checks Claude Code may run in a hand-off's worktree without asking
/// (in -p nobody can approve them): tests, type checks and linters, on top
/// of whatever your own Claude Code settings allow. Nothing that pushes,
/// installs or deletes.
export const HANDOFF_CHECKS: readonly string[] = [
  ...["bun test", "bun run test", "bun run typecheck", "bun run lint", "bun run check", "bunx tsc", "npm test", "npm run test", "npm run lint", "npm run typecheck", "npm run check", "npx tsc",
    "pnpm test", "pnpm run test", "pnpm lint", "pnpm typecheck", "yarn test", "yarn lint", "yarn typecheck", "tsc", "cargo test", "cargo check", "cargo clippy", "go test", "go vet", "pytest", "python -m pytest", "ruff check", "mypy"].map((command) => `Bash(${command}:*)`),
  "Bash(git status:*)", "Bash(git diff:*)", "Bash(git log:*)",
];

/// What one line of a tool's output means for the turn.
export interface AgentLine { session?: string; step?: string; said?: string; answer?: string; error?: string }

function short(text: string, max = 80): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

function pathIn(cwd: string, path: unknown): string {
  if (typeof path !== "string") return "";
  const inside = relative(cwd, path);
  return inside && !inside.startsWith("..") ? inside : path;
}

/// A tool call as one working line, in Demesne's own verbs.
export function stepLine(name: string, input: Record<string, unknown>, cwd: string): string {
  const lower = name.toLowerCase();
  const file = pathIn(cwd, input.file_path ?? input.path ?? input.absolute_path ?? input.notebook_path);
  const command = input.command ?? input.cmd;
  if (typeof command === "string" || Array.isArray(command)) return `Ran ${short(Array.isArray(command) ? command.join(" ") : command)}`;
  if (/^(read|read_file|read_many_files|view)$/.test(lower)) return `Read ${file || "a file"}`;
  if (/edit|write|replace|patch/.test(lower)) return `Edited ${file || "a file"}`;
  if (/grep|glob|search|find|list|ls/.test(lower)) return `Searched ${short(String(input.pattern ?? input.query ?? file ?? ""), 60)}`.trim();
  if (/fetch|web/.test(lower)) return `Looked up ${short(String(input.url ?? input.query ?? ""), 60)}`.trim();
  return name;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

/// Reads one JSON line from the tool. Lines it doesn't know mean nothing.
/// `state` carries Antigravity's streamed words between lines, by step.
export function parseAgentLine(id: AgentId, line: string, cwd: string, state: AgyState = { words: {} }): AgentLine[] {
  let event: Record<string, unknown>;
  try { event = record(JSON.parse(line)); } catch { return []; }
  const type = event.type;
  if (id === "claude") {
    if (type === "system" && event.subtype === "init" && typeof event.session_id === "string") return [{ session: event.session_id }];
    if (type === "assistant") {
      const content = record(event.message).content;
      return (Array.isArray(content) ? content : []).flatMap((part): AgentLine[] => {
        const block = record(part);
        if (block.type === "text" && typeof block.text === "string" && block.text.trim()) return [{ said: block.text }];
        // Demesne's own tools through the bridge are shown as Demesne's steps.
        if (block.type === "tool_use" && typeof block.name === "string" && block.name.startsWith("mcp__demesne__")) return [];
        if (block.type === "tool_use" && typeof block.name === "string") {
          const step = stepLine(block.name, record(block.input), cwd);
          if (typeof block.id === "string") (state.calls ??= {})[block.id] = step;
          return [{ step }];
        }
        return [];
      });
    }
    // A call it wasn't allowed (in -p nobody can approve it) says so.
    if (type === "user") {
      const content = record(event.message).content;
      return (Array.isArray(content) ? content : []).flatMap((part): AgentLine[] => {
        const block = record(part);
        const said = typeof block.content === "string" ? block.content : Array.isArray(block.content) ? block.content.map((item) => String(record(item).text ?? "")).join(" ") : "";
        const step = typeof block.tool_use_id === "string" ? state.calls?.[block.tool_use_id] : undefined;
        return block.type === "tool_result" && block.is_error === true && step && /requires approval|permission|not allowed|denied/i.test(said) ? [{ step: `${step} (not allowed)` }] : [];
      });
    }
    if (type === "result") {
      if (event.is_error === true) return [{ error: typeof event.result === "string" && event.result ? event.result : String(event.subtype ?? "Claude Code failed") }];
      return typeof event.result === "string" ? [{ answer: event.result }] : [];
    }
    return [];
  }
  if (id === "codex") {
    if (type === "thread.started" && typeof event.thread_id === "string") return [{ session: event.thread_id }];
    if (type === "item.completed") {
      const item = record(event.item);
      if (item.type === "agent_message" && typeof item.text === "string") return [{ said: item.text }];
      if (item.type === "command_execution") return [{ step: stepLine("shell", { command: item.command }, cwd) }];
      if (item.type === "file_change") {
        const changes = Array.isArray(item.changes) ? item.changes.map(record) : [];
        return changes.map((change) => ({ step: `Edited ${pathIn(cwd, change.path) || "a file"}` }));
      }
      if (item.type === "web_search") return [{ step: `Looked up ${short(String(item.query ?? ""), 60)}`.trim() }];
      return [];
    }
    if (type === "turn.failed") return [{ error: String(record(event.error).message ?? "Codex failed") }];
    if (type === "error") return [{ error: String(event.message ?? "Codex failed") }];
    return [];
  }
  return parseAgyLine(event, cwd, state);
}

/// Words streamed so far by step (Antigravity), and each Claude Code tool
/// call's line by its id, so a refused one can say so.
export interface AgyState { words: Record<number, string>; calls?: Record<string, string>; blockedCommand?: string }

/// Antigravity's stream-json: `init` names the conversation, `step_update`s
/// stream words (text_delta) and tools by step, and `result` is the answer.
function parseAgyLine(event: Record<string, unknown>, cwd: string, state: AgyState): AgentLine[] {
  const kind = event.event;
  if (kind === "init" && typeof event.conversation_id === "string") return [{ session: event.conversation_id }];
  if (kind === "step_update") {
    const step = record(event.step_update);
    const index = typeof step.step_index === "number" ? step.step_index : -1;
    if (step.step_type === "agent_response") {
      if (typeof step.text_delta === "string") state.words[index] = (state.words[index] ?? "") + step.text_delta;
      if (step.state !== "DONE") return [];
      const words = state.words[index] ?? "";
      delete state.words[index];
      return words.trim() ? [{ said: words.trim() }] : [];
    }
    if (step.step_type === "tool" && (step.state === "DONE" || step.state === "ERROR")) {
      const info = record(step.tool_info);
      // Its parameters are capitalized ("Path", "CommandLine").
      const input = Object.fromEntries(Object.entries(record(info.parameters)).map(([key, value]) => [key.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase(), value]));
      if (input.command_line !== undefined && input.command === undefined) input.command = input.command_line;
      // Demesne's own tool through the bridge shows as Demesne's step.
      if (String(input.server_name ?? "").startsWith("demesne_")) return [];
      const line = stepLine(String(step.tool_name ?? info.name ?? "tool"), input, cwd);
      if (step.state === "DONE") return [{ step: line }];
      const why = String(record(step.error).message ?? "");
      const denied = /permission|denied|not allowed|requires approval/i.test(why);
      if (denied && typeof input.command === "string") {
        state.blockedCommand = short(input.command);
        return [{ step: `Blocked command: ${state.blockedCommand}` }];
      }
      return [{ step: `${line} (${denied ? "not allowed" : "failed"})` }];
    }
    return [];
  }
  if (kind === "result") {
    const result = record(event.result);
    if (result.status !== "SUCCESS") return [{ error: String(record(result.error).message ?? result.error ?? result.status ?? "Antigravity failed") }];
    const answer = typeof result.response === "string" ? result.response.trim() : "";
    // A denied action in headless mode ends Antigravity's turn with nothing
    // said; that is a failed run, not an empty answer.
    const denied = Array.isArray(result.denied_actions) ? result.denied_actions.map((item) => String(record(item).display_name ?? record(item).action ?? "")).filter(Boolean) : [];
    if (!answer && (denied.length || state.blockedCommand)) {
      if (state.blockedCommand || denied.some(name => /^(bash|shell|run_command)$/i.test(name))) {
        return [{ error: `Antigravity blocked ${state.blockedCommand ? `the command “${state.blockedCommand}”` : "a shell command (the CLI did not identify it)"}. Headless runs cannot ask for approval. Use the project file tools or a single permitted command.` }];
      }
      return [{ error: `Antigravity stopped: it wasn't allowed to ${[...new Set(denied)].join(", ")}` }];
    }
    return typeof result.response === "string" ? [{ answer }] : [];
  }
  if (kind === "error") return [{ error: String(record(event.error).message ?? event.message ?? "Antigravity failed") }];
  return [];
}

function text(message: ProviderMessage): string {
  return typeof message.content === "string" ? message.content : "";
}

/// The words the tool is given: the newest message, and, when the tool has
/// no session of its own yet, the chat so far as plain lines before it.
export function agentPrompt(messages: ProviderMessage[], withTranscript: boolean): string {
  const lastUser = messages.findLastIndex((message) => message.role === "user");
  const asked = lastUser >= 0 ? text(messages[lastUser]!) : "";
  if (!withTranscript) return asked;
  const earlier = messages.slice(0, Math.max(0, lastUser))
    .filter((message) => (message.role === "user" || message.role === "assistant") && text(message).trim())
    .map((message) => `${message.role === "user" ? "Person" : "Assistant"}: ${text(message).trim()}`);
  let transcript = "";
  for (const line of earlier.reverse()) {
    if (transcript.length + line.length > TRANSCRIPT_CHARS) break;
    transcript = `${line}\n\n${transcript}`;
  }
  return transcript ? `Earlier in this chat:\n\n${transcript.trim()}\n\nNow:\n${asked}` : asked;
}

async function* lines(stream: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let buffered = "";
  for await (const chunk of stream) {
    buffered += decoder.decode(chunk, { stream: true });
    let newline: number;
    while ((newline = buffered.indexOf("\n")) >= 0) {
      const line = buffered.slice(0, newline).trim();
      buffered = buffered.slice(newline + 1);
      if (line) yield line;
    }
  }
  if (buffered.trim()) yield buffered.trim();
}

async function tail(stream: ReadableStream<Uint8Array>): Promise<string> {
  try { return (await new Response(stream).text()).trim().slice(-600); } catch { return ""; }
}

/// Where agent tools install themselves. An app opened from the Dock or
/// Finder starts the daemon with a short PATH (/usr/bin:/bin…), so Codex from
/// Homebrew or npm, and the node it runs on, are looked for here as well.
export function toolDirs(home = homedir(), platform = process.platform): string[] {
  if (platform === "win32") return [join(home, "AppData", "Roaming", "npm"), join(home, ".bun", "bin"), join(home, ".local", "bin")];
  const nvm = join(home, ".nvm", "versions", "node");
  let nvmBins: string[] = [];
  try { nvmBins = readdirSync(nvm).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })).map((version) => join(nvm, version, "bin")); } catch { /* no nvm */ }
  return [join(home, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin", join(home, ".npm-global", "bin"), join(home, ".bun", "bin"),
    join(home, ".volta", "bin"), ...nvmBins, join(home, ".cargo", "bin"), "/home/linuxbrew/.linuxbrew/bin"];
}

/// PATH with the tool folders after what was already there, so a tool's
/// `#!/usr/bin/env node` finds node from an app-started daemon too.
export function toolPath(path = process.env.PATH ?? "", home = homedir(), platform = process.platform): string {
  const separator = platform === "win32" ? ";" : ":";
  return [...new Set([...path.split(separator).filter(Boolean), ...toolDirs(home, platform)])].join(separator);
}

function defaultSpawn(argv: string[], cwd: string): AgentProcess {
  const child = Bun.spawn(argv, { cwd, stdin: "ignore", stdout: "pipe", stderr: "pipe", env: { ...process.env, PATH: toolPath(), NO_COLOR: "1" } });
  return { stdout: child.stdout, stderr: child.stderr, exited: child.exited, kill: () => child.kill() };
}

export class AgentCli {
  private readonly which: (command: string) => string | null;
  private readonly spawn: (argv: string[], cwd: string) => AgentProcess;
  private readonly sessionsPath: string;
  private readonly modelsPath: string;
  private readonly home: string;

  constructor(dataDirectory: string, options: AgentCliOptions = {}) {
    this.which = options.which ?? ((command) => Bun.which(command));
    this.spawn = options.spawn ?? defaultSpawn;
    this.sessionsPath = join(dataDirectory, "agent-sessions.json");
    this.dataDirectory = dataDirectory;
    this.modelsPath = join(dataDirectory, "agent-models.json");
    this.home = options.home ?? homedir();
    this.dirs = options.dirs;
    this.whichGiven = Boolean(options.which);
    this.agyGiven = Boolean(options.agyModels);
    this.bridge = options.bridge;
    this.agyModels = options.agyModels ?? ((path) => {
      try { return new TextDecoder().decode(Bun.spawnSync([path, "models"], { stdout: "pipe", stderr: "ignore", timeout: 8_000 }).stdout); } catch { return ""; }
    });
  }
  private readonly bridge: AgentCliOptions["bridge"];
  private readonly dataDirectory: string;
  private readonly dirs: string[] | undefined;
  private readonly whichGiven: boolean;
  private readonly agyGiven: boolean;
  private readonly agyModels: (path: string) => string;
  private agyListed: AgentModelOption[] | null = null;

  /// A tool on PATH, or where tools install themselves (toolDirs): an
  /// app-started daemon's PATH has none of Homebrew, npm or ~/.local/bin.
  private find(command: string): string | null {
    const found = this.which(command);
    if (found || this.whichGiven) return found;
    for (const dir of this.dirs ?? toolDirs(this.home)) {
      const candidate = join(dir, process.platform === "win32" ? `${command}.cmd` : command);
      if (existsSync(candidate)) return candidate;
    }
    return null;
  }

  private choices(): Partial<Record<AgentId, AgentChoice>> {
    try { return existsSync(this.modelsPath) ? JSON.parse(readFileSync(this.modelsPath, "utf8")) : {}; } catch { return {}; }
  }

  /// The model you picked for an agent ({} : the tool's own default).
  choice(id: AgentId): AgentChoice { return this.choices()[id] ?? {}; }

  /// Pick an agent's model (null: back to the tool's default) and, for
  /// Codex, its thinking level (null: the tool's own).
  choose(id: AgentId, model: string | null, effort: AgentEffort | null = null): AgentChoice {
    if (model !== null && !MODEL_NAME.test(model)) throw new Error("That isn't a model name");
    if (effort !== null && (id !== "codex" || !AGENT_EFFORTS.includes(effort))) throw new Error("That thinking level isn't one this agent takes");
    const all = this.choices();
    const next: AgentChoice = { ...(model ? { model } : {}), ...(effort ? { effort } : {}) };
    if (next.model || next.effort) all[id] = next; else delete all[id];
    mkdirSync(dirname(this.modelsPath), { recursive: true });
    const temporary = `${this.modelsPath}.${process.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify(all, null, 2));
    renameSync(temporary, this.modelsPath);
    return next;
  }

  /// The "Runs on" words alone, without listing any models (for Today's
  /// cards: a model list can take seconds). A pick Antigravity hasn't
  /// named yet shows as its id.
  runsLabel(id: AgentId): string {
    const choice = this.choice(id);
    const tool = toolDefault(id, this.home);
    const model = choice.model ?? tool.model;
    const named = id === "gemini" && choice.model ? this.agyListed?.find((option) => option.id === choice.model)?.label : undefined;
    const effort = id === "codex" ? choice.effort ?? tool.effort : null;
    return (named ?? (model ? modelLabel(id, model) : "Tool default")) + (effort ? ` · ${capital(effort)}` : "");
  }

  /// What an agent runs on, for its profile. `plan` is the Codex models on
  /// Demesne's own Codex plan (their slugs), when it has one.
  runsOn(id: AgentId, plan: string[] = []): AgentRunsOn {
    const choice = this.choice(id);
    const tool = toolDefault(id, this.home);
    const fromTool = id === "claude" ? "your Claude Code settings" : id === "codex" ? "your Codex config" : "your Antigravity settings";
    const extra = id === "gemini" ? this.agyOptions() : ALIASES[id];
    const fallback: AgentModelOption = { id: "", label: "Tool default", note: tool.model ? `${modelLabel(id, tool.model)}, from ${fromTool}` : `${AGENT_KINDS.find((kind) => kind.id === id)!.name} picks` };
    const listed = id === "codex"
      ? [...new Set([...plan, ...(tool.model ? [tool.model] : []), ...(choice.model ? [choice.model] : [])])].map((slug) => ({ id: slug, label: slug, note: plan.includes(slug) ? "on your Codex plan" : "from your Codex config" }))
      : [...extra, ...(choice.model && !extra.some((option) => option.id === choice.model) ? [{ id: choice.model, label: choice.model, note: "your pick" }] : [])];
    const model = choice.model ?? tool.model;
    const effort = id === "codex" ? choice.effort ?? tool.effort : null;
    const named = choice.model ? extra.find((option) => option.id === choice.model)?.label : undefined;
    const label = (named ?? (model ? modelLabel(id, model) : "Tool default")) + (effort ? ` · ${capital(effort)}` : "");
    return { model: choice.model ?? null, effort: choice.effort ?? null, toolModel: tool.model, toolEffort: tool.effort, label, options: [fallback, ...listed], efforts: id === "codex" ? [...AGENT_EFFORTS] : null };
  }

  /// Pass 281: the picker rows for Claude Code's and Antigravity's models,
  /// for the tools installed here (and allowed, by `allowed`).
  harnessModels(allowed: (id: AgentId) => boolean = () => true): ModelDescriptor[] {
    const rows: ModelDescriptor[] = [];
    const here = new Set(this.agents().map((agent) => agent.id));
    if (here.has("claude") && allowed("claude")) for (const model of CLAUDE_CODE_MODELS)
      rows.push({ id: `${HARNESS_PREFIX.claude}${model.id}`, displayName: model.name, provider: HARNESS_NAME.claude!, contextWindow: 1_000_000, maxOutputTokens: 128_000, reasoningLevels: [...CLAUDE_EFFORTS], defaultReasoningLevel: model.effort });
    if (here.has("gemini") && allowed("gemini")) {
      for (const group of agyGroups(this.agyGiven ? this.agyOptions() : this.agyListed ?? [])) rows.push({ id: `${HARNESS_PREFIX.gemini}${group.base}`, displayName: group.name, provider: HARNESS_NAME.gemini!,
        ...(group.levels.length ? { reasoningLevels: group.levels, defaultReasoningLevel: group.levels.includes("high") ? "high" : group.levels.at(-1)! } : {}) });
    }
    return rows;
  }

  /// The picker rows, once Antigravity has named its models (in the
  /// background, so the daemon never waits on it; at most `wait` ms here).
  async harnessModelsSoon(allowed: (id: AgentId) => boolean = () => true, wait = 3_000): Promise<ModelDescriptor[]> {
    if (!this.agyListed?.length && !this.agyGiven && allowed("gemini")) {
      const path = this.find("agy");
      if (path) {
        this.agyLoading ??= (async () => {
          try {
            const child = Bun.spawn([path, "models"], { stdout: "pipe", stderr: "ignore", stdin: "ignore", env: { ...process.env, PATH: toolPath(), NO_COLOR: "1" } });
            const timer = setTimeout(() => child.kill(), 8_000);
            const listed = agyModelList(await new Response(child.stdout).text());
            clearTimeout(timer);
            if (listed.length) this.agyListed = listed;
          } catch { /* no list: Antigravity's rows wait for the next look */ }
          finally { this.agyLoading = null; }
        })();
        await Promise.race([this.agyLoading, Bun.sleep(wait)]);
      }
    }
    return this.harnessModels(allowed);
  }
  private agyLoading: Promise<void> | null = null;

  /// `agy models`, asked once per daemon (it takes a few seconds).
  private agyOptions(): AgentModelOption[] {
    if (!this.agyListed?.length) {
      const path = this.find("agy");
      this.agyListed = path ? agyModelList(this.agyModels(path)) : [];
    }
    return this.agyListed;
  }

  /// A chat's turn on one of those models (harnessOf), at its thinking level.
  harnessInference(model: string, level: string | null | undefined, chatId: string, cwd: string | undefined): TurnInference | null {
    const harness = harnessOf(model);
    if (!harness) return null;
    const choice = harnessChoice(harness.id, harness.model, level, harness.id === "gemini" ? this.agyOptions().map((option) => option.id) : []);
    return this.inference(harness.id, chatId, cwd, { choice, modelId: model, providerId: HARNESS_NAME[harness.id]! });
  }

  /// The agent tools on this machine, looked up each time (one installed
  /// later shows up without a restart).
  agents(): FoundAgent[] {
    return AGENT_KINDS.flatMap((kind) => {
      const path = this.find(kind.command);
      return path ? [{ id: kind.id, name: kind.name, model: agentModel(kind.id), path }] : [];
    });
  }

  private sessions(): Record<string, Partial<Record<AgentId, string>>> {
    try { return existsSync(this.sessionsPath) ? JSON.parse(readFileSync(this.sessionsPath, "utf8")) : {}; } catch { return {}; }
  }

  /// The tool's own session behind a chat, if it has one.
  sessionFor(chatId: string, id: AgentId): string | null { return this.sessions()[chatId]?.[id] ?? null; }

  private remember(chatId: string, id: AgentId, session: string) {
    const all = this.sessions();
    if (all[chatId]?.[id] === session) return;
    all[chatId] = { ...all[chatId], [id]: session };
    mkdirSync(dirname(this.sessionsPath), { recursive: true });
    const temporary = `${this.sessionsPath}.${process.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify(all, null, 2));
    renameSync(temporary, this.sessionsPath);
  }

  /// One read-only sub-agent run for another chat's turn: its steps go to
  /// `step` as they happen, its last message is the report. Throws when the
  /// tool isn't here, fails, or says nothing.
  /// With `web`, a research run: the prompt is the whole brief and the
  /// tool's web search is on (researchArgs).
  async subagent(id: AgentId, prompt: string, cwd: string, signal: AbortSignal, step: (line: string) => void, web = false): Promise<string> {
    const kind = AGENT_KINDS.find((item) => item.id === id)!;
    const path = this.find(kind.command);
    if (!path) throw new Error(`${kind.name} isn't installed on this machine`);
    let root = cwd;
    try { root = realpathSync(cwd); } catch { /* as given */ }
    const child = this.spawn([path, ...(web ? researchArgs(id, prompt, this.choice(id), root) : subagentArgs(id, subagentBrief(prompt, cwd, id), this.choice(id), root))], cwd);
    const stop = () => child.kill();
    signal.addEventListener("abort", stop, { once: true });
    const stderr = tail(child.stderr);
    let said = "", answer: string | null = null, error: string | null = null;
    const state: AgyState = { words: {} };
    try {
      for await (const line of lines(child.stdout)) {
        if (signal.aborted) throw signal.reason;
        for (const item of parseAgentLine(id, line, cwd, state)) {
          if (item.step) step(item.step);
          if (item.said) said = item.said;
          if (item.answer !== undefined) answer = item.answer;
          if (item.error) error = item.error;
        }
      }
      const code = await child.exited;
      if (signal.aborted) throw signal.reason;
      const final = (answer ?? said).trim();
      if (error || !final) throw new Error(`${kind.name} stopped${code ? ` (exit ${code})` : ""}: ${error ?? (await stderr || "no report")}`);
      return final;
    } finally {
      signal.removeEventListener("abort", stop);
      child.kill();
    }
  }

  /// One editing run for a hand-off (handoff.ts), in its own worktree: the
  /// tool's accept-edits mode, as an agent chat runs, carrying on `resume`
  /// (its own session) when the change is sent back. Returns its report and
  /// session. Throws when the tool isn't here, fails, or says nothing.
  async edit(id: AgentId, prompt: string, cwd: string, resume: string | null, signal: AbortSignal, step: (line: string) => void): Promise<{ report: string; session: string | null }> {
    const kind = AGENT_KINDS.find((item) => item.id === id)!;
    const path = this.find(kind.command);
    if (!path) throw new Error(`${kind.name} isn't installed on this machine`);
    let root = cwd;
    try { root = realpathSync(cwd); } catch { /* as given */ }
    // Claude Code takes the session id we give it; Codex and Antigravity name their own.
    const fresh = !resume && id === "claude" ? randomUUID() : null;
    let session = resume ?? fresh;
    const allow = id === "gemini" ? agyAllow(root, this.home) : id === "claude" ? [...HANDOFF_CHECKS] : [];
    const child = this.spawn([path, ...agentArgs(id, prompt, session ? { id: session, fresh: Boolean(fresh) } : null, this.choice(id), allow)], cwd);
    const stop = () => child.kill();
    signal.addEventListener("abort", stop, { once: true });
    const stderr = tail(child.stderr);
    let said = "", answer: string | null = null, error: string | null = null;
    const state: AgyState = { words: {} };
    try {
      for await (const line of lines(child.stdout)) {
        if (signal.aborted) throw signal.reason;
        for (const item of parseAgentLine(id, line, cwd, state)) {
          if (item.session) session = item.session;
          if (item.step) step(item.step);
          if (item.said) said = item.said;
          if (item.answer !== undefined) answer = item.answer;
          if (item.error) error = item.error;
        }
      }
      const code = await child.exited;
      if (signal.aborted) throw signal.reason;
      const final = (answer ?? said).trim();
      if (error || (code !== 0 && !final)) throw new Error(`${kind.name} stopped${code ? ` (exit ${code})` : ""}: ${error ?? (await stderr || "no output")}`);
      return { report: final || `${kind.name} finished without a message.`, session };
    } finally {
      signal.removeEventListener("abort", stop);
      child.kill();
    }
  }

  /// A turn's call to the agent: the engine streams it like a model, and it
  /// never asks for Demesne's tools (the agent runs its own).
  /// `as` runs it for a picker model instead (pass 281): that model and level,
  /// under the tool's name and the model's id.
  inference(id: AgentId, chatId: string, cwd: string | undefined, as?: { choice: AgentChoice; modelId: string; providerId: string }): TurnInference {
    const kind = AGENT_KINDS.find((item) => item.id === id)!;
    const run = (messages: ProviderMessage[], signal: AbortSignal) => this.run(kind, chatId, cwd, messages, signal, as?.choice);
    return Object.freeze({
      providerId: as?.providerId ?? kind.name,
      modelId: as?.modelId ?? agentModel(id),
      profile: null,
      thinkingEnabled: true,
      preservesPromptCache: false,
      maxOutputTokens: AGENT_OUTPUT_TOKENS,
      external: true,
      stream: (messages: ProviderMessage[], _tools: unknown, signal: AbortSignal) => run(messages, signal),
    });
  }

  private async *run(kind: AgentKind, chatId: string, cwd: string | undefined, messages: ProviderMessage[], signal: AbortSignal, choice = this.choice(kind.id)): AsyncGenerator<ProviderStreamEvent> {
    const path = this.find(kind.command);
    if (!path) throw new Error(`${kind.name} isn't installed on this machine (no \`${kind.command}\` on PATH).`);
    if (!cwd) throw new Error(`${kind.name} works in a project: open one and start it there.`);
    const known = this.sessionFor(chatId, kind.id);
    // Claude Code takes the session id we give it; Codex names its own.
    const resume = known ? { id: known, fresh: false } : kind.id === "claude" ? { id: randomUUID(), fresh: true } : null;
    const prompt = agentPrompt(messages, !known);
    let root = cwd;
    try { root = realpathSync(cwd); } catch { /* as given */ }
    // Every agent chat gets Demesne's computer tool through the bridge.
    const bridged = this.bridge?.(chatId) ?? null;
    const allow = kind.id === "gemini" ? agyAllow(root, this.home) : kind.id === "claude" ? bridged?.allow ?? [] : [];
    let pluginDir: string | undefined;
    if (bridged && kind.id === "gemini") { try { pluginDir = agyBridgePlugin(this.dataDirectory, chatId, bridged.url); } catch { /* no tool this turn */ } }
    const child = this.spawn([path, ...agentArgs(kind.id, prompt, resume, choice, allow, bridged?.url, pluginDir)], cwd);
    const stop = () => child.kill();
    signal.addEventListener("abort", stop, { once: true });
    const stderr = tail(child.stderr);
    let said = "", answer: string | null = null, error: string | null = null;
    const state: AgyState = { words: {} };
    try {
      // The first event comes at once: an agent may think a long while.
      yield { type: "reasoning_delta", delta: `${kind.name} is working in ${cwd}\n` };
      for await (const line of lines(child.stdout)) {
        if (signal.aborted) throw signal.reason;
        for (const item of parseAgentLine(kind.id, line, cwd, state)) {
          if (item.session) this.remember(chatId, kind.id, item.session);
          if (item.step) yield { type: "reasoning_delta", delta: `${item.step}\n` };
          if (item.said) {
            // Words between steps are its narration; the last ones are its answer.
            if (said) yield { type: "reasoning_delta", delta: `${short(said, 200)}\n` };
            said = item.said;
          }
          if (item.answer !== undefined) answer = item.answer;
          if (item.error) error = item.error;
        }
      }
      const code = await child.exited;
      if (signal.aborted) throw signal.reason;
      const final = (answer ?? said).trim();
      if (error || (code !== 0 && !final)) {
        const detail = error ?? await stderr;
        throw new Error(`${kind.name} stopped${code ? ` (exit ${code})` : ""}: ${detail || "no output"}`);
      }
      yield { type: "text_delta", delta: final || `${kind.name} finished without a message.` };
      yield { type: "finish", reason: "stop" };
    } finally {
      signal.removeEventListener("abort", stop);
      child.kill();
    }
  }
}
