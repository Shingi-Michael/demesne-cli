import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ProviderStreamEvent } from "@demesne/providers";
import type { TurnProcessor } from "../src/processor.ts";
import { createDaemonApp } from "../src/app.ts";
import { OpencodeCli, opencodeArgs, opencodeModelList, opencodeOf, parseOpencodeLine } from "../src/opencode-cli.ts";
import { fakeProcess } from "./agent-cli-fakes.ts";

const cleanup: Array<() => void> = [];
afterEach(() => { for (const step of cleanup.splice(0).reverse()) step(); });
const scratch = () => { const directory = mkdtempSync(join(tmpdir(), "demesne-opencode-")); cleanup.push(() => rmSync(directory, { recursive: true, force: true })); return directory; };

/// What `opencode api get /api/model` answers, cut down.
const listing = JSON.stringify({ location: { directory: "/h" }, data: [
  { id: "qwen4-35b", providerID: "home-qwen", name: "Qwen4 35B on PC", enabled: true, status: "active", limit: { context: 262144, output: 32768 }, capabilities: { tools: true },
    variants: [{ id: "off" }, { id: "low" }, { id: "high" }] },
  { id: "big-pickle", providerID: "opencode", name: "Big Pickle", enabled: true, status: "active", limit: { context: 200000, output: 32000 }, capabilities: { tools: true } },
  { id: "glm-helium", providerID: "zai", name: "GLM Helium", enabled: true, status: "active", capabilities: { tools: true }, variants: [{ id: "low" }, { id: "medium" }, { id: "high" }] },
  { id: "z-ai/glm-helium", providerID: "openrouter", name: "GLM Helium", enabled: true, status: "active", capabilities: { tools: true } },
  { id: "gemini-helium", providerID: "google", name: "Gemini Helium", enabled: true, status: "active", capabilities: { tools: true } },
  { id: "~anthropic/claude-opus-latest", providerID: "openrouter", name: "Claude Opus", enabled: true, status: "active", capabilities: { tools: true } },
  { id: "no-tools", providerID: "openrouter", name: "No tools", enabled: true, status: "active", capabilities: { tools: false } },
  { id: "old", providerID: "openai", name: "Old", enabled: true, status: "deprecated", capabilities: { tools: true } },
  { id: "off", providerID: "openai", name: "Off", enabled: false, status: "active", capabilities: { tools: true } },
] });

/// One `opencode run --format json` run, as it prints it.
const run = (session: string, answer: string) => [
  { type: "step_start", sessionID: session, part: { type: "step-start" } },
  { type: "tool_use", sessionID: session, part: { type: "tool", tool: "read", state: { status: "completed", input: { path: "/w/src/a.ts" } } } },
  { type: "tool_use", sessionID: session, part: { type: "tool", tool: "shell", state: { status: "error", input: { command: "git push" }, error: "This non-interactive run cannot ask the user for permission, so the request was rejected. Continue without this action." } } },
  { type: "step_finish", sessionID: session, part: { type: "step-finish", reason: "tool-calls" } },
  { type: "text", sessionID: session, part: { type: "text", text: "Looked at a.ts." } },
  { type: "tool_use", sessionID: session, part: { type: "tool", tool: "edit", state: { status: "completed", input: { path: "/w/src/a.ts", oldString: "a", newString: "b" } } } },
  { type: "text", sessionID: session, part: { type: "text", text: answer } },
];

test("an OpenCode model's id names its OpenCode provider and model", () => {
  expect(opencodeOf("opencode/home-qwen/qwen4-35b")).toEqual({ provider: "home-qwen", model: "qwen4-35b" });
  expect(opencodeOf("opencode/openrouter/qwen/qwen3.8-27b")).toEqual({ provider: "openrouter", model: "qwen/qwen3.8-27b" });
  expect(opencodeOf("opencode/openrouter/~google/gemini-helium-latest")).toEqual({ provider: "openrouter", model: "~google/gemini-helium-latest" });
  expect(opencodeOf("opencode/opencode/big-pickle")).toEqual({ provider: "opencode", model: "big-pickle" });
  expect(opencodeOf("opencode/qwen4-35b")).toBeNull();
  expect(opencodeOf("opencode/home-qwen/bad name")).toBeNull();
  expect(opencodeOf("claude-code/claude-opus-5-5")).toBeNull();
});

test("the picker lists OpenCode's chat models that use tools, with their thinking levels", () => {
  const rows = opencodeModelList(listing);
  // Its Claude and Gemini models stay out: those answer only as agents.
  expect(rows.map((row) => row.id)).toEqual(["opencode/home-qwen/qwen4-35b", "opencode/opencode/big-pickle", "opencode/zai/glm-helium", "opencode/openrouter/z-ai/glm-helium"]);
  expect(rows[0]).toEqual({ id: "opencode/home-qwen/qwen4-35b", displayName: "Qwen4 35B on PC", provider: "OpenCode", ownedBy: "home-qwen", contextWindow: 262144, maxOutputTokens: 32768, reasoningLevels: ["off", "low", "high"], defaultReasoningLevel: "off" });
  expect(rows[1]).not.toHaveProperty("reasoningLevels");
  // A name two providers share says whose each one is.
  expect(rows.slice(2).map((row) => row.displayName)).toEqual(["GLM Helium · zai", "GLM Helium · openrouter"]);
  expect(rows[2]!.defaultReasoningLevel).toBe("medium");
  expect(opencodeModelList("not json")).toEqual([]);
});

