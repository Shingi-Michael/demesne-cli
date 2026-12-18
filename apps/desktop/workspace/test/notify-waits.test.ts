import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { notifyKinds } from "../settings-page.ts";

// live.ts runs only in the window, so its renderNotifications runs here as
// written, with the window, the snapshot and the desktop call faked.
const source = readFileSync(join(import.meta.dir, "..", "live.ts"), "utf8");
const start = source.indexOf("function renderNotifications() {");
const js = new Bun.Transpiler({ loader: "ts" }).transformSync(source.slice(start, source.indexOf("\n}\n", start) + 3));

function harness(startedAgo = 0, ask: unknown = null) {
  const calls: { body: string; sessionId?: string }[] = [];
  const state: any = { connection: "online", session: { id: "open", title: "Open" }, sessions: [], approvals: [], questions: [] };
  const focus = { looking: false };
  const make = new Function("state", "window", "document", "notifyOn", "api", "backOf", "reviewJobs", "inSession", "pullRequests", "notifyAsks",
    `let notified = null; const notifyFrom = Date.now() - 5000; ${js}; return renderNotifications;`);
  const render = make(state, { demesne: { mode: "desktop" } }, { hasFocus: () => focus.looking }, notifyKinds(null, null),
    (_method: string, alert: { body: string; sessionId?: string }) => { calls.push(alert); return Promise.resolve(); },
    () => "none", () => [], () => true, new Map(), new Map()) as () => void;
  const item: any = { id: "background", title: "Background", workspace: "/project", status: "running", waiting: Boolean(ask), ask, updatedAt: new Date(Date.now() - startedAgo).toISOString() };
  state.sessions = [item];
  render();
  return { state, focus, calls, render, item };
}
const permission = (id: string) => ({ kind: "permission", id, verb: "run", target: "bun test", rule: null, allowedBefore: 0 });

test("a second request in the same turn alerts again, even when the first came while you were looking", () => {
  const h = harness();
  h.focus.looking = true;
  h.item.waiting = true; h.item.ask = permission("p1"); h.render();
  h.focus.looking = false;
  h.item.waiting = false; h.item.ask = null; h.render();
  h.item.waiting = true; h.item.ask = permission("p2"); h.render(); h.render();
  expect(h.calls.map((call) => call.sessionId)).toEqual(["background"]);
  // The open chat's own approvals and questions are known by their ids too.
  h.state.session = { id: "background", title: "Background" };
  h.state.approvals = [{ id: "p2", name: "run_command", input: { argv: ["bun", "test"] } }]; h.render();
  h.state.approvals = []; h.state.questions = [{ id: "q1", questions: [{ question: "Which one?" }], answers: [] }]; h.render();
  expect(h.calls.map((call) => call.body)).toEqual(["Is waiting for you", "Which one?"]);
});

test("a turn begun before the app opened still alerts a request made after", () => {
  const h = harness(60_000);
  h.item.waiting = true; h.item.ask = permission("p1"); h.render();
  expect(h.calls.map((call) => call.sessionId)).toEqual(["background"]);
  // What was already waiting at the first look is not news.
  const old = harness(60_000, permission("p0"));
  old.render();
  expect(old.calls).toEqual([]);
});
