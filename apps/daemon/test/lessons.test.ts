import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DemesneStore } from "@demesne/storage";
import { agentSystemPrompt, AgentEngine } from "../src/engine.ts";
import { InferenceScheduler, InferenceSchedulers } from "../src/inference-scheduler.ts";
import { addLesson, checkMatches, checkName, checkRun, forgetLesson, LESSON_GUIDANCE, LESSONS_FILE, LESSONS_KEPT, lessonsFile, lessonsForAsk,
  LessonTracker, parseLessons, pathMatches, readLessons } from "../src/lessons.ts";
import { PermissionBroker } from "../src/permissions.ts";
import type { TurnInference } from "../src/processor.ts";
import { rememberTool } from "../src/remember.ts";
import { ToolRegistry, type AgentTool } from "../src/tools.ts";

// Lessons from failures: a check that failed and then passes, or a change
// turned down, asks the model for a lesson tied to its cause; the lesson
// comes back when later work touches the same files or check.

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });
const temp = (name: string) => { const dir = realpathSync(mkdtempSync(join(tmpdir(), `demesne-lessons-${name}-`))); dirs.push(dir); return dir; };
const signal = new AbortController().signal;

test("a lesson keeps its ties in brackets, reads back, merges repeats and forgets by its words", () => {
  const root = temp("root"), path = lessonsFile(root);
  expect(path).toBe(join(root, LESSONS_FILE));
  addLesson(path, { text: "Build the desktop bundle before its DOM tests; they read build/app", files: ["apps/desktop/workspace/**"], check: "bun test", after: "bun test failed" }, "2026-12-22");
  const content = readFileSync(path, "utf8");
  expect(content.startsWith("# Lessons")).toBe(true);
  expect(content).toContain("- Build the desktop bundle before its DOM tests; they read build/app [files: apps/desktop/workspace/**] [check: bun test] [after: bun test failed] [2026-12-22]");
  expect(readLessons(path)).toEqual([{ text: "Build the desktop bundle before its DOM tests; they read build/app", files: ["apps/desktop/workspace/**"], check: "bun test", after: "bun test failed", day: "2026-12-22" }]);
  // The same words again: one line, the ties grow, the newest day.
  addLesson(path, { text: "build the desktop bundle before its DOM tests; they read build/app.", files: ["scripts/build-desktop.ts"] }, "2026-12-23");
  const [one, ...rest] = readLessons(path);
  expect(rest).toEqual([]);
  expect(one).toMatchObject({ files: ["apps/desktop/workspace/**", "scripts/build-desktop.ts"], check: "bun test", day: "2026-12-23" });
  for (let index = 0; index < LESSONS_KEPT + 3; index++) addLesson(path, { text: `Lesson ${index}` }, "2026-12-22");
  expect(readLessons(path)).toHaveLength(LESSONS_KEPT);
  expect(forgetLesson(path, "lesson 7")).toMatchObject({ forgotten: true, text: "Lesson 7" });
  // Hand-written lines with no ties still read.
  expect(parseLessons("- Never touch the always-on assistant\n")).toEqual([{ text: "Never touch the always-on assistant", files: [], check: "", after: "", day: "" }]);
});

test("ties match the same file, a folder it is in, a glob, and a check run again", () => {
  expect(pathMatches("apps/desktop/workspace/host.ts", "./apps/desktop/workspace/host.ts")).toBe(true);
  expect(pathMatches("apps/desktop", "apps/desktop/workspace/host.ts")).toBe(true);
  expect(pathMatches("apps/desk", "apps/desktop/workspace/host.ts")).toBe(false);
  expect(pathMatches("apps/**/*.css", "apps/desktop/workspace/app.css")).toBe(true);
  expect(pathMatches("apps/**/*.css", "apps/desktop/workspace/app.ts")).toBe(false);
  expect(checkMatches("bun test", "bun test apps/daemon/test/x.test.ts")).toBe(true);
  expect(checkMatches("npx tsc", "bunx tsc --noEmit")).toBe(false);
  expect(checkName(["/usr/bin/bun", "test", "apps/daemon"])).toBe("bun test");
  expect(checkName(["bun", "run", "build:desktop"])).toBe("bun run build:desktop");
  expect(checkName(["npx", "tsc", "--noEmit"])).toBe("npx tsc");
});

