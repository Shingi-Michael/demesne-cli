import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Routine } from "@demesne/protocol";

/// Routines: chats that start on their own. Each is one sentence, "Every
/// weekday at 8:30, summarize what changed overnight": when, then
/// what. At its time the daemon opens a chat in the routine's project with
/// the what as its first message, whether or not a window is open.

/// A slot missed while the computer slept still runs when it wakes, within
/// this long; older ones wait for the next.
const LATE_HOURS = 12;
const RUNS_KEPT = 20;
const DAY_WORDS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAYS_WORDS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

export interface RoutineWhen { days: number[]; at: string }

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
/// A day's name, whole or short: "Monday", "Mondays", "Mon", "Tues".
const DAY = "(sun|mon|tue|wed|thu|fri|sat)(?:s?days?|nesdays?|rs?days?|urdays?|s|rs?)?\\.?(?![\\w'’])";
const PART = "(morning|afternoon|evening|night)s?\\b";
/// When a part of the day is all that is said.
const PART_HOUR: Record<string, number> = { morning: 9, afternoon: 14, evening: 18, night: 22 };
const dayIndex = (word: string) => ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(word.slice(0, 3).toLowerCase());
const NO_SUCH_TIME = "That time doesn't exist. Try “at 9” or “at 17:30”.";

interface WhenRead { days?: number[]; part?: string; time?: { hour: number; minute: number; half?: string; exact: boolean }; rest: string; error?: string }

/// Reads the when at the start of `text`, one phrase after another ("every Monday", "morning", "at 9"), until
/// the words stop being about when. What is left is the task, so it can name days and times of its own.
function readWhen(text: string): WhenRead {
  const read: WhenRead = { rest: text.trim() };
  let afterComma = false;
  const take = (pattern: string) => {
    const match = read.rest.match(new RegExp(`^${pattern}`, "i"));
    if (match) read.rest = read.rest.slice(match[0].length);
    return match;
  };
  for (;;) {
    const comma = take("[\\s,;:–—-]+");
    if (comma) afterComma = /\S/.test(comma[0]);
    if (!read.days) {
      // After a comma the task has usually begun ("At noon, Monday review prep"): only a plain "every Monday" or "Mondays" is still the when.
      const every = afterComma ? "(?:every|each|on)\\s+" : "(?:(?:every|each|on)\\s+)?";
      const range = take(`${every}${DAY}\\s*(?:to|through|until|-|–)\\s*${DAY}`);
      if (range) {
        const from = dayIndex(range[1]!), to = dayIndex(range[2]!);
        read.days = EVERY_DAY.filter((day) => from <= to ? day >= from && day <= to : day >= from || day <= to);
        continue;
      }
      const named = take(`${every}${DAY}(?:\\s*(?:,\\s*(?:and\\s+|&\\s*)?|and\\s+|&\\s*)(?:on\\s+)?${DAY.replace("(sun", "(?:sun")})*`) ?? (afterComma ? take("(?:sun|mon|tues|wednes|thurs|fri|satur)days\\b") : null);
      if (named) {
        read.days = [...new Set(named[0].toLowerCase().match(/\b(?:sun|mon|tue|wed|thu|fri|sat)/g)!.map(dayIndex))].sort();
        continue;
      }
      if (take(`${every}(?:week|work|working )days?\\b`)) { read.days = [1, 2, 3, 4, 5]; continue; }
      if (take(`${every}weekends?\\b`)) { read.days = [0, 6]; continue; }
      const daily = take(`(?:every|each)\\s+(?:single\\s+)?(?:day\\b|${PART})`) ?? take("(?:daily|nightly)\\b");
      if (daily) {
        read.days = EVERY_DAY;
        if (daily[1]) read.part ??= daily[1].toLowerCase();
        else if (/^nightly/i.test(daily[0])) read.part ??= "night";
        continue;
      }
    }
    if (!read.part) {
      // "Monday morning", "at 6 in the evening"; after a comma only "in the morning", since the task may start with the word.
      const part = take(afterComma || !(read.days || read.time) ? `(?:in\\s+the|every|each)\\s+${PART}` : `(?:(?:in\\s+the|at)\\s+)?${PART}`);
      if (part) { read.part = part[1]!.toLowerCase(); continue; }
    }
    if (!read.time) {
      const noon = take("(?:at\\s+)?(noon|midnight)\\b");
      if (noon) { read.time = { hour: noon[1]!.toLowerCase() === "noon" ? 12 : 0, minute: 0, exact: true }; continue; }
      const end = "(?=[\\s,.;:!?–—-]|$)", half = "\\s*(am|pm|a\\.m\\.|p\\.m\\.)";
      const time = take(`(?:at|@)\\s*(\\d{1,2})(?:[:.](\\d{2}))?(?:${half})?(?:\\s*o['’]?clock)?${end}`)
        ?? take(`(\\d{1,2}):(\\d{2})(?:${half})?${end}`) ?? take(`(\\d{1,2})()${half}${end}`);
      if (time) {
        const hour = Number(time[1]), minute = Number(time[2] || 0);
        if (hour > 23 || minute > 59) return { ...read, error: NO_SUCH_TIME };
        read.time = { hour, minute, half: time[3]?.toLowerCase().replace(/\./g, ""), exact: /^0\d/.test(time[1]!) || hour > 12 };
        if (new RegExp(`^\\s*(?:,|and|&)\\s*(?:and\\s+)?(?:at\\s+)?\\d{1,2}(?::\\d{2}|${half})`, "i").test(read.rest) || /^\s*(?:and|&)\s*(?:at\s+)?(?:\d{1,2}|noon|midnight)\s*(?:,|$)/i.test(read.rest)) return { ...read, error: "A routine runs at one time of day. Write a second one for the other time." };
        continue;
      }
    }
    return read;
  }
}

