import type { RoutineWhen } from "@demesne/protocol";

/// When a routine runs: read from the way people say it, said back in a few
/// words, and turned into the times it is due.
///
///   days + at           "Every weekday at 9"
///   more                "Every day at 9 and 17:00"
///   every + until       "Every 2 hours on weekdays from 9 to 5"
///   monthly, nth        "On the 1st of each month", "the first Monday of the month"
///   date                "Tomorrow at 3": once
///
/// Read more: https://ui-patterns.com/patterns/ForgivingFormat (let people
/// write it their way) and https://sre.google/sre-book/distributed-periodic-scheduling/
/// (what a scheduler owes you when a run is late or missed).

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const DAY_WORDS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAYS_WORDS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
const MONTH_WORDS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const NTH_WORDS: Record<number, string> = { 1: "First", 2: "Second", 3: "Third", 4: "Fourth", [-1]: "Last" };
/// Oftener than this, a routine would open the next run before you had read the last.
const SHORTEST = 15;

/// A day's name, whole or short: "Monday", "Mondays", "Mon", "Tues".
const DAY = "(sun|mon|tue|wed|thu|fri|sat)(?:s?days?|nesdays?|rs?days?|urdays?|s|rs?)?\\.?(?![\\w'’])";
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?(?![\\w'’])";
const OF_MONTH = "(?:\\s+(?:of|in)\\s+(?:the|each|every)\\s+month|\\s+(?:each|every)\\s+month)";
const PART = "(morning|afternoon|evening|night)s?\\b";
const HALF = "\\s*(am|pm|a\\.m\\.|p\\.m\\.)";
/// "9", "9:30", "9am", "noon": hour, minute, half, or the word.
const TIME = `(?:(\\d{1,2})(?:[:.](\\d{2}))?(?:${HALF})?(?:\\s*o['’]?clock)?|(noon|midnight))`;
const END = "(?=[\\s,.;:!?–—-]|$)";
const COUNT = "(\\d{1,3}|an?|one|two|three|four|five|six|eight|ten|twelve|fifteen|twenty|thirty)";
const COUNTS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30 };
/// When a part of the day is all that is said, and the hours it spans.
const PART_HOUR: Record<string, number> = { morning: 9, afternoon: 14, evening: 18, night: 22, tonight: 20 };
const PART_SPAN: Record<string, [string, string]> = { morning: ["08:00", "12:00"], afternoon: ["12:00", "17:00"], evening: ["17:00", "22:00"], night: ["22:00", "06:00"], tonight: ["18:00", "23:00"] };
const NO_SUCH_DAY = "That day doesn't exist. Try “on Dec 24 at 9”.";
const NO_SUCH_TIME = "That time doesn't exist. Try “at 9” or “at 17:30”.";

const dayIndex = (word: string) => ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(word.slice(0, 3).toLowerCase());
const count = (word: string) => COUNTS[word.toLowerCase()] ?? Number(word);
const two = (value: number) => String(value).padStart(2, "0");
const dateOf = (day: Date) => `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
const minutesOf = (at: string) => { const [hour, minute] = at.split(":").map(Number) as [number, number]; return hour * 60 + minute; };

interface Clock { hour: number; minute: number; half?: string; exact: boolean }
interface WhenRead {
  days?: number[]; monthly?: number; nth?: number; date?: string;
  /// "Every month", with the day still to come.
  month?: boolean;
  /// "Every day except Sunday" has said its days.
  except?: boolean;
  times: Clock[]; perDay?: number; every?: number; from?: Clock; until?: Clock; part?: string;
  rest: string; error?: string;
}
const dayish = (read: WhenRead) => Boolean(read.days || read.monthly !== undefined || read.date);
const timeish = (read: WhenRead) => read.times.length > 0 || read.every !== undefined || read.perDay !== undefined;

function clock(hour: string | undefined, minute: string | undefined, half: string | undefined, word: string | undefined): Clock | null {
  if (word) return { hour: word.toLowerCase() === "noon" ? 12 : 0, minute: 0, exact: true };
  const read = { hour: Number(hour), minute: Number(minute || 0) };
  if (read.hour > 23 || read.minute > 59) return null;
  return { ...read, half: half?.toLowerCase().replace(/\./g, ""), exact: /^0\d/.test(hour!) || read.hour > 12 };
}

/// Reads the when at the start of `text`, one phrase after another ("every Monday", "morning", "at 9"), until
/// the words stop being about when. What is left is the task, so it can name days and times of its own.
function readWhen(text: string, now: Date): WhenRead {
  const read: WhenRead = { times: [], rest: text.trim() };
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const ahead = (days: number) => dateOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + days));
  let afterComma = false;
  const take = (pattern: string) => {
    const match = read.rest.match(new RegExp(`^${pattern}`, "i"));
    if (match) read.rest = read.rest.slice(match[0].length);
    return match;
  };
  const fail = (error: string): WhenRead => ({ ...read, error });
  for (;;) {
    const comma = take("[\\s,;:–—-]+");
    if (comma) afterComma = /\S/.test(comma[0]);
    if (!dayish(read)) {
      // Once: a day that is said only this time. After a comma the task has begun ("At 9, tomorrow's agenda").
      if (!afterComma && !read.every && !read.perDay) {
        const near = take("(?:once\\s+)?(today|tonight|tomorrow|this\\s+(morning|afternoon|evening))(?![\\w'’])");
        if (near) {
          const word = near[1]!.toLowerCase();
          read.date = ahead(word === "tomorrow" ? 1 : 0);
          if (near[2] || word === "tonight") read.part = near[2]?.toLowerCase() ?? word;
          continue;
        }
        const written = take(`(?:once\\s+)?(?:on\\s+)?(\\d{4})-(\\d{2})-(\\d{2})${END}`);
        if (written) {
          read.date = `${written[1]}-${written[2]}-${written[3]}`;
          if (dateOf(new Date(Number(written[1]), Number(written[2]) - 1, Number(written[3]))) !== read.date) return fail(NO_SUCH_DAY);
          continue;
        }
        const coming = take(`(?:once\\s+)?(?:on\\s+)?(next|this)\\s+(?:coming\\s+)?${DAY}`);
        if (coming) {
          const days = (dayIndex(coming[2]!) - today.getDay() + 7) % 7;
          read.date = ahead(coming[1]!.toLowerCase() === "next" && !days ? 7 : days);
          continue;
        }
        const wait = take(`in\\s+(?:${COUNT}|half\\s+an)\\s+(minute|min|hour|hr|day|week)s?\\b`);
        if (wait) {
          const n = wait[1] ? count(wait[1]) : 0.5, unit = wait[2]!.toLowerCase();
          if (/^[dw]/.test(unit)) { read.date = ahead(n * (unit === "week" ? 7 : 1)); continue; }
          const at = new Date(now.getTime() + n * (unit.startsWith("h") ? 3_600_000 : 60_000));
          read.date = dateOf(at);
          read.times = [{ hour: at.getHours(), minute: at.getMinutes(), exact: true }];
          continue;
        }
        const monthFirst = take(`(?:once\\s+)?(?:on\\s+)?${MONTH}\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?${END}`);
        const dayFirst = monthFirst ? null : take(`(?:once\\s+)?(?:on\\s+)?(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}`);
        if (monthFirst || dayFirst) {
          const month = MONTH_WORDS.findIndex((word) => word.toLowerCase() === (monthFirst ? monthFirst[1] : dayFirst![2])!.slice(0, 3).toLowerCase());
          const day = Number(monthFirst ? monthFirst[2] : dayFirst![1]);
          let date = new Date(today.getFullYear(), month, day);
          if (date.getMonth() !== month || !day) return fail(NO_SUCH_DAY);
          if (date < today) date = new Date(today.getFullYear() + 1, month, day);
          read.date = dateOf(date);
          continue;
        }
      }
      // Once a month: a day's number, or its place ("the first Monday of the month").
      if (take("(?:(?:every|each|once\\s+a)\\s+month|monthly)\\b")) { read.month = true; continue; }
      const place = afterComma && !read.month ? null : take(`(?:(?:every|each|on)\\s+)?(?:the\\s+)?(first|1st|last)\\s+${DAY}(?:${OF_MONTH})?`)
        ?? take(`(?:(?:every|each|on)\\s+)?(?:the\\s+)?(first|second|third|fourth|last|1st|2nd|3rd|4th)\\s+${DAY}${read.month ? "" : OF_MONTH}`);
      if (place) {
        const word = place[1]!.toLowerCase();
        read.nth = word === "last" ? -1 : ({ f: word === "fourth" ? 4 : 1, s: 2, t: 3 } as Record<string, number>)[word[0]!] ?? Number(word[0]);
        read.days = [dayIndex(place[2]!)];
        continue;
      }
      const edge = afterComma && !read.month ? null : take(`(?:(?:every|each|on)\\s+)?(?:the\\s+)?(first|last)(?:\\s+day)?(?:${OF_MONTH})\\b`) ?? (read.month ? take("(?:on\\s+)?(?:the\\s+)?(first|last)\\s+day\\b") : null);
      if (edge) { read.monthly = edge[1]!.toLowerCase() === "last" ? -1 : 1; continue; }
      const number = afterComma && !read.month ? null : take(`(?:(?:every|each|on)\\s+(?:the\\s+)?|the\\s+)(\\d{1,2})(?:st|nd|rd|th)(?:\\s+day)?(?:${OF_MONTH})?${END}`);
      if (number) {
        read.monthly = Number(number[1]);
        if (new RegExp(`^\\s*(?:,|and|&)\\s*(?:and\\s+)?(?:on\\s+)?(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th)${END}`, "i").test(read.rest)) return fail("A routine keeps one day of the month. Write a second one for the other day.");
        if (!read.monthly || read.monthly > 31) return fail("That day doesn't exist. Try “on the 1st of each month at 9”.");
        continue;
      }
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
    if (read.days && !read.except && !read.nth) {
      const list = DAY.replace("(sun", "(?:sun");
      const except = take(`(?:except|but\\s+not|apart\\s+from)\\s+(?:for\\s+)?(?:on\\s+)?((?:the\\s+)?weekends?\\b|${list}(?:\\s*(?:,\\s*(?:and\\s+|&\\s*)?|and\\s+|or\\s+|&\\s*)(?:on\\s+)?${list})*)`);
      if (except) {
        const off = /weekend/i.test(except[1]!) ? [0, 6] : except[1]!.toLowerCase().match(/\b(?:sun|mon|tue|wed|thu|fri|sat)/g)!.map(dayIndex);
        read.days = read.days.filter((day) => !off.includes(day));
        read.except = true;
        if (!read.days.length) return fail("That leaves no days to run on.");
        continue;
      }
    }
    if (!timeish(read)) {
      const often = take("(?:every|each)\\s+(?:(\\d{1,3}|half(?:\\s+an)?|other|few|couple(?:\\s+of)?|two|three|four|five|six|eight|ten|twelve|fifteen|twenty|thirty)\\s+)?(hour|hr|minute|min)s?\\b") ?? take("hourly\\b");
      if (often) {
        const word = (often[1] ?? "one").toLowerCase(), n = word.startsWith("half") ? 0.5 : word === "other" || word.startsWith("couple") ? 2 : word === "few" ? 3 : count(word);
        read.every = n * (/^m/i.test(often[2] ?? "") ? 1 : 60);
        if (read.every < SHORTEST) return fail(`The shortest is every ${SHORTEST} minutes.`);
        if (read.every > 720 && read.every !== 1440) return fail("Say the days instead, like “Every Monday and Thursday at 9, …”.");
        continue;
      }
      const daily = take("(once|twice|(?:one|two|three|four|\\d)\\s+times?)\\s+(?:a|per|each|every)\\s+day\\b|(twice)\\s+daily\\b");
      if (daily) {
        const word = (daily[1] ?? daily[2])!.toLowerCase();
        read.perDay = word === "once" ? 1 : word === "twice" ? 2 : count(word.split(/\s/)[0]!);
        continue;
      }
    }
    if (!read.from && !read.times.length) {
      if (read.every && take("(?:(?:during|in|within)\\s+)?(?:the\\s+)?(?:work|working|business|office)\\s*(?:hours|day)\\b")) {
        read.from = { hour: 9, minute: 0, exact: true }; read.until = { hour: 17, minute: 0, exact: true };
        continue;
      }
      // "From 9 to 5" is how long it keeps going, so it needs how often.
      const span = read.every || !afterComma && !read.perDay ? take(`(?:(?:from|between)\\s+${dayish(read) && !afterComma ? "|" : ""})${TIME}\\s*(?:to|until|till|and|-|–|—)\\s*${TIME}${END}`) : null;
      if (span) {
        const from = clock(span[1], span[2], span[3], span[4]), until = clock(span[5], span[6], span[7], span[8]);
        if (!from || !until) return fail(NO_SUCH_TIME);
        if (!read.every && !(read.every = laterEvery(read, take))) return fail("Say how often in those hours, like “Every 2 hours from 9 to 5, …”.");
        read.from = from; read.until = until;
        continue;
      }
      const start = read.every ? take(`(?:(?:starting|beginning)\\s+)?(?:at|from)\\s+${TIME}${END}`) : null;
      if (start) {
        const from = clock(start[1], start[2], start[3], start[4]);
        if (!from) return fail(NO_SUCH_TIME);
        read.from = from;
        continue;
      }
    }
    if (!read.part) {
      // "Monday morning", "at 6 in the evening"; after a comma only "in the morning", since the task may start with the word.
      const part = take(afterComma || !(dayish(read) || timeish(read)) ? `(?:in\\s+the|every|each)\\s+${PART}` : `(?:(?:in\\s+the|at)\\s+)?${PART}`);
      if (part) { read.part = part[1]!.toLowerCase(); continue; }
    }
    if (!read.times.length && !read.every) {
      const past = take(`(?:at\\s+)?(half|quarter)\\s+(past|to)\\s+(\\d{1,2})(?:${HALF})?${END}`);
      if (past) {
        const hour = Number(past[3]) - (past[2]!.toLowerCase() === "to" ? 1 : 0), minute = past[1]!.toLowerCase() === "half" ? 30 : past[2]!.toLowerCase() === "to" ? 45 : 15;
        const first = clock(String(hour), String(minute), past[4], undefined);
        if (!first || hour < 0) return fail(NO_SUCH_TIME);
        read.times.push(first);
        continue;
      }
      const noon = take("(?:at\\s+)?(noon|midnight)\\b");
      const time = noon ? null : take(`(?:at|@)\\s*(\\d{1,2})(?:[:.](\\d{2}))?(?:${HALF})?(?:\\s*o['’]?clock)?${END}`)
        ?? take(`(\\d{1,2}):(\\d{2})(?:${HALF})?${END}`) ?? take(`(\\d{1,2})()${HALF}${END}`);
      if (noon || time) {
        const first = noon ? clock(undefined, undefined, undefined, noon[1]) : clock(time![1], time![2], time![3], undefined);
        if (!first) return fail(NO_SUCH_TIME);
        read.times.push(first);
        // "at 9 and 17:00", "at 9, 1pm and 5pm": a bare number only counts after "and", so "at 9, 5 articles" stays the task.
        for (;;) {
          const next = take(`\\s*(?:,\\s*(?:and\\s+)?|and\\s+|&\\s*)(?:at\\s+)?(?:(\\d{1,2}):(\\d{2})(?:${HALF})?|(\\d{1,2})${HALF}|(noon|midnight))${END}`)
            ?? take(`\\s*(?:,\\s*)?(?:and|&)\\s*(?:at\\s+)?(\\d{1,2})(?=\\s*(?:[,:;]|$|on\\b|every\\b|in\\s+the\\b))`);
          if (!next) break;
          const other = clock(next[1] ?? next[4], next[2], next[3] ?? next[5], next[6]);
          if (!other) return fail(NO_SUCH_TIME);
          read.times.push(other);
        }
        continue;
      }
    }
    return read;
  }
}
/// "From 9 to 5 every hour": how often, said after the hours.
function laterEvery(read: WhenRead, take: (pattern: string) => RegExpMatchArray | null): number | undefined {
  const before = read.rest;
  const often = take(`\\s*,?\\s*(?:every|each)\\s+(?:(?:(half)(?:\\s+an)?|${COUNT})\\s+)?(hour|minute)s?\\b`);
  const every = often ? (often[1] ? 0.5 : count(often[2] ?? "one")) * (often[3]!.toLowerCase() === "hour" ? 60 : 1) : 0;
  if (every >= SHORTEST && every <= 720) return every;
  read.rest = before;
  return undefined;
}

