import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import type { ProviderMessage } from "@demesne/providers";
import { MEMORY_LINE_MAX, memoryFile, parseMemory, withLines, type MemoryLine, type MemoryScope } from "./memory.ts";

/// The nightly tidy of Demesne's memory (docs/memory.md, pass 291). Once a
/// day, when a half of memory changed since it was last tidied, one short
/// model call reads its lines and says what to merge, which relative day to
/// turn into a date ("tomorrow" said on 18 Dec is 19 Dec 2026), and what no
/// longer holds. The model never rewrites the file: it names lines by number
/// and Demesne makes the changes, so every line it didn't name stays exactly
/// as it was. The file from before is kept next to it, so a bad night can be
/// put back.
///
/// It borrows the shape of the agents' sleep (sleep.ts): one small call, the
/// reply checked, a night that fails the checks keeps nothing.
///
/// Read more: https://platform.claude.com/docs/en/managed-agents/dreams (a
/// dream reads memory and writes a new version, leaving the old one) and
/// https://www.anthropic.com/research/components-of-agent-memory (why the
/// memory every chat sees should stay small and be consolidated).

export type TidyKind = "merged" | "dated" | "dropped";
export interface TidyChange { kind: TidyKind; before: string[]; after?: string; why?: string }
export interface TidyRecord {
  /// When the tidy ran (ISO).
  at: string;
  changes: TidyChange[];
  /// Set when the night before was put back.
  putBack?: string;
}
/// What is kept about a half's tidies, beside its MEMORY.md.
interface TidyState { tidiedAt: number; last: TidyRecord | null }

export const TIDY_FILE = "tidy.json";
export const BEFORE_FILE = "MEMORY.before-tidy.md";
/// A half with fewer lines has nothing worth tidying.
export const TIDY_LEAST = 3;
const DAY_MS = 86_400_000;

const tidyPath = (memory: string) => join(dirname(memory), TIDY_FILE);
const beforePath = (memory: string) => join(dirname(memory), BEFORE_FILE);

export function readTidy(memory: string | null): TidyState {
  if (!memory) return { tidiedAt: 0, last: null };
  try {
    const raw = JSON.parse(readFileSync(tidyPath(memory), "utf8")) as Partial<TidyState>;
    return { tidiedAt: typeof raw.tidiedAt === "number" ? raw.tidiedAt : 0, last: raw.last && Array.isArray(raw.last.changes) ? raw.last : null };
  } catch { return { tidiedAt: 0, last: null }; }
}
const writeTidy = (memory: string, state: TidyState) => writeFileSync(tidyPath(memory), `${JSON.stringify(state, null, 2)}\n`, "utf8");

/// Whether a half is due: it changed since its last tidy, it wasn't tidied in
/// the last 20 hours, and it's night (2 to 6 am) or nothing has been learned
/// for six hours (a Mac that sleeps at night still gets its tidy).
export function tidyDue(memory: string | null, now: Date): boolean {
  if (!memory || !existsSync(memory)) return false;
  const changed = statSync(memory).mtimeMs, { tidiedAt } = readTidy(memory), at = now.getTime();
  if (changed <= tidiedAt || at - tidiedAt < 20 * 3_600_000) return false;
  const hour = now.getHours();
  return (hour >= 2 && hour < 6) || at - changed > 6 * 3_600_000;
}

/// A few facts about the project, so the tidy can tell a line the code no
/// longer agrees with ("tests run with vitest" when package.json says bun test).
export function projectFacts(root: string): string[] {
  const facts: string[] = [];
  try {
    const names = readdirSync(root).filter((name) => !name.startsWith(".") || name === ".github").sort().slice(0, 60);
    facts.push(`Top-level files: ${names.join(", ")}`);
  } catch {}
  try {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as Record<string, unknown>;
    const keys = (value: unknown) => value && typeof value === "object" ? Object.keys(value).slice(0, 60).join(", ") : "";
    const scripts = pkg.scripts && typeof pkg.scripts === "object" ? Object.entries(pkg.scripts as Record<string, unknown>).slice(0, 20).map(([name, run]) => `${name}: ${String(run).slice(0, 80)}`) : [];
    if (typeof pkg.packageManager === "string") facts.push(`packageManager: ${pkg.packageManager}`);
    if (scripts.length) facts.push(`package.json scripts: ${scripts.join("; ")}`);
    const deps = [keys(pkg.dependencies), keys(pkg.devDependencies)].filter(Boolean).join(", ");
    if (deps) facts.push(`Dependencies: ${deps}`);
  } catch {}
  return facts;
}

