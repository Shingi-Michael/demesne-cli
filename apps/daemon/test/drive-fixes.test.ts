import { afterEach, expect, test } from "bun:test";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseDriveReport, type DriveFix } from "@demesne/protocol";
import { createDaemonApp } from "../src/app.ts";
import { prBody } from "../src/drive-fixes.ts";
import type { TurnProcessor } from "../src/processor.ts";

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });
// The daemon commits and cherry-picks with the user's git identity; CI has none.
Object.assign(process.env, { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "a@b", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "a@b" });
const git = (cwd: string, ...args: string[]) => Bun.spawnSync(["git", ...args], { cwd, env: process.env });
const out = (cwd: string, ...args: string[]) => git(cwd, ...args).stdout.toString().trim();

test("a breakage is fixed in its own worktree, then applied to the user's branch or discarded", async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "drive-fixes-"))); roots.push(root);
  const workspace = join(root, "repo");
  mkdirSync(join(workspace, "src"), { recursive: true });
  mkdirSync(join(workspace, "node_modules", "dep"), { recursive: true });
  writeFileSync(join(workspace, "node_modules", "dep", "index.js"), "module.exports = 1;\n");
  writeFileSync(join(workspace, ".gitignore"), "node_modules\n");
  writeFileSync(join(workspace, "src", "count.ts"), "export const count = 1;\n");
  git(workspace, "init", "-q", "-b", "main"); git(workspace, "add", "-A"); git(workspace, "commit", "-qm", "init");
  // The user keeps working: an uncommitted change elsewhere survives the fix.
  writeFileSync(join(workspace, "notes.md"), "draft\n");

  let fixedIn = "", prompt = "";
  const processor: TurnProcessor = { providerId: "test", modelId: "coder", async listModels() { return []; },
    async *stream(messages) {
      const last = messages.at(-1)!;
      if (last.role === "user") {
        prompt = String(last.content);
        yield { type: "tool_call_delta" as const, index: 0, idDelta: "w", nameDelta: "write_file", argumentsDelta: JSON.stringify({ path: "src/count.ts", content: "export const count = 2;\n" }) };
        yield { type: "finish" as const, reason: "tool_calls" }; return;
      }
      fixedIn = String(messages.find((message) => message.role === "system")?.content ?? "");
      yield { type: "text_delta" as const, delta: "count was off by one; it's 2 now." };
      yield { type: "finish" as const, reason: "stop" };
    } };
  const app = createDaemonApp({ databasePath: join(root, "data", "state.sqlite"), processor });
  const server = Bun.serve({ port: 0, fetch: app.fetch });
  const call = async (path: string, init?: RequestInit) => {
    const response = await fetch(new URL(path, server.url), { headers: { "Content-Type": "application/json" }, ...init });
    return { status: response.status, body: await response.json() as any };
  };
  const signals = [{ id: "check:abc", source: "checks", title: "Check failing: bun test", detail: "expected 2, got 1", urgent: true }];
  const until = async (id: string, done: (fix: DriveFix) => boolean) => {
    for (let i = 0; i < 400; i++) {
      const fix = (await call(`/v1/drive/fixes?workspace=${encodeURIComponent(workspace)}`)).body.fixes.find((item: DriveFix) => item.id === id);
      if (done(fix)) return fix as DriveFix;
      await Bun.sleep(25);
    }
    throw new Error("the fix did not settle");
  };
  try {
    // Unknown workspaces are refused.
    expect((await call("/v1/drive/fixes", { method: "POST", body: JSON.stringify({ workspace, signals }) })).status).toBe(404);
    await call("/v1/sessions", { method: "POST", body: JSON.stringify({ title: "S", workspacePath: workspace, trustWorkspace: true }) });
    expect((await call("/v1/drive/alerts", { method: "POST", body: JSON.stringify({ workspace }) })).body.signals).toEqual([]);

    const started = await call("/v1/drive/fixes", { method: "POST", body: JSON.stringify({ workspace, signals }) });
    expect(started.body.error?.message ?? "").toBe("");
    expect(started.status).toBe(201);
    const first = started.body.fix as DriveFix;
    expect(first.branch).toMatch(/^drive\/fix-check-failing-bun-test-/);
    expect((await call("/v1/drive/fixes", { method: "POST", body: JSON.stringify({ workspace, signals }) })).body.error?.message ?? "").toMatch(/already running/);
    const ready = await until(first.id, (fix) => fix.status !== "running" && fix.status !== "starting");
    expect(ready).toMatchObject({ status: "ready", summary: "count was off by one; it's 2 now.", diff: { files: 1, additions: 1, deletions: 1, paths: ["src/count.ts"] } });
    expect(prompt).toContain("Check failing: bun test: expected 2, got 1");
    expect(fixedIn).toContain(ready.path);
    // The user's checkout is untouched; the worktree shares node_modules without committing it.
    expect(readFileSync(join(workspace, "src", "count.ts"), "utf8")).toBe("export const count = 1;\n");
    expect(lstatSync(join(ready.path, "node_modules")).isSymbolicLink()).toBe(true);
    expect(out(workspace, "show", "--stat", "--format=%s", ready.branch)).not.toContain("node_modules");

    const applied = await call(`/v1/drive/fixes/${first.id}/apply`, { method: "POST" });
    expect(applied.body.fix.status).toBe("applied");
    expect(readFileSync(join(workspace, "src", "count.ts"), "utf8")).toBe("export const count = 2;\n");
    expect(out(workspace, "log", "-1", "--format=%s")).toBe("Fix: Check failing: bun test");
    expect(readFileSync(join(workspace, "notes.md"), "utf8")).toBe("draft\n");
    expect(existsSync(ready.path)).toBe(false);
    expect(out(workspace, "branch", "--list", "drive/*")).toBe("");
    expect(existsSync(join(workspace, "node_modules", "dep", "index.js"))).toBe(true);
    // Its chat leaves the sidebar's list once applied, kept in Archived.
    const listed = async (archived: boolean) => ((await call(`/v1/sessions${archived ? "?archived=1" : ""}`)).body.sessions as { id: string }[]).map((session) => session.id);
    expect(await listed(false)).not.toContain(ready.sessionId!);
    expect(await listed(true)).toContain(ready.sessionId!);

    // A second fix, discarded: nothing reaches the checkout.
    git(workspace, "reset", "-q", "--hard", "HEAD~1");
    const second = (await call("/v1/drive/fixes", { method: "POST", body: JSON.stringify({ workspace, signals }) })).body.fix as DriveFix;
    await until(second.id, (fix) => fix.status === "ready");
    expect((await call(`/v1/drive/fixes/${second.id}/discard`, { method: "POST" })).body.fix.status).toBe("discarded");
    expect(await listed(false)).not.toContain(second.sessionId!);
    expect(readFileSync(join(workspace, "src", "count.ts"), "utf8")).toBe("export const count = 1;\n");
    expect(out(workspace, "branch", "--list", "drive/*")).toBe("");
    expect(out(workspace, "worktree", "list").split("\n")).toHaveLength(1);
    expect((await call(`/v1/drive/fixes/${second.id}/apply`, { method: "POST" })).status).toBe(409);
  } finally { server.stop(true); await app.close(); }
});

