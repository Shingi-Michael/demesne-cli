import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { isRecord } from "@demesne/protocol";

/// Lessons from failures (Reflexion): when a check fails and the chat then
/// fixes it, or the person turns a change down, the model writes one short
/// lesson tied to its cause: the files it concerns and the check that caught
/// it. The lesson comes back the next time similar work starts: when a chat
/// reads, edits or runs something it is tied to, or when a new chat's ask
/// shares its words.
///
/// Demesne doesn't write the lesson itself. It notices the moment (a check
/// that failed in this chat passes now; a change was denied; a reviewer
/// asked for changes) and asks the model, which knows the cause, to keep it
/// with remember (learned: "lesson"). A fix that needed no lesson (a typo)
/// keeps nothing.
///
/// Lessons live with the project's memory, in .demesne/memory/LESSONS.md,
/// one line each with its ties in brackets. Edit or delete them freely.
///
/// Read more: https://arxiv.org/abs/2303.11366 (Reflexion: agents that write
/// a verbal lesson after a failure and read it on the next try) and
/// https://arxiv.org/abs/2308.10144 (ExpeL: lessons pulled from many tries,
/// recalled by how similar the new task is).

export interface Lesson {
  text: string;
  /// Paths, folders or globs (src/**/*.ts) the lesson is about.
  files: string[];
  /// The check that caught it, as it is run ("bun test", "tsc").
  check: string;
  /// What happened: "bun test failed", "edit turned down".
  after: string;
  day: string;
}

export const LESSONS_FILE = join(".demesne", "memory", "LESSONS.md");
export const LESSONS_KEPT = 40;
export const LESSON_MAX = 240;
/// Lessons a chat is given at its start, from the words of its first ask.
const AT_START = 4;
const HEADER = "# Lessons\n\nWhat Demesne learned from checks that failed and changes that were turned down. Each comes back when work touches what it is tied to. Edit or delete lines freely.\n";

export function lessonsFile(workspaceRoot: string | undefined, home = homedir()): string {
  return join(workspaceRoot ?? home, LESSONS_FILE);
}

const LINE = /^\s*[-*]\s+(.+?)\s*$/;
const FIELD = /\s*\[(files|check|after):\s*([^\]]*)\]\s*$/;
const DAY = /\s*\[(\d{4}-\d{2}-\d{2})\]\s*$/;
const clean = (text: string, max: number) => text.replace(/\s+/g, " ").replace(/[[\]]/g, "").trim().slice(0, max);

export function parseLessons(content: string): Lesson[] {
  const out: Lesson[] = [];
  for (const raw of content.split("\n")) {
    let rest = LINE.exec(raw)?.[1];
    if (!rest) continue;
    const lesson: Lesson = { text: "", files: [], check: "", after: "", day: "" };
    for (;;) {
      const day = DAY.exec(rest);
      if (day) { lesson.day = day[1]!; rest = rest.slice(0, day.index); continue; }
      const field = FIELD.exec(rest);
      if (!field) break;
      const value = field[2]!.trim();
      if (field[1] === "files") lesson.files = value.split(",").map((path) => path.trim()).filter(Boolean);
      else if (field[1] === "check") lesson.check = value;
      else lesson.after = value;
      rest = rest.slice(0, field.index);
    }
    lesson.text = rest.trim();
    if (lesson.text) out.push(lesson);
  }
  return out;
}

export function lessonLine(lesson: Lesson): string {
  return `- ${lesson.text}${lesson.files.length ? ` [files: ${lesson.files.join(", ")}]` : ""}${lesson.check ? ` [check: ${lesson.check}]` : ""}`
    + `${lesson.after ? ` [after: ${lesson.after}]` : ""}${lesson.day ? ` [${lesson.day}]` : ""}`;
}

export function readLessons(path: string): Lesson[] {
  if (!existsSync(path)) return [];
  try { return parseLessons(readFileSync(path, "utf8")); } catch { return []; }
}

