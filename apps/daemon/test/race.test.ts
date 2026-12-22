import { expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ProviderMessage, ProviderStreamEvent } from "@demesne/providers";
import type { RaceCard } from "@demesne/protocol";
import type { AgentId } from "../src/agent-cli.ts";
import { Handoffs, handoffDefinition, parseHandoffInput, type Handoff, type HandoffRunner } from "../src/handoff.ts";
import type { TurnInference } from "../src/processor.ts";
import { judgeMessages, plainWhy, raceResult, raceTests, rank, readVerdict, runRace, tier, type RaceRun, type RaceTests } from "../src/race.ts";

const sh = (argv: string[], cwd: string) => {
  const done = Bun.spawnSync(argv, { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } });
  if (done.exitCode !== 0) throw new Error(new TextDecoder().decode(done.stderr));
  return new TextDecoder().decode(done.stdout);
};

function project() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "demesne-race-")));
  const root = join(base, "shop");
  mkdirSync(root);
  sh(["git", "init", "-q", "-b", "main"], root);
  writeFileSync(join(root, "total.ts"), "export const total = (items: number[]) => items.reduce((a, b) => a + b, 0);\n");
  sh(["git", "add", "-A"], root);
  sh(["git", "commit", "-qm", "start"], root);
  return { base, root, data: join(base, "data"), worktrees: join(base, ".demesne-worktrees") };
}

const handoff = (agent: AgentId, files: [number, number][], status: Handoff["status"] = "ready"): Handoff => ({
  id: `h-${agent}`, sessionId: "s", root: "/p", worktree: `/w/${agent}`, base: "b", agent, agentSession: null, description: "d", status,
  files: files.map(([added, removed], index) => ({ path: `f${index}.ts`, added, removed })), checks: [], report: `${agent} report`, rounds: 0, linked: [], createdAt: "", updatedAt: "",
});
const tests = (ok: boolean, failed = 0, ran = true): RaceTests => ({ ran, command: "bun test", ok, passed: 10 - failed, failed });

test("a race ranks passing tests first, then fewer failures, then the smaller change", () => {
  const big: RaceRun = { agent: "claude", handoff: handoff("claude", [[40, 10]]), tests: tests(true), ms: 1 };
  const small: RaceRun = { agent: "codex", handoff: handoff("codex", [[10, 2]]), tests: tests(true), ms: 1 };
  const failing: RaceRun = { agent: "gemini", handoff: handoff("gemini", [[1, 1]]), tests: tests(false, 2), ms: 1 };
  const nothing: RaceRun = { agent: "gemini", handoff: null, error: "out of usage", tests: null, ms: 1 };
  const untested: RaceRun = { agent: "gemini", handoff: handoff("gemini", [[3, 0]]), tests: tests(false, 0, false), ms: 1 };
  expect(rank([failing, big, small]).map((run) => run.agent)).toEqual(["codex", "claude", "gemini"]);
  expect(tier(nothing)).toBe(0);
  expect(tier(untested)).toBe(2);
  expect(rank([nothing, failing]).map((run) => run.agent)).toEqual(["gemini", "gemini"]);
  expect(rank([nothing, failing])[0]).toBe(failing);
  expect(plainWhy(small, [small, failing])).toBe("It's the only one whose tests pass.");
  expect(plainWhy(small, [small, big])).toContain("smallest change");
});

test("the judge's reply names an agent by id or by name; anything else is no verdict", () => {
  expect(readVerdict('{"keep":"codex","why":"Smallest fix, with a test."}', ["claude", "codex"])).toEqual({ agent: "codex", why: "Smallest fix, with a test." });
  expect(readVerdict('Sure.\n```json\n{"keep": "Claude Code", "why": "x"}\n```', ["claude", "codex"])?.agent).toBe("claude");
  expect(readVerdict('{"keep":"gemini"}', ["claude", "codex"])).toBeNull();
  expect(readVerdict("I'd keep Codex", ["claude", "codex"])).toBeNull();
  const messages = judgeMessages("Fix the total", [{ agent: "codex", handoff: handoff("codex", [[1, 1]]), tests: tests(true), ms: 1 }], () => "diff --git a/total.ts b/total.ts\n+fixed");
  expect(messages[0]!.content).toContain("JSON only");
  expect(String(messages[1]!.content)).toContain("+fixed");
  expect(String(messages[1]!.content)).toContain("bun test: 10 passed");
});

test("hand_off offers race only with two agents, and race takes no agent or continue", () => {
  expect(JSON.stringify(handoffDefinition(["claude"]))).not.toContain("race");
  expect(JSON.stringify(handoffDefinition(["claude", "codex"]))).toContain("\"race\"");
  expect(parseHandoffInput({ description: "Fix it", prompt: "p", race: true }).race).toBe(true);
  expect(() => parseHandoffInput({ description: "Fix it", prompt: "p", race: true, agent: "codex" })).toThrow("leave out agent");
});