test("a Next proposal runs in its own worktree and branch, with no breakage needed", async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "drive-proposal-"))); roots.push(root);
  const workspace = join(root, "repo");
  mkdirSync(join(workspace, "src"), { recursive: true });
  writeFileSync(join(workspace, "src", "todo.ts"), "// TODO: export a version\n");
  git(workspace, "init", "-q", "-b", "main"); git(workspace, "add", "-A"); git(workspace, "commit", "-qm", "init");

  let prompt = "";
  const processor: TurnProcessor = { providerId: "test", modelId: "coder", async listModels() { return []; },
    async *stream(messages) {
      const last = messages.at(-1)!;
      if (last.role === "user") {
        prompt = String(last.content);
        yield { type: "tool_call_delta" as const, index: 0, idDelta: "w", nameDelta: "write_file", argumentsDelta: JSON.stringify({ path: "src/todo.ts", content: "export const version = \"1\";\n" }) };
        yield { type: "finish" as const, reason: "tool_calls" }; return;
      }
      yield { type: "text_delta" as const, delta: "Exported the version the TODO asked for." };
      yield { type: "finish" as const, reason: "stop" };
    } };
  const app = createDaemonApp({ databasePath: join(root, "data", "state.sqlite"), processor });
  const server = Bun.serve({ port: 0, fetch: app.fetch });
  const call = async (path: string, init?: RequestInit) => {
    const response = await fetch(new URL(path, server.url), { headers: { "Content-Type": "application/json" }, ...init });
    return { status: response.status, body: await response.json() as any };
  };
  const proposal = { id: "p1", kind: "tidy", title: "Resolve the version TODO", why: "src/todo.ts asks for an exported version.", minutes: 15, confidence: "medium" };
  try {
    await call("/v1/sessions", { method: "POST", body: JSON.stringify({ title: "S", workspacePath: workspace, trustWorkspace: true }) });
    // A breakage fix still needs a signal; a proposal doesn't.
    expect((await call("/v1/drive/fixes", { method: "POST", body: JSON.stringify({ workspace, signals: [] }) })).status).toBe(400);
    const started = await call("/v1/drive/fixes", { method: "POST", body: JSON.stringify({ workspace, signals: [], proposal }) });
    expect(started.status).toBe(201);
    const fix = started.body.fix as DriveFix;
    expect(fix.branch).toMatch(/^drive\/tidy-resolve-the-version-todo-/);
    expect(fix.proposal).toEqual(proposal as DriveFix["proposal"]);
    let ready: DriveFix | undefined;
    for (let i = 0; i < 400 && !ready; i++) {
      const item = (await call(`/v1/drive/fixes?workspace=${encodeURIComponent(workspace)}`)).body.fixes.find((entry: DriveFix) => entry.id === fix.id) as DriveFix;
      if (item.status !== "starting" && item.status !== "running") ready = item; else await Bun.sleep(25);
    }
    expect(ready).toMatchObject({ status: "ready", title: proposal.title, diff: { files: 1, paths: ["src/todo.ts"] } });
    expect(prompt).toContain("Task: Resolve the version TODO");
    expect(prompt).toContain("Why: src/todo.ts asks for an exported version.");
    // Nothing reaches the checkout until Apply, and the commit carries the task's title.
    expect(readFileSync(join(workspace, "src", "todo.ts"), "utf8")).toBe("// TODO: export a version\n");
    expect(out(workspace, "log", "-1", "--format=%s", ready!.branch)).toBe("Resolve the version TODO");
    expect((await call(`/v1/drive/fixes/${fix.id}/apply`, { method: "POST" })).body.fix.status).toBe("applied");
    expect(readFileSync(join(workspace, "src", "todo.ts"), "utf8")).toBe("export const version = \"1\";\n");
    expect(out(workspace, "branch", "--list", "drive/*")).toBe("");
    // The outcome is recorded, which calibrates later Next rankings.
    const [record] = readFileSync(join(root, "data", "drive-calibration.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
    expect(record).toMatchObject({ workspace, proposalId: "p1", kind: "tidy", confidence: "medium", minutes: 15, outcome: "landed", provider: "test", model: "coder" });
    // The model scoreboard counts the run for the model that did it.
    // In the project's own view the run counts; its turn ran in the worktree's session.
    const board = (await call(`/v1/models/scoreboard?workspace=${encodeURIComponent(workspace)}`)).body;
    expect(board.models).toEqual([expect.objectContaining({ provider: "test", model: "coder", turns: 0, driveRuns: 1, driveLanded: 1 })]);
    const all = (await call("/v1/models/scoreboard?days=7")).body;
    expect(all.models).toEqual([expect.objectContaining({ provider: "test", model: "coder", turns: 1, finished: 1, driveRuns: 1, driveLanded: 1 })]);
    expect((await call("/v1/models/scoreboard?days=0")).status).toBe(400);
    expect(record.actualMinutes).toBeGreaterThanOrEqual(0);
  } finally { server.stop(true); await app.close(); }
});