const key = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function write(path: string, before: string, lessons: Lesson[]): void {
  const kept = before.split("\n").filter((raw) => !LINE.test(raw)).join("\n").replace(/\s+$/, "");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${kept || HEADER.trimEnd()}\n\n${lessons.map(lessonLine).join("\n")}\n`, "utf8");
}

/// Keeps a lesson. The same words again replace the old line (its ties may
/// have grown); the oldest go past LESSONS_KEPT.
export function addLesson(path: string, input: { text: string; files?: readonly string[]; check?: string; after?: string }, day: string): { saved: boolean; lesson: Lesson } {
  const lesson: Lesson = {
    text: clean(input.text.replace(/^[-*]\s+/, ""), LESSON_MAX),
    files: [...new Set((input.files ?? []).map((path) => clean(path, 160).replace(/^\.\//, "").replace(/,/g, "")).filter(Boolean))].slice(0, 8),
    check: clean(input.check ?? "", 80),
    after: clean(input.after ?? "", 80),
    day,
  };
  if (!lesson.text) return { saved: false, lesson };
  const before = existsSync(path) ? readFileSync(path, "utf8") : "";
  const lessons = parseLessons(before);
  const had = lessons.findIndex((old) => key(old.text) === key(lesson.text));
  if (had >= 0) {
    const old = lessons.splice(had, 1)[0]!;
    lesson.files = [...new Set([...old.files, ...lesson.files])].slice(0, 8);
    lesson.check ||= old.check;
    lesson.after ||= old.after;
  }
  lessons.push(lesson);
  write(path, before, lessons.slice(-LESSONS_KEPT));
  return { saved: true, lesson };
}

export function forgetLesson(path: string, words: string): { forgotten: boolean; text?: string; left: string[] } {
  const lessons = readLessons(path);
  const wanted = key(words);
  let at = lessons.findIndex((lesson) => key(lesson.text) === wanted);
  if (at < 0 && wanted) {
    const holding = lessons.map((lesson, index) => key(lesson.text).includes(wanted) ? index : -1).filter((index) => index >= 0);
    if (holding.length === 1) at = holding[0]!;
  }
  if (at < 0) return { forgotten: false, left: lessons.map((lesson) => lesson.text) };
  const [gone] = lessons.splice(at, 1);
  write(path, readFileSync(path, "utf8"), lessons);
  return { forgotten: true, text: gone!.text, left: lessons.map((lesson) => lesson.text) };
}

const slash = (path: string) => path.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");

/// A path a lesson is tied to: the same file, a folder it is in, or a glob it matches.
export function pathMatches(pattern: string, path: string): boolean {
  const want = slash(pattern), have = slash(path);
  if (!want || !have) return false;
  if (/[*?{[]/.test(want)) {
    try { return new Bun.Glob(want).match(have); } catch { return false; }
  }
  return have === want || have.startsWith(`${want}/`);
}

const words = (text: string) => key(text).split(" ");
/// A check as the lesson names it, run again: "bun test" in "bun test apps/daemon".
export function checkMatches(check: string, command: string): boolean {
  const want = words(check).filter(Boolean), have = words(command);
  if (!want.length) return false;
  for (let at = 0; at + want.length <= have.length; at++) if (want.every((word, index) => have[at + index] === word)) return true;
  return false;
}

const STOP = new Set("about after again also before being could does doing done from have here into just like made make more most need only other over same should some still than that their them then there these they this those very what when where which while with would your".split(" "));
const meaningful = (text: string) => new Set(words(text).filter((word) => word.length >= 4 && !STOP.has(word)));

/// The lessons a new chat starts with: those sharing at least two words with
/// its first ask (a file's name counts). Read once per chat, like memory.
export function lessonsForAsk(lessons: readonly Lesson[], ask: string): Lesson[] {
  const asked = meaningful(ask);
  if (!asked.size) return [];
  const scored = lessons.map((lesson, index) => {
    const own = meaningful(`${lesson.text} ${lesson.files.map((path) => path.split("/").at(-1)!.replace(/\.\w+$/, "")).join(" ")} ${lesson.check}`);
    let shared = 0;
    for (const word of own) if (asked.has(word)) shared++;
    return { lesson, shared, index };
  }).filter((one) => one.shared >= 2);
  return scored.sort((a, b) => b.shared - a.shared || b.index - a.index).slice(0, AT_START).map((one) => one.lesson);
}

export function lessonText(lesson: Lesson): string {
  return `- ${lesson.text}${lesson.after || lesson.day ? ` (${[lesson.after && `after ${lesson.after}`, lesson.day].filter(Boolean).join(", ")})` : ""}`;
}

export function lessonsBlock(lessons: readonly Lesson[]): string | null {
  return lessons.length ? `# Lessons for this work\n\nFrom earlier failures in this project that touch what was asked. Keep them in mind; they are not evidence about the code as it is now.\n${lessons.map(lessonText).join("\n")}` : null;
}

