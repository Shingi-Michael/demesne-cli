/// What's new: every change you can see or use, in plain words, newest first,
/// each with a way to it. After an update the line above your name says there
/// is something new until you look. A pull request that adds or changes
/// something people can see adds its entry at the top (docs/releases.md).
/// Read more: https://keepachangelog.com/en/2.0.0/
const h = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
const btn = (action: string, label: string, data: Record<string, unknown>, className: string) =>
  `<button type="button" class="${className}" data-action="${action}" data-args="${h(JSON.stringify(data))}">${label}</button>`;

export interface NewsEntry {
  id: string;
  /// The day it was merged, YYYY-MM-DD.
  day: string;
  title: string;
  line: string;
  /// Where it is in the app: a page, or a section of Settings.
  open?: { page: "active" | "foundry" | "scheduled" } | { settings: string };
  /// Or an ask that shows it: it starts a new chat's draft, and nothing runs until you send it.
  ask?: string;
  /// An article on the idea behind it.
  read?: string;
}

export const NEWS: readonly NewsEntry[] = [
  { id: "tools-just-a-chat", day: "2026-12-23", title: "Claude Code answers in Just a chat", line: "No project needed. Antigravity and OpenCode do too, each in a folder of Demesne's own.", ask: "What can you help me with here?", read: "https://code.claude.com/docs/en/headless" },
  { id: "first-run", day: "2026-12-23", title: "A first run that asks one thing", line: "On a new computer Home shows what can answer you, one press each, with no setup screens.", read: "https://www.nngroup.com/articles/empty-state-interface-design/" },
  { id: "scheduled-back", day: "2026-12-23", title: "Scheduled shows what came back", line: "Each routine has its last answer, and can run every few hours, monthly or just once.", open: { page: "scheduled" }, read: "https://www.nngroup.com/articles/visibility-system-status/" },
  { id: "foundry-line", day: "2026-12-23", title: "Say it while you look at the design", line: "Open a mockup and type: your words, notes and sliders go together, and it is drawn there.", open: { page: "foundry" }, read: "https://www.nngroup.com/articles/direct-manipulation/" },
  { id: "steps-open", day: "2026-12-23", title: "Open any step to see what it found", line: "A failed step says why, and a long command is shown whole before you allow it.", ask: "Search this project for TODO and tell me what is left to do.", read: "https://www.nngroup.com/articles/progressive-disclosure/" },
  { id: "foundry-place", day: "2026-12-23", title: "Foundry opens fast and keeps your place", line: "Only mockups near you load, and your notes go to the chat that made the mockup.", open: { page: "foundry" }, read: "https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API" },
  { id: "chat-search", day: "2026-12-23", title: "Search what was said in any chat", line: "All chats goes by day, says what each one is doing, and finds the words inside them.", open: { page: "active" }, read: "https://sqlite.org/fts5.html" },
  { id: "models-page", day: "2026-12-23", title: "Models and agents on one screen", line: "What is ready to answer comes first, each with its model and where it works.", open: { settings: "providers" }, read: "https://www.nngroup.com/articles/progressive-disclosure/" },
  { id: "live-state", day: "2026-12-22", title: "The model can see your running app", line: "It reads a page's components, your database, and errors from production.", ask: "Open the app in the browser and tell me what state its main component holds right now.", read: "https://blog.sentry.io/agents-need-production-context/" },
  { id: "computer-use-windows", day: "2026-12-22", title: "Computer use on Windows", line: "Demesne can use the apps on a Windows computer too, and asks for each one.", ask: "Open Calculator and add 12 and 30.", read: "https://learn.microsoft.com/en-us/windows/win32/winauto/entry-uiauto-win32" },
  { id: "settings-seven", day: "2026-12-22", title: "Settings in seven full pages", line: "Thirteen thin pages became seven. Notifications and shortcuts are in General.", open: { settings: "general" }, read: "https://developer.apple.com/design/human-interface-guidelines/settings" },
  { id: "race", day: "2026-12-22", title: "Race the agents on a change", line: "Each agent tries it in its own copy, the tests run, and the best one comes back.", ask: "Race the agents on this change: ", read: "https://git-scm.com/docs/git-worktree" },
  { id: "memory-tidy", day: "2026-12-22", title: "Memory that tidies itself", line: "Repeats merge and stale lines go each night. You can put any of them back.", open: { settings: "memory" }, read: "https://code.claude.com/docs/en/memory" },
  { id: "opencode", day: "2026-12-21", title: "OpenCode's models in the picker", line: "With OpenCode on this computer, its models answer in any chat.", open: { settings: "providers" }, read: "https://opencode.ai" },
  { id: "browser-replay", day: "2026-12-19", title: "Watch what the browser did again", line: "A turn that used the browser can be played back, a picture for each step.", ask: "Open news.ycombinator.com in the browser and read me the top three stories.", read: "https://developer.chrome.com/docs/devtools/recorder" },
  { id: "browser-shield", day: "2026-12-19", title: "No ads or cookie banners in the browser", line: "Ads, trackers and cookie banners stay out, with a switch for each site.", read: "https://github.com/ghostery/adblocker" },
  { id: "browser-table", day: "2026-12-19", title: "A web table as a spreadsheet", line: "The browser reads a table or a list on a page and saves it as a CSV.", ask: "Open this page and save its table as a CSV: ", read: "https://datatracker.ietf.org/doc/html/rfc4180" },
  { id: "ship", day: "2026-12-09", title: "Ship it", line: "One ask commits, pushes, opens the pull request and follows its checks.", ask: "Ship it.", read: "https://docs.github.com/en/get-started/using-github/github-flow" },
  { id: "computer-use", day: "2026-12-07", title: "Computer use on the Mac", line: "Demesne opens apps and works in them from behind, with a soft edge while it does.", ask: "Open Notes and start a note called Ideas.", read: "https://code.claude.com/docs/en/computer-use" },
  { id: "plan-models", day: "2026-12-07", title: "Claude and Gemini on your plans", line: "They answer in any chat through Claude Code and Antigravity, with no API key.", open: { settings: "providers" }, read: "https://support.claude.com/en/articles/11145838-using-claude-code-with-your-pro-or-max-plan" },
  { id: "foundry-front", day: "2026-11-25", title: "Foundry has a front page", line: "Everything you made in one place, and a row to start a page, a sheet or a whiteboard.", open: { page: "foundry" }, read: "https://www.nngroup.com/articles/parallel-and-iterative-design/" },
  { id: "home-sky", day: "2026-11-25", title: "Pick Home's sky", line: "The flagship, a station, a freighter, a scout, a planet or only stars.", open: { settings: "appearance" } },
];

