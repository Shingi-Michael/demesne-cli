import type { MessageHit } from "../../../packages/protocol/src/index.ts";
import { waitingWords, type AwayAsk } from "./away.ts";

/// All chats: every chat in one place, in place of the conversation, by day,
/// with what each one waits for, does or was last asked, and a search of what
/// was said in them. A tab holds the archived ones, with Restore on each.
const h = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
const btn = (action: string, label: string, data: Record<string, unknown> = {}, className = "") =>
  `<button type="button" class="${className}" data-action="${action}" data-args="${h(JSON.stringify(data))}">${label}</button>`;

export type ChatsTab = "active" | "archived";
export interface ChatsPageChat {
  id: string;
  title: string;
  /// When it last moved, or when it was archived.
  at: string;
  workspace?: string | null;
  /// Set for a chat in the project this window has open.
  here?: boolean;
  /// How its last turn stands, what it waits on, and the last thing you asked.
  status?: string;
  waiting?: boolean;
  ask?: AwayAsk | null;
  lastAsk?: string;
}
/// The search: what you typed, and the messages found (null while it looks).
export interface ChatsSearch { query: string; hits: MessageHit[] | null; error?: string }

/// Today, Yesterday, the weekday within a week, then the date.
export function dayWord(date: string, now = new Date()) {
  const then = new Date(date);
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return then.toLocaleDateString([], { weekday: "short" });
  return then.toLocaleDateString([], { month: "short", day: "numeric" });
}

