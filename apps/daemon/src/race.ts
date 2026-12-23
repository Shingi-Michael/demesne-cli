/// Races (pass 290 A): the same change made by every one of your agent tools
/// at once (Claude Code, Codex, Gemini), each as a hand-off in its own git
/// worktree. When they're all done, Demesne runs the project's own tests in
/// each copy, puts the ones whose tests pass ahead, and the chat's model
/// reads the diffs left at the top against what was asked and keeps one,
/// saying why. Nothing reaches your files until you bring one in on the
/// card; the others are discarded then.
///
/// Many tries, kept by running the tests, is how code models are graded
/// (pass@k) and how CodeT picks between them; the judge is the chat's own
/// model, so it costs one short call.
import type { ProviderMessage } from "@demesne/providers";
import type { RaceCard, RaceEntryCard } from "@demesne/protocol";
import { subagentStep, type AgentId } from "./agent-cli.ts";
import { agentName, type Handoff, type Handoffs } from "./handoff.ts";
import type { TurnInference } from "./processor.ts";
import { findRunner, readResults, spawnTests, testCommand, type TestSpawn } from "./test-run.ts";

export const RACE_TESTS_MS = 10 * 60_000;
const JUDGE_MS = 90_000;

/// What one copy's tests said. `ran: false` when the project has no test
/// command Demesne can find, so the race is kept on the judge alone.
export interface RaceTests { ran: boolean; command: string; ok: boolean; passed: number | null; failed: number | null; timedOut?: boolean; note?: string }

export interface RaceRun {
  agent: AgentId;
  handoff: Handoff | null;
  error?: string;
  tests: RaceTests | null;
  ms: number;
}

/// The project's whole test suite, in `cwd` (a race copy).
export async function raceTests(cwd: string, signal: AbortSignal, spawn: TestSpawn = spawnTests, which?: (name: string, dir: string) => string | null): Promise<RaceTests> {
  const runner = findRunner(cwd, null);
  if (!runner) return { ran: false, command: "", ok: false, passed: null, failed: null, note: "no test command found" };
  let argv: string[];
  try { argv = testCommand(runner, [], null, which); } catch (error) { return { ran: false, command: "", ok: false, passed: null, failed: null, note: error instanceof Error ? error.message : String(error) }; }
  const command = [argv[0]!.split("/").at(-1)!, ...argv.slice(1)].join(" ");
  const result = await spawn(argv, runner.dir, RACE_TESTS_MS, signal);
  const summary = readResults(runner.id, result.output);
  const ok = result.exitCode === 0 && !result.timedOut;
  return { ran: true, command, ok, passed: summary.passed, failed: summary.failed ?? (ok ? 0 : summary.failures.length || null), ...(result.timedOut ? { timedOut: true } : {}) };
}

const size = (run: RaceRun) => (run.handoff?.files ?? []).reduce((sum, file) => sum + file.added + file.removed, 0);
const changed = (run: RaceRun) => run.handoff?.status === "ready" && run.handoff.files.length > 0;

/// How far up a run stands: a change whose tests pass, then one whose
/// tests couldn't run, then one whose tests fail, then none.
export function tier(run: RaceRun): number {
  if (!changed(run)) return 0;
  if (!run.tests?.ran) return 2;
  return run.tests.ok ? 3 : 1;
}

/// Best first: tier, then fewer failing tests, then the smaller change.
export function rank(runs: readonly RaceRun[]): RaceRun[] {
  return [...runs].sort((a, b) => tier(b) - tier(a)
    || (a.tests?.failed ?? 0) - (b.tests?.failed ?? 0)
    || size(a) - size(b));
}

const JUDGE_PROMPT = `You judge a race between coding agents. Each made the same change to the same project in its own copy, and the tests were run on each.
Pick the one change the person should keep: the one that does what was asked, correctly and completely, with the least unrelated change. Passing tests matter most; after that prefer a focused change over a broad one, and a change that adds a test for the fix.
Reply with JSON only: {"keep": "<agent id>", "why": "<one sentence for the person, under 30 words, naming what makes it better than the others>"}`;

function clip(text: string, limit: number) { return text.length > limit ? `${text.slice(0, limit)}\n… (${text.length - limit} more characters)` : text; }

export function judgeMessages(task: string, runs: readonly RaceRun[], patch: (id: string) => string, perDiff = 14_000): ProviderMessage[] {
  const parts = runs.map((run) => [
    `## ${run.agent} (${agentName(run.agent)})`,
    `Tests: ${testWords(run.tests)}`,
    `Its report: ${clip(run.handoff?.report ?? "", 1_500) || "(none)"}`,
    `Diff:\n${clip(patch(run.handoff!.id), perDiff)}`,
  ].join("\n"));
  return [{ role: "system", content: JUDGE_PROMPT }, { role: "user", content: `The task:\n${clip(task, 6_000)}\n\n${parts.join("\n\n")}` }];
}

