/// The chat's browser, beside the chat (pass 248 D). The window splits: the
/// chat on the left, the model's own browser on the right, live. It opens by
/// itself the first time a turn browses, or when you click a browser step, and
/// stays until you close it with ×. When the model hands the page over (a
/// sign-in), your clicks and keys go to the page until you go back to the chat. Scrolling or clicking the page takes it any time,
/// and so does any button in its bar (back, forward, reload, the address, a new tab).
/// Pure parts here; live.ts draws it and runs the picture loop.

export interface SplitTool { name: string; input: Record<string, unknown>; state: string; toolCallId: string }
export interface SplitRun { id: string; entries: readonly ({ type: string } & Partial<SplitTool>)[] }

const isBrowser = (entry: { type: string } & Partial<SplitTool>): entry is { type: "tool" } & SplitTool => entry.type === "tool" && entry.name === "browser";

/// The browser steps of a turn, in order.
export const browserSteps = (run: SplitRun | undefined) => (run?.entries ?? []).filter(isBrowser);

/// What the model is asking you to do on the page right now, and the step that asks.
export function handOverAsk(run: SplitRun | undefined): { reason: string; toolCallId: string } | null {
  const step = browserSteps(run).findLast((tool) => tool.input.action === "hand_over" && tool.state === "running");
  return step ? { reason: typeof step.input.reason === "string" && step.input.reason.trim() ? step.input.reason.trim() : "Do what the page needs", toolCallId: step.toolCallId } : null;
}

export interface SplitWant { open: boolean; closedTurn: string | null; closedAsk: string | null; openedTurn: string | null }
/// Whether the split should be open now. The first browser step of a turn
/// opens it once; closing it keeps it closed for that turn. A hand-over opens
/// it again (it needs you), unless you closed it while that one was asking.
export function splitOpen(want: SplitWant, active: SplitRun | undefined): { open: boolean; openedTurn: string | null } {
  if (!active) return { open: want.open, openedTurn: want.openedTurn };
  const ask = handOverAsk(active);
  if (ask && want.closedAsk !== ask.toolCallId) return { open: true, openedTurn: active.id };
  const browsing = browserSteps(active).some((tool) => tool.input.action !== "close");
  if (browsing && want.openedTurn !== active.id && want.closedTurn !== active.id) return { open: true, openedTurn: active.id };
  return { open: want.open, openedTurn: want.openedTurn };
}

/// A point on the picture, in the page's own CSS pixels.
export function pagePoint(clientX: number, clientY: number, box: { left: number; top: number; width: number; height: number }, page: { width: number; height: number }) {
  const x = box.width > 0 ? (clientX - box.left) / box.width * page.width : 0;
  const y = box.height > 0 ? (clientY - box.top) / box.height * page.height : 0;
  return { x: Math.round(Math.max(0, Math.min(page.width, x))), y: Math.round(Math.max(0, Math.min(page.height, y))) };
}

/// Keys whose names differ between the window and Electron's input events.
const SPECIAL: Record<string, string> = {
  Backspace: "Backspace", Tab: "Tab", Enter: "Enter", Escape: "Escape", Delete: "Delete", Home: "Home", End: "End", PageUp: "PageUp", PageDown: "PageDown",
  ArrowLeft: "Left", ArrowRight: "Right", ArrowUp: "Up", ArrowDown: "Down",
};
export interface KeyLike { key: string; shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }
export type KeyInput = { type: "keyDown" | "keyUp" | "char"; keyCode: string; modifiers?: string[] };
/// One key you pressed on a page that is yours, as the events the page gets.
/// A paste arrives on its own (as text), so Cmd/Ctrl+V sends nothing here.
export function keyInputs(event: KeyLike): KeyInput[] {
  const modifiers = [event.shiftKey && "shift", event.ctrlKey && "control", event.altKey && "alt", event.metaKey && "meta"].filter((one): one is string => Boolean(one));
  const mod = modifiers.length ? { modifiers } : {};
  const chord = Boolean(event.ctrlKey || event.metaKey);
  if (event.key === " ") return [{ type: "keyDown", keyCode: "Space", ...mod }, ...(chord ? [] : [{ type: "char" as const, keyCode: " " }]), { type: "keyUp", keyCode: "Space", ...mod }];
  const special = SPECIAL[event.key];
  if (special) return [{ type: "keyDown", keyCode: special, ...mod }, ...(special === "Enter" && !chord ? [{ type: "char" as const, keyCode: "\r" }] : []), { type: "keyUp", keyCode: special, ...mod }];
  if ([...event.key].length !== 1) return [];
  if (chord) return event.key.toLowerCase() === "v" ? [] : [{ type: "keyDown", keyCode: event.key.toLowerCase(), ...mod }, { type: "keyUp", keyCode: event.key.toLowerCase(), ...mod }];
  return [{ type: "keyDown", keyCode: event.key, ...mod }, { type: "char", keyCode: event.key, ...mod }, { type: "keyUp", keyCode: event.key, ...mod }];
}