test("a run is given the model, its variant and the session, and the prompt after --", () => {
  expect(opencodeArgs("-x means stop", { provider: "home-qwen", model: "qwen4-35b" }, "high", null)).toEqual(["run", "--format", "json", "-m", "home-qwen/qwen4-35b#high", "--", "-x means stop"]);
  expect(opencodeArgs("go", { provider: "opencode", model: "big-pickle" }, null, "ses_1")).toEqual(["run", "--format", "json", "-m", "opencode/big-pickle", "-s", "ses_1", "--", "go"]);
});

test("OpenCode's lines read as steps, words and errors", () => {
  const read = (event: unknown) => parseOpencodeLine(JSON.stringify(event), "/w");
  const lines = run("ses_1", "Done.").flatMap(read);
  expect(lines.filter((line) => line.step).map((line) => line.step)).toEqual(["Read src/a.ts", "Ran git push (not allowed)", "Edited src/a.ts"]);
  expect(lines.filter((line) => line.said).map((line) => line.said)).toEqual(["Looked at a.ts.", "Done."]);
  expect(lines.every((line) => !("session" in line) || line.session === "ses_1")).toBe(true);
  expect(read({ type: "error", sessionID: "ses_2", error: { type: "provider.no-route", message: "Model unavailable: nope/nothing" } })).toEqual([{ session: "ses_2" }, { error: "Model unavailable: nope/nothing" }]);
  expect(parseOpencodeLine("not json", "/w")).toEqual([]);
});

test("a chat on an OpenCode model carries on OpenCode's session, the chat so far only on its first turn", async () => {
  const directory = scratch(), runs: string[][] = [];
  const opencode = new OpencodeCli(directory, { which: () => "/bin/opencode", list: async () => listing,
    spawn: (argv) => { runs.push(argv); return fakeProcess(run("ses_9", `Answer ${runs.length}.`)); } });
  await opencode.models();
  const turn = async (messages: { role: "user" | "assistant"; content: string }[], level: string | null = null) => {
    const events: ProviderStreamEvent[] = [];
    for await (const event of opencode.inference("opencode/home-qwen/qwen4-35b", level, "chat-1", "/w")!.stream(messages, [], new AbortController().signal)) events.push(event);
    return events;
  };
  const first = await turn([{ role: "user", content: "earlier" }, { role: "assistant", content: "sure" }, { role: "user", content: "fix it" }], "low");
  expect(runs[0]!.slice(0, 5)).toEqual(["/bin/opencode", "run", "--format", "json", "-m"]);
  expect(runs[0]![5]).toBe("home-qwen/qwen4-35b#low");
  expect(runs[0]).not.toContain("-s");
  expect(runs[0]!.at(-1)).toContain("Earlier in this chat");
  expect(first.filter((event) => event.type === "text_delta")).toEqual([{ type: "text_delta", delta: "Answer 1." }]);
  expect(first.filter((event) => event.type === "reasoning_delta").map((event) => (event as { delta: string }).delta)).toEqual([
    "OpenCode is working in /w\n", "Read src/a.ts\n", "Ran git push (not allowed)\n", "Edited src/a.ts\n", "Looked at a.ts.\n"]);
  expect(opencode.sessionFor("chat-1")).toBe("ses_9");

  await turn([{ role: "user", content: "earlier" }, { role: "assistant", content: "Answer 1." }, { role: "user", content: "and the test" }]);
  // Its default level, and OpenCode's own session in place of the chat so far.
  expect(runs[1]![5]).toBe("home-qwen/qwen4-35b#off");
  expect(runs[1]!.slice(runs[1]!.indexOf("-s"), runs[1]!.indexOf("-s") + 2)).toEqual(["-s", "ses_9"]);
  expect(runs[1]!.at(-1)).toBe("and the test");
  expect(new OpencodeCli(directory, { which: () => "/bin/opencode" }).sessionFor("chat-1")).toBe("ses_9");
});

test("with no project it works in Demesne's own folder, on a session of its own", async () => {
  const directory = scratch(), runs: { argv: string[]; cwd: string }[] = [];
  const opencode = new OpencodeCli(directory, { which: () => "/bin/opencode", list: async () => listing,
    spawn: (argv, cwd) => { runs.push({ argv, cwd }); return fakeProcess(run(`ses_${runs.length}`, "Hi.")); } });
  const turn = async (cwd?: string) => { for await (const _ of opencode.inference("opencode/home-qwen/qwen4-35b", null, "chat-3", cwd)!.stream([{ role: "user", content: "hi" }], [], new AbortController().signal)) { /* drain */ } };
  await turn(); await turn("/w");
  expect(runs.map((item) => item.cwd)).toEqual([join(directory, "chats"), "/w"]);
  expect(runs[1]!.argv).not.toContain("-s");
  expect(opencode.sessionFor("chat-3")).toBe("ses_2");
});