/// The judge's pick, when its reply names one of `agents`.
export function readVerdict(reply: string, agents: readonly AgentId[]): { agent: AgentId; why: string } | null {
  const body = /\{[\s\S]*\}/.exec(reply)?.[0];
  if (!body) return null;
  try {
    const value = JSON.parse(body) as { keep?: unknown; why?: unknown };
    const keep = typeof value.keep === "string" ? value.keep.trim().toLowerCase() : "";
    const agent = agents.find((id) => id === keep || agentName(id).toLowerCase() === keep);
    if (!agent) return null;
    const why = typeof value.why === "string" ? value.why.replace(/\s+/g, " ").trim().slice(0, 300) : "";
    return { agent, why };
  } catch { return null; }
}

export async function judge(inference: TurnInference, messages: ProviderMessage[], agents: readonly AgentId[], signal: AbortSignal, timeoutMs = JUDGE_MS): Promise<{ agent: AgentId; why: string } | null> {
  const controller = new AbortController();
  const stop = () => controller.abort(signal.reason);
  signal.addEventListener("abort", stop, { once: true });
  const timer = setTimeout(() => controller.abort(new Error("The judge took too long")), timeoutMs);
  let text = "";
  try {
    for await (const event of inference.stream(messages, [], controller.signal)) {
      if (event.type === "text_delta") text += event.delta;
      if (event.type === "tool_call_delta" || text.length > 4_000) break;
    }
  } catch { if (signal.aborted) throw signal.reason; return null; }
  finally { clearTimeout(timer); signal.removeEventListener("abort", stop); }
  return readVerdict(text, agents);
}

export function testWords(tests: RaceTests | null): string {
  if (!tests) return "not run (it made no change)";
  if (!tests.ran) return `not run (${tests.note ?? "no test command found"})`;
  if (tests.timedOut) return `${tests.command} timed out`;
  if (tests.ok) return `${tests.command}: ${tests.passed ?? "all"} passed`;
  return `${tests.command}: ${tests.failed ?? "some"} failed${tests.passed !== null ? `, ${tests.passed} passed` : ""}`;
}

/// Why the kept one won when no judge was needed (or it gave no answer).
export function plainWhy(kept: RaceRun, others: readonly RaceRun[]): string {
  const rivals = others.filter((run) => run !== kept);
  if (!rivals.length) return "It's the only one that finished.";
  if (tier(kept) === 3 && rivals.every((run) => tier(run) < 3)) return "It's the only one whose tests pass.";
  if (tier(kept) === 2 && rivals.every((run) => tier(run) < 2)) return "It's the only one that finished cleanly.";
  return "It made the smallest change of the ones that did best on the tests.";
}

export interface RaceDeps {
  sessionId: string;
  root: string;
  agents: readonly AgentId[];
  description: string;
  prompt: string;
  signal: AbortSignal;
  store: Pick<Handoffs, "start" | "patch">;
  /// The chat's own model, to judge; null judges by the tests alone.
  inference: TurnInference | null;
  step: (agent: AgentId, line: string) => void;
  /// The card, each time it changes.
  card: (card: RaceCard) => void;
  tests?: (cwd: string, signal: AbortSignal) => Promise<RaceTests>;
  now?: () => number;
}

export interface RaceResult { card: RaceCard; runs: RaceRun[]; kept: RaceRun | null }