const daysAgo = (date: string, now: Date) => {
  const then = new Date(date);
  return Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime()) / 86_400_000);
};
/// The heading a chat stands under: Today, Yesterday, This week, then the month.
export function dayHead(date: string, now = new Date()): string {
  const days = daysAgo(date, now), then = new Date(date);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "This week"
    : then.toLocaleDateString([], { month: "long", ...(then.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
}
/// What its heading doesn't say yet: the time, the weekday, or the date.
export function atWords(date: string, now = new Date()): string {
  return daysAgo(date, now) <= 1 ? new Date(date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : dayWord(date, now);
}

const projectWords = (path: string | null | undefined) => path ? path.replace(/[\\/]$/, "").split(/[\\/]/).at(-1) || path : "Just a chat";
/// The one mark a row has: waits on you, works, or stopped. The rest have none.
function standing(chat: ChatsPageChat): { mark: string; words: string } {
  if (chat.waiting) return { mark: "ask", words: chat.ask ? waitingWords(chat.ask) : "Waits on you" };
  if (chat.status === "running" || chat.status === "queued") return { mark: "run", words: "Working" };
  if (chat.status === "failed") return { mark: "bad", words: "Stopped with an error" };
  // A chat still named by its only ask doesn't say it twice.
  return { mark: "", words: chat.lastAsk && chat.lastAsk !== chat.title ? chat.lastAsk : "" };
}
const magnifier = '<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/// A snippet's words, its matches marked.
const marked = (snippet: string) => h(snippet).replace(/\u0002/g, "<mark>").replace(/\u0003/g, "</mark>");

function results(search: ChatsSearch, chats: ChatsPageChat[], now: Date): string {
  const words = search.query.toLowerCase().split(/\s+/).filter(Boolean);
  const named = chats.filter((chat) => words.every((word) => chat.title.toLowerCase().includes(word)));
  if (search.hits === null && !named.length) return `<p class="cp-empty" role="status">${search.error ? h(search.error) : "Looking…"}</p>`;
  // One group for each chat: those named so first, then by their newest match.
  const groups = new Map<string, { title: string; workspace: string | null; at: string; hits: MessageHit[] }>();
  for (const chat of named) groups.set(chat.id, { title: chat.title, workspace: chat.workspace ?? null, at: chat.at, hits: [] });
  for (const hit of search.hits ?? []) {
    const group = groups.get(hit.sessionId) ?? { title: hit.title, workspace: hit.workspace, at: hit.at, hits: [] };
    group.hits.push(hit); groups.set(hit.sessionId, group);
  }
  if (!groups.size) return `<p class="cp-empty" role="status">No chat says “${h(search.query.trim())}”. Archived chats aren't searched.</p>`;
  return [...groups].map(([id, group]) => `<section class="cp-day">${btn("chat-found", `<b>${h(group.title)}</b><span class="cp-where"> · ${h(projectWords(group.workspace))}</span>`, { id, path: group.workspace }, "cp-day-head")}` +
    group.hits.slice(0, 4).map((hit) => btn("chat-found", `<span class="cp-tx"><b>${hit.role === "user" ? "You" : "Demesne"}</b><small>${marked(hit.snippet)}</small></span><span class="cp-at" title="${h(new Date(hit.at).toLocaleString())}">${h(daysAgo(hit.at, now) <= 0 ? atWords(hit.at, now) : dayWord(hit.at, now))}</span>`, { id, path: group.workspace, turn: hit.turnId }, "cp-row cp-hit")).join("") +
    (group.hits.length > 4 ? `<p class="cp-more">${count(group.hits.length - 4, "more message")} in this chat</p>` : "") + "</section>").join("");
}

export function chatsPage(tab: ChatsTab, active: ChatsPageChat[], archived: ChatsPageChat[] | null, search: ChatsSearch = { query: "", hits: null }, now = new Date()) {
  const tabButton = (name: ChatsTab, label: string, total: number | null) =>
    btn("chats-page", `${label}${total === null ? "" : ` <span class="cp-count">${total}</span>`}`, { tab: name }, `cp-tab${tab === name ? " on" : ""}`)
      .replace("<button ", `<button role="tab" aria-selected="${tab === name}" `);
  const searching = Boolean(search.query.trim());
  const found = searching && search.hits ? `${count(search.hits.length, "message")} in ${count(new Set(search.hits.map((hit) => hit.sessionId)).size, "chat")}` : "";
  const field = `<form class="cp-search" role="search">${magnifier}<input id="cp-q" type="search" placeholder="Search what was said in any chat" aria-label="Search what was said in any chat" value="${h(search.query)}" autocomplete="off" spellcheck="false"><span class="cp-found" role="status">${found}</span></form>`;
  const head = `<h1 class="cp-title">All chats</h1>${field}`;
  if (searching) return `${head}<div class="cp-list">${results(search, active, now)}</div>`;
  const rows = tab === "active" ? active : archived;
  const row = (chat: ChatsPageChat) => {
    const { mark, words } = tab === "archived" ? { mark: "", words: "" } : standing(chat);
    const what = `<i class="cp-mark ${mark}" aria-hidden="true"></i><span class="cp-tx"><span class="cp-name"><b>${h(chat.title)}</b><span class="cp-where"> · ${h(projectWords(chat.workspace))}</span></span>${words ? `<small>${h(words)}</small>` : ""}</span><span class="cp-at" title="${h(new Date(chat.at).toLocaleString())}">${h(atWords(chat.at, now))}</span>`;
    return tab === "archived"
      ? `<div class="cp-row">${what}${btn("chats-restore", "Restore", { id: chat.id }, "cp-restore").replace("<button ", `<button aria-label="${h(`Restore ${chat.title}`)}" `)}</div>`
      : btn(chat.here || !chat.workspace ? "select-session" : "project-session", what, { id: chat.id, ...(chat.workspace ? { path: chat.workspace } : {}) }, "cp-row");
  };
  const days: { head: string; rows: string[] }[] = [];
  for (const chat of [...rows ?? []].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))) {
    const name = dayHead(chat.at, now);
    if (days.at(-1)?.head !== name) days.push({ head: name, rows: [] });
    days.at(-1)!.rows.push(row(chat));
  }
  const list = rows === null
    ? '<p class="cp-empty">Reading the archive…</p>'
    : !rows.length
      ? `<p class="cp-empty">${tab === "archived" ? "Nothing archived. Archive a chat from its row in the sidebar." : "No chats yet."}</p>`
      : days.map((day) => `<section class="cp-day"><h2 class="cp-day-head">${h(day.head)}</h2>${day.rows.join("")}</section>`).join("");
  return `${head}<div class="cp-tabs" role="tablist" aria-label="Which chats">${tabButton("active", "Active", active.length)}${tabButton("archived", "Archived", archived?.length ?? null)}</div><div class="cp-list">${list}</div>`;
}
