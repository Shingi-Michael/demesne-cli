import { expect, test } from "bun:test";
import type { SessionPullRequest } from "@demesne/protocol";
import { dayBounds, dayKey, dayRecord, waitsFor, type DayInput } from "../src/day-record.ts";

const day = "2026-12-23", { from, to } = dayBounds(day)!;
const at = (hour: number, minute = 0) => new Date(new Date(from).setHours(hour, minute)).toISOString();
const pr = (over: Partial<SessionPullRequest>): SessionPullRequest => ({ url: "https://github.com/a/b/pull/1", number: 1, title: "", state: "open", draft: false, createdAt: at(8), mergedAt: null, closedAt: null, notes: [], checks: [], activityAt: at(8), ...over });
const base = (over: Partial<DayInput> = {}): DayInput => ({ day, today: true, before: null, from, to, chats: [], turns: [], pullRequests: new Map(), asks: new Map(), routines: [], lessons: [], memory: [], ...over });
const chat = (id: string, title: string, project: string | null = "slow-pour") => ({ id, title, project, root: project ? `/w/${project}` : null, archived: false });
const turn = (sessionId: string, hour: number, said: string, over: Partial<DayInput["turns"][number]> = {}) => ({ sessionId, status: "completed", createdAt: at(hour), completedAt: at(hour, 20), fromRoutine: null, said, files: [], ...over });

test("a day runs from its midnight to the next, on this computer's clock", () => {
  expect(dayBounds(day)!.to - dayBounds(day)!.from).toBeGreaterThan(22 * 3_600_000);
  expect(dayKey(new Date(from))).toBe(day);
  expect(dayBounds("2026-02-31")).toBeNull();
  expect(dayBounds("yesterday")).toBeNull();
});

test("merged, waiting, worked on: each chat lands once, where it belongs", () => {
  const record = dayRecord(base({
    chats: [chat("a", "New checkout"), chat("b", "Menu photos load slowly"), chat("c", "Café map pins"), chat("d", "Roast log export", "roaster")],
    turns: [turn("a", 9, "The checkout is two screens now. All 41 tests pass."), turn("b", 10, "The cache headers were the cause."), turn("b", 11, "The fix is in review.", { files: ["a.ts", "b.ts"] }), turn("c", 12, "The map picks the nearest six pins.")],
    pullRequests: new Map([["a", pr({ number: 51, state: "merged", mergedAt: at(16, 53) })], ["b", pr({ number: 52, checks: [{ name: "image size", state: "failed", at: at(11) }] })]]),
    asks: new Map([["d", "Wants to run git push"]]),
  }));
  expect(record.done.map((row) => [row.title, row.said])).toEqual([["New checkout", "Merged pull request 51 · The checkout is two screens now."]]);
  expect(record.waits.map((row) => row.said)).toEqual(["Pull request 52 · one check fails: image size", "Wants to run git push"]);
  expect(record.worked.map((row) => [row.title, row.said, row.state])).toEqual([["Café map pins", "The map picks the nearest six pins.", "run"]]);
  expect(record.numbers).toEqual({ merged: 1, waiting: 2, chats: 3, workMinutes: 80 });
  expect(record.done[0]!.root).toBe("/w/slow-pour");
});

test("a chat with several turns says how many, what it said last and the files it changed", () => {
  const record = dayRecord(base({ chats: [chat("b", "Menu photos")], turns: [turn("b", 10, "Looking."), turn("b", 11, "Found it: the cache headers.", { files: ["a.ts"] }), turn("b", 12, "", { files: ["a.ts", "b.ts"] })] }));
  expect(record.worked[0]!.said).toBe("3 turns · Found it: the cache headers. · 2 files");
});

test("a chat still working shows as live, first; one that failed says it stopped", () => {
  const record = dayRecord(base({ chats: [chat("a", "Done one"), chat("b", "Live one"), chat("c", "Broken one")], turns: [turn("a", 9, "Finished the work here."), turn("b", 8, "", { status: "running", completedAt: null }), turn("c", 10, "", { status: "failed" })] }));
  expect(record.worked.map((row) => [row.title, row.state, row.live ?? false])).toEqual([["Live one", "run", true], ["Broken one", "bad", false], ["Done one", "run", false]]);
  expect(record.worked[1]!.said).toBe("Stopped before it finished");
});

test("on a day gone by, only the open pull requests its chats worked on wait, and asks are not shown", () => {
  const record = dayRecord(base({ today: false, chats: [chat("a", "Old PR"), chat("b", "Worked PR")], turns: [turn("b", 9, "Opened it.")],
    pullRequests: new Map([["a", pr({ number: 3 })], ["b", pr({ number: 4 })]]), asks: new Map([["b", "Wants to run git push"]]) }));
  expect(record.waits.map((row) => row.said)).toEqual(["Pull request 4 · ready to merge"]);
});

test("routine runs show once, under what ran on its own, and their chats stay out of the rest", () => {
  const record = dayRecord(base({
    chats: [chat("r", "List the pull requests waiting on me")],
    turns: [turn("r", 9, "Two wait on you.", { fromRoutine: "x" })],
    routines: [
      { title: "List the pull requests waiting on me", project: "slow-pour", runs: [{ at: at(9, 1), sessionId: "r", state: "done", said: "Two wait on you" }, { at: new Date(from - 3_600_000).toISOString(), sessionId: "old", state: "done", said: "Yesterday" }] },
      { title: "Read the failing checks", project: null, runs: [{ at: at(7, 30), sessionId: "s", state: "failed", said: "the model was out of usage until 10:00 am" }] },
    ],
  }));
  expect(record.ran.map((row) => [row.title, row.said, row.state])).toEqual([["List the pull requests waiting on me", "Two wait on you", "ok"], ["Read the failing checks", "Stopped: the model was out of usage until 10:00 am", "bad"]]);
  expect(record.worked).toEqual([]);
  expect(record.numbers.chats).toBe(0);
});

test("an open pull request says what it waits for", () => {
  expect(waitsFor(pr({ checks: [{ name: "lint", state: "running", at: null }] }))).toBe("checks running");
  expect(waitsFor(pr({ notes: [{ author: "m", state: "changes requested", body: "", at: at(9) }] }))).toBe("changes asked for");
  expect(waitsFor(pr({ draft: true }))).toBe("still a draft");
  expect(waitsFor(pr({ checks: [{ name: "test", state: "passed", at: at(9) }] }))).toBe("tests pass, ready to merge");
});