/// What the instructions say about lessons. Fixed for every chat.
export const LESSON_GUIDANCE = "Learn from failures: when Demesne tells you a check that failed now passes, or that a change was turned down, and the cause is worth knowing before similar work (not a typo), call remember with learned: \"lesson\": rule = the cause and what to do instead, in one line; files = the paths or globs it concerns; check = the command that caught it. Don't mention it. A lesson that comes back with a tool result is from an earlier chat: follow it unless what you see now says otherwise.";

/// A check a chat ran and how it went: the name to match it by, and whether it passed.
export interface CheckRun { name: string; passed: boolean; detail: string }

const CHECK_WORDS = /\b(test|tests|spec|check|lint|eslint|biome|tsc|typecheck|type-check|build|vet|clippy|pytest|jest|vitest|mypy|ruff)\b/;
const short = (text: string, max = 140) => text.replace(/\s+/g, " ").trim().slice(0, max);

function parsed(result: string): Record<string, unknown> | null {
  try { const value = JSON.parse(result) as unknown; return isRecord(value) ? value : null; } catch { return null; }
}

/// The check a tool call was, if it was one, and how it went.
export function checkRun(toolName: string, input: unknown, result: string): CheckRun | null {
  if (result.startsWith("Error:")) return null;
  const out = parsed(result);
  if (!out) return null;
  if (toolName === "run_tests") {
    const command = typeof out.command === "string" ? out.command.split(" ").slice(0, 2).join(" ") : "tests";
    const failures = Array.isArray(out.failures) ? out.failures : [];
    const first = isRecord(failures[0]) ? `${String(failures[0].name ?? "")}: ${String(failures[0].message ?? "")}` : "";
    return { name: command, passed: out.ok === true, detail: short(first || (typeof out.tail === "string" ? out.tail.split("\n").at(-1)! : "")) };
  }
  if (toolName === "run_command" && isRecord(input) && Array.isArray(input.argv) && typeof out.exitCode === "number") {
    if (input.background === true) return null;
    const argv = input.argv.filter((part): part is string => typeof part === "string");
    const command = argv.map((part) => part.split("/").at(-1)!).join(" ");
    if (!CHECK_WORDS.test(command)) return null;
    const errors = typeof out.stderr === "string" && out.stderr.trim() ? out.stderr : typeof out.stdout === "string" ? out.stdout : "";
    return { name: checkName(argv), passed: out.exitCode === 0 && out.timedOut !== true, detail: short(errors.trim().split("\n").at(-1) ?? "") };
  }
  if (toolName === "ship" && typeof out.status === "string") {
    const failed = isRecord(out.checks) && Array.isArray(out.checks.failed) ? out.checks.failed.map(String) : [];
    if (out.status === "checks_failed") return { name: "pull request checks", passed: false, detail: short(failed.join(", ")) };
    if (out.status === "ready" || out.status === "merged") return { name: "pull request checks", passed: true, detail: "" };
  }
  return null;
}

/// A change the person turned down, from what a tool call said: a reviewer
/// asking for changes on the pull request ship opened.
export function turnedDown(toolName: string, result: string): string | null {
  if (toolName !== "ship") return null;
  const out = parsed(result);
  return out?.status === "changes_requested" ? "a reviewer asked for changes" : null;
}

/// A command by its first words, before any path or flag: "bun test apps/x" is "bun test".
export function checkName(argv: readonly string[]): string {
  const out: string[] = [];
  for (const [index, part] of argv.entries()) {
    if (out.length === 3 || (index > 0 && /^-|[/\\.=]/.test(part))) break;
    out.push(index === 0 ? part.split(/[/\\]/).at(-1)! : part);
  }
  return out.join(" ");
}

const commandOf = (toolName: string, input: unknown): string => {
  if (!isRecord(input)) return "";
  if (toolName === "run_command" && Array.isArray(input.argv)) return input.argv.filter((part): part is string => typeof part === "string").map((part) => part.split("/").at(-1)!).join(" ");
  if (toolName === "run_tests") return "run_tests test tests";
  return "";
};