/// Three stand-in agents: Claude Code rewrites more than asked, Codex makes
/// the small fix, Gemini breaks the test the project runs.
const agents: HandoffRunner = async (agent, _prompt, cwd, _resume, _signal, step) => {
  step("Edited total.ts");
  const fix = "export const total = (items: number[]) => Math.round(items.reduce((a, b) => a + b * 100, 0)) / 100;\n";
  if (agent === "claude") { writeFileSync(join(cwd, "total.ts"), fix); writeFileSync(join(cwd, "store.ts"), "export const store = 1;\nexport const more = 2;\n"); }
  if (agent === "codex") writeFileSync(join(cwd, "total.ts"), fix);
  if (agent === "gemini") writeFileSync(join(cwd, "total.ts"), "BROKEN\n");
  return { report: `${agent} fixed it`, session: null };
};
const fakeTests = async (cwd: string): Promise<RaceTests> => {
  const broken = readFileSync(join(cwd, "total.ts"), "utf8").includes("BROKEN");
  return { ran: true, command: "bun test", ok: !broken, passed: broken ? 3 : 4, failed: broken ? 1 : 0 };
};
const judging = (reply: string, seen: ProviderMessage[][]): TurnInference => ({
  providerId: "fake", modelId: "fake/judge",
  async *stream(messages: ProviderMessage[]): AsyncIterable<ProviderStreamEvent> { seen.push(messages); yield { type: "text_delta", delta: reply }; yield { type: "finish", reason: "stop" }; },
}) as unknown as TurnInference;