/// A schedule people ask for that a routine can't keep yet, said plainly instead of guessed at.
function unkept(text: string): string | null {
  const start = text.trim();
  if (/^(?:hourly\b|(?:every|each)\s+(?:(?:\d+|half(?:\s+an)?|other|few|two|three|four|six|ten|fifteen|twenty|thirty)\s+)?(?:hour|minute|min)s?\b)/i.test(start)) return "A routine runs once a day at most. Say which days and a time, like “Every weekday at 9, …”.";
  if (/^(?:weekly\b|(?:every|each|once\s+a)\s+week\b)/i.test(start)) return "Say which day of the week, like “Every Monday at 9, …”.";
  if (/^(?:monthly\b|yearly\b|(?:every|each)\s+(?:other|second|third|\d+|two|three)\b|(?:every|each|once\s+a)\s+(?:month|quarter|year)\b|(?:on\s+)?the\s+(?:first|last|\d{1,2}(?:st|nd|rd|th))\b|(?:every|each)\s+(?:first|last|\d{1,2}(?:st|nd|rd|th))\b)/i.test(start)) return "A routine repeats every week on the days you name, like “Every Monday at 9, …”.";
  if (/^(?:tomorrow|today|tonight|once|next\s+\w+|in\s+(?:\d+|an?|two|three)\s+(?:minute|hour|day|week)s?)\b/i.test(start)) return "A routine repeats; it can't run just once. Say the days, like “Every Monday at 9, …”.";
  return null;
}

/// The when and the what of a routine sentence, or why it couldn't be read.
/// The when comes first ("Every weekday at 9, list the PRs"), or last ("List the PRs every weekday at 9").
export function parseRoutine(sentence: string): (RoutineWhen & { prompt: string }) | { error: string } {
  const whole = sentence.trim().replace(/\s+/g, " ").replace(/^(every|each) week on /i, "$1 ");
  const cannot = unkept(whole);
  if (cannot) return { error: cannot };
  const read = readWhen(whole);
  if (read.error) return { error: read.error };
  let task = read.rest;
  if (!read.days || !read.time) {
    // The rest of the when, or all of it, may close the sentence.
    const words = task.split(" ");
    for (let from = 1; from < words.length; from++) {
      const tail = readWhen(words.slice(from).join(" "));
      if (tail.error || /[^\s.!]/.test(tail.rest) || !(tail.days || tail.time) || (tail.days && read.days) || (tail.time && read.time)) continue;
      // "…due on Fridays" alone belongs to the task once the start already said when.
      if ((read.days || read.time) && /[,;:]\s*$/.test(whole.slice(0, whole.length - read.rest.length))) break;
      read.days ??= tail.days; read.time ??= tail.time; read.part ??= tail.part;
      task = words.slice(0, from).join(" ");
      break;
    }
  }
  if (!read.days && !read.time) return { error: "Say when first, like “Every weekday at 9, …” or “Every Monday at 17:00, …”." };
  const prompt = task.replace(/^[\s,.;:–—-]+|[\s,;:–—-]+$/g, "").replace(/^(?:then|and)\s+/i, "");
  if (!prompt) return { error: "Say what to do after when, like “Every weekday at 9, list the PRs waiting on me”." };
  return { days: read.days ?? EVERY_DAY, at: clockOf(read), prompt: prompt[0]!.toUpperCase() + prompt.slice(1) };
}

/// The time of day as "17:30". A part of the day says which half a bare hour is in ("Monday evening at 7");
/// with nothing to go by, 1 to 6 is the afternoon: nobody schedules work for 5 a.m. by saying "at 5".
function clockOf({ time, part }: WhenRead): string {
  let hour = time?.hour ?? PART_HOUR[part ?? "morning"]!;
  if (time?.half) hour = hour > 12 ? hour : hour % 12 + (time.half === "pm" ? 12 : 0);
  else if (time && !time.exact) {
    if (part === "morning") hour = hour === 12 ? 0 : hour;
    else if (part === "night") hour = hour === 12 ? 0 : hour >= 5 ? hour + 12 : hour;
    else if (part ? hour < 12 : hour >= 1 && hour <= 6) hour += 12;
  }
  return `${String(hour).padStart(2, "0")}:${String(time?.minute ?? 0).padStart(2, "0")}`;
}