test("a proposal that changes nothing cleans up after itself, keeping what it found", async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "drive-unchanged-"))); roots.push(root);
  const workspace = join(root, "repo");
  mkdirSync(join(workspace, "src"), { recursive: true });
  writeFileSync(join(workspace, "src", "slow.ts"), "export const wait = 1;\n");
  git(workspace, "init", "-q", "-b", "main"); git(workspace, "add", "-A"); git(workspace, "commit", "-qm", "init");
  // An investigation: it reads and answers, and edits nothing.
  const processor: TurnProcessor = { providerId: "test", modelId: "coder", async listModels() { return []; },
    async *stream() { yield { type: "text_delta" as const, delta: "The check is slow because it type-checks twice." }; yield { type: "finish" as const, reason: "stop" }; } };
  const app = createDaemonApp({ databasePath: join(root, "data", "state.sqlite"), processor });
  const server = Bun.serve({ port: 0, fetch: app.fetch });
  const call = async (path: string, init?: RequestInit) => {
    const response = await fetch(new URL(path, server.url), { headers: { "Content-Type": "application/json" }, ...init });
    return { status: response.status, body: await response.json() as any };
  };
  const proposal = { id: "p2", kind: "investigate", title: "Find why the check is slow", why: "It takes over a minute.", minutes: 20, confidence: "low" };
  try {
    await call("/v1/sessions", { method: "POST", body: JSON.stringify({ title: "S", workspacePath: workspace, trustWorkspace: true }) });
    const fix = (await call("/v1/drive/fixes", { method: "POST", body: JSON.stringify({ workspace, signals: [], proposal }) })).body.fix as DriveFix;
    let settled: DriveFix | undefined;
    for (let i = 0; i < 400; i++) {
      const item = (await call(`/v1/drive/fixes?workspace=${encodeURIComponent(workspace)}`)).body.fixes.find((entry: DriveFix) => entry.id === fix.id) as DriveFix;
      // Settled once its cleanup has finished, not just the turn: the
      // worktree goes first, then the branch, then the chat is archived.
      if (item.status === "failed" && !existsSync(item.path) && !out(workspace, "branch", "--list", "drive/*")
        && ((await call("/v1/sessions?archived=1")).body.sessions as { id: string }[]).some((session) => session.id === item.sessionId)) { settled = item; break; }
      await Bun.sleep(25);
    }
    // What it found stays on Drive's list, with nothing to apply.
    expect(settled).toMatchObject({ status: "failed", unchanged: true, summary: "The check is slow because it type-checks twice." });
    // Its worktree and branch are gone, and its chat is archived, so no
    // project is left behind in the sidebar.
    expect(out(workspace, "worktree", "list").split("\n")).toHaveLength(1);
    expect(out(workspace, "branch", "--list", "drive/*")).toBe("");
    const listed = async (archived: boolean) => ((await call(`/v1/sessions${archived ? "?archived=1" : ""}`)).body.sessions as { id: string }[]).map((session) => session.id);
    expect(await listed(false)).not.toContain(settled!.sessionId!);
    expect(await listed(true)).toContain(settled!.sessionId!);
    // Discarding it later only takes it off the list.
    expect((await call(`/v1/drive/fixes/${fix.id}/discard`, { method: "POST" })).body.fix.status).toBe("discarded");
  } finally { server.stop(true); await app.close(); }
});

