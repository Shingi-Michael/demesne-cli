import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Routine } from "@demesne/protocol";
import { nextSlot, parseRoutine, Routines, whenWords } from "../src/routines.ts";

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

test("says plainly what a routine can't do, instead of running at another time", () => {
  const error = (text: string) => { const read = parseRoutine(text); return "error" in read ? read.error : `read as ${read.at}`; };
  for (const text of ["Every hour, check CI", "every 30 minutes check CI", "Hourly, check CI"]) expect(error(text)).toContain("once a day at most");
  for (const text of ["Every other Monday at 9, tidy up", "On the 1st of each month, send the invoice", "Monthly, send the invoice"]) expect(error(text)).toContain("repeats every week");
  expect(error("Weekly, tidy up")).toContain("which day");
  expect(error("Tomorrow at 9, call them")).toContain("can't run just once");
  expect(error("Every weekday at 9 and 17:00, check the queue")).toContain("one time of day");
  expect(error("Every day at 9:75, nothing")).toContain("doesn't exist");
});

test("says when in a few words", () => {
  expect(whenWords({ days: [1, 2, 3, 4, 5], at: "08:30" })).toBe("Weekdays · 8:30");
  expect(whenWords({ days: [0, 1, 2, 3, 4, 5, 6], at: "09:00" })).toBe("Every day · 9:00");
  expect(whenWords({ days: [5], at: "17:00" })).toBe("Fridays · 17:00");
  expect(whenWords({ days: [0, 1, 4], at: "07:05" })).toBe("Mon, Thu, Sun · 7:05");
});

test("runs each routine once at its time, and not for slots it was off for", () => {
  // Monday 2026-10-19, 08:00 local.
  let now = new Date(2026, 9, 19, 8, 0).getTime();
  const started: Routine[] = [];
  const routines = new Routines(join(mkdtempSync(join(tmpdir(), "demesne-routines-")), "routines.json"), {
    trusted: (workspace) => workspace === "/work",
    start: (routine) => { started.push(routine); return `s${started.length}`; },
  }, () => now);
  const added = routines.add("Weekdays at 8:30, summarize the night", "/work");
  expect(added).toMatchObject({ prompt: "Summarize the night", when: "Weekdays · 8:30" });
  expect(routines.add("Every day at 9, look around", "/elsewhere")).toEqual({ error: "Trust this folder before giving it routines." });
  expect(routines.tick()).toEqual([]);
  now = new Date(2026, 9, 19, 8, 31).getTime();
  expect(routines.tick()).toHaveLength(1);
  expect(routines.tick()).toEqual([]);
  expect(routines.list()[0]!.runs).toEqual([{ at: new Date(now).toISOString(), sessionId: "s1" }]);
  // Off over Tuesday's slot, back on Wednesday morning: Tuesday doesn't run late.
  const id = (added as Routine).id;
  routines.set(id, false);
  now = new Date(2026, 9, 20, 9, 0).getTime();
  expect(routines.tick()).toEqual([]);
  routines.set(id, true);
  expect(routines.tick()).toEqual([]);
  now = new Date(2026, 9, 21, 8, 30).getTime();
  expect(routines.tick()).toHaveLength(1);
  expect(started.map((routine) => routine.workspace)).toEqual(["/work", "/work"]);
  // Saturday has no slot.
  expect(nextSlot({ days: [1, 2, 3, 4, 5], at: "08:30" }, new Date(2026, 9, 24, 10, 0))?.getDay()).toBe(1);
  expect(routines.remove(id)).toBe(true);
  expect(routines.list()).toEqual([]);
});