/// "Weekdays · 8:30", "Every day · 9:00", "Mon, Thu · 17:00".
export function whenWords(when: RoutineWhen) {
  const days = [...when.days].sort().join(",");
  const word = days === "0,1,2,3,4,5,6" ? "Every day" : days === "1,2,3,4,5" ? "Weekdays" : days === "0,6" ? "Weekends"
    : when.days.length === 1 ? DAYS_WORDS[when.days[0]!]
    : [...when.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((index) => DAY_WORDS[index]).join(", ");
  return `${word} · ${when.at.replace(/^0(\d)/, "$1")}`;
}

/// The latest time this routine was due at or before `now`, in local time.
export function lastSlot(when: RoutineWhen, now: Date): Date | null {
  const [hour, minute] = when.at.split(":").map(Number) as [number, number];
  for (let back = 0; back < 8; back++) {
    const slot = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back, hour, minute);
    if (slot.getTime() <= now.getTime() && when.days.includes(slot.getDay())) return slot;
  }
  return null;
}

export function nextSlot(when: RoutineWhen, now: Date): Date | null {
  const [hour, minute] = when.at.split(":").map(Number) as [number, number];
  for (let ahead = 0; ahead < 8; ahead++) {
    const slot = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead, hour, minute);
    if (slot.getTime() > now.getTime() && when.days.includes(slot.getDay())) return slot;
  }
  return null;
}

export interface RoutinesHost {
  trusted(workspace: string): boolean;
  /// Opens the routine's chat with its first message; returns the chat's id.
  start(routine: Routine): string;
}

export class Routines {
  private items: Routine[];
  constructor(private readonly file: string, private readonly host: RoutinesHost, private readonly now = () => Date.now()) {
    try {
      const saved = JSON.parse(readFileSync(file, "utf8")) as { routines?: Routine[] };
      this.items = Array.isArray(saved.routines) ? saved.routines : [];
    } catch { this.items = []; }
  }

  list(): Routine[] {
    const now = new Date(this.now());
    return this.items.map((routine) => ({ ...routine, when: whenWords(routine), next: nextSlot(routine, now)?.toISOString() ?? null }));
  }

  /// A routine written in the assistant's chat runs there: `assistant` keeps
  /// it to that one chat, whatever folder the chat is in.
  add(text: string, workspace: string | null, assistant = false): Routine | { error: string } {
    const parsed = parseRoutine(text);
    if ("error" in parsed) return parsed;
    if (assistant) workspace = null;
    if (workspace && !this.host.trusted(workspace)) return { error: "Trust this folder before giving it routines." };
    const routine: Routine = { id: crypto.randomUUID(), text: text.trim(), prompt: parsed.prompt, days: parsed.days, at: parsed.at, workspace, ...(assistant ? { assistant: true } : {}), on: true, createdAt: new Date(this.now()).toISOString(), runs: [] };
    this.items.push(routine);
    this.save();
    return this.list().find((item) => item.id === routine.id)!;
  }

  set(id: string, on: boolean): Routine | null {
    const routine = this.items.find((item) => item.id === id);
    if (!routine) return null;
    routine.on = on;
    // Turning one back on starts from now, not from the slots it was off for.
    if (on) routine.resumedAt = new Date(this.now()).toISOString();
    this.save();
    return this.list().find((item) => item.id === id)!;
  }

  remove(id: string): boolean {
    const before = this.items.length;
    this.items = this.items.filter((item) => item.id !== id);
    if (this.items.length === before) return false;
    this.save();
    return true;
  }

  /// Starts every routine whose time has come since it last ran. Returns their ids.
  tick(): string[] {
    const now = new Date(this.now()), started: string[] = [];
    for (const routine of this.items) {
      if (!routine.on || (routine.workspace && !this.host.trusted(routine.workspace))) continue;
      const slot = lastSlot(routine, now);
      if (!slot || now.getTime() - slot.getTime() > LATE_HOURS * 3_600_000) continue;
      const since = Math.max(...[routine.createdAt, routine.resumedAt, routine.runs.at(-1)?.at].filter((at): at is string => Boolean(at)).map(Date.parse));
      if (slot.getTime() <= since) continue;
      let sessionId: string;
      try { sessionId = this.host.start(routine); } catch { continue; }
      routine.runs = [...routine.runs, { at: now.toISOString(), sessionId }].slice(-RUNS_KEPT);
      started.push(routine.id);
    }
    if (started.length) this.save();
    return started;
  }

  private save() {
    mkdirSync(dirname(this.file), { recursive: true });
    const temporary = `${this.file}.tmp`;
    writeFileSync(temporary, JSON.stringify({ routines: this.items }, null, 2));
    renameSync(temporary, this.file);
  }
}