test("a /drive mission gets its own worktree session, survives a daemon restart, and commits when it settles", async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "drive-mission-"))); roots.push(root);
  const workspace = join(root, "repo");
  mkdirSync(join(workspace, "node_modules", "dep"), { recursive: true });
  writeFileSync(join(workspace, ".gitignore"), "node_modules/\n");
  writeFileSync(join(workspace, "parser.ts"), "export const strict = false;\n");
  git(workspace, "init", "-q", "-b", "main"); git(workspace, "add", "-A"); git(workspace, "commit", "-qm", "init");

  const processor: TurnProcessor = { providerId: "test", modelId: "coder", async listModels() { return []; },
    async *stream(messages) {
      if (String(messages.find((message) => message.role === "user")?.content ?? "").startsWith("Drive report: ")) {
        yield { type: "text_delta" as const, delta: "Drive made the parser strict on its branch." };
        yield { type: "finish" as const, reason: "stop" }; return;
      }
      if (messages.at(-1)!.role === "user") {
        yield { type: "tool_call_delta" as const, index: 0, idDelta: "w", nameDelta: "write_file", argumentsDelta: JSON.stringify({ path: "parser.ts", content: "export const strict = true;\n" }) };
        yield { type: "finish" as const, reason: "tool_calls" }; return;
      }
      yield { type: "text_delta" as const, delta: "Parser is strict now." };
      yield { type: "finish" as const, reason: "stop" };
    } };
  const databasePath = join(root, "data", "state.sqlite");
  let app = createDaemonApp({ databasePath, processor });
  let server = Bun.serve({ port: 0, fetch: app.fetch });
  const call = async (path: string, init?: RequestInit) => {
    const response = await fetch(new URL(path, server.url), { headers: { "Content-Type": "application/json" }, ...init });
    return { status: response.status, body: await response.json() as any };
  };
  const list = async () => (await call(`/v1/drive/fixes?workspace=${encodeURIComponent(workspace)}`)).body.fixes as DriveFix[];
  try {
    const home = (await call("/v1/sessions", { method: "POST", body: JSON.stringify({ title: "S", workspacePath: workspace, trustWorkspace: true }) })).body.session.id as string;
    const opened = await call("/v1/drive/fixes", { method: "POST", body: JSON.stringify({ workspace, signals: [], mission: "Make the parser strict\nand keep its tests green", from: home }) });
    expect(opened.status).toBe(201);
    const mission = opened.body.fix as DriveFix;
    expect(mission).toMatchObject({ status: "running", title: "Make the parser strict", turnId: null, mission: "Make the parser strict\nand keep its tests green", from: home });
    expect(mission.branch).toMatch(/^drive\/mission-make-the-parser-strict-/);
    expect(mission.sessionId).toBeTruthy();
    // While its worktree is open, nothing else starts one.
    expect((await call("/v1/drive/fixes", { method: "POST", body: JSON.stringify({ workspace, signals: [], mission: "Another" }) })).body.error?.message ?? "").toMatch(/still open/);

    // A restart keeps the mission's worktree open (its planner resumes in the client).
    server.stop(true); await app.close();
    app = createDaemonApp({ databasePath, processor });
    server = Bun.serve({ port: 0, fetch: app.fetch });
    expect((await list()).find((fix) => fix.id === mission.id)?.status).toBe("running");
    expect((await list()).find((fix) => fix.id === mission.id)?.from).toBe(home);

    // Drive's planner submits a turn to the mission session; it edits the worktree only.
    const submitted = await call(`/v1/sessions/${mission.sessionId}/turns`, { method: "POST", body: JSON.stringify({ content: "Make parser.ts strict", permissionMode: "allow" }) });
    expect(submitted.status).toBe(202);
    for (let i = 0; i < 400; i++) {
      const state = await call(`/v1/sessions/${mission.sessionId}`);
      if (state.body.session?.turns?.at(-1)?.status === "completed") break;
      await Bun.sleep(25);
    }
    expect(readFileSync(join(mission.path, "parser.ts"), "utf8")).toBe("export const strict = true;\n");
    expect(readFileSync(join(workspace, "parser.ts"), "utf8")).toBe("export const strict = false;\n");

    const finished = await call(`/v1/drive/fixes/${mission.id}/finish`, { method: "POST", body: JSON.stringify({ summary: "Parser is strict now.", receipt: "### Drive mission receipt\n\n> Make the parser strict", headline: "1 of 1 task verified · 1 check passing" }) });
    expect(finished.body.fix).toMatchObject({ status: "ready", summary: "Parser is strict now.", headline: "1 of 1 task verified · 1 check passing", receipt: "### Drive mission receipt\n\n> Make the parser strict", diff: { files: 1, paths: ["parser.ts"] } });
    // The chat it started from gets the report as a turn, and its model answers it.
    let report: any = null;
    for (let i = 0; i < 400 && report?.status !== "completed"; i++) {
      report = (await call(`/v1/sessions/${home}`)).body.session?.turns?.at(-1);
      if (report?.status !== "completed") await Bun.sleep(25);
    }
    expect(parseDriveReport(report.content)).toMatchObject({ title: "Make the parser strict", fix: mission.id, chat: mission.sessionId, branch: mission.branch, status: "ready", summary: "Parser is strict now.", diff: { files: 1, paths: ["parser.ts"] } });
    expect(report).toMatchObject({ permissionMode: "deny", responseText: "Drive made the parser strict on its branch." });
    // The linked node_modules survived the restart as an exclusion, so it isn't committed.
    expect(out(workspace, "show", "--stat", "--format=%s", mission.branch)).not.toContain("node_modules");
    expect(out(workspace, "log", "-1", "--format=%s", mission.branch)).toBe("Make the parser strict");

    expect((await call(`/v1/drive/fixes/${mission.id}/apply`, { method: "POST" })).body.fix.status).toBe("applied");
    expect(readFileSync(join(workspace, "parser.ts"), "utf8")).toBe("export const strict = true;\n");
    expect(existsSync(mission.path)).toBe(false);
    expect((await call(`/v1/drive/fixes/${mission.id}/finish`, { method: "POST", body: "{}" })).status).toBe(409);
  } finally { server.stop(true); await app.close(); }
});

