import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Routine, RoutineRun } from "@demesne/protocol";
import { nextSlot, parseRoutine, whenWords } from "../src/routine-when.ts";
import { Routines, type RoutinesHost } from "../src/routines.ts";

test("reads when, then what, from one sentence", () => {
  expect(parseRoutine("Every Monday at 9, list the PRs waiting on me")).toEqual({ days: [1], at: "09:00", prompt: "List the PRs waiting on me" });
  expect(parseRoutine("Weekdays at 8:30 summarize what finished overnight")).toEqual({ days: [1, 2, 3, 4, 5], at: "08:30", prompt: "Summarize what finished overnight" });
  expect(parseRoutine("Every Monday and Thursday at 5pm, tidy merged branches")).toEqual({ days: [1, 4], at: "17:00", prompt: "Tidy merged branches" });
  expect(parseRoutine("Every morning, read the failing checks")).toEqual({ days: [0, 1, 2, 3, 4, 5, 6], at: "09:00", prompt: "Read the failing checks" });
  expect(parseRoutine("At noon, check the release")).toEqual({ days: [0, 1, 2, 3, 4, 5, 6], at: "12:00", prompt: "Check the release" });
  // A bare afternoon hour means the afternoon.
  expect(parseRoutine("Fridays at 5, write the week's notes")).toMatchObject({ days: [5], at: "17:00" });
  // With a comma, the task can name days of its own.
  expect(parseRoutine("Every day at 9, check what's due on Fridays")).toMatchObject({ days: [0, 1, 2, 3, 4, 5, 6], prompt: "Check what's due on Fridays" });
  expect(parseRoutine("list the PRs")).toHaveProperty("error");
  expect(parseRoutine("Every Monday at 9")).toHaveProperty("error");
  expect(parseRoutine("Every day at 25, nothing")).toHaveProperty("error");
});

test("reads the when people say: several days, a part of the day, a time without “at”", () => {
  const said = (text: string) => { const read = parseRoutine(text); return "error" in read ? read.error : `${whenWords(read)} | ${read.prompt}`; };
  // Days with commas between them are one when, not a task that starts with "Wednesday".
  expect(said("Every Monday, Wednesday and Friday at 9, list the PRs")).toBe("Mon, Wed, Fri · 9:00 | List the PRs");
  expect(said("Mon, Wed, Fri 9am: list the PRs")).toBe("Mon, Wed, Fri · 9:00 | List the PRs");
  expect(said("Monday to Friday at 8, do it")).toBe("Weekdays · 8:00 | Do it");
  expect(said("Every week on Monday at 9, tidy up")).toBe("Mondays · 9:00 | Tidy up");
  // The part of the day is not left in the task, and says which half of the day a bare hour is in.
  expect(said("Every weekday morning, summarize what changed")).toBe("Weekdays · 9:00 | Summarize what changed");
  expect(said("Every Monday evening at 7, summarize the day")).toBe("Mondays · 19:00 | Summarize the day");
  expect(said("Every morning at 5, wake the build")).toBe("Every day · 5:00 | Wake the build");
  expect(said("Every weekday at 6 in the morning, wake the build")).toBe("Weekdays · 6:00 | Wake the build");
  expect(said("Every night at 11, back up")).toBe("Every day · 23:00 | Back up");
  expect(said("Every day 17:30, close up")).toBe("Every day · 17:30 | Close up");
  expect(said("Every day at 05:30, close up")).toBe("Every day · 5:30 | Close up");
  expect(said("Every weekday at 12am, start over")).toBe("Weekdays · 0:00 | Start over");
  // When can come last.
  expect(said("Check the site, every day at 9")).toBe("Every day · 9:00 | Check the site");
  expect(said("Summarize the week on Fridays at 5")).toBe("Fridays · 17:00 | Summarize the week");
  expect(said("At 9 list the PRs every Monday")).toBe("Mondays · 9:00 | List the PRs");
  // The task keeps its own days, times and words.
  expect(said("Every Monday, morning standup notes")).toBe("Mondays · 9:00 | Morning standup notes");
  expect(said("At noon, Monday review prep")).toBe("Every day · 12:00 | Monday review prep");
  expect(said("Every Monday, list what's due at 9")).toBe("Mondays · 9:00 | List what's due at 9");
  expect(said("Monitor the site every day at 9")).toBe("Every day · 9:00 | Monitor the site");
  expect(said("Every day at 9 read 5 articles and send them")).toBe("Every day · 9:00 | Read 5 articles and send them");
});