/// A schedule people ask for that a routine can't keep, said plainly instead of guessed at.
function unkept(text: string): string | null {
  const start = text.trim();
  if (/^(?:weekly\b|(?:every|each|once\s+a)\s+week\b)/i.test(start)) return "Say which day of the week, like “Every Monday at 9, …”.";
  if (/^(?:every|each)\s+(?:(?:other|second|third|two|three|four|\d+)\s+)(?:days?|weeks?|months?|weekdays?|(?:sun|mon|tue|wed|thu|fri|sat)\w*)\b(?!\s+(?:of|in)\s+(?:the|each|every)\s+month)/i.test(start) || /^(?:biweekly|fortnightly)\b/i.test(start))
    return "A routine can't skip days or weeks. Name the days, like “Every Monday at 9, …” or “On the 1st of each month at 9, …”.";
  if (/^(?:yearly|annually|quarterly|(?:every|each|once\s+a)\s+(?:quarter|year))\b/i.test(start) || new RegExp(`^(?:every|each)\\s+${MONTH}\\s+\\d`, "i").test(start)) return "Once a month is the longest. Try “On the 1st of each month at 9, …”, or a date, like “On Dec 24 at 9, …”.";
  return null;
}

/// The time of day as "17:30". A part of the day says which half a bare hour is in ("Monday evening at 7");
/// with nothing to go by, 1 to 6 is the afternoon: nobody schedules work for 5 a.m. by saying "at 5".
function clockOf(time: Clock | undefined, part?: string): string {
  let hour = time?.hour ?? PART_HOUR[part ?? "morning"]!;
  if (time?.half) hour = hour > 12 ? hour : hour % 12 + (time.half === "pm" ? 12 : 0);
  else if (time && !time.exact) {
    if (part === "morning") hour = hour === 12 ? 0 : hour;
    else if (part === "night" || part === "tonight") hour = hour === 12 ? 0 : hour >= 5 ? hour + 12 : hour;
    else if (part ? hour < 12 : hour >= 1 && hour <= 6) hour += 12;
  }
  return `${two(hour)}:${two(time?.minute ?? 0)}`;
}