/// How wide the browser side may be: room for a page, and room left for the chat.
export const SPLIT_MIN = 360, CHAT_MIN = 380;
export const splitWidth = (wanted: number, total: number) => Math.round(Math.max(SPLIT_MIN, Math.min(Math.max(SPLIT_MIN, total - CHAT_MIN), wanted)));

/// The step the model is on, as it happens: the chat's step rows say "Clicked", the bar says "Clicking".
const NOW: Record<string, string> = { open: "Opening", read: "Reading the page", text: "Reading the page", click: "Clicking", type: "Typing", choose: "Choosing", key: "Pressing", scroll: "Scrolling", hover: "Pointing at", back: "Going back", forward: "Going forward",
  reload: "Reloading", wait: "Waiting", picture: "Looking at the page", tabs: "Looking at its tabs", switch: "Switching tabs", close_tab: "Closing a tab", upload: "Uploading", extract: "Reading the table", save: "Saving the page", requests: "Reading what the page asked for",
  response: "Reading an answer the page got", inspect: "Looking at how it is styled", state: "Reading the app's state" };
export const browserNow = (action: unknown) => NOW[String(action)] ?? "Working on the page";

/// What the bar says. "now" and "mine" are a few words at the end of the address (pass 256); "ask", something for
/// you to do, has a line of its own under the bar, where all of it fits (pass 300). Nothing once the model is done:
/// the bar is then just a browser bar. `took` is true while you hold a page a running turn may still want.
export function splitDoing(ask: { reason: string } | null, working: string | null, took = false): { tone: "ask" | "mine" | "now"; words: string } | null {
  if (ask) return { tone: "ask", words: `${ask.reason}, then go back to the chat` };
  if (took) return { tone: "mine", words: "Yours · the model waits" };
  if (working) return { tone: "now", words: working };
  return null;
}