// Wednesday 2026-12-23, 10:40 local.
const WED = new Date(2026, 11, 23, 10, 40);
/// "when | first run | task", or the reason it can't be read.
const readBack = (text: string, now = WED) => {
  const read = parseRoutine(text, now);
  if ("error" in read) return read.error;
  const next = nextSlot(read, now)!, two = (value: number) => String(value).padStart(2, "0");
  return `${whenWords(read)} | ${next.getMonth() + 1}/${next.getDate()} ${next.getHours()}:${two(next.getMinutes())} | ${read.prompt}`;
};

test("reads every few hours, with the hours it keeps to", () => {
  expect(readBack("Every hour, check CI")).toBe("Every hour | 12/23 11:00 | Check CI");
  expect(readBack("Hourly, check CI")).toBe("Every hour | 12/23 11:00 | Check CI");
  expect(readBack("every 30 minutes check CI")).toBe("Every 30 minutes | 12/23 11:00 | Check CI");
  expect(readBack("Every half hour, check CI")).toBe("Every 30 minutes | 12/23 11:00 | Check CI");
  expect(readBack("Every other hour, check CI")).toBe("Every 2 hours | 12/23 12:00 | Check CI");
  expect(readBack("Every 2 hours on weekdays from 9 to 5, check the live site for errors")).toBe("Weekdays · every 2 hours, 9:00 to 17:00 | 12/23 11:00 | Check the live site for errors");
  expect(readBack("Weekdays every 2 hours between 9am and 5pm, check the site")).toBe("Weekdays · every 2 hours, 9:00 to 17:00 | 12/23 11:00 | Check the site");
  expect(readBack("Every hour during work hours, check the queue")).toBe("Every hour · 9:00 to 17:00 | 12/23 11:00 | Check the queue");
  expect(readBack("Every hour starting at 14:30, check the queue")).toBe("Every hour · 14:30 to 23:59 | 12/23 14:30 | Check the queue");
  expect(readBack("Every hour from 8 to 8, check the queue")).toBe("Every hour · 8:00 to 20:00 | 12/23 11:00 | Check the queue");
  expect(readBack("Every 3 hours from 22:00 to 6:00, check the backup")).toBe("Every 3 hours · 22:00 to 6:00 | 12/23 22:00 | Check the backup");
  // Hours that run past midnight belong to the day they start on.
  expect(readBack("Every Friday every 3 hours from 22:00 to 6:00, check the backup", new Date(2026, 11, 26, 2, 0))).toContain("| 12/26 4:00 |");
  expect(readBack("Check CI every hour")).toBe("Every hour | 12/23 11:00 | Check CI");
  expect(readBack("Check CI every 2 hours on weekdays")).toBe("Weekdays · every 2 hours | 12/23 12:00 | Check CI");
  expect(readBack("From 9 to 5 every hour, check CI")).toBe("Every hour · 9:00 to 17:00 | 12/23 11:00 | Check CI");
  expect(readBack("Mon-Fri 9-17 every half hour, check the queue")).toBe("Weekdays · every 30 minutes, 9:00 to 17:00 | 12/23 11:00 | Check the queue");
  // A few minutes would open the next run before you had read the last.
  expect(readBack("Every 5 minutes, check CI")).toBe("The shortest is every 15 minutes.");
  expect(readBack("Every weekday from 9 to 5, check CI")).toContain("Say how often");
});

test("reads two or more times a day", () => {
  expect(readBack("Every weekday at 9 and 17:00, check the queue")).toBe("Weekdays · 9:00 and 17:00 | 12/23 17:00 | Check the queue");
  expect(readBack("Every day at 9, 1pm and 5pm, check the queue")).toBe("Every day · 9:00, 13:00 and 17:00 | 12/23 13:00 | Check the queue");
  expect(readBack("Every day at 9 and 5, check the queue")).toBe("Every day · 9:00 and 17:00 | 12/23 17:00 | Check the queue");
  expect(readBack("Twice a day, check the queue")).toBe("Every day · 9:00 and 17:00 | 12/23 17:00 | Check the queue");
  expect(readBack("Every day at 9, 5 articles to read")).toBe("Every day · 9:00 | 12/24 9:00 | 5 articles to read");
  expect(readBack("Every day at 9 and send me the list")).toBe("Every day · 9:00 | 12/24 9:00 | Send me the list");
});