/// The when that was read, or why it can't be kept.
function settle(read: WhenRead, now: Date): RoutineWhen | { error: string } {
  const base: RoutineWhen = { days: read.days ?? (read.date || read.monthly !== undefined || read.month ? [] : EVERY_DAY), at: "09:00" };
  if (read.nth !== undefined) base.nth = read.nth;
  else if (read.monthly !== undefined || read.month) base.monthly = read.monthly ?? 1;
  if (read.date) base.date = read.date;
  if (read.every && read.every !== 1440) {
    if (base.date) return { error: "Say it once, like “Tomorrow at 9, …”, or on days, like “Every hour on weekdays, …”." };
    base.every = read.every;
    const [from, until] = read.part ? PART_SPAN[read.part]! : ["00:00", "23:59"];
    base.at = read.from ? clockOf(read.from) : from;
    base.until = until;
    if (read.until) {
      base.until = clockOf(read.until);
      // A bare hour is the next one after the start: "9 to 5" ends at 17:00, "22:00 to 6" in the morning.
      if (!read.until.half && !read.until.exact) {
        const after = (at: string) => (minutesOf(at) - minutesOf(base.at) + 1439) % 1440;
        base.until = [read.until.hour, (read.until.hour + 12) % 24].map((hour) => `${two(hour)}:${two(read.until!.minute)}`).sort((a, b) => after(a) - after(b))[0]!;
      }
    } else if (read.from) base.until = "23:59";
  } else if (read.times.length) {
    const times = [...new Set(read.times.map((time) => clockOf(time, read.part)))].sort();
    base.at = times[0]!;
    if (times.length > 1) base.more = times.slice(1);
  } else if (read.perDay && read.perDay > 1) {
    if (read.perDay > 3) return { error: "Say the times, or how often, like “Every 3 hours from 9 to 5, …”." };
    base.more = read.perDay === 3 ? ["13:00", "17:00"] : ["17:00"];
  } else base.at = clockOf(read.from, read.part);
  if (base.date && !nextSlot(base, now)) {
    return { error: read.times.length || read.part ? "That time has already passed. Try “tomorrow at 9”." : "Say what time today, like “Today at 5, …”." };
  }
  return base;
}

