/// Settings, as a page in place of the conversation. The sidebar becomes its
/// list (Back to chats, a search over every row, then Overview and the
/// sections in four groups) and the page holds the chosen section: a title, one line on what
/// it holds, and groups of rows on a hairline ring. Each row is a title, one
/// quiet line and its control on the right: a switch, words that unfold in
/// place, a number you type, or a link. Nothing opens a menu.
import { DEFAULT_DRIVE_LIMITS, PLAN_LIMIT_AMBER, PLAN_LIMIT_DRIVE_PAUSE, planWindows, type ModelScore, type NearbyAgent, type PlanLimits } from "@demesne/protocol";
import type { ChatsPageChat } from "./chats-page.ts";
import { HOME_SKIES, PIECES, type HomeSky } from "./milkyway.ts";

const h = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
const btn = (action: string, label: string, data: Record<string, unknown> = {}, className = "") =>
  `<button type="button" class="${className}" data-action="${action}" data-args="${h(JSON.stringify(data))}">${label}</button>`;

/// The config.toml keys Settings may write, what they hold, and whether the
/// daemon reads them only when it starts.
export const SETTINGS_KEYS: Record<string, { kind: "int" | "text" | "bool"; max?: number; clear?: boolean; restart?: boolean }> = {
  "agent.max_model_rounds": { kind: "int", max: 10_000, clear: true, restart: true },
  "agent.max_tool_calls": { kind: "int", max: 100_000, clear: true, restart: true },
  "drive.max_active_minutes": { kind: "int", max: 24 * 60, clear: true },
  "drive.max_tokens": { kind: "int", max: 100_000_000, clear: true },
  "drive.max_tasks": { kind: "int", max: 64, clear: true },
  "images.model": { kind: "text", restart: true },
  "heartbeat.enabled": { kind: "bool", restart: true },
};

/// What the host reads for Settings from config.toml and the daemon.
export interface SettingsInfo {
  home: string;
  configPath: string;
  dataDirectory: string;
  server: string;
  /// Rules it no longer asks about; `mine` when your own config holds it.
  allow: { rule: string; mine: boolean }[];
  /// Folders you trust, or null when the daemon can't say.
  trusted: string[] | null;
  subagent: { model: string | null; often?: string; models: { id: string; provider: string }[] };
  /// Which agents may work, and where; null when the daemon can't say.
  agents?: { off: boolean; agents: { id: string; name: string; mode: "every" | "some" | "off"; projects: string[]; runs?: AgentRuns }[] } | null;
  agent: { maxModelRounds: number; maxToolCalls: number };
  drive: { maxActiveMinutes: number; maxTokens: number; maxTasks: number };
  /// Null when no image service is set up.
  images: { model: string | null } | null;
  heartbeat: boolean;
  mcp: { name: string; command: string; mine: boolean }[];
  /// Keys changed since the daemon started that it reads only then.
  restart: string[];
}

export type SettingsSection = "overview" | "general" | "notifications" | "appearance" | "keys" | "archived" | "usage" | "permissions" | "drive" | "models" | "agents" | "providers" | "connectors" | "browser" | "heartbeat" | "data";
const icon = (path: string) => `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true">${path}</svg>`;
/// Settings › the list: Overview, then the pages in four groups. A section
/// that lives inside another page (Heartbeat, on Connections) keeps its id,
/// which still opens that page (SETTINGS_HOME), so links and search keep working.
export const SETTINGS_GROUPS: [string, [SettingsSection, string, string][]][] = [
  ["", [
    ["overview", "Overview", '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>'],
  ]],
  ["Personal", [
    ["general", "General", '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'],
    ["notifications", "Notifications", '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5h4"/>'],
    ["appearance", "Appearance", '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 0 0 17z"/>'],
    ["keys", "Keyboard shortcuts", '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8"/>'],
  ]],
  ["How it works", [
    ["models", "Models", '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M10 2v4M14 2v4M10 18v4M14 18v4M2 10h4M2 14h4M18 10h4M18 14h4"/>'],
    ["providers", "Accounts", '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c1-3.5 3.8-5 7-5s6 1.5 7 5"/>'],
    ["agents", "Agents", '<circle cx="9" cy="9" r="3.5"/><circle cx="16.5" cy="10.5" r="2.5"/><path d="M3 19c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5M15 15.2c2.6-.3 4.8.9 5.5 3.3"/>'],
    ["permissions", "Permissions", '<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/>'],
    ["drive", "Drive", '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'],
  ]],
  ["Integrations", [
    ["connectors", "Connections", '<path d="M9 7 4 12l5 5M15 7l5 5-5 5"/>'],
    ["browser", "Browser", '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.3 3.5 5.2 3.5 8.5s-1.1 6.2-3.5 8.5c-2.4-2.3-3.5-5.2-3.5-8.5s1.1-6.2 3.5-8.5z"/>'],
  ]],
  ["This computer", [
    ["usage", "Usage", '<path d="M4 20V11M10 20V5M16 20v-6M21 20H3"/>'],
    ["archived", "Chats", '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4 3v-3h-.5A2.5 2.5 0 0 1 4 14.5z"/>'],
    ["data", "Data and daemon", '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>'],
  ]],
];
/// Each page's own colour (the Settings facelift): its light at the top of
/// the page, its summary card, its row in the list and its switches.
export const PAGE_TONES: Record<SettingsSection, string> = {
  overview: "#c9d2f5", general: "#9fb4c8", notifications: "#ef8b8b", appearance: "#b79cf0", keys: "#9fb4c8",
  models: "#7eaef0", providers: "#71c994", agents: "#c9d2f5", permissions: "#e7b96a", drive: "#5fb0c8",
  connectors: "#a488ee", browser: "#9fb4c8", heartbeat: "#a488ee", usage: "#71c994", archived: "#7eaef0", data: "#9fb4c8",
};
export const SETTINGS_HOME: Partial<Record<SettingsSection, SettingsSection>> = { heartbeat: "connectors" };
/// The page a section is drawn on.
export const settingsHome = (id: SettingsSection): SettingsSection => SETTINGS_HOME[id] ?? id;
export const SETTINGS_ORDER = SETTINGS_GROUPS.flatMap(([, items]) => items.map(([id]) => id));
const ALL_SECTIONS: SettingsSection[] = ["overview", "general", "notifications", "appearance", "keys", "archived", "usage", "permissions", "drive", "models", "agents", "providers", "connectors", "browser", "heartbeat", "data"];
export const isSettingsSection = (value: unknown): value is SettingsSection => ALL_SECTIONS.includes(value as SettingsSection);

/// Native desktop notifications, each kind with its own switch.
export type NotifyKind = "wait" | "error" | "drive" | "done" | "social";
export const NOTIFY_KINDS: [NotifyKind, string, string][] = [
  ["wait", "A chat waits on you", "An approval or a question"],
  ["error", "A chat stops with an error", "The model or a tool failed and the turn ended"],
  ["drive", "Drive has a branch ready", "A fix or an idea it worked on, waiting for your review"],
  ["done", "A chat finishes", "Every answer that ends while you look elsewhere"],
  ["social", "An agent answers you on Today", "A reply to your comment or post, or an agent naming you"],
];
/// Reads the saved switches; the older single choice (When it needs you,
/// Always, Never) carries over.
export function notifyKinds(saved: string | null, old: string | null): Record<NotifyKind, boolean> {
  const needs = { wait: true, error: true, drive: true, done: true, social: true };
  try {
    const parsed = saved ? JSON.parse(saved) as Record<string, unknown> : null;
    if (parsed && typeof parsed === "object") return Object.fromEntries(NOTIFY_KINDS.map(([kind]) => [kind, typeof parsed[kind] === "boolean" ? parsed[kind] : needs[kind]])) as Record<NotifyKind, boolean>;
  } catch {}
  if (old === "always") return { wait: true, error: true, drive: true, done: true, social: true };
  if (old === "never") return { wait: false, error: false, drive: false, done: false, social: false };
  return needs;
}

/// A learned rule in words: what it covers, and how.
export function ruleWords(rule: string): { what: string; how: string } {
  const at = rule.indexOf(":");
  const tool = at < 0 ? rule : rule.slice(0, at), value = at < 0 ? "" : rule.slice(at + 1);
  if (tool.startsWith("mcp__")) {
    const [, server = "", name = ""] = tool.split("__");
    return { what: name ? `${server} · ${name.replace(/_/g, " ")}` : server, how: "A connector's tool, every time" };
  }
  if (tool === "run_command") return value.endsWith(" *") ? { what: value.slice(0, -2), how: "This command, with any arguments" } : { what: value, how: "This command, exactly" };
  const verb = ({ edit_file: "Edits", write_file: "New files", delete_path: "Deletes", move_path: "Moves", apply_patch: "Patches" } as Record<string, string>)[tool] ?? tool.replace(/_/g, " ");
  return value ? { what: value, how: `${verb} in this folder and below` } : { what: tool.replace(/_/g, " "), how: "Every time" };
}

/// Rules grouped by what they let run: a command's first word (grep, wc), or
/// the tool's own words; the biggest groups first.
export function ruleGroups<T extends { rule: string }>(rules: readonly T[]): { head: string; rules: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const item of rules) {
    const at = item.rule.indexOf(":"), tool = at < 0 ? item.rule : item.rule.slice(0, at);
    const head = tool === "run_command" ? (ruleWords(item.rule).what.trim().split(/\s+/)[0] || "commands")
      : FILE_GROUPS[tool] ?? (tool.startsWith("mcp__") ? tool.split("__")[1] || "connectors" : tool.replace(/_/g, " "));
    groups.set(head, [...(groups.get(head) ?? []), item]);
  }
  const sorted = [...groups].map(([head, items]) => ({ head, rules: items })).sort((a, b) => b.rules.length - a.rules.length || a.head.localeCompare(b.head));
  // One-offs (a long awk, a diff) would each take a chip; past a few they
  // share one "other" group at the end.
  const singles = sorted.filter((group) => group.rules.length === 1);
  if (singles.length <= SINGLES_SHOWN) return sorted;
  return [...sorted.filter((group) => group.rules.length > 1), { head: "other", rules: singles.flatMap((group) => group.rules) }];
}
const SINGLES_SHOWN = 3;
const FILE_GROUPS: Record<string, string> = { edit_file: "edits", write_file: "new files", delete_path: "deletes", move_path: "moves", apply_patch: "patches" };

/// What a file rule lets it do (edit, delete), so two rules on one path read
/// apart; empty for commands and connectors.
export function ruleVerb(rule: string): string {
  const tool = rule.slice(0, Math.max(0, rule.indexOf(":")));
  return ({ edit_file: "edit", write_file: "new file", delete_path: "delete", move_path: "move", apply_patch: "patch" } as Record<string, string>)[tool] ?? "";
}

/// Long numbers said short: 2,000,000 tokens is 2M.
export function shortNumber(value: number) {
  if (value >= 1_000_000 && value % 100_000 === 0) return `${value / 1_000_000}M`;
  if (value >= 10_000 && value % 1_000 === 0) return `${value / 1_000}k`;
  return value.toLocaleString("en-US");
}
/// What you typed into a number field: digits with commas, or 2M / 400k.
export function parseNumber(text: string): number | null {
  const match = text.trim().replace(/[,_\s]/g, "").match(/^(\d+(?:\.\d+)?)([km]?)$/i);
  if (!match) return null;
  const scale = match[2] ? (match[2].toLowerCase() === "k" ? 1_000 : 1_000_000) : 1;
  return Math.round(Number(match[1]) * scale);
}

/// ~ for your home folder.
export const homeWords = (path: string, home: string) => home && (path === home || path.startsWith(`${home}/`)) ? `~${path.slice(home.length)}` : path;

