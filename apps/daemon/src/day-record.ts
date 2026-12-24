import { firstSentence, type DayLearned, type DayRecord, type DayRow, type DayRowState, type RoutineRun, type SessionPullRequest } from "@demesne/protocol";

/// Today (pass 299 A): the day's record, built from what Demesne keeps. No
/// model calls: every line is a chat's own last answer, a pull request's
/// state from gh, a routine run's line, or a lesson or memory line written
/// that day.
///
/// Read more: https://www.atlassian.com/agile/scrum/standups (the done,
/// doing, blocked shape it follows) and
/// https://www.nngroup.com/articles/progressive-disclosure/ (a summary
/// first, the rows behind it).

export interface DayChat {
  id: string;
  title: string;
  /// The project's folder name, or null for a plain chat.
  project: string | null;
  /// The chat's own folder (a plain chat's is the plain chats home).
  root: string | null;
  archived: boolean;
}

export interface DayTurn { sessionId: string; status: string; createdAt: string; completedAt: string | null; fromRoutine: string | null; said: string; files: string[] }

export interface DayInput {
  day: string;
  today: boolean;
  before: string | null;
  /// The day as local times: from its midnight to the next.
  from: number;
  to: number;
  chats: DayChat[];
  turns: DayTurn[];
  /// Each chat's pull request, as gh last said.
  pullRequests: Map<string, SessionPullRequest>;
  /// What a chat waits on now ("Wants to run git push"); only for today.
  asks: Map<string, string>;
  routines: Array<{ title: string; project: string | null; runs: RoutineRun[] }>;
  lessons: DayLearned[];
  memory: DayLearned[];
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const newestFirst = (a: DayRow, b: DayRow) => (b.at ?? "").localeCompare(a.at ?? "");

/// What an open pull request waits for, in a few words.
export function waitsFor(pr: SessionPullRequest): string {
  const failed = pr.checks.find((check) => check.state === "failed");
  if (failed) return `one check fails: ${failed.name}`;
  if (pr.checks.some((check) => check.state === "running")) return "checks running";
  if (pr.notes.at(-1)?.state === "changes requested") return "changes asked for";
  if (pr.draft) return "still a draft";
  const passed = pr.checks.length > 0 && pr.checks.every((check) => check.state === "passed" || check.state === "skipped");
  return passed ? "tests pass, ready to merge" : "ready to merge";
}

export function dayRecord(input: DayInput): DayRecord {
  const inDay = (at: string | null | undefined) => Boolean(at) && Date.parse(at!) >= input.from && Date.parse(at!) < input.to;
  const byChat = new Map<string, DayTurn[]>();
  for (const turn of input.turns) if (!turn.fromRoutine) byChat.set(turn.sessionId, [...(byChat.get(turn.sessionId) ?? []), turn]);
  // A routine's chat shows once, under what ran on its own.
  const routineChats = new Set(input.routines.flatMap((routine) => routine.runs.map((run) => run.sessionId)));
  const waits: DayRow[] = [], done: DayRow[] = [], worked: DayRow[] = [];
  for (const chat of input.chats) {
    if (routineChats.has(chat.id)) continue;
    const turns = byChat.get(chat.id) ?? [], pr = input.pullRequests.get(chat.id), ask = input.today ? input.asks.get(chat.id) : undefined;
    const last = turns.at(-1), at = last?.completedAt ?? last?.createdAt ?? null;
    const row = (state: DayRowState, said: string, when: string | null, live = false): DayRow => ({ sessionId: chat.id, title: chat.title, project: chat.project, root: chat.root, said, at: when, state, ...(live ? { live: true as const } : {}) });
    if (ask && !chat.archived) { waits.push(row("need", ask, at)); continue; }
    // An open pull request waits on you: today every one does, and on a day
    // gone by the ones its chat worked on.
    if (pr?.state === "open" && !chat.archived && (input.today || turns.length)) { waits.push(row("need", `Pull request ${pr.number} · ${waitsFor(pr)}`, at ?? pr.createdAt)); continue; }
    const answer = [...turns].reverse().map((turn) => firstSentence(turn.said, 24)).find(Boolean);
    if (pr?.state === "merged" && inDay(pr.mergedAt)) { done.push(row("ok", [`Merged pull request ${pr.number}`, answer].filter(Boolean).join(" · "), pr.mergedAt)); continue; }
    if (!turns.length) continue;
    const files = new Set(turns.flatMap((turn) => turn.files)).size;
    const running = turns.some((turn) => turn.status === "running" || turn.status === "queued");
    const stopped = !running && (last!.status === "failed" || last!.status === "cancelled" || last!.status === "interrupted");
    const said = [turns.length > 1 ? plural(turns.length, "turn") : "", stopped ? "Stopped before it finished" : answer ?? "No answer yet", files ? plural(files, "file") : ""].filter(Boolean).join(" · ");
    worked.push(row(stopped ? "bad" : "run", said, running ? null : at, running));
  }
  const ran: DayRow[] = [];
  for (const routine of input.routines) for (const run of routine.runs) {
    if (!inDay(run.at)) continue;
    const state: DayRowState = run.state === "done" ? "ok" : run.state === "needs" ? "need" : run.state === "working" ? "run" : run.state === "failed" || run.state === "stopped" ? "bad" : "run";
    const said = run.said ? (run.state === "failed" ? `Stopped: ${run.said}` : run.said) : run.state === "working" ? "Working now" : run.state === "gone" ? "Its chat was deleted" : "Finished";
    ran.push({ sessionId: run.state === "gone" ? "" : run.sessionId, title: routine.title, project: routine.project, said, at: run.at, state, ...(run.state === "working" ? { live: true as const } : {}) });
  }
  const minutes = input.turns.reduce((sum, turn) => {
    const end = turn.completedAt ? Date.parse(turn.completedAt) : Math.min(Date.now(), input.to);
    return sum + Math.max(0, end - Date.parse(turn.createdAt)) / 60_000;
  }, 0);
  return {
    day: input.day, today: input.today, before: input.before,
    numbers: { merged: done.length, waiting: waits.length, chats: byChat.size, workMinutes: Math.round(minutes) },
    // Working rows (no time yet) first, then newest.
    waits: waits.sort(newestFirst), done: done.sort(newestFirst), worked: worked.sort((a, b) => Number(Boolean(b.live)) - Number(Boolean(a.live)) || newestFirst(a, b)), ran: ran.sort(newestFirst),
    learned: [...input.lessons, ...input.memory].slice(0, 12),
  };
}

/// A local day as YYYY-MM-DD, and its midnight to the next.
export const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export function dayBounds(day: string): { from: number; to: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const from = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (dayKey(from) !== day) return null;
  const to = new Date(from); to.setDate(to.getDate() + 1);
  return { from: from.getTime(), to: to.getTime() };
}