test("a run that fails says why", async () => {
  const opencode = new OpencodeCli(scratch(), { which: () => "/bin/opencode", list: async () => listing,
    spawn: () => fakeProcess([{ type: "error", sessionID: "ses_3", error: { type: "provider.no-route", message: "Model unavailable: home-qwen/qwen4-35b" } }], 1) });
  const stream = opencode.inference("opencode/home-qwen/qwen4-35b", null, "chat-2", "/w")!.stream([{ role: "user", content: "hi" }], [], new AbortController().signal);
  await expect((async () => { for await (const _ of stream) { /* drain */ } })()).rejects.toThrow("OpenCode stopped (exit 1): Model unavailable: home-qwen/qwen4-35b");
  expect(opencode.inference("codex/gpt-6.2-sol", null, "chat-2", "/w")).toBeNull();
});

test("without OpenCode there are no OpenCode models; the list answers from memory once it has one", async () => {
  expect(await new OpencodeCli(scratch(), { which: () => null }).models()).toEqual([]);
  let now = 0, asked = 0;
  const opencode = new OpencodeCli(scratch(), { which: () => "/bin/opencode", now: () => now, list: async () => { asked++; return asked === 2 ? "" : listing; } });
  expect(await opencode.models()).toHaveLength(4);
  expect(await opencode.models()).toHaveLength(4);
  expect(asked).toBe(1);
  now = 10 * 60_000;
  // A stale list answers at once and is asked again behind it; an empty answer keeps it.
  expect(await opencode.models()).toHaveLength(4);
  await Bun.sleep(10);
  expect(asked).toBe(2);
  expect(await opencode.models()).toHaveLength(4);
});

test("the daemon lists OpenCode's models, switches to one, and runs a chat's turn on OpenCode", async () => {
  const directory = scratch(), root = join(realpathSync(directory), "project");
  mkdirSync(root);
  const asked: string[] = [], runs: Array<{ argv: string[]; cwd: string }> = [];
  const processor: TurnProcessor = {
    providerId: "Codex", modelId: "codex/gpt-6.2-sol",
    async listModels() { return [{ id: this.modelId, provider: this.providerId }]; },
    async *stream() { asked.push("codex"); yield { type: "text_delta" as const, delta: "from codex" }; },
  };
  const app = createDaemonApp({ databasePath: join(directory, "data", "demesne.sqlite"), processor, agentCli: { which: () => null }, opencodeCli: {
    which: () => "/bin/opencode", list: async () => listing,
    spawn: (argv, cwd) => { runs.push({ argv, cwd }); return fakeProcess(run("ses_7", "Fixed by OpenCode.")); },
  } });
  const server = Bun.serve({ port: 0, fetch: app.fetch });
  cleanup.push(() => app.close(), () => server.stop(true));
  const call = async <T,>(path: string, body?: unknown, method = "POST") => (await (await fetch(new URL(path, server.url), body === undefined ? undefined
    : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json()) as T;

  const { models } = await call<{ models: { id: string; provider: string }[] }>("/v1/models");
  expect(models.map((model) => model.id)).toEqual(["codex/gpt-6.2-sol", "opencode/home-qwen/qwen4-35b", "opencode/opencode/big-pickle", "opencode/zai/glm-helium", "opencode/openrouter/z-ai/glm-helium"]);
  expect(await call("/v1/model", { model: "opencode/home-qwen/qwen4-35b", reasoning: "high" })).toMatchObject({ status: "ok", model: "opencode/home-qwen/qwen4-35b" });
  expect(await call<{ error?: unknown }>("/v1/model", { model: "opencode/openai/old" })).toHaveProperty("error");

  const { session } = await call<{ session: { id: string } }>("/v1/sessions", { title: "x", workspacePath: root, trustWorkspace: true });
  await call(`/v1/sessions/${session.id}`, { preferredModel: "opencode/home-qwen/qwen4-35b", preferredReasoning: "high" }, "PATCH");
  await call(`/v1/sessions/${session.id}/turns`, { content: "fix the greeting", permissionMode: "allow" });
  let last: { status: string; content?: string } | undefined;
  for (let tries = 0; tries < 200; tries++) {
    const state = await call<{ session: { turns: { status: string }[] } }>(`/v1/sessions/${session.id}`, undefined);
    last = state.session.turns.at(-1);
    if (last && last.status !== "running" && last.status !== "queued") break;
    await Bun.sleep(20);
  }
  expect(asked).toEqual([]);
  expect(runs).toHaveLength(1);
  expect(runs[0]!.cwd).toBe(root);
  expect(runs[0]!.argv.slice(4, 6)).toEqual(["-m", "home-qwen/qwen4-35b#high"]);
  expect(last?.status).toBe("completed");
});