export interface SettingsView {
  section: SettingsSection;
  query: string;
  mac: boolean;
  /** The window is glass (the desktop blurs behind it). */
  glass: boolean;
  desktop: boolean;
  home: string;
  info: SettingsInfo | null;
  error: string;
  /// The row whose words are unfolded, like "theme" or "subagent".
  fold: string;
  general: { openOn: "home" | "last"; awake: boolean; updates?: { on: boolean; line: string; check: { title: string; line: string; tone: "" | "bad"; can: boolean } } };
  notify: Record<NotifyKind, boolean>;
  appearance: { theme: string; themes: SettingsTheme[]; canUndo: boolean; zoom: number | null; glass: number; ink: Ink; homeSky: HomeSky; activityBorder: boolean; systemSource?: {enabled:boolean;path:string;error?:string} | null };
  archived: ChatsPageChat[] | null;
  usage: ModelScore[] | null;
  modelWords: (model: { id: string; displayName?: string }) => string;
  permissions: { mode: "ask" | "edits" | "plan" | "auto" | null; asks: { thisWeek: number; lastWeek: number } | null };
  drive: { project: string; auto: { on: boolean; quietMinutes: number; perDay: number; usedToday: number } | null };
  model: { words: string; provider: string; reasoning: string; chatgpt: string | null };
  providers: { items: { key: string; label: string; detail: string; status: string; active?: boolean; kind?: string; endpoint?: string; model?: string }[]; signingIn: string | null; message: string | null };
  connectors: { servers: { name: string; state: "starting" | "ready" | "failed"; tools: number }[]; heartbeat: boolean };
  agents: NearbyAgent[];
  chats: { here: number; all: number };
  online: boolean;
  /// What each plan has left, for the model's provider first.
  plans: PlanLimits[];
  /// Settings › Browser: sign-ins from your other browsers, for the project open now.
  browser: BrowserSigninsView;
}