/// An address as the bar shows it: without http(s)://, and nothing for a page not open yet.
export const shownAddress = (url: string | undefined) => (url ?? "").replace(/^https?:\/\//i, "").replace(/^about:blank$/, "");

/// The shown address in its parts, so the bar can keep the site bright and the rest grey: which site you are on
/// is the part worth reading. A name before an "@" is not the site, so it stays grey.
/// Read more: https://chromium.googlesource.com/chromium/src/+/main/docs/security/url_display_guidelines/url_display_guidelines.md
export function addressParts(shown: string): { before: string; site: string; rest: string } {
  const [, before = "", site = "", rest = ""] = /^((?:[^/?#]*@)?)([^/?#]*)(.*)$/s.exec(shown) ?? [];
  return { before, site, rest };
}

/// The letter on a tab whose site has no icon of its own: the first of its site's name, without "www.".
export function tabLetter(tab: SplitTab): string {
  const host = (() => { try { return new URL(tab.url).hostname.replace(/^www\./, ""); } catch { return ""; } })();
  return (/[\p{L}\p{N}]/u.exec(localPage(tab.url) ? tab.title || host : host || tab.title)?.[0] ?? "").toUpperCase();
}

/// The page's address can open in your own browser only when it is a web address.
export const openableOutside = (url: string | undefined) => /^https?:\/\//i.test(url ?? "");

/// Where the model last clicked or typed, as a share of the page, while it is fresh.
export const RING_MS = 1600;
export function ringSpot(pointer: { x: number; y: number; ago: number } | undefined, page: { width: number; height: number }): { left: number; top: number } | null {
  if (!pointer || pointer.ago > RING_MS || page.width <= 0 || page.height <= 0) return null;
  const share = (value: number, of: number) => Math.round(Math.max(0, Math.min(1, value / of)) * 10000) / 100;
  return { left: share(pointer.x, page.width), top: share(pointer.y, page.height) };
}

export interface SplitTab { n: number; url: string; title: string; active?: boolean; /** The site's own icon, small, as a data: URL. */ icon?: string }
/// A tab's short name: its title, else its site.
export function tabName(tab: SplitTab): string {
  const title = tab.title.trim();
  if (title) return title.length > 28 ? `${title.slice(0, 27)}…` : title;
  try { return new URL(tab.url).host || tab.url; } catch { return tab.url || `Tab ${tab.n}`; }
}

/// The find bar's count: "3 of 12", "No matches", or nothing before you type.
export function findWords(text: string, found: { matches: number; at: number } | null): string {
  if (!text.trim() || !found) return "";
  return found.matches > 0 ? `${Math.max(1, found.at)} of ${found.matches}` : "No matches";
}
/// The zoom chip's words, shown only when the page is not at its own size.
export const zoomWords = (zoom: number | undefined) => zoom && Math.abs(zoom - 1) > 0.001 ? `${Math.round(zoom * 100)}%` : "";
/// A page on this computer (a dev server): what you point at on it is looked up in the project's code.
export const localPage = (url: string) => { try { return /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/.test(new URL(url).hostname) || /\.localhost$/.test(new URL(url).hostname); } catch { return false; } };
/// What the browser downloaded for this chat, newest last.
export interface SplitDownload { name: string; path: string; bytes: number }
const sizeWords = (bytes: number) => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
/// The bar's download chip: the newest file, how many more, and every one in its tooltip.
export function downloadWords(list: readonly SplitDownload[]): { text: string; more: number; title: string } | null {
  const last = list.at(-1);
  if (!last) return null;
  const name = last.name.length > 22 ? `${last.name.slice(0, 21).trimEnd()}…` : last.name;
  return { text: name, more: list.length - 1, title: `${list.map((one) => `${one.name} · ${sizeWords(one.bytes)}`).reverse().join("\n")}\nIn the project’s .demesne/downloads. Click to show it.` };
}

/// A Google sign-in that went to your own browser, and the site coming back signed in.
export interface OutsideSignin { site: string; state: "waiting" | "done" | "failed" | "never"; from?: string; said?: string }
/// What the bar says about it: amber while it waits on you, a plain line once the site is back signed in.
export function outsideDoing(outside: OutsideSignin | null | undefined): { tone: "ask" | "mine" | "now"; words: string } | null {
  if (!outside) return null;
  if (outside.state === "waiting") return { tone: "ask", words: `Google signs in only in your own browser: sign in to ${outside.site} there, and it comes back here` };
  if (outside.state === "done") return { tone: "now", words: `Signed in to ${outside.site}${outside.from ? ` from ${outside.from}` : ""}` };
  if (outside.state === "never") return { tone: "ask", words: `${outside.site} opened in your own browser; email and money sites stay out of Demesne` };
  return { tone: "ask", words: outside.said ? `${outside.site}: ${outside.said}` : `Couldn’t bring ${outside.site} in` };
}

/// The page you opened in the chat's browser, as your message carries it (pass 289): where it is, and that the
/// model's browser is already on it.
export function pageRideMessage(page: { url: string; title: string }, picture = ""): string {
  const title = page.title.replace(/\s+/g, " ").trim().slice(0, 120);
  return `The page I have open in the browser beside this chat: ${title ? `“${title}” ` : ""}${page.url}${picture ? ` (the attached picture ${picture} shows it as I see it)` : ""}. Your browser tool is on this page: use read or text to look at it.`;
}

/// A sent message whose first block is that page: the page apart from your own words, so your bubble shows it as a
/// small chip and not as the block of text the model gets. Null for any other message.
export function splitPageRide(content: string): { name: string; note: string; rest: string } | null {
  const found = /^The page I have open in the browser beside this chat: (?:“([^\n]*)” )?(https?:\/\/\S+?)(?: \(the attached picture \S+ shows it as I see it\))?\. Your browser tool is on this page: use read or text to look at it\.(?:\n\n|$)/.exec(content);
  return found ? { name: found[1] || shownAddress(found[2]), note: found[0].trim(), rest: content.slice(found[0].length) } : null;
}

/// When a page was last open, as the address bar says it (pass 289): "just now", "2 min ago", "3 h ago", "yesterday", a weekday this week, else the date.
export function visitedWhen(at: number, now = Date.now()): string {
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const then = new Date(at), today = new Date(now);
  const days = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime()) / 86_400_000);
  if (days === 0) return `${Math.floor(minutes / 60)} h ago`;
  if (days === 1) return "yesterday";
  if (days < 7) return then.toLocaleDateString("en-GB", { weekday: "short" });
  return then.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/// The rest of an address you are typing, when a page you have been to starts that way: the bar fills it in, selected.
export function completeAddress(typed: string, urls: readonly string[]): string {
  const want = typed.trim().toLowerCase();
  if (!want || /\s/.test(want)) return "";
  const bares = urls.map((url) => url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, ""));
  // A whole site ("example.com") or a page already typed in full is where you are going, not the start of a page deeper in it.
  const whole = want.replace(/\/$/, "");
  if (bares.some((bare) => bare.toLowerCase() === whole || bare.split("/")[0]!.toLowerCase() === whole)) return "";
  for (const bare of bares) {
    if (bare.toLowerCase().startsWith(want) && bare.length > want.length) return bare.slice(want.length);
  }
  return "";
}

/// The browser steps a turn can replay: the ones that did something on the page (pass 289, 8).
/// Reading, looking and waiting left nothing to see, so they are left out.
export const REPLAYED_ACTIONS = new Set(["open", "click", "type", "choose", "key", "scroll", "hover", "back", "forward", "reload", "switch", "upload", "save"]);
export const replayableSteps = (run: SplitRun | undefined) => browserSteps(run).filter((tool) => tool.state === "done" && REPLAYED_ACTIONS.has(String(tool.input.action)));

export interface ReplayShot { toolCallId: string; src: string; width: number; height: number; url: string; pointer?: { x: number; y: number } }
/// The pictures the daemon kept, each with the words of its step, in the turn's order. A picture whose step is gone is left out.
export function replayFrames<T extends SplitTool>(shots: readonly ReplayShot[], steps: readonly T[], label: (step: T) => string): (ReplayShot & { label: string })[] {
  const byId = new Map(steps.map((step) => [step.toolCallId, step]));
  return shots.flatMap((shot) => { const step = byId.get(shot.toolCallId); return step ? [{ ...shot, label: label(step) }] : []; });
}
/// Where the step bar is: "2 of 4".
export const replayWhere = (at: number, total: number) => `${Math.min(total, at + 1)} of ${total}`;
/// The next step after a key: ← and → move one, Home and End go to the ends; null for any other key.
export function replayStep(key: string, at: number, total: number): number | null {
  if (key === "ArrowLeft") return Math.max(0, at - 1);
  if (key === "ArrowRight") return Math.min(total - 1, at + 1);
  if (key === "Home") return 0;
  if (key === "End") return total - 1;
  return null;
}

/// A page that could not be opened, in plain words: what happened, and what to try. `code` is Chromium's name for it.
export function failWords(failed: { url: string; code: string }): { title: string; detail: string } {
  const host = (() => { try { return new URL(failed.url).host; } catch { return ""; } })() || "this page", code = failed.code.replace(/^net::/, "");
  if (code === "ERR_CONNECTION_REFUSED") return { title: `Nothing answers at ${host}`, detail: localPage(failed.url) ? "Its server isn’t running. Start it, then try again." : "The site refused the connection. It may be down for now." };
  if (code === "ERR_NAME_NOT_RESOLVED") return { title: `Can’t find ${host}`, detail: "Check the address for a typo." };
  if (code === "ERR_INTERNET_DISCONNECTED") return { title: "You’re offline", detail: `${host} opens once you’re connected again.` };
  if (/TIMED_OUT$/.test(code)) return { title: `${host} took too long to answer`, detail: "It may be busy or down for now." };
  if (/^ERR_(CERT|SSL|BAD_SSL)/.test(code)) return { title: `${host} isn’t secure`, detail: "Its certificate can’t be trusted, so the page was not opened." };
  if (code === "ERR_TOO_MANY_REDIRECTS") return { title: `${host} keeps sending you in circles`, detail: "Clearing its sign-in, or signing in again, often helps." };
  if (code === "ERR_BLOCKED_BY_CLIENT") return { title: `${host} was not opened`, detail: "Demesne keeps pages on the internet away from this computer and your local network." };
  return { title: `Couldn’t open ${host}`, detail: `The connection failed (${code}).` };
}