test("away mode runs proposals one after another, each in its own worktree, and leaves an inbox", async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "drive-away-"))); roots.push(root);
  const workspace = join(root, "repo");
  mkdirSync(workspace, { recursive: true });
  writeFileSync(join(workspace, "a.txt"), "a\n");
  git(workspace, "init", "-q", "-b", "main"); git(workspace, "add", "-A"); git(workspace, "commit", "-qm", "init");
  let running = 0, overlapped = false;
  // "Tidy A" edits a file, "Look into B" changes nothing, "Tidy C" edits another.
  const processor: TurnProcessor = { providerId: "test", modelId: "coder", async listModels() { return []; },
    async *stream(messages) {
      const last = messages.at(-1)!, task = String(messages.find((message) => message.role === "user")?.content ?? "");
      if (last.role === "user") {
        if (++running > 1) overlapped = true;
        await Bun.sleep(20);
        const file = task.includes("Tidy A") ? "a.txt" : task.includes("Tidy C") ? "c.txt" : null;
        if (file) { yield { type: "tool_call_delta" as const, index: 0, idDelta: "w", nameDelta: "write_file", argumentsDelta: JSON.stringify({ path: file, content: "tidied\n" }) }; yield { type: "finish" as const, reason: "tool_calls" }; running--; return; }
      }
      running = Math.max(0, running - (last.role === "user" ? 1 : 0));
      yield { type: "text_delta" as const, delta: task.includes("Look into B") ? "B is fine; nothing to change." : "Tidied it." };
      yield { type: "finish" as const, reason: "stop" };
    } };
  const app = createDaemonApp({ databasePath: join(root, "data", "state.sqlite"), processor });
  const server = Bun.serve({ port: 0, fetch: app.fetch });
  const call = async (path: string, init?: RequestInit) => {
    const response = await fetch(new URL(path, server.url), { headers: { "Content-Type": "application/json" }, ...init });
    return { status: response.status, body: await response.json() as any };
  };
  const item = (id: string, kind: string, title: string) => ({ proposal: { id, kind, title, why: `${title} is worth doing.`, minutes: 5, confidence: "high" }, signals: [] });
  try {
    await call("/v1/sessions", { method: "POST", body: JSON.stringify({ title: "S", workspacePath: workspace, trustWorkspace: true }) });
    expect((await call(`/v1/drive/away?workspace=${encodeURIComponent(workspace)}`)).body.away).toBeNull();
    const started = await call("/v1/drive/away", { method: "POST", body: JSON.stringify({ workspace, items: [item("a", "tidy", "Tidy A"), item("b", "investigate", "Look into B"), item("c", "tidy", "Tidy C")] }) });
    expect(started.status).toBe(201);
    expect(started.body.away).toMatchObject({ status: "running", items: [{ state: "running" }, { state: "queued" }, { state: "queued" }] });
    // One list at a time.
    expect((await call("/v1/drive/away", { method: "POST", body: JSON.stringify({ workspace, items: [item("d", "tidy", "Tidy D")] }) })).status).toBe(409);
    let away: any;
    for (let i = 0; i < 400 && away?.status !== "finished"; i++) { await Bun.sleep(25); away = (await call(`/v1/drive/away?workspace=${encodeURIComponent(workspace)}`)).body.away; }
    expect(away.status).toBe("finished");
    expect(away.items.map((entry: any) => entry.state)).toEqual(["ready", "unchanged", "ready"]);
    expect(overlapped).toBe(false);
    // The inbox: each finished one is its own branch, waiting for review; your checkout is untouched.
    const fixes = (await call(`/v1/drive/fixes?workspace=${encodeURIComponent(workspace)}`)).body.fixes as DriveFix[];
    const ready = fixes.filter((fix) => fix.status === "ready");
    expect(ready.map((fix) => fix.title)).toEqual(["Tidy A", "Tidy C"]);
    expect(new Set(ready.map((fix) => fix.branch)).size).toBe(2);
    expect(readFileSync(join(workspace, "a.txt"), "utf8")).toBe("a\n");
    expect((await call(`/v1/drive/fixes/${ready[1]!.id}/apply`, { method: "POST" })).body.fix.status).toBe("applied");
    expect(readFileSync(join(workspace, "c.txt"), "utf8")).toBe("tidied\n");

    // Stopping starts nothing more.
    const second = (await call("/v1/drive/away", { method: "POST", body: JSON.stringify({ workspace, items: [item("e", "tidy", "Tidy A again"), item("f", "tidy", "Tidy C again")] }) })).body.away;
    const stopped = (await call("/v1/drive/away/stop", { method: "POST", body: JSON.stringify({ workspace }) })).body.away;
    expect(stopped).toMatchObject({ id: second.id, status: "stopped", reason: "You stopped it." });
    expect(stopped.items[1].state).toBe("skipped");
  } finally { server.stop(true); }
});

