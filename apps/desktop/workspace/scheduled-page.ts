/// Scheduled (pass 295 A): chats that start on their own, and what came back.
/// A writing box with how the sentence is read under it; then one row per
/// routine, its last answer on the second line, what needs you first. A row
/// opens in place: its sentence to rewrite, its last runs, run now, off, delete.
///
/// Read more: https://www.nngroup.com/articles/visibility-system-status/ (say
/// what happened without being asked) and https://ui-patterns.com/patterns/ForgivingFormat
/// (write it your way; the line under it says what was understood).
import type { Routine, RoutineReading, RoutineRun } from "@demesne/protocol";
import { dayWord } from "./chats-page.ts";
import { clockWords, whenInClock } from "./clock.ts";

const h = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
const btn = (action: string, label: string, data: Record<string, unknown> = {}, className = "", more = "") =>
  `<button type="button" class="${className}" data-action="${action}" data-args="${h(JSON.stringify(data))}"${more}>${label}</button>`;
const projectWords = (path: string | null | undefined) => path ? path.replace(/[\\/]$/, "").split(/[\\/]/).at(-1) || path : "Just a chat";
const daysAhead = (date: string, now: number) => {
  const then = new Date(date), today = new Date(now);
  return Math.round((new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86_400_000);
};
/// "today", "tomorrow", the weekday, or the date once it is a week away.
const aheadWord = (date: string, now: number) => {
  const days = daysAhead(date, now);
  return days <= 0 ? "today" : days === 1 ? "tomorrow" : new Date(date).toLocaleDateString([], days < 7 ? { weekday: "long" } : { month: "short", day: "numeric" });
};
/// A when on one line, in this computer's clock: "Weekdays 9:00 am", "Every 2 hours, 9 am to 5 pm".
export const whenLine = (when: string) => {
  const line = whenInClock(when);
  return line.replace(" · ", /every \d+|every hour/i.test(line) ? ", " : " ").replace(/\b(\d+):00( [ap]m)(?= to\b|$)/g, (whole, hour: string, half: string) => / to /.test(line) ? `${hour}${half}` : whole);
};

export interface ScheduledView {
  routines: Routine[] | null;
  /// This window's project, so a run's chat opens in place or switches.
  here: string;
  /// The routine that is open.
  open: string | null;
  /// What went wrong with something pressed in the open one.
  error: string;
}

export type RowState = "need" | "bad" | "busy" | "over" | "off" | "";
export function rowState(routine: Routine): RowState {
  const last = routine.runs.at(-1)?.state;
  if (last === "needs") return "need";
  if (routine.missed || (routine.on || routine.date) && last === "failed") return "bad";
  if (last === "working") return "busy";
  return routine.on ? "" : routine.date && routine.runs.length ? "over" : "off";
}
const PLACE: Record<RowState, number> = { need: 0, bad: 1, busy: 2, "": 2, over: 3, off: 4 };
/// What needs you, then what stopped, then by when it runs next; over and off last.
export const inOrder = (routines: readonly Routine[]) => [...routines].sort((a, b) =>
  PLACE[rowState(a)] - PLACE[rowState(b)] || (a.on && b.on ? (a.next ?? "9").localeCompare(b.next ?? "9") : 0));

/// A run in one line: what it said, what it waits for, or why it stopped.
export function runSaid(run: RoutineRun): string {
  if (run.state === "working") return "Working now";
  if (run.state === "failed") return run.said ? `Stopped: ${run.said}` : "Stopped before it finished";
  if (run.state === "stopped") return "Stopped before it finished";
  if (run.state === "gone") return "Its chat was deleted";
  return run.said ?? "";
}
/// "9:01 am" today, "yesterday", "Mon", "Dec 3".
const ranAt = (run: RoutineRun, now: number) => {
  const day = dayWord(run.at, new Date(now));
  return day === "Today" ? clockWords(run.at) : day === "Yesterday" ? "yesterday" : day;
};

function nextLine(routine: Routine, now: number): string {
  if (!routine.on) return routine.missed ? "missed" : routine.date && routine.runs.length ? "ran once" : "off";
  if (!routine.next) return "";
  const day = aheadWord(routine.next, now);
  if (routine.date) return day;
  return day === "today" && (routine.every || routine.more) ? `next ${clockWords(routine.next)}` : `next ${day}`;
}

function row(routine: Routine, view: ScheduledView, now: number): string {
  const state = rowState(routine), last = routine.runs.at(-1), open = view.open === routine.id;
  const said = last ? runSaid(last) : routine.missed ? "This computer was asleep or off at its time" : routine.on ? "Hasn’t run yet" : "Turned off before it ran";
  const when = whenLine(routine.when ?? routine.at).replace(/^Once, /, ""), where = routine.assistant ? "Assistant" : projectWords(routine.workspace);
  const head = btn("routine-open", `<span class="sd-dot" aria-hidden="true"></span><span class="sd-tx"><b>${h(routine.prompt)}<em> · ${h(where)}</em></b><small>${h(said)}${last && last.state !== "working" ? `<em> · ${h(ranAt(last, now))}</em>` : ""}</small></span>`
    + `<span class="sd-when"><b>${h(when)}</b><small>${h(nextLine(routine, now))}</small></span>`, { id: routine.id }, "sd-row", ` aria-expanded="${open}" title="${h(last ? said : routine.text)}"`);
  if (!open) return `<div class="sd-item ${state}">${head}</div>`;
  const runs = [...routine.runs].reverse().slice(0, 5).map((run) => {
    const here = !routine.workspace || routine.workspace === view.here, line = `<span>${h(dayWord(run.at, new Date(now)))} ${h(clockWords(run.at))}</span><b>${h(runSaid(run))}</b>`;
    return run.state === "gone" ? `<div class="sd-run">${line}</div>`
      : btn(here ? "select-session" : "project-session", `${line}<u aria-hidden="true">›</u>`, { id: run.sessionId, ...(routine.workspace ? { path: routine.workspace } : {}) }, `sd-run ${run.state === "needs" ? "need" : run.state === "failed" ? "bad" : ""}`, ` title="${h(runSaid(run))}"`);
  }).join("");
  const over = Boolean(routine.date) && !routine.next;
  return `<div class="sd-item open ${state}" data-routine="${h(routine.id)}">${head}`
    + `<form class="sd-edit" data-kind="${h(routine.id)}"><input name="routine" aria-label="When, then what" autocomplete="off" spellcheck="false" maxlength="2000"><kbd aria-hidden="true">↵</kbd></form><p class="sd-read" data-read="edit" aria-live="polite"></p>`
    + (runs ? `<div class="sd-runs">${runs}</div>` : "")
    + (view.error ? `<p class="sd-error" role="alert">${h(view.error)}</p>` : "")
    + `<div class="sd-foot">${btn("routine-run", "Run now", { id: routine.id })}${over ? "" : btn("routine-set", routine.on ? "Turn off" : "Turn on", { id: routine.id, on: !routine.on })}<s></s>${btn("routine-remove", "Delete", { id: routine.id }, "quiet")}</div></div>`;
}

/// How a sentence is read, under it: "Weekdays 9:00 am · first run tomorrow at 9:00 am · a chat in shop".
/// `chat` says where a new one runs; one being rewritten stays where it is.
export function readingLine(reading: RoutineReading | null, chat: string | null, now = Date.now()): string {
  if (!reading) return "";
  if ("error" in reading) return h(reading.error);
  const day = reading.next ? aheadWord(reading.next, now) : "", at = reading.next ? clockWords(reading.next) : "";
  if (reading.once) return `<b>Once, ${h(day)} at ${h(at)}</b>${chat ? ` · ${h(chat)}` : ""}`;
  return `<b>${h(whenLine(reading.when))}</b>${day ? ` · ${chat ? "first" : "next"} run ${h(day)} at ${h(at)}` : ""}${chat ? ` · ${h(chat)}` : ""}`;
}

/// The page, without the words being typed: those are the fields' own, put
/// back after a redraw, so a run finishing never disturbs a sentence halfway.
export function scheduledPage(view: ScheduledView, now = Date.now()) {
  const rows = view.routines === null ? '<p class="cp-empty">Reading your routines…</p>'
    : inOrder(view.routines).map((routine) => row(routine, view, now)).join("");
  return `<h1 class="cp-title">Scheduled</h1><p class="cp-lede">Chats that start on their own, and what came back.</p>`
    + `<form class="sd-write" id="routine-new"><input name="routine" placeholder="When, then what: every weekday at 9, list the pull requests waiting on me" aria-label="A new routine: when, then what" autocomplete="off" spellcheck="false" maxlength="2000"><kbd aria-hidden="true">↵</kbd></form>`
    + `<p class="sd-read" data-read="new" aria-live="polite"></p>`
    + (rows ? `<div class="sd-list">${rows}</div>` : "");
}