/// Runs a race from start to the kept change.
export async function runRace(deps: RaceDeps): Promise<RaceResult> {
  const now = deps.now ?? Date.now;
  const started = now();
  const entries = new Map<AgentId, RaceEntryCard>(deps.agents.map((agent) => [agent, { agent, status: "working", added: 0, removed: 0, files: [], ms: 0 }]));
  const card: RaceCard = { id: `race-${started.toString(36)}`, phase: "racing", entries: [...entries.values()] };
  const show = () => { card.entries = deps.agents.map((agent) => entries.get(agent)!); deps.card(structuredClone(card)); };
  show();
  const shown = new Map<AgentId, number>();
  const runs = await Promise.all(deps.agents.map(async (agent): Promise<RaceRun> => {
    const entry = entries.get(agent)!;
    try {
      const handoff = await deps.store.start({ sessionId: deps.sessionId, root: deps.root, agent, description: deps.description, prompt: deps.prompt, signal: deps.signal,
        step: (line) => {
          const said = subagentStep(line);
          if (said) entry.now = said.slice(0, 120);
          deps.step(agent, line);
          // The card follows what each is on, at most every few seconds.
          if (now() - (shown.get(agent) ?? 0) > 3_000) { shown.set(agent, now()); show(); }
        } });
      Object.assign(entry, { handoffId: handoff.id, status: handoff.status === "ready" ? "ready" : "failed", now: undefined, ms: now() - started, files: handoff.files.slice(0, 60),
        added: handoff.files.reduce((sum, file) => sum + file.added, 0), removed: handoff.files.reduce((sum, file) => sum + file.removed, 0), ...(handoff.error ? { error: handoff.error.slice(0, 300) } : {}) });
      show();
      return { agent, handoff, tests: null, ms: now() - started, ...(handoff.error ? { error: handoff.error } : {}) };
    } catch (error) {
      if (deps.signal.aborted) throw error;
      const message = error instanceof Error ? error.message : String(error);
      Object.assign(entry, { status: "failed", now: undefined, error: message.slice(0, 300), ms: now() - started });
      show();
      return { agent, handoff: null, error: message, tests: null, ms: now() - started };
    }
  }));
  // The same check on every copy, one at a time so they don't slow each other.
  card.phase = "checking";
  show();
  const tests = deps.tests ?? raceTests;
  for (const run of runs) {
    if (!changed(run)) continue;
    const entry = entries.get(run.agent)!;
    entry.now = "Demesne is running the tests";
    show();
    run.tests = await tests(run.handoff!.worktree, deps.signal);
    if (deps.signal.aborted) throw deps.signal.reason;
    entry.now = undefined;
    entry.tests = { ran: run.tests.ran, ok: run.tests.ok, passed: run.tests.passed, failed: run.tests.failed, ...(run.tests.timedOut ? { timedOut: true } : {}) };
    if (run.tests.command) card.command = run.tests.command;
    show();
  }
  const ranked = rank(runs);
  const best = ranked[0] && tier(ranked[0]) > 0 ? ranked[0] : null;
  if (!best) {
    card.phase = "done";
    show();
    return { card, runs, kept: null };
  }
  // The judge reads only the ones level with the best on the tests.
  const top = ranked.filter((run) => tier(run) === tier(best));
  let kept = best, why = plainWhy(best, ranked.filter((run) => tier(run) > 0));
  if (top.length > 1 && deps.inference) {
    card.phase = "judging";
    show();
    const verdict = await judge(deps.inference, judgeMessages(deps.prompt, top, (id) => deps.store.patch(id)), top.map((run) => run.agent), deps.signal);
    if (verdict) { kept = top.find((run) => run.agent === verdict.agent) ?? best; if (verdict.why) why = verdict.why; }
  }
  card.phase = "done";
  card.kept = kept.agent;
  card.why = why;
  show();
  return { card, runs, kept };
}

/// What the chat's model gets back: every entry, the kept one's diff in
/// full, and what to tell the person.
export function raceResult(result: RaceResult, patch: (id: string) => string, limit = 12_000): string {
  const lines = rank(result.runs).map((run) => {
    const files = run.handoff?.files ?? [];
    const added = files.reduce((sum, file) => sum + file.added, 0), removed = files.reduce((sum, file) => sum + file.removed, 0);
    const what = run.handoff?.status === "ready" && files.length ? `changed ${files.length} file${files.length === 1 ? "" : "s"} (+${added} −${removed}), hand-off ${run.handoff.id}` : `no change${run.error ? ` (${run.error.slice(0, 200)})` : ""}`;
    return `- ${agentName(run.agent)}${result.kept === run ? " [KEPT]" : ""}: ${what}; tests ${testWords(run.tests)}; ${Math.round(run.ms / 1000)}s`;
  });
  if (!result.kept) return `Error: none of the agents made a change that could be kept.\n${lines.join("\n")}`;
  const kept = result.kept.handoff!;
  return [
    `Race of ${result.runs.length} agents. ${agentName(result.kept.agent)}'s change is kept: ${result.card.why ?? ""}`,
    lines.join("\n"),
    `Kept change's report:\n${kept.report || "(none)"}`,
    `Kept change's diff:\n${clip(patch(kept.id), limit)}`,
    `None of it is in the person's files yet: the race card under this step shows every entry, and they bring in the kept one (or pick another row) there. Tell them in two or three sentences which agent's change was kept and why, and what it changes. Don't make these edits yourself. To revise the kept change, call hand_off with continue "${kept.id}".`,
  ].join("\n\n");
}