test("an away run stops starting work at its deadline", async () => {
  const { DriveFixes } = await import("../src/drive-fixes.ts");
  const root = realpathSync(mkdtempSync(join(tmpdir(), "drive-away-"))); roots.push(root);
  let now = 1000;
  // The first one fails (no git) after its minute is up, so the second never starts.
  const fixes = new DriveFixes(join(root, "fixes.json"), join(root, "trees"), {} as never, async () => { now += 61_000; return { ok: false, out: "", err: "no git" }; }, () => now);
  const proposal = { id: "a", kind: "tidy" as const, title: "Tidy", why: "Why" };
  const away = fixes.startAway({ workspace: "/w", items: [{ proposal, signals: [] }, { proposal: { ...proposal, id: "b" }, signals: [] }], minutes: 1 });
  await fixes.awaySettled(away.id);
  expect(fixes.away("/w")).toMatchObject({ status: "finished", reason: "Time ran out before the rest could start.",
    items: [{ state: "failed", note: "Fixing in a worktree needs a git repository." }, { state: "skipped" }] });
  // A restart ends a run that was still going.
  const later = fixes.startAway({ workspace: "/x", items: [{ proposal, signals: [] }] });
  expect(new DriveFixes(join(root, "fixes.json"), join(root, "trees"), {} as never).away("/x")).toMatchObject({ id: later.id, status: "stopped" });
});

test("a PR for a proposal that cites issues labelled drive closes them", () => {
  const fix = { id: "f", workspace: "/w", title: "Add retries", branch: "drive/b", path: "/p", base: "abc", status: "ready", summary: "Added retries.",
    proposal: { id: "p", kind: "fix", title: "Add retries", why: "Issue #12 asks for it.", minutes: 10, confidence: "high" },
    signals: [{ id: "issue:12", source: "github", title: "Issue #12 labelled drive: Add retries", detail: "Retry the upload." }, { id: "issue:12", source: "github", title: "dup", detail: "" }, { id: "git:uncommitted", source: "git", title: "1 uncommitted change", detail: "M a.ts" }],
  } as unknown as DriveFix;
  const body = prBody(fix);
  expect(body).toContain("Drive proposed this and you ran it: Issue #12 asks for it.");
  expect(body.endsWith("\n\nCloses #12")).toBe(true);
  expect(body.match(/Closes/g)).toHaveLength(1);
  expect(prBody({ ...fix, signals: [fix.signals[2]!] })).not.toContain("Closes");
  // Even a receipt that fills the body keeps the line.
  expect(prBody({ ...fix, receipt: "x".repeat(70_000) }).endsWith("Closes #12")).toBe(true);
});