/// Per chat: the checks that failed and haven't passed since, and the lessons
/// already brought back (each comes once a chat).
export class LessonTracker {
  private readonly failing = new Map<string, Map<string, string>>();
  private readonly shown = new Map<string, Set<string>>();
  private readonly asked = new Map<string, Set<string>>();
  /// Lessons a chat started with, still to show under its first step.
  private readonly startBack = new Map<string, Lesson[]>();

  constructor(private readonly home = homedir()) {}

  private seen(sessionId: string): Set<string> {
    let set = this.shown.get(sessionId);
    if (!set) { set = new Set(); this.shown.set(sessionId, set); }
    for (const id of this.shown.keys()) { if (this.shown.size <= 256) break; this.shown.delete(id); this.failing.delete(id); this.asked.delete(id); this.startBack.delete(id); }
    return set;
  }

  /// The lessons a new chat starts with, marked as shown so they don't come again.
  atStart(sessionId: string, workspaceRoot: string | undefined, ask: string): string | null {
    const picked = lessonsForAsk(readLessons(lessonsFile(workspaceRoot, this.home)), ask);
    const seen = this.seen(sessionId);
    for (const lesson of picked) seen.add(key(lesson.text));
    if (picked.length) this.startBack.set(sessionId, picked); else this.startBack.delete(sessionId);
    return lessonsBlock(picked);
  }

  /// A lesson the chat just kept is already known to it.
  kept(sessionId: string, text: string): void { this.seen(sessionId).add(key(text)); }

  /// What goes back to the model with a tool's result, after it: lessons tied
  /// to what it touched, and a nudge when a check that failed here passes now.
  after(sessionId: string, workspaceRoot: string | undefined, toolName: string, input: unknown, paths: readonly string[], result: string): { text: string; back: Lesson[] } {
    const parts: string[] = [];
    const run = checkRun(toolName, input, result);
    if (run) {
      const failing = this.failing.get(sessionId) ?? new Map<string, string>();
      this.failing.set(sessionId, failing);
      if (!run.passed) failing.set(run.name, run.detail);
      else if (failing.has(run.name)) {
        const detail = failing.get(run.name)!;
        failing.delete(run.name);
        parts.push(`Lesson? ${run.name} failed earlier in this chat${detail ? ` (${detail})` : ""} and passes now. If what caused it is worth knowing before similar work, keep it: remember with learned: "lesson", files, and check: "${run.name}".`);
      }
    }
    const down = turnedDown(toolName, result);
    if (down) parts.push(rejectedNudge(down));
    const command = commandOf(toolName, input);
    const lessons = paths.length || command ? readLessons(lessonsFile(workspaceRoot, this.home)) : [];
    const seen = this.seen(sessionId);
    const back = lessons.filter((lesson) => !seen.has(key(lesson.text))
      && (lesson.files.some((pattern) => paths.some((path) => pathMatches(pattern, path))) || (command && checkMatches(lesson.check, command))));
    const shown = back.slice(-3);
    for (const lesson of shown) seen.add(key(lesson.text));
    if (shown.length) parts.push(`Lesson${shown.length > 1 ? "s" : ""} from earlier work here:\n${shown.map(lessonText).join("\n")}`);
    // Lessons the chat started with show under its first step; the model
    // already has them, so they ride only to the window.
    const started = this.startBack.get(sessionId) ?? [];
    this.startBack.delete(sessionId);
    return { text: parts.length ? `\n\n<lesson>\n${parts.join("\n")}\n</lesson>` : "", back: [...started, ...shown].slice(0, 3) };
  }

  /// Said with a change the person turned down, once per chat.
  denied(sessionId: string): string {
    const asked = this.asked.get(sessionId) ?? new Set<string>();
    this.asked.set(sessionId, asked);
    if (asked.has("denied")) return "";
    asked.add("denied");
    return `\n\n<lesson>\n${rejectedNudge("the person turned this change down")}\n</lesson>`;
  }
}

function rejectedNudge(what: string): string {
  return `Lesson? ${what[0]!.toUpperCase()}${what.slice(1)}. If the reason is clear (now, or from what they say next) and it would hold for similar work, keep it: remember with learned: "lesson", files, and after: "change turned down".`;
}