test("leaves out the days after “except”, and reads quarter past and half past", () => {
  expect(readBack("Every day except Sunday at 9, open the shop")).toBe("Every day but Sunday · 9:00 | 12/24 9:00 | Open the shop");
  expect(readBack("Every weekday except Wednesday and Friday at half past 8, open the shop")).toBe("Mon, Tue, Thu · 8:30 | 12/24 8:30 | Open the shop");
  expect(readBack("Every day at quarter to 9, open the shop")).toBe("Every day · 8:45 | 12/24 8:45 | Open the shop");
});

test("reads once a month", () => {
  expect(readBack("On the 1st of each month, send the invoice")).toBe("The 1st of the month · 9:00 | 1/1 9:00 | Send the invoice");
  expect(readBack("Monthly, send the invoice")).toBe("The 1st of the month · 9:00 | 1/1 9:00 | Send the invoice");
  expect(readBack("Every month on the 15th at 5pm, send the invoice")).toBe("The 15th of the month · 17:00 | 1/15 17:00 | Send the invoice");
  expect(readBack("The last day of the month at noon, close the books")).toBe("Last day of the month · 12:00 | 12/31 12:00 | Close the books");
  expect(readBack("The first Monday of the month at 10, plan the sprint")).toBe("First Monday of the month · 10:00 | 1/4 10:00 | Plan the sprint");
  expect(readBack("Every last Friday of the month at 4, write the report")).toBe("Last Friday of the month · 16:00 | 12/25 16:00 | Write the report");
  expect(readBack("Send the invoice on the 1st of every month at 9")).toBe("The 1st of the month · 9:00 | 1/1 9:00 | Send the invoice");
  expect(readBack("On the first of every month, send the invoice")).toBe("The 1st of the month · 9:00 | 1/1 9:00 | Send the invoice");
  expect(readBack("On the 1st and 15th of each month, send the invoice")).toContain("one day of the month");
  // A month without a 31st uses its last day.
  expect(readBack("On the 31st of each month at 9, close the books", new Date(2027, 1, 1))).toContain("| 2/28 9:00 |");
});

test("reads just once", () => {
  expect(readBack("Tomorrow at 9, call them")).toBe("Once, Dec 24 · 9:00 | 12/24 9:00 | Call them");
  expect(readBack("Tomorrow at 3 check the deploy")).toBe("Once, Dec 24 · 15:00 | 12/24 15:00 | Check the deploy");
  expect(readBack("Tomorrow morning, check the deploy")).toBe("Once, Dec 24 · 9:00 | 12/24 9:00 | Check the deploy");
  expect(readBack("Tonight, run the long tests")).toBe("Once, Dec 23 · 20:00 | 12/23 20:00 | Run the long tests");
  expect(readBack("Tonight at 11, run the long tests")).toBe("Once, Dec 23 · 23:00 | 12/23 23:00 | Run the long tests");
  expect(readBack("In 2 hours, check the deploy")).toBe("Once, Dec 23 · 12:40 | 12/23 12:40 | Check the deploy");
  expect(readBack("In half an hour, check the deploy")).toBe("Once, Dec 23 · 11:10 | 12/23 11:10 | Check the deploy");
  expect(readBack("In 3 days at 9, check the deploy")).toBe("Once, Dec 26 · 9:00 | 12/26 9:00 | Check the deploy");
  expect(readBack("Next Friday at 9, check the deploy")).toBe("Once, Dec 25 · 9:00 | 12/25 9:00 | Check the deploy");
  expect(readBack("On Dec 24 at 15:00, close the shop")).toBe("Once, Dec 24 · 15:00 | 12/24 15:00 | Close the shop");
  expect(readBack("On the 5th of January at 9, open the shop")).toBe("Once, Jan 5 · 9:00 | 1/5 9:00 | Open the shop");
  expect(readBack("2027-01-05 at 9, open the shop")).toBe("Once, Jan 5 · 9:00 | 1/5 9:00 | Open the shop");
  expect(readBack("This afternoon, check the deploy")).toBe("Once, Dec 23 · 14:00 | 12/23 14:00 | Check the deploy");
  expect(readBack("Check the deploy tomorrow at 9")).toBe("Once, Dec 24 · 9:00 | 12/24 9:00 | Check the deploy");
  expect(readBack("At 9 tomorrow, check the deploy")).toBe("Once, Dec 24 · 9:00 | 12/24 9:00 | Check the deploy");
  expect(readBack("Remind me tomorrow at 9 to call them")).toBe("Once, Dec 24 · 9:00 | 12/24 9:00 | Remind me to call them");
  expect(readBack("Today at 9, check the deploy")).toBe("That time has already passed. Try “tomorrow at 9”.");
  expect(readBack("Today, check the deploy")).toContain("Say what time today");
  expect(readBack("On Feb 31 at 9, close the shop")).toContain("doesn't exist");
  // The task keeps its own tomorrow.
  expect(readBack("Every day at 18:00, list what's due tomorrow")).toBe("Every day · 18:00 | 12/23 18:00 | List what's due tomorrow");
  expect(readBack("At 9, tomorrow's agenda")).toBe("Every day · 9:00 | 12/24 9:00 | Tomorrow's agenda");
  expect(readBack("Every Monday, plan in 3 steps")).toBe("Mondays · 9:00 | 12/28 9:00 | Plan in 3 steps");
});

