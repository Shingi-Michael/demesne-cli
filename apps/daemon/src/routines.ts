import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Routine, RoutineReading, RoutineRun, RoutineWhen } from "@demesne/protocol";
import { lastSlot, nextSlot, parseRoutine, severalADay, whenWords } from "./routine-when.ts";

/// Routines: chats that start on their own. Each is one sentence, "Every
/// weekday at 8:30, summarize what changed overnight": when, then
/// what. At its time the daemon opens a chat in the routine's project with
/// the what as its first message, whether or not a window is open.

/// A slot missed while the computer slept still runs when it wakes, within
/// this long; older ones wait for the next.
const LATE_HOURS = 12;
const RUNS_KEPT = 20;
/// Deleted routines kept in memory, so a delete can be undone.
const DELETED_KEPT = 20;

export interface RoutinesHost {
  trusted(workspace: string): boolean;
  /// Asks the routine's prompt in a chat of its own, or in `chat` when one is given.
  start(routine: Routine, chat?: string): { sessionId: string; turnId: string };
  /// How a run went and what it said, read from its chat.
  look(run: RoutineRun): Pick<RoutineRun, "state" | "said">;
}

const localDay = (at: string | number) => new Date(at).toDateString();
/// The when alone, so an edit leaves nothing of the old one behind.
const whenOf = ({ days, at, more, every, until, monthly, nth, date }: RoutineWhen): RoutineWhen =>
  ({ days, at, ...(more ? { more } : {}), ...(every ? { every, until } : {}), ...(monthly ? { monthly } : {}), ...(nth ? { nth } : {}), ...(date ? { date } : {}) });

export class Routines {
  private items: Routine[];
  private readonly deleted = new Map<string, { routine: Routine; index: number }>();
  constructor(private readonly file: string, private readonly host: RoutinesHost, private readonly now = () => Date.now()) {
    try {
      const saved = JSON.parse(readFileSync(file, "utf8")) as { routines?: Routine[] };
      this.items = Array.isArray(saved.routines) ? saved.routines : [];
    } catch { this.items = []; }
  }

  list(): Routine[] {
    return this.items.map((routine) => this.view(routine));
  }
  private view(routine: Routine): Routine {
    return {
      ...routine,
      when: whenWords(routine),
      next: nextSlot(routine, new Date(this.now()))?.toISOString() ?? null,
      runs: routine.runs.map((run) => ({ ...run, ...this.host.look(run) })),
    };
  }

  /// How a sentence would be read, without keeping it.
  read(text: string): RoutineReading {
    const now = new Date(this.now()), parsed = parseRoutine(text, now);
    if ("error" in parsed) return parsed;
    return { when: whenWords(parsed), prompt: parsed.prompt, next: nextSlot(parsed, now)?.toISOString() ?? null, ...(parsed.date ? { once: true } : {}) };
  }

  /// A routine written in the assistant's chat runs there: `assistant` keeps
  /// it to that one chat, whatever folder the chat is in.
  add(text: string, workspace: string | null, assistant = false): Routine | { error: string } {
    const parsed = parseRoutine(text, new Date(this.now()));
    if ("error" in parsed) return parsed;
    if (assistant) workspace = null;
    if (workspace && !this.host.trusted(workspace)) return { error: "Trust this folder before giving it routines." };
    const routine: Routine = { id: crypto.randomUUID(), text: text.trim(), prompt: parsed.prompt, ...whenOf(parsed), workspace, ...(assistant ? { assistant: true } : {}), on: true, createdAt: new Date(this.now()).toISOString(), runs: [] };
    this.items.push(routine);
    this.save();
    return this.view(routine);
  }

  /// Writes a routine's sentence again; its runs stay. One that was over
  /// (it ran once, or missed its time) is on again.
  edit(id: string, text: string): Routine | { error: string } | null {
    const index = this.items.findIndex((item) => item.id === id), old = this.items[index];
    if (!old) return null;
    const parsed = parseRoutine(text, new Date(this.now()));
    if ("error" in parsed) return parsed;
    const { id: _, text: _text, prompt: _prompt, workspace, assistant, on, createdAt, runs } = old;
    const routine: Routine = { id, text: text.trim(), prompt: parsed.prompt, ...whenOf(parsed), workspace, ...(assistant ? { assistant } : {}), on: on || Boolean(old.date), createdAt, resumedAt: new Date(this.now()).toISOString(), runs };
    this.items[index] = routine;
    this.save();
    return this.view(routine);
  }

