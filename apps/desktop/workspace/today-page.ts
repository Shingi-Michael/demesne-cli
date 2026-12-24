/// Today (pass 299 A): what got done, from your chats, threads and routines,
/// in every project. What waits on you first, then what merged, what was
/// worked on, what ran on its own and what Demesne learned. Each row opens
/// its chat; ‹ goes back a day; Copy as a note gives the day as text.
///
/// Read more: https://www.atlassian.com/agile/scrum/standups (done, doing,
/// blocked) and https://www.nngroup.com/articles/aesthetic-minimalist-design/
/// (a screen that doesn't help is a cost).
import { dayNote, type DayRecord, type DayRow } from "../../../packages/protocol/src/day-record.ts";
import { clockWords } from "./clock.ts";

const h = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
const btn = (action: string, label: string, data: Record<string, unknown> = {}, className = "", more = "") =>
  `<button type="button" class="${className}" data-action="${action}" data-args="${h(JSON.stringify(data))}"${more}>${label}</button>`;

export interface TodayUi {
  /// The day on show (YYYY-MM-DD); empty for today.
  day: string;
  record: DayRecord | null;
  error: string;
  /// Copy as a note was pressed: what was copied, for a moment.
  copied: string;
}

/// A day as words: "Wednesday, Dec 23".
export function dayTitle(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year!, month! - 1, date!).toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
}
const weekday = (day: string) => dayTitle(day).split(",")[0]!;

/// How long the models worked: "4h 10m", "35m".
export function workWords(minutes: number): string {
  if (minutes < 60) return `${Math.max(0, minutes)}m`;
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

/// The day's numbers on one line; parts that are nothing stay out.
export function summaryHtml(record: DayRecord): string {
  const { merged, waiting, chats, workMinutes } = record.numbers;
  const parts = [
    merged ? `<b>${merged}</b> merged` : "",
    waiting ? `<b class="need">${waiting}</b> ${record.today ? "wait" : "waited"} on you` : "",
    chats ? `<b>${chats}</b> chat${chats === 1 ? "" : "s"}` : "",
    workMinutes ? `<b>${workWords(workMinutes)}</b> of model work` : "",
  ].filter(Boolean);
  return parts.length ? `<p class="dr-sum">${parts.join("<s>·</s>")}</p>` : "";
}

function rowHtml(row: DayRow, today: boolean): string {
  const right = row.state === "need" && row.sessionId && today ? `<span class="dr-open">Open</span>` : `<span class="dr-at">${row.live ? "now" : row.at ? h(clockWords(row.at)) : ""}</span>`;
  const inner = `<span class="dr-dot ${row.state}${row.live ? " live" : ""}" aria-hidden="true"></span><span class="dr-tx"><b>${h(row.title)}${row.project ? `<em> · ${h(row.project)}</em>` : ""}</b><small>${h(row.said)}</small></span>${right}`;
  return row.sessionId ? btn("today-open", inner, { id: row.sessionId, ...(row.root ? { path: row.root } : {}) }, `dr-row ${row.state}`, ` title="Open this chat"`) : `<div class="dr-row ${row.state}">${inner}</div>`;
}

function section(label: string, rows: DayRow[], today: boolean, count = false): string {
  if (!rows.length) return "";
  return `<section class="dr-sec" aria-label="${h(label)}"><h3>${h(label)}${count ? `<i>${rows.length}</i>` : ""}</h3>${rows.map((row) => rowHtml(row, today)).join("")}</section>`;
}

export function todayPage(ui: TodayUi): string {
  const record = ui.record;
  const back = record?.before ? btn("today-day", `‹ ${h(weekday(record.before))}`, { day: record.before }, "dr-step", ` title="The day before"`) : "";
  const ahead = record && !record.today ? btn("today-day", "Today ›", { day: "" }, "dr-step", ` title="Back to today"`) : "";
  const head = `<div class="dr-head"><div><h1 class="cp-title">Today</h1><p class="cp-lede">What got done, from your chats, threads and routines.</p></div>`
    + `<div class="dr-day">${back}<b>${record ? h(dayTitle(record.day)) : ""}</b>${ahead}</div></div>`;
  if (!record) return `<div class="dr">${head}${ui.error ? `<p class="dr-error" role="alert">${h(ui.error)}</p>` : `<p class="dr-empty">Loading…</p>`}</div>`;
  const today = record.today;
  const body = section(today ? "Waits on you" : "Waited on you", record.waits, today, true) + section("Done", record.done, today, true) + section("Worked on", record.worked, today)
    + section("Ran on its own", record.ran, today)
    + (record.learned.length ? `<section class="dr-sec" aria-label="Learned"><h3>Learned</h3>${record.learned.map((item) => `<p class="dr-l">${h(item.text)}<em> · ${h(item.from)}</em></p>`).join("")}</section>` : "");
  const empty = !body ? `<p class="dr-empty">${today ? "Nothing yet today. Chats, threads and routines show up here as they finish." : "Nothing happened that day."}</p>` : "";
  const foot = body ? `<div class="dr-foot">${btn("today-copy", ui.copied ? h(ui.copied) : "Copy as a note", {}, `dr-copy${ui.copied ? " done" : ""}`)}</div>` : "";
  return `<div class="dr">${head}${ui.error ? `<p class="dr-error" role="alert">${h(ui.error)}</p>` : ""}${summaryHtml(record)}${body}${empty}${foot}</div>`;
}

/// What Copy as a note puts on the clipboard, and the line that says so.
export function todayNote(record: DayRecord): { text: string; said: string } {
  const text = dayNote(record, record.today ? `Today, ${dayTitle(record.day)}` : dayTitle(record.day));
  const { merged, waiting } = record.numbers, working = record.worked.length;
  const said = [merged ? `${merged} merged` : "", waiting ? `${waiting} waiting` : "", working ? `${working} worked on` : ""].filter(Boolean).join(", ");
  return { text, said: `Copied${said ? `: ${said}` : ""}` };
}

/// How many wait on you, for the sidebar row ("2 wait").
export const waitingCount = (record: DayRecord | null) => record?.today ? record.numbers.waiting : 0;