test("says plainly what a routine can't do, instead of running at another time", () => {
  for (const text of ["Every other Monday at 9, tidy up", "Every 2 weeks, tidy up", "Every 3 days, tidy up"]) expect(readBack(text)).toContain("can't skip days or weeks");
  expect(readBack("Weekly, tidy up")).toContain("which day");
  expect(readBack("Every year, renew the domain")).toContain("Once a month is the longest");
  expect(readBack("Every day at 9:75, nothing")).toContain("doesn't exist");
  expect(readBack("Every day at 9 and 25:00, nothing")).toContain("doesn't exist");
});

test("says when in a few words", () => {
  expect(whenWords({ days: [1, 2, 3, 4, 5], at: "08:30" })).toBe("Weekdays · 8:30");
  expect(whenWords({ days: [0, 1, 2, 3, 4, 5, 6], at: "09:00" })).toBe("Every day · 9:00");
  expect(whenWords({ days: [5], at: "17:00" })).toBe("Fridays · 17:00");
  expect(whenWords({ days: [0, 1, 4], at: "07:05" })).toBe("Mon, Thu, Sun · 7:05");
});

/// Routines in a fresh file, with a host that keeps what was started; `states` says how each run went.
function fresh(now: () => number, file = join(mkdtempSync(join(tmpdir(), "demesne-routines-")), "routines.json")) {
  const started: { routine: Routine; chat?: string }[] = [], states: Record<string, RoutineRun["state"]> = {};
  const host: RoutinesHost = {
    trusted: (workspace) => workspace === "/work",
    start: (routine, chat) => { started.push({ routine, chat }); return { sessionId: chat ?? `s${started.length}`, turnId: `t${started.length}` }; },
    look: (run) => ({ state: states[run.turnId!] ?? "done", said: `said ${run.turnId}` }),
  };
  return { routines: new Routines(file, host, now), started, states, file };
}
const made = (value: Routine | { error: string } | null) => { if (!value || "error" in value) throw new Error(value?.error ?? "missing"); return value; };

test("runs each routine once at its time, and not for slots it was off for", () => {
  // Monday 2026-10-19, 08:00 local.
  let now = new Date(2026, 9, 19, 8, 0).getTime();
  const { routines, started } = fresh(() => now);
  const added = routines.add("Weekdays at 8:30, summarize the night", "/work");
  expect(added).toMatchObject({ prompt: "Summarize the night", when: "Weekdays · 8:30" });
  expect(routines.add("Every day at 9, look around", "/elsewhere")).toEqual({ error: "Trust this folder before giving it routines." });
  expect(routines.tick()).toEqual([]);
  now = new Date(2026, 9, 19, 8, 31).getTime();
  expect(routines.tick()).toHaveLength(1);
  expect(routines.tick()).toEqual([]);
  expect(routines.list()[0]!.runs).toEqual([{ at: new Date(now).toISOString(), sessionId: "s1", turnId: "t1", state: "done", said: "said t1" }]);
  // Off over Tuesday's slot, back on Wednesday morning: Tuesday doesn't run late.
  const id = (added as Routine).id;
  routines.set(id, false);
  now = new Date(2026, 9, 20, 9, 0).getTime();
  expect(routines.tick()).toEqual([]);
  routines.set(id, true);
  expect(routines.tick()).toEqual([]);
  now = new Date(2026, 9, 21, 8, 30).getTime();
  expect(routines.tick()).toHaveLength(1);
  expect(started.map(({ routine }) => routine.workspace)).toEqual(["/work", "/work"]);
  // Saturday has no slot.
  expect(nextSlot({ days: [1, 2, 3, 4, 5], at: "08:30" }, new Date(2026, 9, 24, 10, 0))?.getDay()).toBe(1);
  expect(routines.remove(id)).toBe(true);
  expect(routines.list()).toEqual([]);
});

