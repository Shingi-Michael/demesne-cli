import { expect, test } from "bun:test";
import type { DayRecord } from "../../../../packages/protocol/src/day-record.ts";
import { summaryHtml, todayNote, todayPage, waitingCount, workWords } from "../today-page.ts";

const record = (over: Partial<DayRecord> = {}): DayRecord => ({
  day: "2026-12-23", today: true, before: "2026-12-22",
  numbers: { merged: 1, waiting: 1, chats: 2, workMinutes: 250 },
  waits: [{ sessionId: "b", title: "Menu photos", project: "slow-pour", root: "/w/slow-pour", said: "Pull request 52 · one check fails: image size", at: "2026-12-23T10:00:00Z", state: "need" }],
  done: [{ sessionId: "a", title: "New checkout", project: "slow-pour", said: "Merged pull request 51", at: "2026-12-23T16:53:00Z", state: "ok" }],
  worked: [{ sessionId: "c", title: "Café <map> pins", project: null, said: "No changes", at: null, state: "run", live: true }],
  ran: [{ sessionId: "", title: "Read the failing checks", project: "roaster", said: "Its chat was deleted", at: "2026-12-23T07:30:00Z", state: "bad" }],
  learned: [{ text: "Run the image tests warm", from: "slow-pour" }],
  ...over,
});

test("the summary says only what happened", () => {
  expect(workWords(35)).toBe("35m");
  expect(workWords(250)).toBe("4h 10m");
  expect(workWords(120)).toBe("2h");
  const line = summaryHtml(record());
  expect(line).toContain("<b>1</b> merged");
  expect(line).toContain('<b class="need">1</b> wait on you');
  expect(line).toContain("<b>4h 10m</b> of model work");
  expect(summaryHtml(record({ numbers: { merged: 0, waiting: 0, chats: 0, workMinutes: 0 } }))).toBe("");
});

test("Today lists each part, rows open their chats in their own project, and words are escaped", () => {
  const html = todayPage({ day: "", record: record(), error: "", copied: "" });
  for (const part of ["Waits on you", "Done", "Worked on", "Ran on its own", "Learned"]) expect(html).toContain(`aria-label="${part}"`);
  expect(html).toContain('data-action="today-open"');
  expect(html).toContain("&quot;path&quot;:&quot;/w/slow-pour&quot;");
  expect(html).toContain("Café &lt;map&gt; pins");
  expect(html).toContain(">Open<");
  expect(html).toContain(">now<");
  // A routine whose chat is gone has no chat to open.
  expect(html).toMatch(/<div class="dr-row bad">/);
  expect(html).toContain("‹ ");
  expect(html).not.toContain("Today ›");
  expect(html).toContain("Copy as a note");
});

test("a day gone by says so, offers the way back, and its waiting rows have no Open", () => {
  const html = todayPage({ day: "2026-12-23", record: record({ today: false }), error: "", copied: "" });
  expect(html).toContain("Waited on you");
  expect(html).toContain("Today ›");
  expect(html).not.toContain(">Open<");
  expect(waitingCount(record({ today: false }))).toBe(0);
  expect(waitingCount(record())).toBe(1);
});

test("an empty day says so, without a copy button", () => {
  const html = todayPage({ day: "", record: record({ waits: [], done: [], worked: [], ran: [], learned: [], numbers: { merged: 0, waiting: 0, chats: 0, workMinutes: 0 } }), error: "", copied: "" });
  expect(html).toContain("Nothing yet today");
  expect(html).not.toContain("Copy as a note");
});

test("Copy as a note gives the day as plain lines, done first", () => {
  const { text, said } = todayNote(record());
  expect(text.split("\n")).toEqual([
    expect.stringContaining("Today, "),
    "Done:", "- New checkout (slow-pour): Merged pull request 51",
    "Waits on me:", "- Menu photos (slow-pour): Pull request 52 · one check fails: image size",
    "Worked on:", "- Café <map> pins: No changes",
    "Ran on its own:", "- Read the failing checks (roaster): Its chat was deleted",
    "Learned:", "- Run the image tests warm",
  ]);
  expect(said).toBe("Copied: 1 merged, 1 waiting, 1 worked on");
});