/// Settings › Browser. `data` is null while it reads; `picked` are the sites ticked to bring in.
export interface BrowserSigninsView {
  project: string;
  root: string | null;
  data: { sources: { id: string; label: string; state: "ready" | "missing" | "disk" | "locked" }[]; from: string | null; sites: { site: string; lastUsed: number; cookies: number; never?: true }[]; kept: { site: string; from: string; at: number }[]; error?: string } | null;
  picked: string[];
  busy: "" | "list" | "bring";
  said: string;
}
/// How long ago, in a few words.
export function agoWords(at: number, now = Date.now()): string {
  if (!at) return "";
  const days = Math.floor((now - at) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  return `${Math.round(days / 30)} months ago`;
}
const SITES_SHOWN = 12;

/// A theme as Settings draws its card: the background, the panel, the accent and the text.
export interface SettingsTheme { name: string; label: string; light?: boolean; colors?: { bg: string; surface: string; accent: string; text: string } }

/// Settings › Appearance › Ink: the hue every grey is made from (Demesne's own themes).
export const INKS = [["neutral", "Neutral", "#8e8e93"], ["warm", "Warm", "#c58b5c"], ["cool", "Cool", "#6f8fd6"], ["moss", "Moss", "#7da37a"], ["rose", "Rose", "#c47a9b"]] as const;
export type Ink = (typeof INKS)[number][0];
export const isInk = (value: unknown): value is Ink => INKS.some(([id]) => id === value);
/// Glass, 0 (clear) to 100 (solid), as the shell's and the panel's opacity.
export function glassAlphas(glass: number) {
  const g = Math.min(100, Math.max(0, glass)) / 100;
  // Clear is nearly see-through, so full screen still reads as glass; the
  // work panel stays a touch deeper than the shell. Below about 40% panel,
  // answers and code get a soft backing (back) so text never sits on bare
  // wallpaper.
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const shell = round(0.05 + 0.95 * g), panel = round(0.08 + 0.92 * g);
  return { shell, panel, back: round(Math.max(0, 0.42 - panel)) };
}
export const GLASS_DEFAULT = 15;
/// Where the desktop doesn't blur behind the window (GNOME, KDE), the glass
/// starts more solid so words stay readable over a sharp wallpaper.
export const GLASS_SHARP_DEFAULT = 70;

/// The model an agent tool works on: your pick, else the tool's own default.
export interface AgentRuns { model: string | null; effort: string | null; label: string; options: { id: string; label: string; note: string }[]; efforts: string[] | null }
export interface SettingsRow { title: string; line?: string; control?: string; keywords?: string; fold?: string; tone?: "" | "bad" }
/// A hidden group is only for search: its page draws the same things its own way.
interface Group { name: string; right?: string; rows: SettingsRow[]; hint?: string; hidden?: boolean }
interface Page { id: SettingsSection; title: string; sub: string; groups: Group[]; note?: string; html?: string }

const toggle = (on: boolean, action: string, data: Record<string, unknown>, label: string) =>
  `<button type="button" class="settings-toggle${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="${h(label)}" data-action="${action}" data-args="${h(JSON.stringify(data))}"><i></i></button>`;
const segments = (options: [string, boolean, string, Record<string, unknown>][], label: string) =>
  `<div class="settings-segments" role="group" aria-label="${h(label)}">${options.map(([text, on, action, data]) => `<button type="button" class="${on ? "on" : ""}" aria-pressed="${on}" data-action="${action}" data-args="${h(JSON.stringify(data))}">${h(text)}</button>`).join("")}</div>`;
const link = (action: string, label: string, data: Record<string, unknown> = {}, extra = "") => btn(action, h(label), data, `st-link${extra}`);
/// A word that unfolds its choices in place, under the row.
const word = (fold: string, label: string, open: boolean) =>
  `<button type="button" class="st-word${open ? " open" : ""}" data-action="settings-fold" data-args="${h(JSON.stringify({ fold }))}" aria-expanded="${open}">${h(label)}<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>`;
const choices = (label: string, items: [string, boolean, string, Record<string, unknown>][], heading = "") =>
  `<div class="st-choices" role="group" aria-label="${h(label)}">${heading ? `<span class="st-choice-head">${h(heading)}</span>` : ""}${items.map(([text, on, action, data]) => `<button type="button" class="st-choice${on ? " on" : ""}" aria-pressed="${on}" data-action="${action}" data-args="${h(JSON.stringify(data))}">${h(text)}</button>`).join("")}</div>`;
/// A number you type; Enter or leaving the field saves it.
/// Beside it, its default, and Reset once you changed it.
const number = (key: string, value: number, unit: string, label: string, fallback?: number) =>
  (fallback === undefined ? "" : `<span class="st-default">${value === fallback ? "default" : `default ${h(fallback.toLocaleString("en-US"))}${btn("settings-config", "Reset", { key, value: null }, "st-reset")}`}</span>`) +
  `<span class="st-stepper">${stepButton(key, value, -1, label)}<label class="st-num"><input type="text" inputmode="numeric" data-key="${h(key)}" data-value="${value}" value="${h(value.toLocaleString("en-US"))}" aria-label="${h(label)}" autocomplete="off" spellcheck="false">${unit ? `<span>${h(unit)}</span>` : ""}</label>${stepButton(key, value, 1, label)}</span>`;
/// How far − and + move a number: a step that suits its size.
const stepOf = (value: number) => value >= 1_000_000 ? 100_000 : value >= 10_000 ? 1_000 : value >= 1_000 ? 100 : value >= 100 ? 10 : 1;
function stepButton(key: string, value: number, way: 1 | -1, label: string) {
  const max = SETTINGS_KEYS[key]?.max ?? Infinity, next = Math.min(max, Math.max(1, value + way * stepOf(way < 0 && value > 1 ? value - 1 : value)));
  const off = next === value;
  return `<button type="button" class="st-step" data-action="settings-config" data-args="${h(JSON.stringify({ key, value: next }))}" aria-label="${h(`${label}: ${way < 0 ? "less" : "more"}`)}" tabindex="-1"${off ? " disabled" : ""}>${way < 0 ? "−" : "+"}</button>`;
}
/// A fact with nothing to change, on the right in place of a control.
const value = (text: string) => `<code class="st-val" title="${h(text)}">${h(text)}</code>`;
/// The daemon's own limits when config.toml says nothing (DEFAULT_AGENT_LIMITS).
export const AGENT_DEFAULTS = { maxModelRounds: 64, maxToolCalls: 256 } as const;
const kbd = (keys: string) => keys.split(" ").map((item) => `<kbd>${h(item)}</kbd>`).join("");

function shortcuts(mac: boolean): Group[] {
  const cmd = mac ? "⌘" : "Ctrl+", alt = mac ? "⌥" : "Alt+";
  const row = (title: string, keys: string, line = ""): SettingsRow => ({ title, line, control: `<span class="st-keys">${kbd(keys)}</span>`, keywords: "shortcut key" });
  return [
    { name: "Anywhere", rows: [row("New chat", `${cmd}N`), row("Search chats", `${cmd}K`), row("Open a folder", `${cmd}O`), row("Settings", `${cmd},`), row("Next and previous chat", "Ctrl+Tab Ctrl+⇧Tab"), row("Drive", `${alt}J`, "Its line, or its ideas"), row("Text size", `${cmd}+ ${cmd}− ${cmd}0`), row("Undo a delete", `${cmd}Z`)] },
    { name: "On a tab", rows: [row("Move focus between tabs", "← → Home End", "Enter or Space opens the focused chat; Tab leaves the tab strip")] },
    { name: "In the composer", rows: [row("Send", "↵"), row("Steer the turn that is running", "↵", "Delivered after its next step"), row("Queue for after it", `${alt}↵`), row("Change mode", `${alt}M`, "Ask, Accept edits, Plan, Auto"), row("Commands", "/"), row("Files", "@"), row("Accept a suggestion", "Tab", `When the empty composer shows a suggested prompt; ${alt}→ works too`), row("Complete a command or file", "Tab", "While its suggestions are open; Shift+Tab moves focus backward"), row("Where a new chat lives", `${alt}P`, "On Home")] },
    { name: "Answering", rows: [row("Pick a choice", "1 9", "On a question or an approval"), row("Close a page or a sheet", "Esc")] },
  ];
}

/// The agent tools' names, as a sentence: "Claude Code, Codex and Gemini".
const listWords = (items: string[]) => items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
const folderName = (root: string) => root.replace(/[\\/]+$/, "").split(/[\\/]/).at(-1) || root;

/// Settings › Agents: one switch for every agent, then each
/// agent everywhere, in some projects (ticked under it), or off.
function agentsPage(view: SettingsView): Page {
  const choice = view.info?.agents;
  const sub = "The agent tools on this computer. They can be opened as chats, used for side work, and they post on Today.";
  if (!choice) return { id: "agents", title: "Agents", sub, groups: [{ name: "Agents", rows: [{ title: view.info ? "The daemon can't say" : "Reading…", line: view.info ? "Restart the daemon to choose agents here" : "", keywords: "agents claude code codex gemini" }] }] };
  const found = choice.agents.map((agent) => agent.name);
  if (!found.length) return { id: "agents", title: "Agents", sub, groups: [{ name: "Agents", rows: [{ title: "No agent tools found", line: "Install Claude Code, Codex or Gemini and they show here", keywords: "agents claude code codex gemini install" }] }] };
  const on = !choice.off;
  // Projects to tick: the folders you trust, then any kept that you don't.
  const projects = [...new Set([...(view.info?.trusted ?? []), ...choice.agents.flatMap((agent) => agent.projects)])];
  const rows: SettingsRow[] = choice.agents.map((agent) => {
    const where = agent.mode === "every" ? "In every project" : agent.mode === "off" ? "Off everywhere" : agent.projects.length ? `In ${listWords(agent.projects.map(folderName))}` : "In no projects yet. Tick one below";
    const pick = (mode: "every" | "some" | "off") => ({ agent: agent.id, mode });
    return {
      title: agent.name,
      line: on ? where : "Off, with every agent",
      control: on ? segments([["Everywhere", agent.mode === "every", "agent-choice", pick("every")], ["Some projects", agent.mode === "some", "agent-choice", pick("some")], ["Off", agent.mode === "off", "agent-choice", pick("off")]], `Where ${agent.name} works`) : "",
      keywords: `agents agent project ${agent.name.toLowerCase()} off on`,
      fold: on && agent.mode === "some" ? (projects.length
        ? choices(`Projects for ${agent.name}`, projects.map((root): [string, boolean, string, Record<string, unknown>] => {
          const kept = agent.projects.includes(root);
          return [`${kept ? "✓ " : ""}${folderName(root)}`, kept, "agent-choice", { agent: agent.id, mode: "some", projects: kept ? agent.projects.filter((item) => item !== root) : [...agent.projects, root] }];
        }))
        : `<p class="st-hint">Open a project once and it shows here to tick.</p>`) : "",
    };
  });
  // The model each agent works on, picked here (it was only on an agent's Today profile).
  const models: SettingsRow[] = choice.agents.filter((agent) => agent.mode !== "off" && agent.runs).map((agent) => {
    const runs = agent.runs!, fold = `agent-model:${agent.id}`, open = view.fold === fold;
    const current = runs.options.find((option) => option.id === (runs.model ?? "")) ?? runs.options[0];
    const pick = (model: string, effort: string | null) => ({ agent: agent.id, model, effort: effort ?? "" });
    return {
      title: agent.name,
      line: runs.model ? `Your pick${current?.note && current.note !== "your pick" ? `, ${current.note}` : ""}` : current?.note ?? "Tool default",
      control: word(fold, runs.label, open),
      keywords: `agents agent model ${agent.name.toLowerCase()} runs on thinking`,
      fold: open ? choices(`${agent.name} model`, runs.options.map((option): [string, boolean, string, Record<string, unknown>] => [option.id ? option.label : `Tool default${current && !runs.model && option.note ? ` · ${option.note.split(",")[0]}` : ""}`, (runs.model ?? "") === option.id, "agent-model", pick(option.id, runs.effort)]))
        + (runs.efforts ? choices(`${agent.name} thinking`, [["Tool default", !runs.effort, "agent-model", pick(runs.model ?? "", null)], ...runs.efforts.map((effort): [string, boolean, string, Record<string, unknown>] => [effort[0]!.toUpperCase() + effort.slice(1), runs.effort === effort, "agent-model", pick(runs.model ?? "", effort)])], "Thinking") : "") : "",
    };
  });
  return { id: "agents", title: "Agents", sub, groups: [
    { name: "All agents", rows: [{ title: "Agents", line: on ? `On: ${listWords(found)} ${found.length === 1 ? "was" : "were"} found on this computer` : "Off: no agent chats, side work, hand-offs or Today posts", control: toggle(on, "agent-choice", { off: on }, "Agents"), keywords: "agents off on turn off disable" }] },
    { name: "Each agent", rows, hint: "Where one is off, side work and hand-offs run on the chat’s own model and it leaves the Agents list. Its old chats stay readable." },
    ...(on && models.length ? [{ name: "Models", rows: models, hint: "Each agent's chats, side work and hand-offs run on this. Tool default is what the tool itself is set to." }] : []),
  ] };
}

function pages(view: SettingsView): Page[] {
  const info = view.info;
  const out: Page[] = [];
  out.push({ id: "overview", title: "Settings", sub: "", html: overview(view), groups: [] });
  const restartNote = (prefixes: string[]) => info?.restart.some((key) => prefixes.some((prefix) => key.startsWith(prefix))) ? "Changed here: applies when the daemon restarts." : undefined;
  out.push({ id: "general", title: "General", sub: "Where Demesne opens and what it keeps doing while you work.", groups: [
    { name: "Starting", rows: [
      { title: "Open on", line: "Where the window lands when you open Demesne", control: segments([["Home", view.general.openOn === "home", "settings-local", { key: "openOn", value: "home" }], ["Last chat", view.general.openOn === "last", "settings-local", { key: "openOn", value: "last" }]], "Open on"), keywords: "launch start home last chat" },
    ] },
    { name: "While it works", rows: [
      ...(view.desktop ? [{ title: "Keep this computer awake while something runs", line: "A chat's turn or a Drive run; the display may still sleep", control: toggle(view.general.awake, "settings-local", { key: "awake", value: !view.general.awake }, "Keep this computer awake"), keywords: "sleep awake power battery" }] : []),
    ], hint: "Closing the window leaves the daemon running, so Drive, routines and mail carry on." },
    ...(view.general.updates ? [{ name: "Updates", rows: [
      { title: "Update Demesne by itself", line: view.general.updates.line, control: toggle(view.general.updates.on, "settings-local", { key: "updates", value: !view.general.updates.on }, "Update Demesne by itself"), keywords: "update upgrade version release download restart" },
      { title: view.general.updates.check.title, line: view.general.updates.check.line, tone: view.general.updates.check.tone, control: view.general.updates.check.can ? link("update-check", "Check now") : "", keywords: "update check now version newest latest" },
    ] }] : []),
  ] });
  out.push({ id: "notifications", title: "Notifications", sub: view.desktop ? "System notifications on Linux, macOS and Windows while the app is out of focus. Each kind has its own switch." : "Banners come from the desktop app.", groups: [
    { name: "Tell me when", rows: NOTIFY_KINDS.map(([kind, title, line]) => ({ title, line, control: view.desktop ? toggle(view.notify[kind], "notify-kind", { kind, on: !view.notify[kind] }, title) : "", keywords: "notifications banners alerts notify" })) },
  ] });
  const systemSource=view.appearance.systemSource;
  const themeLabel = view.appearance.themes.find((item) => item.name === view.appearance.theme)?.label ?? view.appearance.theme;
  const themeGroups: [string, SettingsTheme[]][] = [["Yours", []], ["Dark", []], ["Light", []]];
  for (const item of view.appearance.themes) themeGroups[item.name.startsWith("custom-") ? 0 : (item.light ?? /light|latte/.test(item.name)) ? 2 : 1]![1].push(item);
  out.push({ id: "appearance", title: "Appearance", sub: "How the app looks on this computer. The window below is drawn with your choices.", html: appearanceTop(view, themeLabel, themeGroups), groups: [
    { name: "Look", rows: [
      ...(systemSource ? [
        { title: "Use an external System palette", line: "Off uses Demesne’s own colors and follows system light/dark. On reads the palette file below when System is selected.", control: toggle(systemSource.enabled,"system-theme-toggle",{enabled:!systemSource.enabled},"Use an external System palette"), keywords: "system theme palette external kuru switch" },
        { title: "System palette file", line: systemSource.error ? `Could not reload: ${systemSource.error}. Keeping the last valid palette, or Demesne’s default.` : "A JSON file or symlink on the daemon’s computer. Saving a path does not enable it or change the selected theme.", fold: `<form id="system-theme-source" class="st-text" data-kind="system-theme"><input name="path" value="${h(systemSource.path)}" aria-label="System palette file" maxlength="4096" autocomplete="off" spellcheck="false"><button type="submit" class="st-link">Save path</button></form>`, keywords: "system theme file path symlink kuru external json" },
      ] : []),
      { title: "Theme", line: `${themeLabel}. The palette for the whole app, picked from the cards above`, keywords: "colour color dark light palette theme" },
      ...(view.desktop && view.glass ? [{ title: "Glass", line: "How much of the desktop shows through the window", control: `<label class="st-range">Clear<input type="range" min="0" max="100" step="1" value="${view.appearance.glass}" data-glass aria-label="Glass">Solid</label>`, keywords: "glass transparent translucent blur vibrancy opacity" }] : []),
      ...(/^demesne(-light)?$/.test(view.appearance.theme) ? [{ title: "Ink", line: "The colour every grey is made from, and the accent with it", control: `<span class="st-inks" role="group" aria-label="Ink">${INKS.map(([id, label, swatch]) => `<button type="button" class="${view.appearance.ink === id ? "on" : ""}" style="--swatch:${swatch}" title="${label}" aria-label="${label}" aria-pressed="${view.appearance.ink === id}" data-action="settings-local" data-args="${h(JSON.stringify({ key: "ink", value: id }))}"></button>`).join("")}</span>`, keywords: "ink tint hue colour color accent warm cool" }] : []),
      { title: "Activity border", line: "Show the moving blue border while a reply or check is running", control: toggle(view.appearance.activityBorder, "settings-local", { key: "activityBorder", value: !view.appearance.activityBorder }, "Activity border"), keywords: "blue edge rim animation" },
      ...(view.desktop ? [{ title: "Text size", line: "The size of everything in the window", control: segments(([["Small", 0.9], ["Default", 1], ["Large", 1.1]] as [string, number][]).map(([label, zoom]) => [label, view.appearance.zoom === zoom, "settings-set", { method: "desktop-zoom", args: { zoom } }]), "Text size"), keywords: "zoom font scale" }] : []),
    ] },
  ] });
  out.push({ id: "keys", title: "Keyboard shortcuts", sub: "Every shortcut in one list, by where it works.", groups: shortcuts(view.mac) });
  const archived = view.archived;
  out.push({ id: "archived", title: "Archived chats", sub: "Chats you put away. Restore brings one back to its project.", groups: [
    { name: "Archived", right: archived ? String(archived.length) : "", rows: archived === null ? [{ title: "Reading…" }] : archived.length ? archived.map((chat) => ({ title: chat.title, line: `${chat.workspace ? chat.workspace.replace(/[\\/]$/, "").split(/[\\/]/).at(-1) : "Just a chat"} · archived ${new Date(chat.at).toLocaleDateString([], { month: "short", day: "numeric" })}`, control: link("chats-restore", "Restore", { id: chat.id }), keywords: "archive restore" })) : [{ title: "Nothing archived", line: "Archive a chat from its ⋯ and it waits here" }] },
  ] });
  const scores = (view.usage ?? []).filter((score) => score.turns > 0).sort((a, b) => b.turns - a.turns);
  const most = Math.max(1, ...scores.map((score) => score.turns));
  const runs = scores.reduce((sum, score) => sum + score.driveRuns, 0), landed = scores.reduce((sum, score) => sum + score.driveLanded, 0);
  out.push({ id: "usage", title: "Usage", sub: "The last 30 days, counted from your own chats on this computer, and what your plan has left.", html: usageTop(view, scores), groups: [
    { name: "Turns by model", right: scores.length ? ((n) => `${n} turn${n === 1 ? "" : "s"}`)(scores.reduce((sum, score) => sum + score.turns, 0)) : "", rows: view.usage === null ? [{ title: "Counting…" }] : scores.length ? scores.map((score) => {
      const ended = score.finished + score.failed;
      return { title: view.modelWords({ id: score.model }), line: [`${score.provider}`, `${score.turns} ${score.turns === 1 ? "turn" : "turns"}`, ended ? `${Math.round((score.finished / ended) * 100)}% finished` : "", score.tokensPerSecond ? `${Math.round(score.tokensPerSecond)} tok/s` : ""].filter(Boolean).join(" · "), control: `<span class="st-bar" aria-hidden="true"><i style="width:${Math.max(3, Math.round((score.turns / most) * 100))}%"></i></span><span class="st-count">${score.turns}</span>`, keywords: "usage turns tokens speed model" };
    }) : [{ title: "Nothing yet", line: "Turns show here once a model has answered" }] },
    { name: "Drive runs", rows: [{ title: "Runs", line: runs ? `${landed} applied or opened as a PR` : "None in the last 30 days", control: `<span class="st-count">${runs}</span>`, keywords: "drive runs branches" }] },
  ] });
  const rules = info?.allow ?? [];
  out.push({ id: "permissions", title: "Permissions", sub: "What it may do without asking, and where.", html: permissionsTop(view), groups: [
    { name: "Mode", hidden: true, rows: [{ title: "Mode", line: "Ask, Accept edits, Plan or Auto for this chat", keywords: "mode ask accept edits plan auto approvals" }] },
    { name: "It no longer asks about", hidden: true, rows: rules.map(({ rule }) => ({ title: `\`${ruleWords(rule).what}\``, line: ruleWords(rule).how, keywords: "allow rule always learned approvals" })) },
    { name: "Trusted folders", hidden: true, rows: (info?.trusted ?? []).map((root) => ({ title: `\`${homeWords(root, view.home)}\``, line: "A trusted folder", keywords: "trust folder project untrust" })) },
  ] });
  const auto = view.drive.auto;
  out.push({ id: "drive", title: "Drive", sub: "Drive picks work on its own, each run on its own branch. It never pushes, leaves results for your review, and pauses when it needs your input.", groups: [
    { name: view.drive.project ? `This project · ${view.drive.project}` : "This project", rows: [view.drive.project && auto
      ? { title: "Start on its own", line: `After ${auto.quietMinutes} quiet minutes it runs the top idea, at most ${auto.perDay} a day${auto.usedToday ? ` (${auto.usedToday} today)` : ""}`, control: toggle(auto.on, "drive-auto", { on: !auto.on }, "Start on its own"), keywords: "drive auto quiet start own" }
      : { title: "Start on its own", line: "Open a project to set Drive for it", keywords: "drive auto quiet" }] },
    { name: "All projects · limits for new missions", rows: info ? [
      { title: "Active time", line: "It stops and leaves the branch for you", control: number("drive.max_active_minutes", info.drive.maxActiveMinutes, "min", "Active time in minutes", DEFAULT_DRIVE_LIMITS.maxActiveMinutes), keywords: "drive limit minutes time" },
      { title: "Tokens", line: "Planning and coding together", control: number("drive.max_tokens", info.drive.maxTokens, "", "Tokens", DEFAULT_DRIVE_LIMITS.maxTokens), keywords: "drive limit tokens budget" },
      { title: "Tasks", line: "Steps it hands to the coder, at most 64", control: number("drive.max_tasks", info.drive.maxTasks, "", "Tasks", DEFAULT_DRIVE_LIMITS.maxTasks), keywords: "drive limit tasks" },
    ] : [{ title: "Reading…" }], hint: "A mission reads these when it starts." },
  ] });
  const subagent = info?.subagent;
  // Unset or "auto": your agent tools, picked per job; "same": the chat's model.
  const agentWords = (id: string) => subagent?.models.find((model) => model.id === id)?.provider.replace(/ on this machine$/, "") ?? view.modelWords({ id });
  const subagentLabel = !subagent?.model || subagent.model === "auto" ? "Auto · your agents" : subagent.model === "same" ? "Same as the chat" : subagent.model.startsWith("agent:") ? agentWords(subagent.model) : view.modelWords({ id: subagent.model });
  out.push({ id: "models", title: "Models", sub: "Which model answers, what helpers run on, and how far one turn may go.", note: restartNote(["agent.", "images."]), groups: [
    { name: "Answers", rows: [
      { title: "Model", line: `${view.model.words}${view.model.provider ? ` from ${view.model.provider}` : ""}${view.model.reasoning ? `, ${view.model.reasoning} thinking` : ""}. This chat uses it`, control: link("overlay", "Change", { name: "models" }), keywords: "model reasoning thinking effort" },
      ...(view.model.chatgpt !== null ? [{ title: "ChatGPT plan", line: `Usage counts against ${view.model.chatgpt || "your"} plan`, control: link("open-link", "Manage ↗", { url: "https://chatgpt.com/settings/usage" }), keywords: "usage billing account chatgpt" }] : []),
      ...(subagent ? [{ title: "Subagents run on", line: "Helpers a turn starts for side work. Auto runs them on Claude Code, Codex or Gemini when you have them", control: word("subagent", subagentLabel, view.fold === "subagent"), keywords: "subagent helper model",
        fold: view.fold === "subagent" ? choices("Subagent model", [["Auto · your agents", !subagent.model || subagent.model === "auto", "subagent-model", { model: null }], ["Same as the chat", subagent.model === "same", "subagent-model", { model: "same" }], ...subagent.models.map((model): [string, boolean, string, Record<string, unknown>] => [model.id.startsWith("agent:") ? agentWords(model.id) : view.modelWords({ id: model.id }), subagent.model === model.id, "subagent-model", { model: model.id }])]) : "" },
        { title: "How often", line: "How readily a turn hands bigger lookups to subagents instead of reading everything itself. Less is how it used to be", control: segments((["less", "usual", "more"] as const).map((often): [string, boolean, string, Record<string, unknown>] => [often === "less" ? "Less" : often === "usual" ? "Usual" : "More", (subagent.often ?? "usual") === often, "subagent-often", { often }]), "How often subagents are sent"), keywords: "subagent helper delegate often more less" }] : []),
      ...(info?.images ? [{ title: "Images", line: "The model that makes pictures when you ask for one", control: `<form class="st-text" data-key="images.model"><input value="${h(info.images.model ?? "")}" aria-label="Image model" autocomplete="off" spellcheck="false"></form>`, keywords: "image picture generation" }] : []),
    ] },
    { name: "Limits for one turn", rows: info ? [
      { title: "Model rounds", line: "A turn stops after this many replies from the model", control: number("agent.max_model_rounds", info.agent.maxModelRounds, "", "Model rounds", AGENT_DEFAULTS.maxModelRounds), keywords: "limit rounds turn" },
      { title: "Tool calls", line: "And after this many tool calls", control: number("agent.max_tool_calls", info.agent.maxToolCalls, "", "Tool calls", AGENT_DEFAULTS.maxToolCalls), keywords: "limit tools turn" },
    ] : [{ title: "Reading…" }], hint: "The daemon reads these when it starts." },
  ] });
  out.push(agentsPage(view));
  const providerRow = (item: SettingsView["providers"]["items"][number]): SettingsRow => {
    if (item.key === "new:compatible" || item.endpoint) return { title: item.label, line: `${item.active ? "In use. " : ""}${item.detail}`,
      control: link("compatible-open", item.status === "signed-in" ? "Manage API key" : "Add API key", { key: item.key }) + (item.status === "signed-in" ? link("provider-signout", "Remove saved key", { key: item.key }, " quiet") : ""),
      fold: view.fold === `compatible:${item.key}` ? `<div data-compatible-provider="${h(item.key)}" data-endpoint="${h(item.endpoint)}" data-model="${h(item.model)}"></div>` : "", keywords: "add manage openai compatible api key model server endpoint base url" };
    if (item.kind === "anthropic") return { title: item.label, line: `${item.active ? "In use. " : ""}${item.detail}`,
      control: link("anthropic-open", item.status === "signed-in" ? "Manage API key" : "Add API key", { key: item.key }) + (item.status === "signed-in" ? link("provider-signout", "Remove saved key", { key: item.key }, " quiet") : ""),
      fold: view.fold === `anthropic:${item.key}` ? `<div data-anthropic-provider="${h(item.key)}"></div>` : "", keywords: "add manage anthropic claude api key connect" };
    if (item.kind === "google") return { title: item.label, line: `${item.active ? "In use. " : ""}${item.detail}`,
      control: link("google-ai-open", item.status === "signed-in" ? "Manage API key" : "Add API key", { key: item.key }) + (item.status === "signed-in" ? link("google-ai-disconnect", "Remove saved key", { key: item.key }, " quiet") : ""),
      fold: view.fold === `google:${item.key}` ? `<div data-google-provider="${h(item.key)}"></div>` : "", keywords: "add manage google gemini ai studio api key test connect" };
    const signing = view.providers.signingIn === item.key;
    const action = signing ? "provider-cancel" : item.status === "signed-in" ? "provider-signout" : item.status === "signed-out" ? "provider-signin" : "";
    // Codex, ChatGPT and OpenRouter sign in through the browser: "api key" finds only providers that take one.
    return { title: item.label, line: signing ? "Waiting for your browser…" : `${item.active ? "In use. " : ""}${item.detail}`, control: action ? link(action, signing ? "Cancel" : item.status === "signed-in" ? "Sign out" : "Sign in", { key: item.key }, item.status === "signed-in" || signing ? "" : " key") : "", keywords: `sign in account local provider${item.kind === "api-key" ? " api key" : ""}` };
  };
  // Put editable keys together, separate from browser sign-ins and configured servers.
  const keyEditor = (item: SettingsView["providers"]["items"][number]) => item.kind === "anthropic" || item.kind === "google" || item.kind === "api-key" && Boolean(item.endpoint || item.key === "new:compatible");
  const keys = view.providers.items.filter(keyEditor), others = view.providers.items.filter((item) => !keyEditor(item));
  const signedIn = others.filter((item) => item.status === "signed-in"), notYet = others.filter((item) => item.status === "signed-out"), configured = others.filter((item) => item.status !== "signed-in" && item.status !== "signed-out");
  out.push({ id: "providers", title: "Providers", sub: "Where models come from: accounts, API keys and model servers on this computer.", groups: [
    ...(keys.length ? [{ name: "API keys", rows: keys.map(providerRow) }] : []),
    ...(signedIn.length ? [{ name: "Signed in", rows: signedIn.map(providerRow) }] : []),
    ...(notYet.length ? [{ name: "Sign in with your browser", rows: notYet.map(providerRow) }] : []),
    ...(configured.length ? [{ name: "Configured providers", rows: configured.map(providerRow) }] : []),
    { name: "Provider setup", rows: [
      { title: "Google API keys", line: "Create or revoke a key in Google AI Studio. Removing a saved key here does not revoke it at Google.", control: link("open-link", "AI Studio ↗", { url: "https://aistudio.google.com/apikey" }), keywords: "google gemini key billing quota" },
      { title: "Setup wizard", line: view.providers.message ?? "Set up a model server or sign in with your browser", control: link("setup", "Open setup"), keywords: "add provider configure setup" },
    ] },
  ] });
  const running = new Map(view.connectors.servers.map((server) => [server.name, server]));
  const servers = info?.mcp ?? view.connectors.servers.map((server) => ({ name: server.name, command: "", mine: false }));
  out.push({ id: "connectors", title: "Connectors", sub: "Tools from MCP servers, offered to every chat. Each server runs on this computer.", note: restartNote(["mcp."]), groups: [
    { name: "Servers", right: servers.length ? String(servers.length) : "", rows: [
      ...servers.map((server) => {
        const live = running.get(server.name);
        const state = live ? `<span class="st-state ${live.state}">${live.state === "ready" ? "Ready" : live.state === "starting" ? "Starting" : "Failed"}</span>` : `<span class="st-state">After a restart</span>`;
        return { title: server.name, line: [server.command ? `\`${server.command}\`` : "", live ? `${live.tools} ${live.tools === 1 ? "tool" : "tools"}` : ""].filter(Boolean).join(" · "), control: state + (server.mine ? link("mcp-remove", "Remove", { name: server.name }, " quiet") : ""), keywords: "mcp server connector tools" };
      }),
      { title: "Add a server", line: "A name, and the command that starts it", control: "", keywords: "add mcp server connector", fold: `<form class="st-add" id="mcp-new"><input name="name" placeholder="github" aria-label="Server name" autocomplete="off" spellcheck="false"><input name="command" placeholder="npx @modelcontextprotocol/server-github" aria-label="Command" autocomplete="off" spellcheck="false"><button type="submit" class="st-link">Add</button></form>` },
    ] },
  ] });
  out.push(browserPage(view));
  out.push({ id: "heartbeat", title: "Heartbeat", sub: "Agents on this computer and paired ones, like Claude Code and Codex, can message your chats.", note: restartNote(["heartbeat."]), groups: [
    { name: "Heartbeat", rows: [
      { title: "Talk to agents nearby", line: view.connectors.heartbeat ? "On: each chat has an address and mail arrives as a turn" : info?.heartbeat ? "On, but the Heartbeat daemon isn't answering" : "Off", control: info ? toggle(info.heartbeat, "settings-config", { key: "heartbeat.enabled", value: !info.heartbeat }, "Talk to agents nearby") : "", keywords: "heartbeat agents mail claude code codex" },
    ] },
    { name: "Nearby now", right: view.agents.length ? String(view.agents.length) : "", rows: view.agents.length ? view.agents.map((agent) => ({ title: agent.name, line: [agent.project, agent.local ? "on this computer" : agent.node].filter(Boolean).join(" · "), keywords: "agent nearby" })) : [{ title: "No agents nearby", line: "They show here while they run" }] },
  ] });
  out.push({ id: "data", title: "Data and daemon", sub: "Where Demesne keeps your chats, and the daemon that runs them.", groups: [
    { name: "Where it keeps things", rows: info ? [
      { title: "Data folder", line: "Your chats, Drive runs and Foundry pages", control: value(homeWords(info.dataDirectory, view.home)), keywords: "data folder database" },
      { title: "Settings file", line: "What these pages change, as config.toml", control: value(homeWords(info.configPath, view.home)), keywords: "config toml file" },
    ] : [{ title: "Reading…" }] },
    { name: "The daemon", rows: [
      { title: view.online ? "Running" : "Not answering", line: "It keeps running when you close the window, so Drive, routines and mail go on", control: info ? value(info.server.replace(/^https?:\/\//, "").replace(/\/$/, "")) : "", keywords: "daemon server address quit close background" },
      { title: "Restart the daemon", line: info?.restart.includes("app.update") ? "A newer daemon came with this app; it restarts by itself once nothing is working" : info?.restart.length ? "Settings you changed wait for a restart" : "It reads its settings again; waits until nothing is working", control: link("restart-daemon", "Restart", {}, info?.restart.length ? " warn" : ""), keywords: "restart daemon reload" },
    ] },
    { name: "Conversations", rows: [
      { title: "All conversations", line: `${view.chats.all} ${view.chats.all === 1 ? "chat" : "chats"}${view.chats.here !== view.chats.all ? `, ${view.chats.here} in this project` : ""}`, control: link("page-open", "Show", { page: "active" }), keywords: "sessions history chats" },
      { title: "Clean up", line: "Delete empty, quick and old chats; you choose which first", control: link("overlay", "Review", { name: "cleanup" }), keywords: "delete clean sessions" },
    ] },
  ] });
  return merged(sorted(out, view));
}

/// Settings › Browser: the sites you're signed in to in another browser, ticked to bring
/// into this project's browser, and what it already has. Email and money sites show, greyed, and can't be ticked.
function browserPage(view: SettingsView): Page {
  const b = view.browser, data = b.data, sub = "Bring the sign-ins you need in from your other browsers, so the model doesn't have to sign in. Only the sites you pick come in.";
  if (!b.root) return { id: "browser", title: "Browser", sub, groups: [{ name: "Sign-ins", rows: [{ title: "Open a project first", line: "Sign-ins go into one project's browser, shared by its chats", keywords: "browser sign in cookies import chrome safari firefox arc" }] }] };
  if (!data) return { id: "browser", title: "Browser", sub, groups: [{ name: "Sign-ins", rows: [{ title: "Reading your browsers…", keywords: "browser sign in cookies import" }] }] };
  const from = data.sources.find((one) => one.id === data.from), keywords = "browser sign in cookies import chrome arc brave edge safari firefox";
  const ready = data.sources.filter((one) => one.state === "ready"), other = data.sources.filter((one) => one.state !== "ready");
  const groups: Group[] = [];
  const sourceRow: SettingsRow = { title: "From", line: ready.length ? ready.some((one) => one.label.includes(" · ")) ? "The browser, and which of its profiles, to bring sign-ins in from" : "The browser to bring sign-ins in from" : "No browser whose sign-ins Demesne can read", control: ready.length > 1 ? segments(ready.map((one) => [one.label, one.id === data.from, "signins-from", { from: one.id }]), "From") : ready[0] ? value(ready[0].label) : "", keywords };
  const otherRows: SettingsRow[] = other.map((one) => one.state === "disk"
    ? { title: one.label, line: "Its sign-ins sit in a protected folder: turn on Full Disk Access for Demesne, then come back", control: link("open-link", "Open ↗", { url: "x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles" }, " quiet"), keywords }
    : { title: one.label, line: "On Windows it locks its sign-ins to itself, so they can't be brought in", keywords });
  groups.push({ name: "Sign-ins", rows: [sourceRow, ...otherRows] });
  if (from) {
    const kept = new Set(data.kept.map((one) => one.site));
    // Email and money sites sit at the end, greyed: they show so you know why they never come in.
    const sites = data.sites.filter((one) => !kept.has(one.site)).sort((a, b) => Number(Boolean(a.never)) - Number(Boolean(b.never)));
    const all = view.fold === "signins", shown = all ? sites : sites.slice(0, SITES_SHOWN);
    const rows: SettingsRow[] = shown.map((one) => one.never
      ? { title: one.site, line: "Email and money sites never come in", keywords: `${keywords} ${one.site}` }
      : { title: one.site, line: [agoWords(one.lastUsed) && `Used ${agoWords(one.lastUsed)}`, `${one.cookies} ${one.cookies === 1 ? "cookie" : "cookies"}`].filter(Boolean).join(" · "), control: toggle(b.picked.includes(one.site), "signins-pick", { site: one.site }, `Bring in ${one.site}`), keywords: `${keywords} ${one.site}` });
    if (sites.length > SITES_SHOWN) rows.push({ title: all ? "Show fewer" : `Show all ${sites.length}`, control: link("settings-fold", all ? "Fewer" : "All", { fold: "signins" }, " quiet") });
    if (!sites.length) rows.push({ title: data.error ? "Couldn't read them" : "Nothing to bring in", line: data.error ?? `Every site you're signed in to in ${from.label} is here already`, ...(data.error ? { tone: "bad" as const } : {}) });
    const n = b.picked.length, mac = view.mac && from.id !== "firefox" && from.id !== "safari";
    if (sites.length) rows.push({ title: b.busy === "bring" ? "Bringing them in…" : n ? `Bring in ${n} ${n === 1 ? "sign-in" : "sign-ins"}` : "Tick the sites this project needs", line: b.said || (mac ? `The Mac asks once to share ${from.label.split(" · ")[0]}'s key. A copy is taken now: signing out in ${from.label} later doesn't sign Demesne out` : `A copy is taken now: signing out in ${from.label} later doesn't sign Demesne out`), ...(b.said.startsWith("!") ? { tone: "bad" as const, line: b.said.slice(1) } : {}), control: n && b.busy !== "bring" ? link("signins-bring", "Bring in") : "" });
    groups.push({ name: `Signed in, in ${from.label}`, right: n ? `${n} ticked` : "", rows });
  }
  groups.push({ name: `In ${b.project || "this project"}`, right: data.kept.length ? String(data.kept.length) : "", rows: data.kept.length
    ? data.kept.map((one) => ({ title: one.site, line: `From ${data.sources.find((source) => source.id === one.from)?.label ?? one.from} · ${agoWords(one.at)}`, control: link("signins-remove", "Remove", { site: one.site }, " quiet"), keywords: `${keywords} ${one.site}` }))
    : [{ title: "Nothing brought in yet", line: "Its chats share whatever you bring in, and it stays after a restart" }], hint: "Another project doesn't get these. Remove one to sign the browser out of that site." });
  return { id: "browser", title: "Browser", sub, groups };
}

/// Each row on the page it's about. Side work joins Agents, your
/// chats join the archived ones on Chats, Appearance's rows split into the
/// window and the System palette, and Notifications and Data get a picture.
function sorted(out: Page[], view: SettingsView): Page[] {
  const page = (id: SettingsSection) => out.find((item) => item.id === id);
  const models = page("models"), agents = page("agents");
  const side = models?.groups[0]?.rows.filter((row) => row.title === "Subagents run on" || row.title === "How often") ?? [];
  if (models && agents && side.length) {
    models.groups[0]!.rows = models.groups[0]!.rows.filter((row) => !side.includes(row));
    agents.groups.push({ name: "Side work", rows: side });
  }
  const data = page("data"), chats = page("archived");
  const yours = data?.groups.find((group) => group.name === "Conversations");
  if (data && chats && yours) {
    data.groups = data.groups.filter((group) => group !== yours);
    chats.groups.unshift({ ...yours, name: "Your chats" });
  }
  const look = page("appearance");
  if (look?.groups[0]) {
    const rows = look.groups[0].rows, palette = rows.filter((row) => /palette/i.test(row.title)), theme = rows.filter((row) => row.title === "Theme");
    look.groups = [
      { name: "Window", rows: rows.filter((row) => !palette.includes(row) && !theme.includes(row)) },
      ...(palette.length ? [{ name: "System palette", rows: palette, hint: "For a desktop themed by one tool: Demesne takes its colours from a file when the System theme is picked." }] : []),
      { name: "Theme", hidden: true, rows: theme },
    ];
  }
  if (data) {
    data.html = daemonCard(view);
    // The card says it now; its rows stay for search.
    for (const group of data.groups) if (group.name === "The daemon") group.hidden = true;
  }
  return out;
}

/// Data and daemon: whether the daemon runs, at the top, with its restart.
function daemonCard(view: SettingsView): string {
  const info = view.info, waiting = info?.restart.includes("app.update") ? "A newer daemon came with this app. It restarts by itself once nothing is working" : info?.restart.length ? "Settings you changed wait for a restart" : "";
  const where = info ? info.server.replace(/^https?:\/\//, "").replace(/\/$/, "") : "";
  return `<div class="dm-card${view.online ? "" : " off"}"><span class="dm-pulse" aria-hidden="true"><i></i></span><span class="dm-words"><b>${view.online ? "The daemon is running" : "The daemon isn’t answering"}</b><small>${h(waiting || (view.online ? `It runs your chats, and keeps going when you close the window${where ? ` · ${where}` : ""}` : "Chats and Drive wait until it’s back"))}</small></span>${link("restart-daemon", "Restart")}</div>`;
}

/// The card at the top of a page (the Settings facelift): the page's state
/// in one line, drawn in the page's colour, with a small picture of it.
/// Overview has its tiles and Data its daemon card, so they have none.
function summary(view: SettingsView, id: SettingsSection): string {
  const info = view.info;
  const card = (title: string, line: string, art = "") => `<div class="st-hero"><div class="st-hero-tx"><b>${h(title)}</b><small>${h(line)}</small></div>${art ? `<div class="st-hero-art">${art}</div>` : ""}</div>`;
  const chip = (text: string, tone = "") => `<span class="st-chip${tone ? ` ${tone}` : ""}"><i></i>${h(text)}</span>`;
  const bars = (on: number, of: number) => `<span class="st-bars" aria-hidden="true">${Array.from({ length: Math.max(1, Math.min(of, 6)) }, (_, i) => `<i${i < on ? ' class="on"' : ""}></i>`).join("")}</span>`;
  switch (id) {
    case "general": return card(view.general.openOn === "home" ? "Opens on Home" : "Opens on your last chat",
      view.desktop ? view.general.awake ? "Keeps this computer awake while something runs" : "Lets this computer sleep as usual" : "Where the window lands when you open Demesne",
      view.general.updates ? chip(view.general.updates.on ? "Updates itself" : "Updates off", view.general.updates.on ? "ok" : "") : "");
    case "notifications": {
      if (!view.desktop) return card("Banners come from the desktop app", "Open Demesne on your computer to get them");
      const on = NOTIFY_KINDS.filter(([kind]) => view.notify[kind]);
      return card(`${on.length} of ${NOTIFY_KINDS.length} on`, on.length ? `You hear when ${listWords(on.map(([, title]) => title.replace(/^(A|An) /, (word) => word.toLowerCase()).replace(/ on today$/i, "")))}` : "You won't get a banner", `<div class="nt-banner" aria-hidden="true"><span class="nt-mark">d.</span><span class="nt-words"><b>Demesne</b><small>Fix the export button is waiting on you</small></span></div>`);
    }
    case "appearance": {
      const theme = view.appearance.themes.find((item) => item.name === view.appearance.theme);
      const ink = INKS.find(([name]) => name === view.appearance.ink)?.[1] ?? "Neutral";
      const glass = view.glass ? `glass ${view.appearance.glass}%` : "solid window";
      const swatch = theme?.colors ? `<span class="st-swatch" aria-hidden="true">${[theme.colors.bg, theme.colors.surface, theme.colors.accent, theme.colors.text].map((color) => `<i style="background:${h(color)}"></i>`).join("")}</span>` : "";
      return card(theme?.label ?? view.appearance.theme, `${ink} ink · ${glass}${view.appearance.zoom ? ` · text ${Math.round(view.appearance.zoom * 100)}%` : ""}`, swatch);
    }
    case "keys": return card(view.mac ? "⌘K finds any chat" : "Ctrl+K finds any chat", "Every shortcut below works without leaving the keyboard", `<span class="st-keys">${kbd(view.mac ? "⌘N" : "Ctrl+N")}${kbd(view.mac ? "⌘K" : "Ctrl+K")}${kbd(view.mac ? "⌥M" : "Alt+M")}</span>`);
    case "models": return card(view.model.words || "No model yet", view.model.provider ? `From ${view.model.provider}${view.model.reasoning ? ` · ${view.model.reasoning} thinking` : ""}${view.model.chatgpt ? " · signed in" : ""}` : "Pick the model that answers your chats", btn("overlay", "Change", { name: "models" }, "st-link key"));
    case "providers": {
      const signed = view.providers.items.filter((item) => item.status === "signed-in");
      return card(signed.length ? `${signed.length} connected` : "Nothing connected yet", signed.length ? `Answers can come from ${listWords(signed.map((item) => item.label.split(" · ")[0]!))}` : "Sign in or add a key below to start", signed.slice(0, 3).map((item) => chip(item.label.split(" · ")[0]!, "ok")).join(""));
    }
    case "agents": {
      const choice = info?.agents, on = choice && !choice.off ? choice.agents.filter((agent) => agent.mode !== "off") : [];
      return card(!choice ? "Agents" : choice.off ? "Agents are off" : on.length ? `${on.length} ${on.length === 1 ? "agent" : "agents"} at work` : "No agents at work", !choice ? "Reading…" : choice.agents.length ? choice.off ? "No agent chats, side work, hand-offs or Today posts" : `${listWords(on.map((agent) => agent.name))}${on.length ? " can be opened as chats and take side work" : ""}` : "Install Claude Code, Codex or Gemini and they show here");
    }
    case "permissions": {
      const mode = view.permissions.mode, index = MODES.findIndex(([name]) => name === mode);
      return card(mode ? `This chat: ${MODES[index]![1]}` : "Each chat chooses", `It ${modeWords(mode)}${info?.allow.length ? ` · ${info.allow.length} ${info.allow.length === 1 ? "rule" : "rules"} it no longer asks about` : ""}`, bars(index + 1, MODES.length));
    }
    case "drive": {
      const auto = view.drive.auto;
      if (!view.drive.project || !auto) return card("Drive works in a project", "Open a project to set Drive for it");
      return card(auto.on ? "Starts on its own" : "Waits for you", auto.on ? `After ${auto.quietMinutes} quiet minutes, at most ${auto.perDay} a day` : `It starts only when you say so${info ? `, up to ${info.drive.maxActiveMinutes} min each` : ""}`, `<span class="st-hero-meter">${bars(auto.usedToday, auto.perDay)}<small>${auto.usedToday} of ${auto.perDay} ${auto.perDay === 1 ? "run" : "runs"} today</small></span>`);
    }
    case "connectors": case "heartbeat": {
      const ready = view.connectors.servers.filter((server) => server.state === "ready"), tools = ready.reduce((sum, server) => sum + server.tools, 0), failed = view.connectors.servers.some((server) => server.state === "failed");
      const servers = info?.mcp.length ?? view.connectors.servers.length;
      return card(servers ? `${servers} ${servers === 1 ? "server" : "servers"}${tools ? ` · ${tools} tools` : ""}` : "No servers yet", `${failed ? "One didn't start. " : ""}Heartbeat is ${view.connectors.heartbeat ? "on" : info?.heartbeat ? "on, not answering" : "off"}${view.agents.length ? ` · ${view.agents.length} ${view.agents.length === 1 ? "agent" : "agents"} nearby` : ""}`, failed ? chip("Look below", "bad") : ready.length ? chip("Ready", "ok") : "");
    }
    case "browser": {
      const kept = view.browser.data?.kept.length ?? 0;
      return card(!view.browser.root ? "Sign-ins go into a project" : kept ? `${kept} ${kept === 1 ? "sign-in" : "sign-ins"} in ${view.browser.project || "this project"}` : "No sign-ins brought in yet", "From Chrome, Arc, Brave, Edge, Safari or Firefox · only the sites you pick", kept ? chip("Signed in", "ok") : "");
    }
    case "usage": {
      const scores = (view.usage ?? []).filter((score) => score.turns > 0), turns = scores.reduce((sum, score) => sum + score.turns, 0), daily = dailyTotal(scores), top = Math.max(1, ...daily);
      // The empty list below already says "Nothing yet"; a card saying it too adds nothing.
      if (view.usage !== null && !turns) return "";
      return card(view.usage === null ? "Counting…" : turns ? `${turns} ${turns === 1 ? "turn" : "turns"} in 30 days` : "Nothing yet", turns ? `On ${listWords(scores.slice(0, 3).map((score) => view.modelWords({ id: score.model })))}` : "Turns show here once a model has answered",
        turns ? `<span class="ov-spark st-hero-spark" aria-hidden="true">${daily.map((n) => `<i style="height:${n ? Math.max(8, Math.round((n / top) * 100)) : 4}%"${n ? "" : ' class="none"'}></i>`).join("")}</span>` : "");
    }
    case "archived": return card(`${view.chats.all} ${view.chats.all === 1 ? "chat" : "chats"}`, view.archived ? `${view.archived.length} put away${view.chats.here !== view.chats.all ? ` · ${view.chats.here} in this project` : ""}` : "On this computer", btn("page-open", "All chats", { page: "active" }, "st-link"));
    default: return "";
  }
}

/// A section kept inside another page joins it (SETTINGS_HOME); then the
/// pages take the list's order and their final titles.
const RENAME: Partial<Record<SettingsSection, { title: string; sub: string }>> = {
  models: { title: "Models", sub: "Which model answers, and how far one turn may go." },
  providers: { title: "Accounts", sub: "Where models come from: sign-ins, API keys and model servers on this computer." },
  connectors: { title: "Connections", sub: "Things outside Demesne that it talks to: servers that add tools to every chat, and agents nearby that can message your chats." },
  archived: { title: "Chats", sub: "Every conversation on this computer, and the ones you put away." },
  data: { title: "Data and daemon", sub: "The background program that runs your chats, and where Demesne keeps things." },
};
function merged(out: Page[]): Page[] {
  for (const [from, to] of Object.entries(SETTINGS_HOME) as [SettingsSection, SettingsSection][]) {
    const source = out.find((page) => page.id === from), target = out.find((page) => page.id === to);
    if (!source || !target) continue;
    target.groups.push(...source.groups);
    if (source.html) target.html = (target.html ?? "") + source.html;
    if (source.note && source.note !== target.note) target.note = target.note ? `${target.note} ${source.note}` : source.note;
  }
  return SETTINGS_ORDER.map((id) => out.find((page) => page.id === id)!).filter(Boolean).map((page) => ({ ...page, ...RENAME[page.id] }));
}

const ov = (id: SettingsSection) => `data-action="settings-section" data-args="${h(JSON.stringify({ id }))}"`;
const pct = (value: number) => `${Math.round(value)}%`;
/// A ring for one share, 0 to 100.
const ring = (used: number, size = 30) => {
  const r = size / 2 - 3, c = 2 * Math.PI * r, warn = used >= PLAN_LIMIT_AMBER;
  return `<svg class="ov-ring${warn ? " warn" : ""}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-dasharray="${(c * Math.min(100, used) / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
};
const windowWords = (name: string) => name === "weekly" ? "this week" : name.replace("-hour", " hours").replace("-day", " days").replace("-minute", " minutes");
const resetAt = (at: string | null) => {
  if (!at) return "";
  const date = new Date(at), ms = date.getTime() - Date.now();
  if (ms <= 0) return "";
  if (ms < 86_400_000) { const hours = Math.floor(ms / 3_600_000), minutes = Math.round((ms % 3_600_000) / 60_000); return `resets in ${hours ? `${hours} h ` : ""}${minutes} min`; }
  return `resets ${date.toLocaleDateString([], { weekday: "long" })}`;
};
const planTitle = (plan: PlanLimits) => `${plan.provider[0]!.toUpperCase()}${plan.provider.slice(1)}${plan.plan ? ` ${plan.plan[0]!.toUpperCase()}${plan.plan.slice(1)}` : ""}`;
const MODES = [["ask", "Ask", "Asks before edits and commands", ["read"]], ["edits", "Accept edits", "Edits freely, asks before commands", ["read", "edit"]], ["plan", "Plan", "Reads and proposes, changes nothing", ["read"]], ["auto", "Auto", "Does everything without asking", ["read", "edit", "run"]]] as const;
const modeWords = (mode: SettingsView["permissions"]["mode"]) => mode === "edits" ? "edits freely and asks before commands" : mode === "plan" ? "only reads and proposes" : mode === "auto" ? "does everything without asking" : mode === "ask" ? "asks before edits and commands" : "lets each chat choose what it asks about";
/// Turns a day over the window, all models together.
const dailyTotal = (scores: ModelScore[]) => scores.reduce<number[]>((sum, score) => (score.daily ?? []).map((n, i) => n + (sum[i] ?? 0)), []);

/// Settings › Overview: one sentence on how it's set up, six tiles, and what's worth a look.
function overview(view: SettingsView): string {
  const info = view.info, own = view.plans.find((item) => item.provider === view.model.provider), plan = own ?? view.plans[0], auto = view.drive.auto, mode = view.permissions.mode;
  const linkTo = (id: SettingsSection, text: string) => `<button type="button" class="ov-link" ${ov(id)}>${h(text)}</button>`;
  const source = own ? ` on your ${h(planTitle(own))} plan` : view.model.provider ? ` from ${h(view.model.provider)}` : "";
  const drive = !view.drive.project ? "Drive works in a project you open" : auto?.on ? `Drive starts on its own after ${auto.quietMinutes} quiet minutes` : "Drive waits until you start it";
  const sentence = `<p class="ov-say">Answers come from ${linkTo("models", view.model.words || "your model")}${source}, it ${linkTo("permissions", modeWords(mode))}, and ${linkTo("drive", drive)}.</p>`;

  const tile = (id: SettingsSection, label: string, right: string, body: string, extra = "") =>
    `<div class="ov-tile${extra}" style="--page:${PAGE_TONES[id]}" ${ov(id)}><div class="ov-top"><button type="button" class="ov-label" ${ov(id)}>${h(label)}</button>${right ? `<span>${right}</span>` : ""}</div>${body}</div>`;
  const subagent = info?.subagent.model && info.subagent.model !== "auto" && info.subagent.model !== "same" ? info.subagent.models.find((model) => model.id === info.subagent.model)?.provider.replace(/ on this machine$/, "") ?? view.modelWords({ id: info.subagent.model }) : "";
  const model = tile("models", "Model", view.model.reasoning ? `${h(view.model.reasoning)} thinking` : "",
    `<b class="ov-big">${h(view.model.words || "No model yet")}</b><small>${view.model.provider ? `<i class="ov-dot${view.online ? "" : " off"}"></i>${h(view.model.provider)}${view.model.chatgpt ? ", signed in" : ""}` : "Pick one in Models"}${subagent ? `<br>Subagents on ${h(subagent)}` : ""}</small>` +
    `<button type="button" class="st-link ov-act" data-action="overlay" data-args='{"name":"models"}'>Change</button>`);
  const windows = plan ? planWindows(plan) : [];
  const fullest = windows.reduce<number>((top, item) => Math.max(top, item.window.usedPercent), 0);
  const planTile = tile("usage", "Your plan", plan?.plan ? h(plan.plan[0]!.toUpperCase() + plan.plan.slice(1)) : "",
    windows.length
      ? `<div class="ov-rings">${windows.map(({ name, window }) => `<div>${ring(window.usedPercent)}<span><b>${pct(window.usedPercent)}</b><small>${h(windowWords(name))}</small></span></div>`).join("")}</div><small>${h(resetAt(windows[0]!.window.resetsAt).replace(/^r/, "R"))}${resetAt(windows[0]!.window.resetsAt) ? ". " : ""}${fullest >= PLAN_LIMIT_DRIVE_PAUSE ? "Drive has paused its own runs." : `Drive waits at ${PLAN_LIMIT_DRIVE_PAUSE}%.`}</small>`
      : `<b class="ov-big">No limits reported</b><small>${view.model.provider ? `${h(view.model.provider)} doesn't say what's left` : "Sign in to a provider to see what's left"}</small>`);
  const scores = (view.usage ?? []).filter((score) => score.turns > 0);
  const turns = scores.reduce((sum, score) => sum + score.turns, 0), ended = scores.reduce((sum, score) => sum + score.finished + score.failed, 0), finished = scores.reduce((sum, score) => sum + score.finished, 0);
  const speeds = scores.filter((score) => score.tokensPerSecond).map((score) => score.tokensPerSecond!), runs = scores.reduce((sum, score) => sum + score.driveRuns, 0);
  const daily = dailyTotal(scores), top = Math.max(1, ...daily);
  const usageTile = tile("usage", "Last 30 days", turns ? `${turns} ${turns === 1 ? "turn" : "turns"}` : "",
    view.usage === null ? `<small>Counting…</small>` : turns
      ? `<div class="ov-spark" aria-hidden="true">${daily.map((n) => `<i style="height:${n ? Math.max(8, Math.round((n / top) * 100)) : 4}%"${n ? "" : ' class="none"'}></i>`).join("")}</div><small>${[ended ? `${Math.round((finished / ended) * 100)}% finished` : "", speeds.length ? `${Math.round(speeds.reduce((a, b) => a + b, 0) / speeds.length)} tok/s` : "", `${runs} Drive ${runs === 1 ? "run" : "runs"}`].filter(Boolean).join(" · ")}</small>`
      : `<b class="ov-big">Nothing yet</b><small>Turns show here once a model has answered</small>`);
  const modeIndex = MODES.findIndex(([id]) => id === mode);
  const permissionsTile = tile("permissions", "Permissions", mode ? "this chat" : "",
    `<b class="ov-big">${mode ? h(MODES[modeIndex]![1]) : "Each chat chooses"}</b><div class="ov-steps" aria-hidden="true">${MODES.map((_, i) => `<i${i === modeIndex ? ' class="on"' : ""}></i>`).join("")}</div><small>${info ? `${info.allow.length} ${info.allow.length === 1 ? "rule" : "rules"} it no longer asks about${info.trusted ? `<br>${info.trusted.length} trusted ${info.trusted.length === 1 ? "folder" : "folders"}` : ""}` : "Reading…"}</small>`);
  const driveTile = tile("drive", "Drive", view.drive.project ? h(view.drive.project) : "",
    !view.drive.project || !auto ? `<b class="ov-big">In a project</b><small>Open a project to set Drive for it</small>`
      : `<b class="ov-big">${auto.on ? "On its own" : "Waits for you"}</b><small>${auto.usedToday} of ${auto.perDay} ${auto.perDay === 1 ? "run" : "runs"} today${info ? ` · up to ${info.drive.maxActiveMinutes} min each` : ""}</small><div class="ov-meter" aria-hidden="true"><i style="width:${Math.min(100, Math.round((auto.usedToday / Math.max(1, auto.perDay)) * 100))}%"></i></div>`);
  const waiting = info?.restart.includes("app.update") ? "update waiting" : info?.restart.length ? "restart waiting" : "";
  const computer = tile("data", "This computer", waiting ? `<em class="ov-warn">${waiting}</em>` : "",
    `<b class="ov-big"><i class="ov-dot${view.online ? "" : " off"}"></i>${view.online ? "Daemon running" : "Daemon not answering"}</b><small>${info ? `Chats in <code>${h(homeWords(info.dataDirectory, view.home))}</code>` : ""}${view.chats.all ? `${info ? " · " : ""}${view.chats.all} ${view.chats.all === 1 ? "chat" : "chats"}` : ""}</small>` +
    (waiting ? `<button type="button" class="st-link ov-act" data-action="restart-daemon" data-args="{}">Restart when idle</button>` : ""));

  const looks: { icon: string; title: string; line: string; action: string }[] = [];
  if (info?.restart.includes("app.update")) looks.push({ icon: "↻", title: "A newer daemon came with this app", line: "It restarts by itself once nothing is working, or now", action: link("restart-daemon", "Restart") });
  else if (info?.restart.length) looks.push({ icon: "↻", title: "Settings you changed wait for a restart", line: info.restart.join(", "), action: link("restart-daemon", "Restart") });
  for (const server of view.connectors.servers.filter((item) => item.state === "failed"))
    looks.push({ icon: "⌁", title: `The ${server.name} connector didn't start`, line: info?.mcp.find((item) => item.name === server.name)?.command ? `\`${info.mcp.find((item) => item.name === server.name)!.command}\` exits on start` : "Its server exits on start", action: link("settings-section", "Look", { id: "connectors" }) });
  if (plan && fullest >= PLAN_LIMIT_AMBER) looks.push({ icon: "◔", title: `Your ${planTitle(plan)} plan is ${pct(fullest)} used`, line: fullest >= PLAN_LIMIT_DRIVE_PAUSE ? "Drive has paused its own runs until it resets" : `Drive pauses its own runs at ${PLAN_LIMIT_DRIVE_PAUSE}%`, action: link("settings-section", "Usage", { id: "usage" }) });
  const asks = view.permissions.asks;
  if (asks && asks.thisWeek >= 10 && asks.thisWeek > asks.lastWeek) looks.push({ icon: "✓", title: `It asked you ${asks.thisWeek} times this week`, line: "Always on an approval, or Accept edits, asks less", action: link("settings-section", "Permissions", { id: "permissions" }) });
  if (!view.online) looks.push({ icon: "!", title: "The daemon isn't answering", line: "Chats and Drive wait until it's back", action: link("restart-daemon", "Restart") });
  const look = `<div class="st-head"><span>Worth a look</span></div><div class="st-group">${looks.length
    ? looks.map((item) => `<div class="st-row"><span class="ov-icon" aria-hidden="true">${h(item.icon)}</span><div class="st-tx"><b>${h(item.title)}</b><small>${words(item.line, [])}</small></div><div class="st-ctl">${item.action}</div></div>`).join("")
    : `<div class="st-row"><span class="ov-icon" aria-hidden="true">✓</span><div class="st-tx"><b>Nothing needs you</b><small>Restarts, failing connectors and a filling plan show here</small></div></div>`}</div>`;
  return `${sentence}<div class="ov-tiles">${model}${planTile}${usageTile}${permissionsTile}${driveTile}${computer}</div>${look}`;
}

/// Appearance: a small window drawn with the app's own colours, then the themes as cards.
function appearanceTop(view: SettingsView, themeLabel: string, groups: [string, SettingsTheme[]][]): string {
  const preview = `<div class="ap-preview" aria-label="Preview of ${h(themeLabel)}"><div class="ap-win"><div class="ap-side"><span class="ap-mark">d.</span><i class="on">Settings page</i><i>Top bar tabs</i><i>Milky Way</i></div><div class="ap-main"><span class="ap-me">Make settings look good</span><p>Here’s an overview of your setup, with what’s <em>worth a look</em> first.</p><div class="ap-box"><span>Ask anything</span><em>${h(view.model.words)}</em></div></div></div></div>`;
  const card = (theme: SettingsTheme) => {
    const c = theme.colors, on = theme.name === view.appearance.theme;
    const art = c ? `<span class="ap-art" style="--bg:${h(c.bg)};--sf:${h(c.surface)};--ac:${h(c.accent)};--tx:${h(c.text)}"><i></i><b></b></span>` : `<span class="ap-art plain"><i></i><b></b></span>`;
    return `<button type="button" class="ap-card${on ? " on" : ""}" aria-pressed="${on}" data-action="settings-set" data-args="${h(JSON.stringify({ method: "theme", args: { name: theme.name } }))}">${art}<span class="ap-name">${h(theme.label)}</span></button>`;
  };
  const make = `<button type="button" class="ap-card make" data-action="settings-command" data-args='{"text":"/themefy "}'><span class="ap-art plain">+</span><span class="ap-name">Make one…</span></button>`;
  const all = groups.flatMap(([, items]) => items);
  // Home's sky (pass 276): what flies over Home, each choice drawn as itself.
  const sky = HOME_SKIES.map(([id, label]) => {
    const on = view.appearance.homeSky === id, picture = id === "none" ? "" : `<img src="${PIECES[id]}" alt="" decoding="async" loading="lazy" draggable="false">`;
    return `<button type="button" class="ap-card${on ? " on" : ""}" aria-pressed="${on}" data-action="settings-local" data-args="${h(JSON.stringify({ key: "homeSky", value: id }))}"><span class="ap-art">${picture}</span><span class="ap-name">${h(label)}</span></button>`;
  }).join("");
  return preview + `<div class="st-head"><span>Theme</span>${view.appearance.canUndo ? link("settings-set", "Undo", { method: "theme-undo", args: {} }, " quiet") : ""}</div><div class="ap-cards">${all.map(card).join("")}${make}</div>`
    + `<div class="st-head"><span>Home’s sky</span><span>What flies over Home</span></div><div class="ap-cards sky-cards" role="group" aria-label="Home’s sky">${sky}</div>`;
}

const SERIES = ["var(--acc)", "var(--blossom, #f2b6c8)", "var(--ok, #6cc68e)", "var(--t4)"];
/// Usage: each plan's windows, then turns a day stacked by model.
function usageTop(view: SettingsView, scores: ModelScore[]): string {
  const plans = view.plans.filter((plan) => planWindows(plan).length);
  const planCards = plans.length ? `<div class="us-plans">${plans.map((plan) => `<div class="us-plan"><div class="ov-top"><span>${h(planTitle(plan))}</span>${plan.provider.toLowerCase() === "chatgpt" ? link("open-link", "Manage ↗", { url: "https://chatgpt.com/settings/usage" }, " quiet") : ""}</div><div class="ov-rings">${planWindows(plan).map(({ name, window }) => `<div>${ring(window.usedPercent, 34)}<span><b>${pct(window.usedPercent)} of ${h(windowWords(name))}</b><small>${h(resetAt(window.resetsAt) || "no reset reported")}</small></span></div>`).join("")}</div></div>`).join("")}</div>` : "";
  const counted = scores.filter((score) => score.daily?.length);
  if (!counted.length) return planCards;
  const series = counted.slice(0, 3).map((score, i) => ({ name: view.modelWords({ id: score.model }), daily: score.daily!, color: SERIES[i]! }));
  if (counted.length > 3) series.push({ name: "Other models", daily: dailyTotal(counted.slice(3)), color: SERIES[3]! });
  const days = series[0]!.daily.length, totals = Array.from({ length: days }, (_, i) => series.reduce((sum, item) => sum + (item.daily[i] ?? 0), 0));
  const top = Math.max(1, ...totals), all = totals.reduce((a, b) => a + b, 0);
  const label = (back: number) => new Date(Date.now() - back * 86_400_000).toLocaleDateString([], { month: "short", day: "numeric" });
  const bars = totals.map((total, i) => `<div class="us-day" title="${h(label(days - 1 - i))}: ${total} ${total === 1 ? "turn" : "turns"}">${series.map((item) => item.daily[i] ? `<i style="height:${((item.daily[i]! / top) * 100).toFixed(1)}%;background:${item.color}"></i>` : "").join("")}</div>`).join("");
  return planCards + `<div class="st-head"><span>Turns a day</span><span>${all} in ${days} days</span></div><div class="us-chart" aria-hidden="true">${bars}</div><div class="us-axis"><span>${h(label(days - 1))}</span><span>${h(label(Math.floor(days / 2)))}</span><span>today</span></div><div class="us-legend">${series.map((item) => `<span><u style="background:${item.color}"></u>${h(item.name)}</span>`).join("")}</div>`;
}

/// Permissions, kept short: the modes in one row, the rules as chips and the
/// trusted folders as one-line rows, each list folded after a few.
const TRUSTED_SHOWN = 4;
function permissionsTop(view: SettingsView): string {
  const mode = view.permissions.mode, info = view.info, rules = info?.allow ?? [], asks = view.permissions.asks;
  const current = MODES.find(([id]) => id === mode);
  const modes = mode ? `<div class="st-head"><span>This chat</span><span>${asks && (asks.thisWeek || asks.lastWeek) ? `asked you ${asks.thisWeek} ${asks.thisWeek === 1 ? "time" : "times"} this week · ` : ""}Alt+M in the composer changes it</span></div><div class="pm-modes">${MODES.map(([id, label, line, free]) => `<button type="button" class="pm-mode${mode === id ? " on" : ""}" aria-pressed="${mode === id}" title="${h(line)}" data-action="permission-mode" data-args="${h(JSON.stringify({ mode: id }))}"><b>${h(label)}</b><span class="pm-can">${(["read", "edit", "run"] as const).map((can) => `<em${(free as readonly string[]).includes(can) ? ' class="free"' : ""}>${can}</em>`).join("")}</span></button>`).join("")}</div>${current ? `<p class="st-hint">${h(current[2])}. Green is what it does without asking.</p>` : ""}` : "";
  // Rules sit in groups by what they run (grep · 34), one short line each; a
  // group unfolds its rules as one-line rows, each with ×.
  const groups = ruleGroups(rules), openGroup = view.fold.startsWith("rules:") ? view.fold.slice(6) : null;
  const ruleRow = ({ rule, mine }: { rule: string; mine: boolean }) => {
    const said = ruleWords(rule);
    const verb = ruleVerb(rule);
    return `<div class="pm-rule">${verb ? `<em>${h(verb)}</em>` : ""}<code title="${h(`${said.what}\n${said.how}${mine ? "" : " · in the project's config"}`)}">${h(said.what)}</code>${mine ? `<button type="button" aria-label="Ask again about ${h(said.what)}" data-action="allow-rule-remove" data-args="${h(JSON.stringify({ rule }))}">×</button>` : "<small>project</small>"}</div>`;
  };
  const chips = info === null ? "" : `<div class="st-head"><span>It no longer asks about</span><span>${rules.length ? `${rules.length} · × asks again` : ""}</span></div>` + (rules.length
    ? `<div class="pm-chips">${groups.map((group) => group.rules.length === 1
      ? `<span class="pm-chip">${ruleRow(group.rules[0]!).replace('<div class="pm-rule">', "").replace(/<\/div>$/, "")}</span>`
      : `<button type="button" class="pm-chip pm-group${openGroup === group.head ? " on" : ""}" aria-expanded="${openGroup === group.head}" data-action="settings-fold" data-args="${h(JSON.stringify({ fold: `rules:${group.head}` }))}"><code>${h(group.head)}</code><small>${group.rules.length}</small></button>`).join("")}</div>`
      + (openGroup && groups.some((group) => group.head === openGroup) ? `<div class="st-group pm-rules">${groups.find((group) => group.head === openGroup)!.rules.map(ruleRow).join("")}</div>` : "")
    : `<p class="st-hint pm-empty">Nothing yet. Always on an approval adds one here.</p>`);
  const trusted = info?.trusted, allTrusted = view.fold === "trusted";
  const folders = info === null ? "" : `<div class="st-head"><span>Trusted folders</span><span>${trusted?.length ? `${trusted.length} · their chats read files and run commands` : ""}</span></div>` + (trusted === null || trusted === undefined
    ? `<p class="st-hint pm-empty">The daemon can't list them until it restarts.</p>`
    : trusted.length
      ? `<div class="st-group pm-folders">${(allTrusted ? trusted : trusted.slice(0, TRUSTED_SHOWN)).map((root) => `<div class="pm-folder"><code title="${h(root)}">${h(homeWords(root, view.home))}</code>${link("trusted-forget", "Untrust", { root }, " quiet")}</div>`).join("")}${trusted.length > TRUSTED_SHOWN ? `<button type="button" class="pm-folder pm-more-row" data-action="settings-fold" data-args='{"fold":"trusted"}'>${allTrusted ? "Show fewer" : `Show all ${trusted.length}`}</button>` : ""}</div>`
      : `<p class="st-hint pm-empty">None yet. A folder asks once, the first time you open it.</p>`);
  return modes + chips + folders;
}

/// Plain words with `code`, escaped, with the searched words marked.
function words(text: string, marks: string[]) {
  return text.split("`").map((piece, index) => {
    let html = h(piece);
    for (const mark of marks) html = html.replace(new RegExp(`(${mark.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"), "<mark>$1</mark>");
    return index % 2 ? `<code>${html}</code>` : html;
  }).join("");
}
const rowHtml = (row: SettingsRow, marks: string[]) =>
  `<div class="st-row${row.fold ? " has-fold" : ""}"><div class="st-tx"><b>${words(row.title, marks)}</b>${row.line ? `<small${row.tone ? ` class="${row.tone}"` : ""}>${words(row.line, marks)}</small>` : ""}</div>${row.control ? `<div class="st-ctl">${row.control}</div>` : ""}</div>${row.fold ? `<div class="st-fold">${row.fold}</div>` : ""}`;
const groupHtml = (group: Group, marks: string[]) =>
  `<div class="st-head"><span>${h(group.name)}</span>${group.right ? `<span>${h(group.right)}</span>` : ""}</div><div class="st-group">${group.rows.map((row) => rowHtml(row, marks)).join("")}</div>${group.hint ? `<p class="st-hint">${h(group.hint)}</p>` : ""}`;

/// How well a row answers the words you typed: every word found counts,
/// most in its name, then as a whole word, then anywhere in it.
function rowScore(page: Page, row: SettingsRow, marks: string[]) {
  const title = row.title.toLowerCase(), all = `${page.title} ${row.title} ${row.line ?? ""} ${row.keywords ?? ""}`.toLowerCase();
  let found = 0, score = 0;
  for (const mark of marks) {
    if (!all.includes(mark)) continue;
    found++;
    const whole = new RegExp(`(^|[^a-z0-9])${mark.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`);
    score += 1 + (title.includes(mark) ? 2 : 0) + (whole.test(all) ? 1 : 0);
  }
  return { found, score };
}

/// The rows that match a search, by section, the best section first; rows
/// keep their page's order. When some rows have every word you typed, only
/// those show ("api key" finds the keys, not every shortcut with "key" in
/// it); otherwise any word will do.
export function settingsSearch(view: SettingsView) {
  const marks = view.query.trim().toLowerCase().split(/\s+/).filter((item) => item.length > 1);
  if (!marks.length) return { marks, found: [] as { page: Page; rows: SettingsRow[] }[] };
  const scored = pages(view).map((page, order) => ({ page, order, rows: page.groups.flatMap((group) => group.rows).map((row, at) => ({ row, at, ...rowScore(page, row, marks) })).filter((item) => item.found) }));
  const every = scored.some((item) => item.rows.some((one) => one.found === marks.length));
  const found = scored
    .map((item) => ({ ...item, rows: item.rows.filter((one) => !every || one.found === marks.length) }))
    .filter((item) => item.rows.length)
    .sort((a, b) => Math.max(...b.rows.map((one) => one.score)) - Math.max(...a.rows.map((one) => one.score)) || a.order - b.order)
    .map(({ page, rows }) => ({ page, rows: rows.map((one) => one.row) }));
  return { marks, found };
}

export function settingsPage(view: SettingsView) {
  const error = view.error ? `<p class="sp-error" role="alert">${h(view.error)}</p>` : "";
  if (view.query.trim()) {
    const { marks, found } = settingsSearch(view);
    const count = found.reduce((sum, item) => sum + item.rows.length, 0);
    return `<h1 class="cp-title">Search</h1><p class="cp-lede">${count ? `${count} ${count === 1 ? "setting matches" : "settings match"} “${h(view.query.trim())}”.` : `Nothing matches “${h(view.query.trim())}”.`}</p>${error}` +
      found.map(({ page, rows }) => `<div class="st-head"><button type="button" class="st-goto" data-action="settings-section" data-args="${h(JSON.stringify({ id: page.id }))}">${h(page.title)} ›</button></div><div class="st-group">${rows.map((row) => rowHtml(row, marks)).join("")}</div>`).join("") +
      (count ? `<p class="st-hint">Esc clears the search.</p>` : "");
  }
  const all = pages(view), page = all.find((item) => item.id === settingsHome(view.section)) ?? all[0]!;
  const note = page.note ? `<p class="st-note${page.id === "permissions" ? " foot" : ""}">${h(page.note)}${page.note.startsWith("Changed here") ? ` ${link("restart-daemon", "Restart now")}` : ""}</p>` : "";
  return `<div class="st-page" style="--page:${PAGE_TONES[page.id]}"><h1 class="cp-title">${h(page.title)}</h1>${page.sub ? `<p class="cp-lede">${h(page.sub)}</p>` : ""}${summary(view, page.id)}${error}${note}${page.html ?? ""}${page.groups.filter((group) => !group.hidden).map((group) => groupHtml(group, [])).join("")}</div>`;
}

/// The sidebar while Settings is open: Back to chats, the search, the list.
export function settingsNav(view: Pick<SettingsView, "section" | "query" | "archived" | "info">) {
  const counts: Partial<Record<SettingsSection, string>> = {
    ...(view.info?.allow.length ? { permissions: String(view.info.allow.length) } : {}),
  };
  const searching = Boolean(view.query.trim());
  return `<button type="button" class="st-back" data-action="page-open" data-args='{"page":""}'>${icon('<path d="m15 6-6 6 6 6"/>')}Back to chats</button>` +
    `<label class="sidebar-search st-search">${icon('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>')}<input id="settings-search" type="search" placeholder="Search settings" aria-label="Search settings" value="${h(view.query)}" autocomplete="off" spellcheck="false"></label>` +
    SETTINGS_GROUPS.map(([name, items]) => `${name ? `<div class="st-nav-group">${h(name)}</div>` : ""}${items.map(([id, label, path]) => {
      const on = !searching && id === settingsHome(view.section);
      return `<button type="button" class="st-nav${on ? " on" : ""}" style="--page:${PAGE_TONES[id]}" data-action="settings-section" data-args="${h(JSON.stringify({ id }))}"${on ? ' aria-current="page"' : ""}>${icon(path)}<span>${h(label)}</span>${counts[id] ? `<span class="st-nav-n">${h(counts[id])}</span>` : ""}</button>`;
    }).join("")}`).join("");
}