test("a day's checks share one chat, one at a time", () => {
  let now = new Date(2026, 11, 23, 8, 0).getTime();
  const at = (day: number, hour: number, minute = 0) => { now = new Date(2026, 11, day, hour, minute).getTime(); };
  const { routines, started, states } = fresh(() => now);
  const { id } = made(routines.add("Every 2 hours from 9 to 5, check the live site", "/work"));
  at(23, 9); expect(routines.tick()).toEqual([id]);
  states.t1 = "working";
  // The 11:00 check waits for the 9:00 one, then runs late.
  at(23, 11); expect(routines.tick()).toEqual([]);
  expect(routines.run(id)).toEqual({ error: "It's running now." });
  states.t1 = "done";
  at(23, 11, 4); expect(routines.tick()).toEqual([id]);
  expect(routines.tick()).toEqual([]);
  // The next day opens a new chat; so does a day whose chat was deleted.
  at(24, 9); expect(routines.tick()).toEqual([id]);
  states.t3 = "gone";
  at(24, 11); expect(routines.tick()).toEqual([id]);
  expect(started.map(({ chat }) => chat)).toEqual([undefined, "s1", undefined, undefined]);
  // Asleep from 11 to 16: one check on waking, not three.
  at(24, 16); expect(routines.tick()).toEqual([id]);
  expect(routines.tick()).toEqual([]);
});

test("a one-off runs once, says when it was missed, and an edit gives it a new time", () => {
  let now = WED.getTime();
  const { routines, started } = fresh(() => now);
  const call = made(routines.add("Tomorrow at 9, check the deploy", null)), late = made(routines.add("Tomorrow at 10, close the shop", null));
  now = new Date(2026, 11, 24, 9, 0).getTime();
  expect(routines.tick()).toEqual([call.id]);
  expect(routines.list()[0]).toMatchObject({ on: false, next: null, runs: [{ sessionId: "s1", state: "done" }] });
  expect(routines.set(call.id, true)).toEqual({ error: "Its time has passed. Change when it runs to turn it on again." });
  // The computer slept through the other one, and a day later is too late.
  now = new Date(2026, 11, 25, 9, 0).getTime();
  expect(routines.tick()).toEqual([]);
  expect(routines.list()[1]).toMatchObject({ on: false, missed: true, runs: [] });
  expect(routines.edit(late.id, "Tomorrow at 9, close the shop")).toMatchObject({ on: true, when: "Once, Dec 26 · 9:00" });
  expect(routines.list()[1]!.missed).toBeUndefined();
  now = new Date(2026, 11, 26, 9, 0).getTime();
  expect(routines.tick()).toEqual([late.id]);
  expect(started).toHaveLength(2);
});

test("edits, runs now, and puts a deleted one back, keeping its runs", () => {
  let now = WED.getTime();
  const { routines, started, file } = fresh(() => now);
  const first = made(routines.add("Every 2 hours from 9 to 5, check the site", "/work"));
  made(routines.add("Fridays at 4, plan the weekend", null));
  expect(made(routines.run(first.id)).runs).toMatchObject([{ sessionId: "s1", said: "said t1" }]);
  expect(routines.edit(first.id, "Every so often, check the site")).toHaveProperty("error");
  // 10:30 is already behind: the edit doesn't run it late. Nothing of "every 2 hours" is left.
  const edited = made(routines.edit(first.id, "Every day at 10:30, check the live site"));
  expect(edited).toMatchObject({ when: "Every day · 10:30", prompt: "Check the live site", runs: [{ sessionId: "s1" }] });
  expect(edited).not.toHaveProperty("every");
  expect(routines.tick()).toEqual([]);
  // One that is off stays off when its words change.
  routines.set(first.id, false);
  expect(routines.edit(first.id, "Every day at 10:30, check the shop")).toMatchObject({ on: false });
  expect(routines.remove(first.id)).toBe(true);
  expect(routines.list().map((routine) => routine.prompt)).toEqual(["Plan the weekend"]);
  expect(routines.restore(first.id)).toBe(true);
  expect(routines.restore(first.id)).toBe(false);
  expect(routines.list().map((routine) => routine.prompt)).toEqual(["Check the shop", "Plan the weekend"]);
  expect(started).toHaveLength(1);
  // What a run said is read from its chat, never kept in the file.
  expect(readFileSync(file, "utf8")).not.toContain("said t1");
  expect(routines.read("Tomorrow at 9, call them")).toMatchObject({ when: "Once, Dec 24 · 9:00", once: true });
  expect(routines.read("call them")).toHaveProperty("error");
});