/// The when and the what of a routine sentence, or why it couldn't be read.
/// The when comes first ("Every weekday at 9, list the PRs"), or last ("List the PRs every weekday at 9").
export function parseRoutine(sentence: string, now = new Date()): (RoutineWhen & { prompt: string }) | { error: string } {
  const plain = sentence.trim().replace(/\s+/g, " ").replace(/^(every|each) week on /i, "$1 ");
  // "Remind me tomorrow at 9 to call Sam": the when sits in the middle.
  const remind = plain.match(/^(remind me)\s+(?!to\b|that\b|about\b)(.+)$/i);
  const whole = remind ? remind[2]! : plain;
  const cannot = unkept(whole);
  if (cannot) return { error: cannot };
  let read = readWhen(whole, now);
  if (read.error) return { error: read.error };
  let task = read.rest;
  if (!dayish(read) || !timeish(read)) {
    // The rest of the when, or all of it, may close the sentence.
    const words = task.split(" ");
    for (let from = 1; from < words.length; from++) {
      const tail = readWhen(words.slice(from).join(" "), now);
      if (tail.error || /[^\s.!]/.test(tail.rest) || !(dayish(tail) || timeish(tail) || tail.month)) continue;
      if (dayish(tail) && (dayish(read) || read.month) || timeish(tail) && timeish(read)) continue;
      // "List what's due tomorrow" is a task; "Call Sam tomorrow at 9" has a when.
      if (tail.date && !timeish(tail) && !timeish(read) && !tail.part) continue;
      // "…due on Fridays" alone belongs to the task once the start already said when.
      if ((dayish(read) || timeish(read) || read.month) && /[,;:]\s*$/.test(whole.slice(0, whole.length - read.rest.length))) break;
      read = { ...tail, ...Object.fromEntries(Object.entries(read).filter(([key, value]) => value !== undefined && !(key === "times" && !read.times.length))) } as WhenRead;
      task = words.slice(0, from).join(" ");
      break;
    }
  }
  if (!dayish(read) && !timeish(read) && !read.month) return { error: "Say when first, like “Every weekday at 9, …” or “Tomorrow at 15:00, …”." };
  const when = settle(read, now);
  if ("error" in when) return when;
  let prompt = task.replace(/^[\s,.;:–—-]+|[\s,;:–—-]+$/g, "").replace(/^(?:then|and)\s+/i, "");
  if (!prompt) return { error: "Say what to do after when, like “Every weekday at 9, list the PRs waiting on me”." };
  if (remind) prompt = `Remind me ${/^(?:to|that|about)\b/i.test(prompt) ? prompt : `about ${prompt}`}`;
  return { ...when, prompt: prompt[0]!.toUpperCase() + prompt.slice(1) };
}