  set(id: string, on: boolean): Routine | { error: string } | null {
    const routine = this.items.find((item) => item.id === id);
    if (!routine) return null;
    if (on && routine.date && !nextSlot(routine, new Date(this.now()))) return { error: "Its time has passed. Change when it runs to turn it on again." };
    routine.on = on;
    // Turning one back on starts from now, not from the slots it was off for.
    if (on) { routine.resumedAt = new Date(this.now()).toISOString(); delete routine.missed; }
    this.save();
    return this.view(routine);
  }

  remove(id: string): boolean {
    const index = this.items.findIndex((item) => item.id === id);
    if (index < 0) return false;
    this.deleted.set(id, { routine: this.items[index]!, index });
    if (this.deleted.size > DELETED_KEPT) this.deleted.delete(this.deleted.keys().next().value!);
    this.items.splice(index, 1);
    this.save();
    return true;
  }

  /// Puts a deleted routine back where it was, for as long as the daemon runs.
  restore(id: string): boolean {
    const gone = this.deleted.get(id);
    if (!gone) return false;
    this.deleted.delete(id);
    this.items.splice(Math.min(gone.index, this.items.length), 0, gone.routine);
    this.save();
    return true;
  }

  /// Runs a routine now, whatever its time; its own times stay as they are.
  run(id: string): Routine | { error: string } | null {
    const routine = this.items.find((item) => item.id === id);
    if (!routine) return null;
    if (routine.workspace && !this.host.trusted(routine.workspace)) return { error: "Trust this folder before running its routines." };
    const last = routine.runs.at(-1), state = last && this.host.look(last).state;
    if (state === "working") return { error: "It's running now." };
    if (state === "needs") return { error: "Its last run waits for you. Open it first." };
    try { this.start(routine, new Date(this.now())); }
    catch (error) { return { error: error instanceof Error && error.message ? error.message : "It couldn't start." }; }
    this.save();
    return this.view(routine);
  }

  /// Starts every routine whose time has come since it last ran. Returns their ids.
  tick(): string[] {
    const now = new Date(this.now()), started: string[] = [];
    let changed = false;
    for (const routine of this.items) {
      if (!routine.on || (routine.workspace && !this.host.trusted(routine.workspace))) continue;
      const slot = lastSlot(routine, now);
      if (!slot) continue;
      const since = Math.max(...[routine.createdAt, routine.resumedAt, routine.runs.at(-1)?.at].filter((at): at is string => Boolean(at)).map(Date.parse));
      if (slot.getTime() <= since) continue;
      if (now.getTime() - slot.getTime() > LATE_HOURS * 3_600_000) {
        // A one-off has no next time to wait for.
        if (routine.date) { routine.on = false; routine.missed = true; changed = true; }
        continue;
      }
      // Every few hours, one run at a time: the next starts once the last is done.
      const last = routine.runs.at(-1);
      if (severalADay(routine) && last && ["working", "needs"].includes(this.host.look(last).state ?? "")) continue;
      try { this.start(routine, now); } catch { continue; }
      // Once is once.
      if (routine.date) routine.on = false;
      started.push(routine.id);
    }
    if (started.length || changed) this.save();
    return started;
  }

  /// A routine that runs several times a day keeps that day's runs in one
  /// chat, so twelve checks are one conversation and not twelve rows.
  private start(routine: Routine, now: Date) {
    const last = routine.runs.at(-1);
    const chat = severalADay(routine) && last && localDay(last.at) === localDay(now.getTime()) && this.host.look(last).state !== "gone" ? last.sessionId : undefined;
    const { sessionId, turnId } = this.host.start(routine, chat);
    routine.runs = [...routine.runs, { at: now.toISOString(), sessionId, turnId }].slice(-RUNS_KEPT);
    delete routine.missed;
  }

  private save() {
    mkdirSync(dirname(this.file), { recursive: true });
    const temporary = `${this.file}.tmp`;
    writeFileSync(temporary, JSON.stringify({ routines: this.items }, null, 2));
    renameSync(temporary, this.file);
  }
}