const longDay = (day: string) => {
  const date = new Date(`${day}T12:00:00`);
  return Number.isNaN(date.getTime()) ? day : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

/// The ask for one half's tidy.
export function tidyMessages(scope: MemoryScope, lines: MemoryLine[], today: string, project?: { name: string; facts: string[] }): ProviderMessage[] {
  const half = scope === "you" ? "how the person likes to work (it goes with them to every project)" : `facts about the project ${project?.name ?? ""}`.trim();
  return [
    { role: "system", content: `You tidy a short memory of ${half}. Each line was learned on the day shown. Reply with JSON only, no code fence:\n{"changes": [{"kind": "merge", "lines": [2, 5], "text": "one line that says both"}, {"kind": "date", "line": 3, "text": "the line with its relative day made a date"}, {"kind": "drop", "line": 4, "why": "a few words on why it no longer holds"}]}\nmerge: two or more lines that say the same thing or the same rule, as one short line in the same voice.\ndate: a line with \"today\", \"tomorrow\", \"next week\", \"until Friday\" and the like; write the date from the day it was learned (e.g. 19 Dec 2026).\ndrop: a line that is said again by a newer line, that contradicts a newer line, that is about a day already past, or that the project facts show is no longer true.\nLeave every other line alone; most nights change nothing, and {"changes": []} is a fine answer. Never invent anything. Lines under ${MEMORY_LINE_MAX} characters, no brackets. Today is ${longDay(today)}.` },
    { role: "user", content: [
      "Memory:",
      ...lines.map((line, index) => `${index + 1}. ${line.text}${line.day ? ` (learned ${longDay(line.day)})` : ""}`),
      ...(project?.facts.length ? ["", "Project facts, from its files now:", ...project.facts.map((fact) => `- ${fact}`)] : []),
    ].join("\n") },
  ];
}

const clean = (text: unknown, max: number) => typeof text === "string" ? text.replace(/[()[\]{}]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "";

/// The memory after the model's changes, and what changed; null when the
/// reply isn't a tidy or fails a check. A line can only be named once, and a
/// night can't drop more than a third of the lines, so a confused reply can't
/// empty the memory.
export function applyTidy(lines: MemoryLine[], reply: string | null): { lines: MemoryLine[]; changes: TidyChange[] } | null {
  if (!reply) return null;
  const start = reply.indexOf("{"), end = reply.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let raw: unknown;
  try { raw = JSON.parse(reply.slice(start, end + 1)); } catch { return null; }
  const asked = raw && typeof raw === "object" && Array.isArray((raw as { changes?: unknown }).changes) ? (raw as { changes: unknown[] }).changes : null;
  if (!asked) return null;
  const used = new Set<number>(), valid = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= lines.length && !used.has((n as number) - 1);
  const next: (MemoryLine | null)[] = [...lines], changes: TidyChange[] = [];
  let dropped = 0;
  for (const item of asked) {
    if (!item || typeof item !== "object") return null;
    const change = item as Record<string, unknown>;
    if (change.kind === "merge") {
      const picked = Array.isArray(change.lines) ? [...new Set(change.lines)] : [];
      const text = clean(change.text, MEMORY_LINE_MAX);
      if (picked.length < 2 || !text || !picked.every(valid)) return null;
      const at = (picked as number[]).map((n) => n - 1).sort((a, b) => a - b);
      at.forEach((index) => used.add(index));
      const newest = lines[at.at(-1)!]!;
      at.forEach((index) => { next[index] = null; });
      next[at.at(-1)!] = { text, from: newest.from, day: newest.day };
      changes.push({ kind: "merged", before: at.map((index) => lines[index]!.text), after: text });
    } else if (change.kind === "date") {
      const text = clean(change.text, MEMORY_LINE_MAX);
      if (!valid(change.line) || !text || !/\d/.test(text)) return null;
      const index = change.line - 1;
      used.add(index);
      if (text === lines[index]!.text) continue;
      next[index] = { ...lines[index]!, text };
      changes.push({ kind: "dated", before: [lines[index]!.text], after: text });
    } else if (change.kind === "drop") {
      const why = clean(change.why, 120);
      if (!valid(change.line) || !why) return null;
      const index = change.line - 1;
      used.add(index);
      next[index] = null;
      dropped++;
      changes.push({ kind: "dropped", before: [lines[index]!.text], why });
    } else return null;
  }
  if (dropped > Math.max(1, Math.floor(lines.length / 3))) return null;
  return { lines: next.filter((line): line is MemoryLine => Boolean(line)), changes };
}

export type TidyCall = (messages: ProviderMessage[]) => Promise<string | null>;

/// Tidies one half now. The file from before is kept beside it.
export async function tidyHalf(memory: string, scope: MemoryScope, call: TidyCall, now: Date, root?: string): Promise<TidyRecord | null> {
  const before = readFileSync(memory, "utf8"), lines = parseMemory(before), state = readTidy(memory);
  const done = (record: TidyRecord | null) => { writeTidy(memory, { tidiedAt: now.getTime(), last: record ?? state.last }); return record; };
  if (lines.length < TIDY_LEAST) return done(null);
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const reply = await call(tidyMessages(scope, lines, today, root ? { name: basename(root), facts: projectFacts(root) } : undefined));
  // A reply that never came (offline, no model) tries again later; one that fails the checks waits for tomorrow.
  if (reply === null) return null;
  const tidied = applyTidy(lines, reply);
  if (!tidied || !tidied.changes.length) return done(null);
  // Learned while the model was thinking: keep the newer file and try another night.
  if (readFileSync(memory, "utf8") !== before) return null;
  writeFileSync(beforePath(memory), before, "utf8");
  writeFileSync(memory, withLines(before, tidied.lines, scope), "utf8");
  return done({ at: now.toISOString(), changes: tidied.changes });
}

/// Puts back the file from before the last tidy. False when there is nothing to put back.
export function putBackTidy(memory: string | null, now = new Date()): boolean {
  if (!memory) return false;
  const state = readTidy(memory), before = beforePath(memory);
  if (!state.last || state.last.putBack || !existsSync(before)) return false;
  writeFileSync(memory, readFileSync(before, "utf8"), "utf8");
  // Counted as tidied now, so the next tidy waits for something new to be learned.
  writeTidy(memory, { tidiedAt: Date.now() + 1000, last: { ...state.last, putBack: now.toISOString() } });
  return true;
}

/// Each minute or so: tidies the "you" half and each project you worked in
/// lately, one at a time, when it's due.
export class MemoryTidy {
  private busy = false;
  constructor(private readonly options: { roots: () => string[]; call: TidyCall; home?: string; now?: () => Date }) {}

  async tick(): Promise<TidyRecord[]> {
    if (this.busy) return [];
    this.busy = true;
    const now = this.options.now?.() ?? new Date(), home = this.options.home ?? homedir(), done: TidyRecord[] = [];
    try {
      const halves: [MemoryScope, string | null, string | undefined][] = [["you", memoryFile("you", undefined, home), undefined]];
      for (const root of new Set(this.options.roots())) if (root.replace(/[\\/]+$/, "") !== home.replace(/[\\/]+$/, "")) halves.push(["project", memoryFile("project", root, home), root]);
      for (const [scope, path, root] of halves) {
        if (!tidyDue(path, now)) continue;
        const record = await tidyHalf(path!, scope, this.options.call, now, root).catch(() => null);
        if (record) done.push(record);
      }
    } finally { this.busy = false; }
    return done;
  }
}

/// The last tidy, for Settings and the morning pill: null when there is none
/// or it was more than a week ago.
export function lastTidy(memory: string | null, now = Date.now()): TidyRecord | null {
  const last = readTidy(memory).last;
  return last && now - Date.parse(last.at) < 7 * DAY_MS ? last : null;
}