const short = (at: string) => at.replace(/^0(\d)/, "$1");
const ordinal = (day: number) => `${day}${day % 10 === 1 && day !== 11 ? "st" : day % 10 === 2 && day !== 12 ? "nd" : day % 10 === 3 && day !== 13 ? "rd" : "th"}`;
const oftenWords = (minutes: number) => minutes % 60 ? `${minutes} minutes` : minutes === 60 ? "hour" : `${minutes / 60} hours`;

/// "Weekdays · 8:30", "Every day · 9:00 and 17:00", "Every 2 hours · 9:00 to 17:00", "First Monday of the month · 9:00", "Once, Dec 24 · 15:00".
export function whenWords(when: RoutineWhen): string {
  const days = [...when.days].sort().join(",");
  const [, month, date] = (when.date ?? "").split("-").map(Number);
  const word = when.date ? `Once, ${MONTH_WORDS[month! - 1]} ${date}`
    : when.nth ? `${NTH_WORDS[when.nth]} ${DAYS_WORDS[when.days[0]!]!.slice(0, -1)} of the month`
    : when.monthly ? when.monthly === -1 ? "Last day of the month" : `The ${ordinal(when.monthly)} of the month`
    : days === "0,1,2,3,4,5,6" ? "Every day" : days === "1,2,3,4,5" ? "Weekdays" : days === "0,6" ? "Weekends"
    : when.days.length === 1 ? DAYS_WORDS[when.days[0]!]
    : when.days.length === 6 ? `Every day but ${DAYS_WORDS[EVERY_DAY.find((day) => !when.days.includes(day))!]!.slice(0, -1)}`
    : [...when.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((index) => DAY_WORDS[index]).join(", ");
  if (when.every) {
    const hours = when.at === "00:00" && when.until === "23:59" ? "" : `${short(when.at)} to ${short(when.until ?? "23:59")}`;
    return word === "Every day" ? [`Every ${oftenWords(when.every)}`, hours].filter(Boolean).join(" · ") : `${word} · every ${oftenWords(when.every)}${hours && `, ${hours}`}`;
  }
  const times = [when.at, ...when.more ?? []].map(short);
  return `${word} · ${times.length > 1 ? `${times.slice(0, -1).join(", ")} and ${times.at(-1)}` : times[0]}`;
}

/// Whether it runs more than once in a day; those runs share the day's chat.
export const severalADay = (when: RoutineWhen) => Boolean(when.every || when.more?.length);

function runsOn(when: RoutineWhen, day: Date): boolean {
  if (when.date) return dateOf(day) === when.date;
  const date = day.getDate(), last = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate();
  if (when.nth) return day.getDay() === when.days[0] && (when.nth === -1 ? date + 7 > last : Math.ceil(date / 7) === when.nth);
  // The 31st of a shorter month is its last day.
  if (when.monthly) return date === (when.monthly === -1 ? last : Math.min(when.monthly, last));
  return when.days.includes(day.getDay());
}

/// The times it is due on a day, in order. Hours that run past midnight ("from 22:00 to 6:00") belong to the day they start on.
function slotsOn(when: RoutineWhen, day: Date): Date[] {
  if (!runsOn(when, day)) return [];
  const start = minutesOf(when.at);
  let minutes = [when.at, ...when.more ?? []].map(minutesOf);
  if (when.every) {
    const span = (minutesOf(when.until ?? "23:59") - start + 1440) % 1440;
    minutes = Array.from({ length: Math.floor(span / when.every) + 1 }, (_, index) => start + index * when.every!);
  }
  return minutes.map((minute) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minute));
}

const DAYS_AROUND = (when: RoutineWhen) => when.monthly || when.nth ? 63 : 8;
function days(when: RoutineWhen, now: Date, direction: 1 | -1): Date[] {
  if (when.date) { const [year, month, date] = when.date.split("-").map(Number) as [number, number, number]; return [new Date(year, month - 1, date)]; }
  // A day's hours can run past midnight, so looking ahead starts from yesterday.
  const from = direction === 1 ? -1 : 0;
  return Array.from({ length: DAYS_AROUND(when) + 1 - from }, (_, index) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + direction * (index + from)));
}

/// The latest time this routine was due at or before `now`, in local time.
export function lastSlot(when: RoutineWhen, now: Date): Date | null {
  for (const day of days(when, now, -1)) {
    const slot = slotsOn(when, day).filter((at) => at.getTime() <= now.getTime()).at(-1);
    if (slot) return slot;
  }
  return null;
}

export function nextSlot(when: RoutineWhen, now: Date): Date | null {
  for (const day of days(when, now, 1)) {
    const slot = slotsOn(when, day).find((at) => at.getTime() > now.getTime());
    if (slot) return slot;
  }
  return null;
}