test("a race runs every agent in its own copy, tests each, and the judge keeps one of those that pass", async () => {
  const { base, root, data, worktrees } = project();
  try {
    const store = new Handoffs(join(data, "handoffs.json"), worktrees, agents);
    const cards: RaceCard[] = [], seen: ProviderMessage[][] = [];
    const result = await runRace({ sessionId: "s1", root, agents: ["claude", "codex", "gemini"], description: "Fix the total", prompt: "The total is a penny off", signal: new AbortController().signal,
      store, inference: judging('{"keep":"claude","why":"It also tidies the store."}', seen), step: () => {}, card: (card) => cards.push(card), tests: fakeTests });
    // Your files are untouched; each agent had its own copy.
    expect(readFileSync(join(root, "total.ts"), "utf8")).not.toContain("Math.round");
    expect(new Set(result.runs.map((run) => run.handoff!.worktree)).size).toBe(3);
    // Gemini's tests fail, so the judge only sees the two that pass.
    expect(seen).toHaveLength(1);
    expect(String(seen[0]![1]!.content)).not.toContain("## gemini");
    expect(result.kept?.agent).toBe("claude");
    const last = cards.at(-1)!;
    expect(last).toMatchObject({ phase: "done", kept: "claude", why: "It also tidies the store.", command: "bun test" });
    expect(last.entries.find((entry) => entry.agent === "gemini")?.tests).toMatchObject({ ok: false, failed: 1 });
    expect(cards.map((card) => card.phase)).toContain("checking");
    const text = raceResult(result, (id) => store.patch(id));
    expect(text).toContain("Claude Code's change is kept");
    expect(text).toContain("[KEPT]");
    expect(text).toContain(`continue "${result.kept!.handoff!.id}"`);
    // Bring it in on the card applies the kept change like any hand-off.
    await store.apply(result.kept!.handoff!.id);
    expect(readFileSync(join(root, "total.ts"), "utf8")).toContain("Math.round");
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test("with no judge, or a judge that says nothing useful, the tests and size decide", async () => {
  const { base, root, data, worktrees } = project();
  try {
    const store = new Handoffs(join(data, "handoffs.json"), worktrees, agents);
    const result = await runRace({ sessionId: "s1", root, agents: ["claude", "codex", "gemini"], description: "Fix", prompt: "p", signal: new AbortController().signal,
      store, inference: judging("no idea", []), step: () => {}, card: () => {}, tests: fakeTests });
    expect(result.kept?.agent).toBe("codex");
    expect(result.card.why).toContain("smallest change");
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test("an agent that fails drops out; one left is kept without a judge", async () => {
  const { base, root, data, worktrees } = project();
  try {
    const runner: HandoffRunner = async (agent, prompt, cwd, resume, signal, step) => {
      if (agent === "claude") throw new Error("Claude Code isn't installed on this machine");
      return agents(agent, prompt, cwd, resume, signal, step);
    };
    const store = new Handoffs(join(data, "handoffs.json"), worktrees, runner);
    const seen: ProviderMessage[][] = [];
    const result = await runRace({ sessionId: "s1", root, agents: ["claude", "codex"], description: "Fix", prompt: "p", signal: new AbortController().signal,
      store, inference: judging("{}", seen), step: () => {}, card: () => {}, tests: fakeTests });
    expect(seen).toHaveLength(0);
    expect(result.kept?.agent).toBe("codex");
    expect(result.card.entries.find((entry) => entry.agent === "claude")).toMatchObject({ status: "failed" });
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test("the race's own test run reads a bun project's counts", async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "demesne-race-tests-")));
  try {
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "x", scripts: { test: "bun test" } }));
    writeFileSync(join(dir, "bun.lock"), "");
    const spawn = async () => ({ exitCode: 1, output: "(pass) a\n(fail) b\n 1 pass\n 1 fail\n", timedOut: false });
    const result = await raceTests(dir, new AbortController().signal, spawn, () => "/usr/bin/bun");
    expect(result).toMatchObject({ ran: true, command: "bun test", ok: false, passed: 1, failed: 1 });
    const none = await raceTests(join(dir, "nope-not-here"), new AbortController().signal, spawn, () => null);
    expect(none.ran).toBe(false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("in a chat, hand_off with race runs each agent tool in its own copy, the chat's model judges, and the card shows the pick", async () => {
  const { createDaemonApp } = await import("../src/app.ts");
  const { DemesneClient } = await import("../../../packages/client/src/index.ts");
  const { claudeRun, fakeProcess } = await import("./agent-cli-fakes.ts");
  const { base, root } = project();
  const results = (messages: ProviderMessage[]) => messages.filter((message) => message.role === "tool").map((message) => String(message.content));
  let toolResult = "", judged = false;
  const processor = { providerId: "test", modelId: "test", contextCapacity: 262144, maxOutputTokens: 1024,
    async listModels() { return []; },
    async *stream(messages: ProviderMessage[], tools?: { name: string; inputSchema: unknown }[]): AsyncGenerator<ProviderStreamEvent> {
      if (String(messages[0]?.content).startsWith("You judge a race")) {
        judged = true;
        yield { type: "text_delta", delta: '{"keep":"codex","why":"Same fix in fewer lines."}' }; yield { type: "finish", reason: "stop" }; return;
      }
      if (!results(messages).length) {
        expect(JSON.stringify((tools ?? []).find((tool) => tool.name === "hand_off")?.inputSchema)).toContain("race");
        yield { type: "tool_call_delta", index: 0, idDelta: "r1", nameDelta: "hand_off", argumentsDelta: JSON.stringify({ description: "Fix the total", prompt: "Round the total once", race: true }) };
        yield { type: "finish", reason: "tool_calls" }; return;
      }
      toolResult = results(messages)[0]!;
      yield { type: "text_delta", delta: "Codex's is kept." }; yield { type: "finish", reason: "stop" };
    } };
  const app = createDaemonApp({ databasePath: join(base, "data/state.sqlite"), processor: processor as never, worktreeRoot: join(base, ".demesne-worktrees"),
    agentCli: { which: (command) => command === "claude" || command === "codex" ? `/fake/${command}` : null, home: base, spawn: (argv, cwd) => {
      const codex = argv[0] === "/fake/codex";
      writeFileSync(join(cwd, "total.ts"), codex ? "export const total = 1;\n" : "export const total = 1;\nexport const extra = 2;\n");
      return fakeProcess(codex ? [{ type: "thread.started", thread_id: "t1" }, { type: "item.completed", item: { type: "agent_message", text: "Rounded once." } }] : claudeRun("c-1", "Rounded once and added a helper."));
    } } });
  const client = new DemesneClient({ server: "http://localhost", fetch: ((input: string | URL | Request, init?: RequestInit) => Promise.resolve(app.fetch(new Request(input, init)))) as typeof fetch });
  try {
    const { session } = await client.createSession({ title: "Race", workspacePath: root, trustWorkspace: true });
    const submitted = await client.submitTurn(session.id, { content: "Race the agents on the total" });
    const events: { type: string; turnId?: string; payload: Record<string, unknown> }[] = [];
    for await (const event of client.streamEvents(session.id, submitted.eventId, AbortSignal.timeout(10000))) {
      if (event.turnId !== submitted.turn.id) continue;
      events.push(event as never);
      if (/^turn\.(completed|failed|cancelled|interrupted)$/.test(event.type)) break;
    }
    expect(events.at(-1)?.type).toBe("turn.completed");
    const cards = events.filter((event) => event.type === "tool.call_progress" && event.payload.race).map((event) => event.payload.race as RaceCard);
    expect(cards[0]!.phase).toBe("racing");
    const last = cards.at(-1)!;
    expect(judged).toBe(true);
    expect(last).toMatchObject({ phase: "done", kept: "codex", why: "Same fix in fewer lines." });
    expect(last.entries.map((entry) => entry.agent).sort()).toEqual(["claude", "codex"]);
    expect(toolResult).toContain("Codex's change is kept");
    expect(readFileSync(join(root, "total.ts"), "utf8")).toContain("reduce");
    const kept = last.entries.find((entry) => entry.agent === "codex")!.handoffId!;
    expect((await client.handoffAct(kept, "apply")).handoff.status).toBe("applied");
    expect(readFileSync(join(root, "total.ts"), "utf8")).toBe("export const total = 1;\n");
  } finally { await app.close(); rmSync(base, { recursive: true, force: true }); }
});