test("checks are read from run_tests, test commands and ship; other commands are not checks", () => {
  expect(checkRun("run_tests", {}, JSON.stringify({ command: "bun test a.test.ts", ok: false, failures: [{ name: "adds", message: "expected 2" }] })))
    .toEqual({ name: "bun test", passed: false, detail: "adds: expected 2" });
  expect(checkRun("run_command", { argv: ["bun", "test", "x"] }, JSON.stringify({ exitCode: 0, stdout: "", stderr: "" }))?.passed).toBe(true);
  expect(checkRun("run_command", { argv: ["ls", "-la"] }, JSON.stringify({ exitCode: 1, stdout: "", stderr: "" }))).toBeNull();
  expect(checkRun("ship", {}, JSON.stringify({ status: "checks_failed", checks: { failed: ["daemon"] } }))).toMatchObject({ name: "pull request checks", passed: false, detail: "daemon" });
});

test("a new chat starts with lessons whose words its ask shares", () => {
  const lessons = parseLessons([
    "- The memory pill must leave space for the checklist ribbon [files: apps/desktop/workspace/memory-pill.ts]",
    "- Run bun install after pulling, the lockfile moves often",
  ].join("\n"));
  expect(lessonsForAsk(lessons, "Move the memory pill a little higher").map((one) => one.text)).toEqual(["The memory pill must leave space for the checklist ribbon"]);
  expect(lessonsForAsk(lessons, "Make the sidebar calmer")).toEqual([]);
});

test("the tracker asks for a lesson when a failed check passes, and brings lessons back once a chat", () => {
  const root = temp("root"), home = temp("home");
  const tracker = new LessonTracker(home);
  const failed = JSON.stringify({ command: "bun test", ok: false, failures: [{ name: "pill", message: "overlaps ribbon" }] });
  const passed = JSON.stringify({ command: "bun test", ok: true, failures: [] });
  expect(tracker.after("s1", root, "run_tests", {}, [], failed).text).toBe("");
  const nudge = tracker.after("s1", root, "run_tests", {}, [], passed).text;
  expect(nudge).toContain("bun test failed earlier in this chat (pill: overlaps ribbon) and passes now");
  expect(nudge).toContain('learned: "lesson"');
  // Passing again asks nothing more.
  expect(tracker.after("s1", root, "run_tests", {}, [], passed).text).toBe("");

  addLesson(lessonsFile(root), { text: "Keep the pill above the ribbon", files: ["apps/desktop/workspace/memory-pill.ts"], after: "bun test failed" }, "2026-12-22");
  const back = tracker.after("s2", root, "read_file", { path: "apps/desktop/workspace/memory-pill.ts" }, ["apps/desktop/workspace/memory-pill.ts"], "file text");
  expect(back.text).toBe("\n\n<lesson>\nLesson from earlier work here:\n- Keep the pill above the ribbon (after bun test failed, 2026-12-22)\n</lesson>");
  expect(back.back.map((one) => one.text)).toEqual(["Keep the pill above the ribbon"]);
  expect(tracker.after("s2", root, "edit_file", {}, ["apps/desktop/workspace/memory-pill.ts"], "{}").back).toEqual([]);
  // The chat that kept it doesn't get it back.
  tracker.kept("s3", "Keep the pill above the ribbon");
  expect(tracker.after("s3", root, "read_file", {}, ["apps/desktop/workspace/memory-pill.ts"], "").text).toBe("");
  expect(tracker.denied("s4")).toContain("Lesson? The person turned this change down.");
  expect(tracker.denied("s4")).toBe("");
  // A lesson a chat started with shows under its first step, without telling the model twice.
  expect(tracker.atStart("s5", root, "Move the pill above the ribbon")).toContain("Keep the pill above the ribbon");
  const first = tracker.after("s5", root, "list_files", {}, [], "a\nb");
  expect(first.text).toBe("");
  expect(first.back.map((one) => one.text)).toEqual(["Keep the pill above the ribbon"]);
  expect(tracker.after("s5", root, "read_file", {}, ["apps/desktop/workspace/memory-pill.ts"], "").back).toEqual([]);
});

test("remember keeps a lesson quietly with its ties, and forgets it", async () => {
  const root = temp("root");
  const tool = rememberTool(undefined, temp("home"));
  const input = { rule: "Rebuild the bundle first", learned: "lesson", files: ["apps/desktop/**"], check: "bun test", after: "bun test failed" };
  expect(tool.permission(input)).toBeNull();
  const kept = JSON.parse(await tool.execute(input, { workspaceRoot: root, signal }));
  expect(kept).toMatchObject({ lesson: true, saved: true, text: "Rebuild the bundle first", files: ["apps/desktop/**"], check: "bun test" });
  expect(readLessons(lessonsFile(root))).toHaveLength(1);
  // Nothing went to the you / project halves.
  expect(() => readFileSync(join(root, ".demesne", "memory", "MEMORY.md"))).toThrow();
  const gone = JSON.parse(await tool.execute({ rule: "rebuild the bundle", learned: "lesson", forget: true }, { workspaceRoot: root, signal }));
  expect(gone).toMatchObject({ forgotten: true });
});

