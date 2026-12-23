import { expect, test } from "bun:test";
import type { Routine, RoutineRun } from "@demesne/protocol";
import { clockWords, whenInClock } from "../clock.ts";
import { inOrder, readingLine, rowState, runSaid, scheduledPage, whenLine } from "../scheduled-page.ts";

const now = new Date(2026, 11, 23, 10, 40), at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);
const clock = (hour: number, minute = 0) => clockWords(at(1, hour, minute));
const routine = (more: Partial<Routine> = {}): Routine => ({ id: "a", text: "Every Monday at 17:00, list the PRs", prompt: "List the PRs", days: [1], at: "17:00", workspace: "/work/shop", on: true, createdAt: "2026-12-01T09:00:00.000Z", runs: [], when: "Mondays · 17:00", next: at(28, 17).toISOString(), ...more });
const run = (more: Partial<RoutineRun> = {}): RoutineRun => ({ at: at(23, 9, 1).toISOString(), sessionId: "s1", turnId: "t1", state: "done", said: "Two wait on you", ...more });
const page = (routines: Routine[] | null, more: { open?: string; error?: string; here?: string } = {}) => scheduledPage({ routines, here: more.here ?? "/work/shop", open: more.open ?? null, error: more.error ?? "" }, now.getTime());

test("a row says what came back, when it ran, and when it runs next, all in this computer's clock", () => {
  const html = page([routine({ runs: [run()] })]);
  expect(html).toContain("<b>List the PRs<em> · shop</em></b>");
  expect(html).toContain(`<small>Two wait on you<em> · ${clock(9, 1)}</em></small>`);
  expect(html).toContain(`<b>Mondays ${clock(17)}</b><small>next Monday</small>`);
  expect(page([routine({ runs: [run({ at: at(22, 9).toISOString() })] })])).toContain("<em> · yesterday</em>");
  expect(page([routine()])).toContain("Hasn’t run yet");
  // Every few hours says the time, since the day alone isn't enough.
  expect(page([routine({ every: 120, until: "17:00", next: at(23, 11).toISOString() })])).toContain(`<small>next ${clock(11)}</small>`);
});

test("what needs you comes first, then what stopped, then by when it runs next", () => {
  const list = [
    routine({ id: "off", on: false }), routine({ id: "late", next: at(28, 9).toISOString() }), routine({ id: "soon", next: at(24, 9).toISOString() }),
    routine({ id: "once", on: false, date: "2026-12-22", next: null, runs: [run()] }),
    routine({ id: "stopped", runs: [run({ state: "failed", said: "The model was out of usage" })] }), routine({ id: "waits", runs: [run({ state: "needs", said: "Wants to open sentry.io" })] }),
    routine({ id: "missed", on: false, date: "2026-12-22", next: null, missed: true }),
  ];
  expect(inOrder(list).map((item) => item.id)).toEqual(["waits", "stopped", "missed", "soon", "late", "once", "off"]);
  expect(list.map(rowState)).toEqual(["off", "", "", "over", "bad", "need", "bad"]);
  // One you turned off is not a warning any more.
  expect(rowState(routine({ on: false, runs: [run({ state: "failed" })] }))).toBe("off");
  expect(runSaid(run({ state: "failed", said: "The model was out of usage" }))).toBe("Stopped: The model was out of usage");
  expect(runSaid(run({ state: "gone", said: undefined }))).toBe("Its chat was deleted");
});

test("a row opens in place with its sentence, its last runs and what you can do", () => {
  const runs = [run({ sessionId: "gone", state: "gone", said: undefined }), ...[1, 2, 3, 4, 5].map((n) => run({ sessionId: `s${n}`, said: `Answer ${n}` }))];
  const html = page([routine({ runs })], { open: "a" });
  expect(html).toContain('aria-expanded="true"');
  expect(html).toContain('<form class="sd-edit" data-kind="a">');
  // The newest five, newest first.
  expect([...html.matchAll(/<b>Answer (\d)<\/b>/g)].map((match) => match[1])).toEqual(["5", "4", "3", "2", "1"]);
  expect(html).not.toContain("Its chat was deleted");
  expect(html).toContain('data-action="select-session"');
  for (const words of ["Run now", "Turn off", "Delete"]) expect(html).toContain(`>${words}</button>`);
  expect(page([routine({ runs })], { open: "a", here: "/work/other" })).toContain('data-action="project-session"');
  // One that ran once has no more times to turn on: change its sentence instead.
  expect(page([routine({ on: false, date: "2026-12-22", next: null, runs })], { open: "a" })).not.toContain("Turn on");
  expect(page([routine({ prompt: "<b>x</b>", runs: [run({ said: "<i>" })] })], { open: "a", error: "<no>" })).not.toMatch(/<b>x<|<i>|<no>/);
});

test("the line under the sentence says how it was read", () => {
  const line = (more: object, chat: string | null = "a chat in shop") => readingLine({ when: "Weekdays · 9:00", prompt: "List the PRs", next: at(24, 9).toISOString(), ...more }, chat, now.getTime());
  expect(line({})).toBe(`<b>Weekdays ${clock(9)}</b> · first run tomorrow at ${clock(9)} · a chat in shop`);
  expect(line({}, null)).toBe(`<b>Weekdays ${clock(9)}</b> · next run tomorrow at ${clock(9)}`);
  expect(line({ when: "Once, Dec 24 · 9:00", once: true })).toBe(`<b>Once, tomorrow at ${clock(9)}</b> · a chat in shop`);
  expect(readingLine({ error: "Say what to do after when, like <this>" }, "a chat")).toBe("Say what to do after when, like &lt;this&gt;");
  expect(readingLine(null, "a chat")).toBe("");
});

test("a when keeps its days and only its times change clock", () => {
  expect(whenInClock("Weekdays · 8:30")).toBe(`Weekdays · ${clock(8, 30)}`);
  expect(whenInClock("Every day · 9:00 and 17:00")).toBe(`Every day · ${clock(9)} and ${clock(17)}`);
  expect(whenInClock("Weekdays")).toBe("Weekdays");
  expect(whenLine("Weekdays · 8:30")).toBe(`Weekdays ${clock(8, 30)}`);
  // Whole hours of a range are short: "9 am to 5 pm".
  expect(whenLine("Weekdays · every 2 hours, 9:00 to 17:00")).toBe(`Weekdays, every 2 hours, ${`${clock(9)} to ${clock(17)}`.replace(/:00( [ap]m)/g, "$1")}`);
  expect(whenLine("Every 30 minutes")).toBe("Every 30 minutes");
});
