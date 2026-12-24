/// Today (pass 299 A): a plain record of what got done in a day, across
/// every chat, thread and routine in every project. It is read from what
/// Demesne already keeps (chats, their pull requests, routine runs, lessons
/// and memory), so it makes no model calls. Home says what needs you next;
/// this says what you finished.

/// need: waits on you; ok: done or ran well; bad: stopped or failed; run: worked on, or working now.
export type DayRowState = "need" | "ok" | "bad" | "run";

export interface DayRow {
  /// The chat a row opens; empty for a routine whose chat is gone.
  sessionId: string;
  title: string;
  /// The project's folder name, or null for a plain chat.
  project: string | null;
  /// The chat's folder, so a row opens it in its own project.
  root?: string | null;
  /// One line: what came of it.
  said: string;
  /// When it happened (ISO), or null.
  at: string | null;
  state: DayRowState;
  /// Still working now.
  live?: true;
}

export interface DayLearned { text: string; from: string }

export interface DayRecord {
  /// The day, as YYYY-MM-DD on this computer.
  day: string;
  today: boolean;
  /// The day before, when anything happened before this day.
  before: string | null;
  numbers: { merged: number; waiting: number; chats: number; workMinutes: number };
  waits: DayRow[];
  done: DayRow[];
  worked: DayRow[];
  ran: DayRow[];
  learned: DayLearned[];
}

/// The day as a note to paste: a stand-up, a log, a message.
export function dayNote(record: DayRecord, heading: string): string {
  const where = (row: DayRow) => row.project ? ` (${row.project})` : "";
  const part = (title: string, rows: DayRow[]) => rows.length ? [`${title}:`, ...rows.map((row) => `- ${row.title}${where(row)}: ${row.said}`)] : [];
  return [heading, ...part("Done", record.done), ...part("Waits on me", record.waits), ...part("Worked on", record.worked), ...part("Ran on its own", record.ran),
    ...(record.learned.length ? ["Learned:", ...record.learned.map((item) => `- ${item.text}`)] : [])].join("\n");
}