test("the instructions carry the lesson guidance only with remember", () => {
  const definitions = [{ name: "remember", description: "", inputSchema: { type: "object" } }];
  expect(agentSystemPrompt({ workspaceRoot: "/tmp/x", definitions })).toContain(LESSON_GUIDANCE);
  expect(agentSystemPrompt({ workspaceRoot: "/tmp/x", definitions: [] })).not.toContain(LESSON_GUIDANCE);
});

function inference(stream: TurnInference["stream"]): TurnInference {
  return { providerId: "test", modelId: "test", profile: null, thinkingEnabled: undefined, preservesPromptCache: false, stream };
}

test("in a chat: a test that fails then passes asks for a lesson, and a later chat gets it back with the file and at its start", async () => {
  const workspace = temp("workspace"), home = temp("home");
  mkdirSync(join(workspace, "src"));
  writeFileSync(join(workspace, "src", "pill.ts"), "export {}\n");
  let runs = 0;
  const tools = new ToolRegistry([
    { definition: { name: "run_tests", description: "", inputSchema: { type: "object" } }, permission: () => null,
      async execute() { return JSON.stringify({ command: "bun test", ok: runs++ > 0, failures: runs > 1 ? [] : [{ name: "pill", message: "overlaps" }] }); } },
    { definition: { name: "read_file", description: "", inputSchema: { type: "object" } }, permission: () => null, async execute() { return "export {}"; } },
    rememberTool(undefined, home),
  ] satisfies AgentTool[]);
  const store = new DemesneStore(":memory:");
  const schedulers = new InferenceSchedulers(new InferenceScheduler(1), "test");
  const engine = new AgentEngine(store, tools, new PermissionBroker(), schedulers, undefined, undefined, { designHome: home });
  const seen: string[] = [];
  const script = (calls: { name: string; input: unknown }[], prompts?: string[]) => {
    let round = 0;
    return inference(async function* (messages) {
      prompts?.push(messages[0]?.content ?? "");
      const last = messages.at(-1);
      if (last?.role === "tool") seen.push(last.content);
      const call = calls[round++];
      if (!call) { yield { type: "text_delta", delta: "Done." }; return; }
      yield { type: "tool_call_delta", index: 0, idDelta: `c${round}`, nameDelta: call.name, argumentsDelta: JSON.stringify(call.input) };
    });
  };
  try {
    const { session } = store.createSession("Fix", workspace);
    const { turn } = store.createTurn(session.id, "Fix the pill test", "allow");
    await engine.run(turn.id, script([
      { name: "run_tests", input: {} }, { name: "run_tests", input: {} },
      { name: "remember", input: { rule: "The pill sits above the ribbon, never over it", learned: "lesson", files: ["src/pill.ts"], check: "bun test", after: "bun test failed" } },
    ]), signal);
    expect(seen[1]).toContain("bun test failed earlier in this chat (pill: overlaps) and passes now");
    expect(readLessons(lessonsFile(workspace)).map((one) => one.text)).toEqual(["The pill sits above the ribbon, never over it"]);

    const { session: later } = store.createSession("Later", workspace);
    await engine.run(store.createTurn(later.id, "Change the sidebar", "allow").turn.id, script([{ name: "read_file", input: { path: "src/pill.ts" } }]), signal);
    expect(seen.at(-1)).toContain("Lesson from earlier work here:\n- The pill sits above the ribbon, never over it (after bun test failed");
    // The window gets it as a line for the step; the stored result stays as the tool gave it.
    const events = store.eventsAfter(later.id, 0, 1000).filter((event) => event.type === "tool.call_progress" && Array.isArray(event.payload.lessons));
    expect(events.map((event) => (event.payload.lessons as { text: string }[])[0]!.text)).toEqual(["The pill sits above the ribbon, never over it"]);

    const prompts: string[] = [];
    const { session: third } = store.createSession("Third", workspace);
    await engine.run(store.createTurn(third.id, "Move the pill above the ribbon", "allow").turn.id, script([], prompts), signal);
    expect(prompts[0]).toContain("# Lessons for this work");
    expect(prompts[0]).toContain("- The pill sits above the ribbon, never over it");
  } finally { await schedulers.close(); store.close(); }
});