/// What you have opened, and the newest entry that was there when you last looked.
export interface NewsSeen { opened: string[]; looked: string }
const KEY = "demesne-news";
interface Store { getItem(key: string): string | null; setItem(key: string, value: string): void }

/// What was seen, from the window's own storage. Nothing is new until
/// `startNews` has said where this computer starts.
export function newsSeen(store: Store, news = NEWS): NewsSeen {
  try {
    const saved = JSON.parse(store.getItem(KEY) ?? "null") as Partial<NewsSeen> | null;
    if (saved && Array.isArray(saved.opened)) return { opened: saved.opened.filter((id) => typeof id === "string"), looked: typeof saved.looked === "string" ? saved.looked : "" };
  } catch { /* unreadable: as if never kept */ }
  return { opened: news.map((entry) => entry.id), looked: news[0]?.id ?? "" };
}
/// The first time: with chats here already, all of it is new; on a fresh
/// computer none of it is, since the whole app is.
export function startNews(store: Store, hasChats: boolean, news = NEWS): boolean {
  try { if (store.getItem(KEY)) return false; } catch { return false; }
  keepNews(store, hasChats ? { opened: [], looked: "" } : newsSeen(store, news));
  return hasChats;
}
export function keepNews(store: Store, seen: NewsSeen) {
  try { store.setItem(KEY, JSON.stringify(seen)); } catch { /* only this window remembers */ }
}
/// The entries you have not opened yet.
export const unopened = (seen: NewsSeen, news = NEWS) => news.filter((entry) => !seen.opened.includes(entry.id));
/// Something came since you last looked at the page: the line above your name says so.
export const newsWaits = (seen: NewsSeen, news = NEWS) => news.length > 0 && seen.looked !== news[0]!.id && unopened(seen, news).length > 0;

const dayWords = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString([], { month: "short", day: "numeric" });
const span = (entries: readonly NewsEntry[]) => {
  const from = dayWords(entries.at(-1)!.day), to = dayWords(entries[0]!.day);
  return from === to ? to : `${from} to ${to}`;
};
const COUNTS = ["", "One thing is", "Two things are", "Three things are", "Four things are", "Five things are", "Six things are", "Seven things are", "Eight things are", "Nine things are"];

export function whatsNewPage(seen: NewsSeen, news = NEWS): string {
  const fresh = unopened(seen, news), rest = news.filter((entry) => seen.opened.includes(entry.id));
  const row = (entry: NewsEntry, isNew: boolean) =>
    `<div class="st-row"><i class="nw-dot${isNew ? " on" : ""}" aria-hidden="true"></i><div class="st-tx"><b>${h(entry.title)}</b><small>${h(entry.line)}</small></div><div class="st-ctl">` +
    (entry.read ? btn("news-read", "Read ↗", { id: entry.id }, "st-link quiet").replace("<button ", `<button aria-label="${h(`Read about ${entry.title}`)}" `) : "") +
    (entry.open || entry.ask ? btn("news-open", entry.open ? "Open" : "Try it", { id: entry.id }, "st-link").replace("<button ", `<button aria-label="${h(`${entry.open ? "Open" : "Try"}: ${entry.title}`)}" `) : "") + "</div></div>";
  const group = (name: string, right: string, entries: readonly NewsEntry[], isNew: boolean) => entries.length
    ? `<div class="st-head"><span>${name}</span><span>${right}</span></div><div class="st-group">${entries.map((entry) => row(entry, isNew)).join("")}</div>` : "";
  const lede = fresh.length
    ? `${COUNTS[fresh.length] ?? `${fresh.length} things are`} here that you haven't opened. Open takes you there, and Try it starts a chat for you to send.`
    : "You have seen all of it. New things show here after an update.";
  return `<div class="st-page"><h1 class="cp-title">What's new</h1><p class="cp-lede">${lede}</p>` +
    group("Not opened yet", `${fresh.length ? h(span(fresh)) : ""}${fresh.length > 1 ? ` · ${btn("news-all", "Mark all as opened", {}, "nw-all")}` : ""}`, fresh, true) +
    group("Opened", rest.length ? h(span(rest)) : "", rest, false) + "</div>";
}
