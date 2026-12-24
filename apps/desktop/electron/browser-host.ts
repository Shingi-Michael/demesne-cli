/// The model's own browser. The app started as `Demesne --browser-host` shows
/// nothing: no window, no Dock icon, its own profile. It stays up for as long
/// as the daemon keeps its input open, and holds hidden tabs per chat that keep
/// their pages, cookies and place between the model's calls. Commands come in
/// as JSON lines on stdin and each is answered with one JSON line on stdout
/// (apps/daemon/src/browser.ts). A page is read as an outline with a number on
/// every control (browser-runtime.ts); the model clicks and types by number,
/// with real input events, and is told what visibly changed.
/// This computer's own pages always open. A site on the internet opens only
/// once the daemon names it (the person approved it), and the tab then stays
/// on its approved sites; a public page can't reach this computer or its
/// network, or ask for the camera.
/// You can watch it (pass 248 D): while the desktop shows a chat's browser,
/// the active tab sends small pictures of itself as it repaints, with where the
/// model last pointed. You can take the page (or the model hands it to you for
/// a sign-in): your clicks, keys and typed addresses reach it until you hand it
/// back, and while it is yours the site limits are yours to cross, so a
/// "Sign in with Google" window opens as a tab of its own. With a profile
/// folder, a project's cookies are kept on disk, session sign-ins included.
/// While the desktop app is open the same browser runs inside the app's own window instead
/// (browser-inapp.ts): each tab is a real view of that window, the split shows the page itself, and
/// no pictures are sent. `createBrowserHost` is both; `runBrowserHost` is the hidden one.
/// For the model's own work on this computer's pages it can read what the
/// server answered and how a control is styled, upload a project file and
/// download into the project.
import { app, BrowserWindow, nativeImage, nativeTheme, net, session as sessions, shell, View, WebContentsView, type Cookie, type Session, type WebContents } from "electron";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { createInterface } from "node:readline";
import { PAGE_MARKS, Shields } from "./adblock.ts";
import { APP_STATE_RUNTIME } from "./app-state.ts";
import { BROWSER_RUNTIME, OUTLINE_MAX_LINES, PAGE_TEXT_CHARS } from "./browser-runtime.ts";
import { wentTo } from "./foundry-look.ts";
import { changed, TRY_RUNTIME, TRY_WIDTHS, type Fingerprint } from "./foundry-try.ts";
import { iconData, iconOrder, ICON_FETCH_MAX } from "./site-icon.ts";
import { POINT_CANCEL, POINT_SCRIPT } from "./point.ts";
import { nextZoom, browserKey, outsideSignin } from "./policy.ts";

export const BROWSER_HOST_FLAG = "--browser-host";
/// `--browser-profile=<folder>`: where projects' sign-ins are kept between runs.
export const BROWSER_PROFILE_FLAG = "--browser-profile=";
/// A picture of a watched tab at most this often, and no wider than this.
const FRAME_MS = 100;
const FRAME_WIDTH = 1280;
/// How often a hidden page draws: smooth while you watch it, sparing while nobody does. Each frame an
/// offscreen page draws is copied whole (twice the pixels each way on a Retina screen), so 60 a second
/// on a tab nobody sees was most of the browser's cost.
const WATCHED_FPS = 12, UNWATCHED_FPS = 10;
/// While the page is yours it has to feel like a browser: it draws and sends pictures three times as often.
const HELD_FPS = 30, HELD_FRAME_MS = 33;
/// A tab is watched for this long after the desktop last asked for a picture.
const WATCH_MS = 4000;
/// A chat's tab is closed after this long untouched.
const IDLE_MS = 20 * 60_000;
/// How long an address you typed holds the browser before the bar simply follows the page as it loads;
/// how long the model's open waits for a page to answer at all, and then for it to finish once it is up.
const PERSON_GO_MS = 1500, MODEL_LOAD_MS = 30_000, LOAD_GRACE_MS = 5000, UP_WAIT_MS = 2500;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/// Where the browser may go: this computer's own servers, and files.
export function localAddress(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "file:" || url === "about:blank") return true;
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && (LOCAL_HOSTS.has(parsed.hostname) || parsed.hostname.endsWith(".localhost"));
  } catch { return false; }
}

/// A host on this computer or its own network, which a public page must not reach.
export function privateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || /\.(localhost|local|internal|lan|home\.arpa)$/.test(host)) return true;
  const v4 = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(host.replace(/^::ffff:/, ""));
  if (v4) {
    const a = Number(v4[1]), b = Number(v4[2]);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  return host.includes(":") && (host === "::" || host === "::1" || /^(fc|fd|fe[89ab]|ff)/.test(host));
}

/// The site of a public address ("github.com"), as the daemon names it; null for a local one.
function siteOf(url: string): string | null {
  try { const parsed = new URL(url); return /^https?:$/.test(parsed.protocol) && !localAddress(url) ? parsed.hostname.toLowerCase().replace(/^www\./, "") : null; } catch { return null; }
}

/// One hidden tab. A chat has one or more; the model acts on the active one.
/// What holds a tab's page: a window nobody sees (the hidden browser), or a real view inside the desktop
/// app's own window (browser-inapp.ts), which shows the page itself in the split, not pictures of it.
interface Pane { webContents: WebContents; isDestroyed(): boolean; destroy(): void; getContentSize(): number[]; setContentSize(width: number, height: number): void; loadURL(url: string): Promise<void>; onClosed(done: () => void): void;
  /** In the app: on show at this place in the window (its own points), or put away (null). */ place?(rect: Rect | null): void }
/// A place in the desktop window, in the window's own points.
export interface Rect { x: number; y: number; width: number; height: number }
interface Tab { win: Pane; chat: Chat; n: number; width: "desktop" | "phone"; sites: Set<string>; local: boolean; errors: string[]; failed: string[]; blocked: string[]; downloaded: string[];
  framed: number; frameTimer?: ReturnType<typeof setTimeout>; pointer?: { x: number; y: number; at: number }; requests: Seen[]; /** Ads and trackers kept off this page (pass 289). */ stopped: number; popup?: boolean; sized?: boolean; fps?: number;
  /// The page is streaming its pictures (CDP screencast), and the newest one, to send again with news.
  casting?: boolean; last?: { jpeg: string; ratio: number };
  /// You are pointing at something on it: your clicks pick, they don't take the page.
  pointing?: boolean;
  /// Sends a Google sign-in to the person's own browser (see addTab).
  outside?: (url: string) => void;
  /// Where it is going while that page has not answered yet: the bar shows it, not the page being left.
  pending?: string;
  /// Its page is up, though pictures and trackers may still be coming in.
  up?: boolean;
  /// It had its time to finish: the next step does not wait for the same slow picture again.
  waited?: boolean;
  /// The page that could not be opened, and why (Chromium's name for it): the split says so instead of a blank page.
  failure?: { url: string; code: string };
  /// The site's own icon, small, as a data: URL, and whose it is.
  icon?: string; iconSite?: string }
/// A chat's browser: its tabs, which one is active, and whether the person has it.
interface Chat { /** How sharp its tabs draw: device pixels per page pixel (2 on a Retina screen). Fixed when a tab is made. */ sharp: number; id: string; tabs: Map<number, Tab>; active: number; next: number; held: boolean; queue: Promise<unknown>; used: number; profile: unknown; downloads: string | null; anySite?: boolean }
/// A request this computer's page made, for the model to read the answer of.
interface Seen { id: string; n: number; method: string; url: string; status: number; type: string; mime: string; finished: boolean }

/// One event you make on a page you were handed, as the desktop sends it.
/// Page coordinates are CSS pixels of the tab.
export type HandInput =
  | { type: "mouseDown" | "mouseUp" | "mouseMove"; x: number; y: number; button?: "left" | "right" | "middle"; clickCount?: number }
  | { type: "mouseWheel"; x: number; y: number; deltaX: number; deltaY: number }
  | { type: "keyDown" | "keyUp" | "char"; keyCode: string; modifiers?: string[] }
  | { type: "text"; text: string };

const MOUSE = new Set(["mouseDown", "mouseUp", "mouseMove"]);
const MODIFIERS = new Set(["shift", "control", "alt", "meta", "command", "cmd"]);
/// What the desktop sent, made safe to hand to the page: known kinds, numbers in range, short text.
export function handInput(value: unknown): HandInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const event = value as Record<string, unknown>, type = String(event.type);
  const at = (n: unknown) => Number.isFinite(Number(n)) ? Math.max(-10, Math.min(20_000, Math.round(Number(n)))) : null;
  if (MOUSE.has(type) || type === "mouseWheel") {
    const x = at(event.x), y = at(event.y);
    if (x === null || y === null) return null;
    if (type === "mouseWheel") return { type, x, y, deltaX: Math.max(-4000, Math.min(4000, Number(event.deltaX) || 0)), deltaY: Math.max(-4000, Math.min(4000, Number(event.deltaY) || 0)) };
    const button = event.button === "right" || event.button === "middle" ? event.button : "left";
    return { type: type as "mouseDown", x, y, button, clickCount: Math.max(1, Math.min(3, Math.round(Number(event.clickCount) || 1))) };
  }
  if (type === "keyDown" || type === "keyUp" || type === "char") {
    const keyCode = typeof event.keyCode === "string" ? event.keyCode : "";
    if (!keyCode || keyCode.length > 24) return null;
    const modifiers = Array.isArray(event.modifiers) ? event.modifiers.filter((m): m is string => typeof m === "string" && MODIFIERS.has(m.toLowerCase())).map((m) => m.toLowerCase()) : [];
    return { type, keyCode, ...(modifiers.length ? { modifiers } : {}) };
  }
  if (type === "text" && typeof event.text === "string" && event.text.length <= 4000) return { type, text: event.text };
  return null;
}

/// The partition a chat's tab lives in: the project's, kept on disk, when there is a profile folder; else the chat's own, in memory.
export function browserPartition(chat: string, profile: unknown, kept: boolean): string {
  return kept && typeof profile === "string" && /^[a-f0-9]{8,64}$/.test(profile) ? `persist:browser-${profile}` : `browser-${chat}`;
}
type Command = Record<string, unknown> & { id?: unknown; chat?: unknown; action?: unknown };
type Found = { found: boolean; gone?: boolean; hidden?: boolean; names?: string[]; x: number; y: number; many: number; what: string; covered: string | null; disabled: boolean };

/// How sharp a hidden page draws: as sharp as the screen the split is on (1 to 2 device pixels per page
/// pixel), so text in the split is crisp. Not told yet: a Mac's screen is Retina, others are taken as plain.
const sharpness = (dpr: unknown) => {
  const told = Number(dpr);
  if (!Number.isFinite(told) || told <= 0) return Number(process.env.DEMESNE_BROWSER_SHARP) >= 1 ? Math.min(2, Number(process.env.DEMESNE_BROWSER_SHARP)) : process.platform === "darwin" ? 2 : 1;
  return told >= 1.75 ? 2 : told >= 1.25 ? 1.5 : 1;
};
/// Whose icon a page shows: its host and port, so two servers on this computer are two sites.
const iconSite = (url: string) => { try { return new URL(url).host; } catch { return ""; } };
const settle = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/// How many tabs a chat may have, requests kept per tab, and how big a download may be.
const MAX_TABS = 6, MAX_SEEN = 40, MAX_DOWNLOAD = 50 * 1024 * 1024;
/// The tallest full-length picture save takes, in page pixels: a page that loads forever still saves its top.
const SAVE_PICTURE_MAX = 16_000;
/// A response body is read back at most this long.
export const BODY_CHARS = 6_000;
/// A file name a download can be saved under: no folders, nothing hidden.
export const safeFileName = (name: string) => (basename(name).replace(/[^\w.\- ()]+/g, "_").replace(/^\.+/, "").slice(0, 120)) || "download";

/// The app started as `--browser-host`: the browser nobody sees, talking over stdin and stdout.
export function runBrowserHost() {
  const keptAt = process.argv.find((arg) => arg.startsWith(BROWSER_PROFILE_FLAG))?.slice(BROWSER_PROFILE_FLAG.length) ?? "";
  const kept = Boolean(keptAt);
  if (kept) mkdirSync(keptAt, { recursive: true });
  const profile = kept ? keptAt : mkdtempSync(join(tmpdir(), "demesne-browser-"));
  app.setPath("userData", profile);
  app.commandLine.appendSwitch("force-device-scale-factor", "1");
  if (process.platform === "darwin") app.setActivationPolicy("accessory");
  app.dock?.hide();
  app.on("window-all-closed", () => {});
  void app.whenReady().then(() => {
    const host = createBrowserHost({ profile, kept, write: (line) => process.stdout.write(JSON.stringify(line) + "\n") });
    const lines = createInterface({ input: process.stdin });
    lines.on("line", (line) => host.line(line));
    // The daemon closing our input (or going away) is the end of the browser.
    lines.on("close", () => { void host.shutdown().then(() => { if (!kept) try { rmSync(profile, { recursive: true, force: true }); } catch {} app.exit(0); }); });
    process.stdout.write(JSON.stringify({ id: "ready", ready: true }) + "\n");
  });
}

/// One browser: its chats' tabs, and the commands that drive them. `write` takes each answer and event.
/// With `inApp`, its tabs are real views of that window (the desktop app's), put on show with `place`.
export function createBrowserHost(options: { profile: string; kept: boolean; write: (line: Record<string, unknown>) => void; inApp?: { window: BrowserWindow; tell?: (news: Record<string, unknown>) => void } }) {
  const { profile, kept, write } = options, inApp = options.inApp;
  const timers: ReturnType<typeof setInterval>[] = [];
  // Ads, trackers and cookie banners off sites on the internet (pass 289, 7); DEMESNE_SHIELDS_LISTS (a file of filters) stands in for the real lists in a check.
  const lists = process.env.DEMESNE_SHIELDS_LISTS ? (() => { try { return readFileSync(process.env.DEMESNE_SHIELDS_LISTS!, "utf8"); } catch { return undefined; } })() : undefined;
  const shields = new Shields(kept ? join(profile, "shields") : null, lists);
  void shields.load();
  const chats = new Map<string, Chat>();
  /// The tab each page belongs to, for the handlers its session shares with other chats of the project.
  const byContents = new Map<number, Tab>();
  /// Chats the desktop is showing, until when, and how tall it shows them.
  const watched = new Map<string, number>(), aspects = new Map<string, number>(), boxes = new Map<string, { width: number; dpr: number }>();
  /// The sessions kept on disk, by partition, so their cookies are written out before the host goes.
  const keptSessions = new Map<string, Session>();
  const sessionCookies = (partition: string) => join(profile, "session-cookies", `${partition.replace(/[^\w-]/g, "_")}.json`);
  const shutdown = async () => {
    for (const timer of timers) clearInterval(timer);
    for (const chat of chats.values()) for (const tab of [...chat.tabs.values()]) tab.win.destroy();
    chats.clear();
    // A sign-in that lasts only for the session is kept too, and comes back as one when the browser starts again.
    await Promise.race([Promise.all([...keptSessions].map(async ([partition, one]) => {
      const held = (await one.cookies.get({}).catch(() => [])).filter((cookie) => cookie.session);
      if (held.length) { mkdirSync(join(profile, "session-cookies"), { recursive: true }); writeFileSync(sessionCookies(partition), JSON.stringify(held)); }
      await one.cookies.flushStore().catch(() => {});
    })), settle(1500)]);
  };
  const answer = (id: unknown, result: Record<string, unknown>) => write({ id, ...result });
  const activeTab = (chat: Chat | undefined) => chat ? chat.tabs.get(chat.active) : undefined;
  const tabList = (chat: Chat) => [...chat.tabs.values()].map((tab) => ({ n: tab.n, url: tab.win.isDestroyed() ? "" : tab.failure?.url ?? (tab.win.webContents.getURL() || tab.pending || ""), title: tab.win.isDestroyed() ? "" : tab.win.webContents.getTitle(), ...(tab.n === chat.active ? { active: true } : {}) }));

  /// The tabs as the split shows them: the same list, each with its site's icon (the model never gets those).
  const shownTabs = (chat: Chat) => tabList(chat).map((one) => { const icon = chat.tabs.get(one.n)?.icon; return icon ? { ...one, icon } : one; });
  /// Icons already fetched, so going back to a site shows its icon at once. The oldest go first.
  const icons = new Map<string, string>();
  const small = (picture: Uint8Array) => {
    const image = nativeImage.createFromBuffer(Buffer.from(picture)), { width, height } = image.getSize();
    if (image.isEmpty()) return null;
    return (width > 32 || height > 32 ? image.resize(width >= height ? { width: 32, quality: "best" } : { height: 32, quality: "best" }) : image).toPNG();
  };
  /// Fetches one icon in the tab's session, with none of its cookies. The page chose the address, so the page's
  /// own limits hold, redirects included: a site on the internet can't point it at this computer or its network.
  const fetchIcon = (tab: Tab, url: string) => new Promise<Uint8Array | null>((resolve) => {
    const open = (to: string) => { try { const at = new URL(to); return /^https?:$/.test(at.protocol) && (tab.local || !privateHost(at.hostname)); } catch { return false; } };
    if (!open(url)) return resolve(null);
    const request = net.request({ url, session: tab.win.webContents.session, credentials: "omit", redirect: "manual" });
    const stop = () => { clearTimeout(timer); resolve(null); request.abort(); };
    const timer = setTimeout(stop, 10_000);
    let hops = 0;
    request.on("redirect", (_status, _method, to) => { if (++hops > 5 || !open(to)) stop(); else request.followRedirect(); });
    request.on("response", (response) => {
      if (response.statusCode !== 200) return stop();
      const parts: Buffer[] = []; let long = 0;
      response.on("data", (part) => { long += part.length; if (long > ICON_FETCH_MAX) stop(); else parts.push(part); });
      response.on("end", () => { clearTimeout(timer); resolve(Buffer.concat(parts)); });
      response.on("error", stop);
    });
    request.on("error", () => { clearTimeout(timer); resolve(null); });
    request.end();
  });
  /// The page said which icons it has: the first that comes out as a picture goes on its tab.
  const showIcon = async (tab: Tab, urls: readonly string[]) => {
    const page = tab.win.webContents.getURL(), site = iconSite(page);
    for (const url of iconOrder(urls)) {
      let icon = icons.get(url);
      if (!icon) {
        const inline = /^data:/i.test(url) ? url : null;
        if (inline && inline.length > ICON_FETCH_MAX) continue;
        const bytes = inline ? await fetch(inline).then(async (got) => new Uint8Array(await got.arrayBuffer()), () => null) : await fetchIcon(tab, url);
        icon = (bytes && iconData(bytes, small)) ?? undefined;
        if (!icon) continue;
        if (!inline) { icons.set(url, icon); if (icons.size > 200) icons.delete(icons.keys().next().value!); }
      }
      // It went to another site meanwhile: that one's icon is on its way.
      if (tab.win.isDestroyed() || iconSite(tab.win.webContents.getURL()) !== site) return;
      if (tab.icon !== icon) { tab.icon = icon; tab.iconSite = site; frameSoon(activeTab(tab.chat)); }
      return;
    }
  };

  const isWatched = (tab: Tab) => !tab.win.isDestroyed() && (watched.get(tab.chat.id) ?? 0) >= Date.now() && tab.chat.active === tab.n;
  /// A picture of a watched tab, sent as an event the daemon keeps for the desktop. `ratio` is its height over its width.
  const sendFrame = (tab: Tab, jpeg: string, ratio: number) => {
    if (!isWatched(tab)) return;
    const view = { width: tab.win.getContentSize()[0] || TRY_WIDTHS[tab.width].width };
    tab.framed = Date.now();
    tab.last = { jpeg, ratio };
    const contents = tab.win.webContents;
    write({ event: "frame", chat: tab.chat.id, at: Date.now(), jpeg, ...(inApp ? { live: true } : {}), width: view.width, height: Math.round(view.width * ratio),
      url: tab.pending && contents.isLoading() ? tab.pending : contents.getURL(), title: tab.pending && contents.isLoading() ? "" : contents.getTitle(), handover: tab.chat.held, tabs: shownTabs(tab.chat),
      ...(tab.failure ? { failed: tab.failure } : {}),
      ...(tab.pointer ? { pointer: { x: tab.pointer.x, y: tab.pointer.y, ago: Date.now() - tab.pointer.at } } : {}),
      back: contents.navigationHistory.canGoBack(), forward: contents.navigationHistory.canGoForward(), ...(contents.isLoading() ? { loading: true } : {}),
      ...(!tab.local && shields.ready ? { shield: { on: shields.on(siteOf(contents.getURL())), blocked: tab.stopped } } : {}),
      ...(inApp && Math.abs(contents.getZoomFactor() - 1) > 0.001 ? { zoom: Math.round(contents.getZoomFactor() * 100) / 100 } : {}) });
  };
  /// The page streams its own pictures while watched: Chromium draws them small and as JPEG itself, off
  /// this process, and sends the next only once the last is taken, so a busy page can't pile them up.
  const frameMs = (tab: Tab) => tab.chat.held ? HELD_FRAME_MS : FRAME_MS;
  /// How often a tab draws follows who is looking: nobody, someone watching, or someone using it.
  const pace = (tab: Tab) => {
    if (tab.win.isDestroyed() || inApp) return;
    const fps = !tab.casting ? UNWATCHED_FPS : tab.chat.held ? HELD_FPS : WATCHED_FPS;
    if (tab.fps !== fps) { tab.fps = fps; tab.win.webContents.setFrameRate(fps); }
  };
  const startCast = (tab: Tab) => {
    if (tab.casting || tab.win.isDestroyed()) return;
    const contents = tab.win.webContents;
    if (!contents.debugger.isAttached()) return;
    tab.casting = true;
    pace(tab);
    const view = TRY_WIDTHS[tab.width];
    void contents.debugger.sendCommand("Page.startScreencast", { format: "jpeg", quality: tab.chat.sharp > 1 ? 55 : 72, maxWidth: 3200, maxHeight: 6400 })
      .catch(() => { tab.casting = false; });
  };
  const stopCast = (tab: Tab) => {
    if (!tab.casting) return;
    tab.casting = false;
    if (tab.win.isDestroyed()) return;
    pace(tab); fit(tab);
    void tab.win.webContents.debugger.sendCommand("Page.stopScreencast").catch(() => {});
  };
  /// One streamed picture: sent on, and taken (so the next can come) no sooner than FRAME_MS later.
  const castFrame = (tab: Tab, params: Record<string, any>) => {
    const take = () => { if (!tab.win.isDestroyed() && tab.casting) void tab.win.webContents.debugger.sendCommand("Page.screencastFrameAck", { sessionId: params.sessionId }).catch(() => {}); };
    if (!isWatched(tab)) { stopCast(tab); return; }
    const meta = params.metadata ?? {}, ratio = Number(meta.deviceHeight) > 0 && Number(meta.deviceWidth) > 0 ? Number(meta.deviceHeight) / Number(meta.deviceWidth) : 0.625;
    clearTimeout(tab.frameTimer); tab.frameTimer = undefined;
    // Chromium sends a few ahead of the takes: only the newest goes on, one each FRAME_MS.
    tab.last = { jpeg: String(params.data ?? ""), ratio };
    const wait = frameMs(tab) - (Date.now() - tab.framed);
    if (wait <= 0) sendFrame(tab, tab.last.jpeg, ratio);
    else tab.frameTimer = setTimeout(() => { tab.frameTimer = undefined; if (tab.last) sendFrame(tab, tab.last.jpeg, tab.last.ratio); }, wait);
    setTimeout(take, frameMs(tab) - 8);
  };
  /// Pictures flow for the tab on show, and news (who has it, its tabs, where it pointed) reaches the
  /// desktop even when the page itself did not change.
  const frameSoon = (tab: Tab | undefined) => {
    if (inApp) relayout();
    if (!tab || tab.win.isDestroyed()) return;
    // In the app the page itself is on show: only its news (address, title, tabs, who has it) is sent.
    if (inApp) {
      if (!isWatched(tab) || tab.frameTimer) return;
      tab.frameTimer = setTimeout(() => { tab.frameTimer = undefined; if (isWatched(tab)) { const [wide, tall] = tab.win.getContentSize(); sendFrame(tab, "", (tall || 800) / Math.max(1, wide || 1280)); } }, 40);
      return;
    }
    for (const one of tab.chat.tabs.values()) if (one !== tab) stopCast(one);
    if (!isWatched(tab)) { stopCast(tab); return; }
    startCast(tab);
    pace(tab);
    if (tab.frameTimer) return;
    tab.frameTimer = setTimeout(() => {
      tab.frameTimer = undefined;
      if (!isWatched(tab)) return;
      if (tab.last && tab.casting) { sendFrame(tab, tab.last.jpeg, tab.last.ratio); return; }
      // No stream (the debugger is taken): a still picture instead.
      void tab.win.webContents.capturePage().then((image) => {
        if (image.isEmpty()) return;
        const size = image.getSize(), small = size.width > FRAME_WIDTH * 2 ? image.resize({ width: FRAME_WIDTH * 2, quality: "good" }) : image;
        sendFrame(tab, small.toJPEG(76).toString("base64"), size.height / Math.max(1, size.width));
      }, () => {});
    }, Math.max(FRAME_MS, 250 - (Date.now() - tab.framed)));
  };
  // A watch that lapsed stops its stream.
  { const timer = setInterval(() => { for (const chat of chats.values()) for (const tab of chat.tabs.values()) if (tab.casting && !isWatched(tab)) stopCast(tab); }, 1000); timer.unref?.(); timers.push(timer); }
  /// The page's height follows the split's shape; its width stays the model's.
  /// While you watch a desktop-width tab it is as wide as the split shows it,
  /// so the page lays itself out for the room it has and nothing is shrunk. Nobody watching: the
  /// model's own width again.
  const fit = (tab: Tab) => {
    if (tab.win.isDestroyed()) return;
    const view = TRY_WIDTHS[tab.width], [width, height] = tab.win.getContentSize();
    // In the app a tab on show is the size of its place in the window; put away, the model's own size.
    if (inApp) { tab.win.setContentSize(view.width, view.height); return; }
    const on = isWatched(tab), aspect = on ? aspects.get(tab.chat.id) : undefined, box = on && tab.width === "desktop" && !tab.popup ? boxes.get(tab.chat.id) : undefined;
    const wide = box ? Math.round(Math.max(360, Math.min(1600, box.width))) : view.width;
    const tall = aspect ? Math.round(Math.max(box ? 300 : view.height * 0.75, Math.min(wide * 3, wide * aspect))) : view.height;
    if (Math.abs(wide - (width ?? 0)) > 2 || Math.abs(tall - (height ?? 0)) > 24) { tab.win.setContentSize(wide, tall); sizePopup(tab); }
  };
  /// A window a page opened comes up offscreen with no viewport (an Electron quirk): it takes no clicks and
  /// draws nothing until its size is set through the debugger.
  /// Only once its page is up, and only when it has no size: setting it any earlier, or on a window that has one, can crash the host.
  const sizePopup = (tab: Tab) => {
    if (!tab.popup || tab.win.isDestroyed()) return;
    const contents = tab.win.webContents;
    const size = async () => {
      if (tab.win.isDestroyed()) return;
      const [width, height] = tab.win.getContentSize();
      const inner = await contents.mainFrame.executeJavaScript("innerWidth").catch(() => -1) as number;
      if (inner === 0 || tab.sized) { tab.sized = true; await contents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: tab.chat.sharp, mobile: tab.width === "phone" }).catch(() => {}); }
    };
    if (contents.isLoading() || !contents.getURL()) contents.once("dom-ready", () => void size()); else void size();
  };

  /// A hidden window as a tab's pane.
  const windowPane = (win: BrowserWindow): Pane => ({ webContents: win.webContents, isDestroyed: () => win.isDestroyed(), destroy: () => win.destroy(), getContentSize: () => win.getContentSize(),
    setContentSize: (width, height) => win.setContentSize(width, height), loadURL: (url) => win.loadURL(url), onClosed: (done) => { win.on("closed", done); } });
  /// In the app, tabs not on show are put away with all but one point of them outside the window, at its
  /// top-left corner, under a one-point cover: a page has to be in the window, however little of it, to keep
  /// drawing, taking clicks and giving pictures. (Not inside a small holder view: a Mac does not clip a
  /// view to its parent, so a held page showed whole over the chat.)
  let cover: View | undefined;
  const coverUp = () => {
    const root = inApp!.window.contentView;
    if (!cover) {
      cover = new View();
      cover.setBackgroundColor(nativeTheme.shouldUseDarkColors ? "#08090d" : "#eff0f7");
      cover.setBounds({ x: 0, y: 0, width: 1, height: 1 });
    }
    // Added again, it goes on top of the pages put away under it.
    root.addChildView(cover);
  };
  /// The page's corners, round like the chat it sits beside. One put away stays square: the one point of
  /// it left in the window is a corner, and a round one would cut that point off.
  const PAGE_CORNERS = 12;
  /// A real view of the app's window as a tab's pane.
  const viewPane = (view: WebContentsView): Pane => {
    let size: number[] = [TRY_WIDTHS.desktop.width, TRY_WIDTHS.desktop.height], shown: Rect | null = null, added = false, gone = false;
    const closed: (() => void)[] = [];
    const end = () => {
      if (gone) return;
      gone = true;
      try { if (added) inApp!.window.contentView.removeChildView(view); } catch { /* the window went first */ }
      for (const done of closed) done();
    };
    const lay = () => {
      if (gone || inApp!.window.isDestroyed()) return;
      if (!added) { inApp!.window.contentView.addChildView(view); added = true; }
      view.setBorderRadius(shown ? PAGE_CORNERS : 0);
      if (shown) view.setBounds({ x: Math.round(shown.x), y: Math.round(shown.y), width: Math.max(1, Math.round(shown.width)), height: Math.max(1, Math.round(shown.height)) });
      else { view.setBounds({ x: 1 - size[0]!, y: 1 - size[1]!, width: size[0]!, height: size[1]! }); coverUp(); }
    };
    view.setBackgroundColor("#ffffff");
    view.webContents.once("destroyed", end);
    lay();
    return { webContents: view.webContents, isDestroyed: () => gone || view.webContents.isDestroyed(),
      destroy: () => { if (gone) return; end(); try { view.webContents.close(); } catch {} },
      getContentSize: () => shown ? [Math.round(shown.width), Math.round(shown.height)] : [...size],
      setContentSize: (width, height) => { size = [width, height]; lay(); },
      loadURL: (url) => view.webContents.loadURL(url), onClosed: (done) => { closed.push(done); },
      place: (rect) => { if (added && JSON.stringify(rect) === JSON.stringify(shown)) return; shown = rect; lay(); } };
  };
  /// Which chat's page is on show in the window, and where (the split's page area).
  let placement: { chat: string; rect: Rect } | null = null;
  /// Each tab goes where it belongs: the active tab of the chat on show in its place, every other one away.
  const relayout = () => {
    for (const chat of chats.values()) for (const tab of chat.tabs.values()) {
      if (tab.win.isDestroyed() || !tab.win.place) continue;
      const rect = placement && placement.chat === chat.id && chat.active === tab.n ? placement.rect : null;
      // A phone-width page keeps its width, in the middle.
      const narrow = rect && tab.width === "phone" ? Math.min(TRY_WIDTHS.phone.width, rect.width) : 0;
      tab.win.place(rect && narrow ? { x: rect.x + (rect.width - narrow) / 2, y: rect.y, width: narrow, height: rect.height } : rect);
    }
  };
  /// The app says where the split's page area is (null: nothing is on show).
  const place = (chat: string, rect: Rect | null) => {
    placement = rect ? { chat, rect } : null;
    relayout();
  };
  /// The model's own clicks and keys, sent here: the page hears of them at once (input-event), so one
  /// that comes while this is set is the model's, and any other is the person's.
  let sending = false;
  const send = (contents: WebContents, event: Parameters<WebContents["sendInputEvent"]>[0]) => { sending = true; try { contents.sendInputEvent(event); } finally { sending = false; } };
  /// You scroll, click or type on the page while the model has it: the page is yours from then on, and the
  /// model's next step waits until you go back to the chat (the desktop hands it back then).
  const PERSON = new Set(["mouseDown", "mouseWheel", "rawKeyDown", "keyDown", "char"]);
  const taken = (chat: Chat, type: string) => {
    if (sending || chat.held || !PERSON.has(type) || activeTab(chat)?.pointing) return;
    chat.held = true;
    chat.used = Date.now();
    write({ event: "taken", chat: chat.id });
    frameSoon(activeTab(chat));
  };
  /// Where the model pointed, marked on the real page for a moment (drawn over it, not put into it).
  const marks = new WeakMap<Tab, ReturnType<typeof setTimeout>>();
  const hideMark = (tab: Tab) => {
    const timer = marks.get(tab);
    if (!timer) return;
    clearTimeout(timer); marks.delete(tab);
    if (!tab.win.isDestroyed()) void tab.win.webContents.debugger.sendCommand("Overlay.disable").catch(() => {});
  };
  const mark = (tab: Tab, x: number, y: number) => {
    if (!inApp || tab.win.isDestroyed() || !tab.win.webContents.debugger.isAttached()) return;
    const debug = tab.win.webContents.debugger;
    clearTimeout(marks.get(tab));
    marks.set(tab, setTimeout(() => hideMark(tab), 900));
    void debug.sendCommand("DOM.enable").then(() => debug.sendCommand("Overlay.enable")).then(() => debug.sendCommand("Overlay.highlightRect", { x: Math.round(x) - 11, y: Math.round(y) - 11, width: 22, height: 22,
      color: { r: 150, g: 158, b: 172, a: 0.3 }, outlineColor: { r: 150, g: 158, b: 172, a: 0.85 } })).catch(() => {});
  };

  /// What a session's pages may do. Set once per session: chats of one project share it.
  const prepared = new WeakSet<Session>();
  function prepare(session: Session) {
    if (prepared.has(session)) return;
    prepared.add(session);
    const tabOf = (id: number | undefined) => id === undefined ? undefined : byContents.get(id);
    // A public page can't reach this computer or its network, or ask for the camera and the like.
    session.webRequest.onBeforeRequest((details, callback) => {
      const tab = tabOf(details.webContentsId);
      let host = ""; try { host = new URL(details.url).hostname; } catch {}
      if (Boolean(tab && !tab.local) && details.resourceType !== "mainFrame" && /^(https?|wss?):/.test(details.url) && privateHost(host)) { callback({ cancel: true }); return; }
      // An ad or a tracker on a site on the internet: not fetched, and counted on the bar's shield.
      if (tab && !tab.local && !tab.win.isDestroyed()) {
        const page = tab.win.webContents.getURL();
        if (shields.blocks(siteOf(page), details.url, details.frame?.url || page, details.resourceType)) { tab.stopped++; frameSoon(tab); callback({ cancel: true }); return; }
      }
      callback({});
    });
    session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    session.removeAllListeners("will-download");
    // A download goes into the project's downloads folder, up to 50 MB; a chat outside a project saves nothing.
    session.on("will-download", (event, item, contents) => {
      const tab = tabOf(contents?.id), folder = tab?.chat.downloads;
      if (!tab || !folder) { event.preventDefault(); if (tab && tab.blocked.length < 4) tab.blocked.push(`${item.getFilename().slice(0, 80)} was not downloaded: this chat is not in a project`); return; }
      if (item.getTotalBytes() > MAX_DOWNLOAD) { event.preventDefault(); if (tab.blocked.length < 4) tab.blocked.push(`${item.getFilename().slice(0, 80)} was not downloaded: it is over 50 MB`); return; }
      mkdirSync(folder, { recursive: true });
      const name = safeFileName(item.getFilename());
      let path = join(folder, name);
      for (let i = 2; existsSync(path) && i < 100; i++) path = join(folder, name.replace(/(\.[^.]*)?$/, ` (${i})$1`));
      item.setSavePath(path);
      item.on("updated", () => { if (item.getReceivedBytes() > MAX_DOWNLOAD) item.cancel(); });
      item.once("done", (_event, state) => {
        if (tab.downloaded.length < 6) tab.downloaded.push(state === "completed" ? `${path} (${Math.ceil(item.getReceivedBytes() / 1024)} KB)` : `${name} did not finish: ${state === "cancelled" ? "it was over 50 MB" : state}`);
        // In the app the browser's bar shows what came down, and shows it in its folder on a click.
        if (state === "completed") inApp?.tell?.({ action: "browser-download", chat: tab.chat.id, name: basename(path), path, bytes: item.getReceivedBytes() });
      });
    });
    session.webRequest.onCompleted((details) => {
      const tab = tabOf(details.webContentsId);
      if (tab?.local && details.statusCode >= 400 && tab.failed.length < 8) tab.failed.push(`${details.method} ${shortUrl(details.url)} → ${details.statusCode}`);
    });
    session.webRequest.onErrorOccurred((details) => {
      const tab = tabOf(details.webContentsId);
      if (tab?.local && details.error !== "net::ERR_ABORTED" && tab.failed.length < 8) tab.failed.push(`${details.method} ${shortUrl(details.url)} → ${details.error.replace(/^net::/, "")}`);
    });
  }
  /// A session kept on disk, with the session sign-ins it had when the browser last quit.
  async function keptSession(partition: string) {
    // In the app the project's cookies are read from the same folder the hidden browser keeps them in.
    const session = inApp ? sessions.fromPath(join(profile, "Partitions", partition.replace(/^persist:/, ""))) : sessions.fromPartition(partition);
    if (!keptSessions.has(partition)) {
      keptSessions.set(partition, session);
      const file = sessionCookies(partition);
      if (existsSync(file)) {
        try {
          const saved = JSON.parse(readFileSync(file, "utf8")) as Cookie[];
          for (const cookie of saved) {
            const host = (cookie.domain ?? "").replace(/^\./, "");
            if (!host) continue;
            await session.cookies.set({ url: `${cookie.secure ? "https" : "http"}://${host}${cookie.path ?? "/"}`, name: cookie.name, value: cookie.value, ...(cookie.domain?.startsWith(".") ? { domain: cookie.domain } : {}), path: cookie.path, secure: cookie.secure, httpOnly: cookie.httpOnly, ...(cookie.sameSite && cookie.sameSite !== "unspecified" ? { sameSite: cookie.sameSite } : {}) }).catch(() => {});
          }
        } catch { /* a damaged file: start signed out */ }
        rmSync(file, { force: true });
      }
    }
    return session;
  }

  /// Sign-ins from your other browsers go straight into a project's kept profile, the one its chats share.
  async function signins(command: Command): Promise<Record<string, unknown>> {
    const partition = browserPartition("", command.profile, kept);
    if (!partition.startsWith("persist:")) return { error: "Sign-ins are kept only for a project." };
    const session = await keptSession(partition);
    if (command.action === "cookies_remove") {
      const sites = Array.isArray(command.sites) ? command.sites.filter((one): one is string => typeof one === "string" && one.length > 0) : [];
      let removed = 0;
      for (const cookie of await session.cookies.get({})) {
        const host = (cookie.domain ?? "").replace(/^\./, "");
        if (!sites.some((site) => host === site || host.endsWith(`.${site}`))) continue;
        await session.cookies.remove(`${cookie.secure ? "https" : "http"}://${host}${cookie.path ?? "/"}`, cookie.name).catch(() => {});
        removed++;
      }
      await session.cookies.flushStore().catch(() => {});
      return { removed };
    }
    const cookies = Array.isArray(command.cookies) ? command.cookies.slice(0, 5000) as Record<string, unknown>[] : [];
    let set = 0;
    for (const cookie of cookies) {
      if (typeof cookie.url !== "string" || typeof cookie.name !== "string" || typeof cookie.value !== "string" || !/^https?:\/\//.test(cookie.url)) continue;
      const sameSite = cookie.sameSite === "lax" || cookie.sameSite === "strict" || cookie.sameSite === "no_restriction" ? cookie.sameSite : undefined;
      // A cookie with SameSite=None must be secure, or Chromium refuses it.
      const ok = await session.cookies.set({ url: cookie.url, name: cookie.name, value: cookie.value, ...(typeof cookie.domain === "string" ? { domain: cookie.domain } : {}), path: typeof cookie.path === "string" ? cookie.path : "/", secure: cookie.secure === true, httpOnly: cookie.httpOnly === true, ...(typeof cookie.expirationDate === "number" ? { expirationDate: cookie.expirationDate } : {}), ...(sameSite && !(sameSite === "no_restriction" && cookie.secure !== true) ? { sameSite } : {}) }).then(() => true, () => false);
      if (ok) set++;
    }
    await session.cookies.flushStore().catch(() => {});
    return { set };
  }

  /// Watches what this computer's page asks its server, so the model can read an answer (`requests`, `response`).
  /// Requests are followed only on this computer's own pages, where the model may read them: a public
  /// site makes hundreds, and each would cross into this process for nothing.
  const followed = new WeakMap<Tab, boolean>();
  function watchNetwork(tab: Tab) {
    if (tab.win.isDestroyed() || !tab.win.webContents.debugger.isAttached() || followed.get(tab) === tab.local) return;
    followed.set(tab, tab.local);
    void tab.win.webContents.debugger.sendCommand(tab.local ? "Network.enable" : "Network.disable").catch(() => {});
  }
  function listen(tab: Tab, contents: WebContents) {
    try { contents.debugger.attach("1.3"); } catch { return; }
    watchNetwork(tab);
    if (inApp) {
      // The page behaves as the one in front, so it draws and types like one; your first scroll, click or key on it makes it yours.
      const front = () => void contents.debugger.sendCommand("Emulation.setFocusEmulationEnabled", { enabled: true }).catch(() => {});
      front(); contents.on("did-navigate", front);
      // A shortcut (⌘F, ⌘+, ⌘C) is looking at the page, not using it.
      contents.on("input-event", (_event, input) => {
        const shortcut = /key|char/i.test(input.type) && (input.modifiers ?? []).some((one) => /^(meta|control|cmd|ctrl)$/i.test(one));
        if (!shortcut) taken(tab.chat, input.type);
      });
      // Find (⌘F, ⌘G) and zoom (⌘+ ⌘− ⌘0) pressed on the page itself go to the split's bar, not to the page or the app's own zoom.
      contents.on("before-input-event", (event, input) => {
        const what = browserKey(input);
        if (!what) return;
        event.preventDefault();
        inApp.tell?.({ action: "browser-key", chat: tab.chat.id, key: what });
      });
    }
    let n = 0;
    const methods = new Map<string, string>();
    contents.debugger.on("message", (_event, method, params: Record<string, any>) => {
      if (method === "Page.screencastFrame") { castFrame(tab, params); return; }
      if (method === "Network.requestWillBeSent") { methods.set(params.requestId, params.request?.method ?? "GET"); if (methods.size > 400) methods.delete(methods.keys().next().value!); }
      else if (method === "Network.responseReceived" && tab.local && /^(XHR|Fetch|Document)$/.test(params.type)) {
        tab.requests.push({ id: params.requestId, n: ++n, method: methods.get(params.requestId) ?? "GET", url: String(params.response?.url ?? ""), status: Number(params.response?.status) || 0, type: params.type, mime: String(params.response?.mimeType ?? ""), finished: false });
        if (tab.requests.length > MAX_SEEN) tab.requests.shift();
      } else if (method === "Network.loadingFinished") { const seen = tab.requests.find((one) => one.id === params.requestId); if (seen) seen.finished = true; }
    });
  }

  /// A new hidden tab for a chat. A window the page opened (a sign-in popup) comes in as `win`.
  function addTab(chat: Chat, width: "desktop" | "phone", session: Session | null, given?: Pane): Tab {
    const view = TRY_WIDTHS[width];
    const win = given ?? (inApp ? viewPane(new WebContentsView({ webPreferences: { session: session!, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } }))
      : windowPane(new BrowserWindow({ show: false, width: view.width, height: view.height, useContentSize: true, paintWhenInitiallyHidden: true,
        webPreferences: { session: session!, offscreen: chat.sharp > 1 ? { deviceScaleFactor: chat.sharp } : true, sandbox: true, contextIsolation: true, nodeIntegration: false } })));
    if (given) win.setContentSize(view.width, view.height);
    const tab: Tab = { win, chat, n: chat.next++, width, sites: new Set(activeTab(chat)?.sites ?? []), local: true, errors: [], failed: [], blocked: [], downloaded: [], framed: 0, requests: [], stopped: 0 };
    const contents = win.webContents;
    byContents.set(contents.id, tab);
    chat.tabs.set(tab.n, tab);
    chat.active = tab.n;
    const contentsId = contents.id;
    win.onClosed(() => {
      byContents.delete(contentsId); clearTimeout(tab.frameTimer);
      chat.tabs.delete(tab.n);
      // A popup that closed itself (a sign-in done) hands back to the tab before it.
      if (chat.active === tab.n) { chat.active = [...chat.tabs.keys()].at(-1) ?? 0; frameSoon(activeTab(chat)); }
    });
    // Nobody watches a new tab yet: it draws sparingly until someone does.
    if (!inApp) { tab.fps = UNWATCHED_FPS; contents.setFrameRate(UNWATCHED_FPS); }
    else for (const news of ["did-navigate", "did-navigate-in-page", "page-title-updated", "did-start-loading", "did-stop-loading"] as const) contents.on(news as "did-stop-loading", () => frameSoon(tab));
    // Where this tab may go: around this computer while it is here, the sites the person approved, and anywhere public while the person has it.
    const allowed = (url: string) => {
      if (localAddress(url)) return tab.local;
      const site = siteOf(url);
      if (site === null) return false;
      if (chat.held || chat.anySite) return true;
      return [...tab.sites].some((approved) => site === approved || site.endsWith(`.${approved}`));
    };
    const blocked = (url: string) => { if (tab.blocked.length < 4) tab.blocked.push(localAddress(url) ? `${url.slice(0, 200)} was not opened: a public page can't send you into this computer` : `${url.slice(0, 200)} was not opened: it is another site, so open it yourself to go there`); };
    // Google refuses to sign anyone in inside an app's browser. The page you were on opens in your own browser instead (where its
    // "Sign in with Google" works, and its own sign-in steps stay together), and the daemon brings that site's sign-in back here.
    const outside = (url: string) => {
      const from = contents.getURL(), site = siteOf(from), there = site && site !== "accounts.google.com" ? from : url;
      write({ event: "outside", chat: chat.id, url: there, ...(site && site !== "accounts.google.com" ? { site } : {}) });
      if (inApp) void shell.openExternal(there).catch(() => {});
      if (tab.blocked.length < 4) tab.blocked.push(`Google doesn't allow signing in inside this browser, so ${site && site !== "accounts.google.com" ? `${site} opened in the person's own browser to sign in there; it comes back signed in here once they do` : "its sign-in opened in the person's own browser"}. Wait for the person, then read the page again.`);
    };
    tab.outside = outside;
    const refuse = (event: { preventDefault(): void }, url: string) => {
      if (outsideSignin(url)) { event.preventDefault(); outside(url); return; }
      if (!allowed(url)) { event.preventDefault(); blocked(url); }
    };
    // Where the tab went, and its title once known, for the address bar's history (pass 289): yours while you hold the page.
    const visited = () => { if (!tab.win.isDestroyed() && !tab.popup) write({ event: "visit", chat: chat.id, url: contents.getURL(), title: contents.getTitle(), by: chat.held ? "you" : "model" }); };
    contents.on("did-navigate", visited);
    contents.on("did-navigate-in-page", (_event, _url, main) => { if (main) visited(); });
    contents.on("page-title-updated", visited);
    // Cookie banners and ad slots hidden by style once the page is up, and again once it has loaded (more of it is there then).
    const hide = () => {
      if (tab.local || tab.win.isDestroyed()) return;
      const page = contents.getURL(), site = siteOf(page);
      if (!shields.on(site)) return;
      void (contents.mainFrame.executeJavaScript(PAGE_MARKS) as Promise<{ classes: string[]; ids: string[]; hrefs: string[] }>).then((seen) => {
        const css = shields.styles(site, page, seen);
        if (css && !tab.win.isDestroyed() && contents.getURL() === page) void contents.insertCSS(css, { cssOrigin: "user" }).catch(() => {});
      }).catch(() => {});
    };
    contents.on("dom-ready", hide);
    contents.on("did-stop-loading", hide);
    // A page that could not be opened leaves Chromium's blank error page: the split says why instead.
    contents.on("did-start-navigation", (details) => { if (details.isMainFrame && !details.isSameDocument) { tab.failure = undefined; tab.up = tab.waited = false; } });
    contents.on("dom-ready", () => { tab.up = true; });
    contents.on("did-fail-load", (_event, code, description, url, main) => {
      if (!main || code === -3) return;
      tab.failure = { url: url || tab.pending || contents.getURL(), code: description || `ERR_${code}` };
      tab.pending = undefined;
      frameSoon(tab);
    });
    contents.on("did-stop-loading", () => { tab.pending = undefined; });
    contents.on("page-favicon-updated", (_event, urls) => { void showIcon(tab, urls).catch(() => {}); });
    contents.on("did-navigate", (_event, url) => {
      tab.pending = undefined;
      // Another page of the same site keeps the icon; another site's never shows under it.
      if (tab.iconSite !== iconSite(url)) tab.icon = tab.iconSite = undefined;
      tab.stopped = 0;
      tab.local = localAddress(url);
      watchNetwork(tab);
      // Where the person went is approved for this tab from then on.
      const site = siteOf(url);
      if (site && chat.held) tab.sites.add(site);
      tab.pointer = undefined;
    });
    // Sites see an ordinary browser, not the app's name.
    contents.setUserAgent(contents.getUserAgent().replace(/\s(?:Electron|demesne[\w-]*)\/\S+/gi, ""));
    contents.on("will-navigate", (event, url) => refuse(event, url));
    contents.on("will-redirect", (event, url) => refuse(event, url));
    // A page's new window (target=_blank, a sign-in popup) opens as another tab of this chat, still linked to its opener.
    contents.setWindowOpenHandler(({ url }) => {
      if (outsideSignin(url)) { outside(url); return { action: "deny" }; }
      if (url && url !== "about:blank" && !allowed(url)) { blocked(url); return { action: "deny" }; }
      if (chat.tabs.size >= MAX_TABS) { if (tab.blocked.length < 4) tab.blocked.push(`${url.slice(0, 200)} was not opened: this chat already has ${MAX_TABS} tabs; close one`); return { action: "deny" }; }
      // In the app the new window is another real view, made here.
      if (inApp) return { action: "allow", createWindow: (made) => {
        const child = new WebContentsView({ ...(made as object), webPreferences: { ...made.webPreferences, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
        addTab(chat, tab.width, null, viewPane(child));
        frameSoon(activeTab(chat));
        return child.webContents;
      } };
      return { action: "allow", overrideBrowserWindowOptions: { show: false, width: view.width, height: view.height, useContentSize: true, paintWhenInitiallyHidden: true,
        webPreferences: { offscreen: chat.sharp > 1 ? { deviceScaleFactor: chat.sharp } : true, sandbox: true, contextIsolation: true, nodeIntegration: false } } };
    });
    if (!inApp) contents.on("did-create-window", (child) => { const opened = addTab(chat, tab.width, null, windowPane(child)); opened.popup = true; sizePopup(opened); frameSoon(activeTab(chat)); });
    contents.on("console-message", (event) => { if (tab.local && event.level === "error" && tab.errors.length < 8) tab.errors.push(event.message.slice(0, 200)); });
    listen(tab, contents);
    fit(tab);
    if (inApp) relayout();
    return tab;
  }

  /// Goes to an address without holding the chat's browser until the last picture and tracker on the page
  /// has come in (which on some sites is never): the person's own address is back once the page is under way,
  /// the model's once the page is up and has had a few seconds to finish. A page that can't be opened throws.
  async function navigate(tab: Tab, url: string, person: boolean): Promise<void> {
    const contents = tab.win.webContents;
    tab.pending = url; tab.failure = undefined;
    let failed: unknown = null;
    const done = tab.win.loadURL(url).then(() => "done" as const, (error: unknown) => { failed = error; return "done" as const; });
    let up = () => {};
    const ready = new Promise<"up">((resolve) => { up = () => resolve("up"); contents.once("dom-ready", up); });
    try {
      const first = await Promise.race([done, ready, settle(person ? PERSON_GO_MS : MODEL_LOAD_MS).then(() => "late" as const)]);
      if (first === "up" && !person) { await Promise.race([done, settle(LOAD_GRACE_MS)]); tab.waited = true; }
    } finally { contents.removeListener("dom-ready", up); }
    if (failed) throw failed;
    frameSoon(tab);
  }

  async function run(chat: Chat, command: Command): Promise<Record<string, unknown>> {
    const action = String(command.action), width = command.width === "phone" ? "phone" as const : "desktop" as const;
    // The person let this chat browse any site (pass 289): links and redirects to other sites go through.
    if (command.any_site === true) chat.anySite = true;
    // Tabs: list, switch, close one.
    if (action === "tabs") return { tabs: tabList(chat) };
    if (action === "switch") {
      const n = Math.round(Number(command.tab));
      if (!chat.tabs.has(n)) return { error: `There is no tab ${command.tab}; the tabs are ${[...chat.tabs.keys()].join(", ") || "none"}.` };
      chat.active = n;
      frameSoon(activeTab(chat));
    }
    if (action === "close_tab") {
      const n = command.tab === undefined ? chat.active : Math.round(Number(command.tab));
      const tab = chat.tabs.get(n);
      if (!tab) return { error: `There is no tab ${command.tab ?? ""}.` };
      tab.win.destroy();
      chat.tabs.delete(n);
      if (chat.active === n) chat.active = [...chat.tabs.keys()].at(-1) ?? 0;
      frameSoon(activeTab(chat));
      if (!chat.tabs.size) return { closed: true, tabs: [] };
    }
    let tab = activeTab(chat);
    // The person's own new tab, from the bar while the page is theirs.
    const ownNewTab = action === "go" && command.new_tab === true && typeof command.url === "string" && chat.held;
    if (action === "open" || ownNewTab) {
      const fresh = command.new_tab === true || !tab || (command.width !== undefined && tab.width !== width);
      if (fresh && chat.tabs.size >= MAX_TABS) return { error: `This chat already has ${MAX_TABS} tabs; close one first.` };
      if (tab && fresh && command.new_tab !== true) { tab.win.destroy(); chat.tabs.delete(tab.n); }
      if (fresh) {
        const partition = browserPartition(chat.id, chat.profile, kept);
        const session = partition.startsWith("persist:") ? await keptSession(partition) : sessions.fromPartition(partition);
        prepare(session);
        tab = addTab(chat, width, session);
      }
    }
    // Yours before any page is open (⌘T): the next address you type opens the first tab.
    if (action === "handover" && (!tab || tab.win.isDestroyed())) { chat.held = command.on === true; return { url: "", title: "", handover: chat.held }; }
    if (!tab || tab.win.isDestroyed()) return { error: "No page is open yet: start with action open." };
    const { win } = tab, contents = win.webContents;
    // On the frame itself: webContents' own executeJavaScript waits until every last picture is in, which on some pages is never.
    const js = <T>(code: string) => contents.mainFrame.executeJavaScript(code) as Promise<T>;
    const loaded = async () => {
      if (contents.isLoading() && !(tab!.up && tab!.waited)) {
        await Promise.race([new Promise<void>((resolve) => contents.once("did-stop-loading", () => resolve())), settle(tab!.up ? UP_WAIT_MS : 8000)]);
        tab!.waited = tab!.up;
      }
      await js(TRY_RUNTIME).catch(() => {}); await js(BROWSER_RUNTIME).catch(() => {});
    };
    const page = async (withOutline: boolean, more: Record<string, unknown> = {}) => {
      await loaded();
      const dialogs = await js<string[]>("window.__demesneBrowser ? window.__demesneBrowser.dialogs() : []").catch(() => [] as string[]);
      return {
        url: contents.getURL(), title: contents.getTitle(), ...(tab!.local ? {} : { public: true }), ...more,
        ...(chat.tabs.size > 1 ? { tab: tab!.n, tabs: tabList(chat) } : {}),
        ...(withOutline ? { outline: await js<string[]>(`window.__demesneBrowser.outline(${OUTLINE_MAX_LINES})`).catch(() => [] as string[]) } : {}),
        ...(dialogs.length ? { dialogs } : {}),
        ...(tab!.errors.length ? { errors: tab!.errors.splice(0) } : {}), ...(tab!.failed.length ? { failed: tab!.failed.splice(0) } : {}), ...(tab!.blocked.length ? { blocked: tab!.blocked.splice(0) } : {}),
        ...(tab!.downloaded.length ? { downloaded: tab!.downloaded.splice(0) } : {}),
      };
    };
    if (action === "open" || (action === "go" && typeof command.url === "string")) {
      if (action === "go" && !chat.held) return { error: "The page is not yours right now." };
      const url = String(command.url ?? "");
      // The daemon names a site only after the person approved it, or the person typed it.
      const site = siteOf(url);
      if (site !== null && command.site !== site) return { error: "That site was not approved for the browser." };
      if (outsideSignin(url)) { tab.outside?.(url); tab.blocked.length = 0; return { error: "Google doesn't allow signing in inside this browser, so its sign-in opened in the person's own browser instead." }; }
      if (site !== null) tab.sites.add(site);
      tab.local = site === null;
      watchNetwork(tab);
      tab.errors.length = tab.failed.length = tab.blocked.length = 0;
      try { await navigate(tab, url, action === "go"); } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        tab.local = localAddress(contents.getURL() || "about:blank");
        // A redirect that left the approved sites: say where it wanted to go.
        if (tab.blocked.length) return { error: `${url} sends you on elsewhere. ${tab.blocked.splice(0).join("; ")}` };
        // Your own address that can't be opened: the split says why, in place of the page.
        if (action === "go" && !/ERR_ABORTED/.test(message)) { frameSoon(tab); return { ok: true, url, failed: message.replace(/^.*?(ERR_[A-Z_]+).*$/s, "$1") }; }
        if (!/ERR_ABORTED/.test(message)) return { error: `Could not open ${url}: ${message.replace(/^.*?(ERR_[A-Z_]+).*$/s, "$1")}` };
      }
      // Your own address: the bar follows the page as it loads, so there is nothing to wait for here.
      if (action === "go") { frameSoon(tab); return { ok: true, url: tab.pending ?? contents.getURL(), title: contents.getTitle() }; }
      await Promise.race([js("document.fonts.ready.then(() => true)").catch(() => true), settle(contents.isLoading() ? 500 : 3000)]);
      await settle(250);
      return page(action === "open");
    }
    // Trying again a page that could not be opened goes to its address, even when nothing opened here before it.
    if (action === "go" && command.to === "reload" && chat.held && tab.failure) { await navigate(tab, tab.failure.url, true).catch(() => {}); frameSoon(tab); return { ok: true }; }
    if (contents.getURL() === "" || contents.getURL() === "about:blank") return { error: "No page is open yet: start with action open." };
    // You changed tabs: nothing to read, so nothing to wait for while the one you came to loads.
    if ((action === "switch" || action === "close_tab") && chat.held) { frameSoon(tab); return { ok: true, url: contents.getURL(), title: contents.getTitle() }; }
    if (action === "switch" || action === "close_tab") return page(true);
    // The person's own back, forward and reload, while the page is theirs.
    if (action === "go") {
      if (!chat.held) return { error: "The page is not yours right now." };
      if (command.to === "back" && contents.navigationHistory.canGoBack()) contents.navigationHistory.goBack();
      else if (command.to === "forward" && contents.navigationHistory.canGoForward()) contents.navigationHistory.goForward();
      else if (command.to === "reload") contents.reload();
      frameSoon(tab);
      return { url: contents.getURL(), title: contents.getTitle() };
    }
    // The bar's shield (pass 289, 7): blocking off, or on again, for the site on show, for every chat; the page loads again.
    if (action === "shield") {
      const site = siteOf(contents.getURL());
      if (!site) return { error: "This computer's own pages are never filtered." };
      shields.set(site, command.on === true);
      for (const one of chat.tabs.values()) if (!one.win.isDestroyed() && siteOf(one.win.webContents.getURL()) === site) one.win.webContents.reload();
      return { site, on: shields.on(site) };
    }
    // Handed to the person (a sign-in, or they took it) and back. Back, the model reads the page again: it saw nothing in between.
    if (action === "handover") {
      chat.held = command.on === true;
      frameSoon(tab);
      if (chat.held) { contents.focus(); return { url: contents.getURL(), title: contents.getTitle(), handover: true }; }
      // Your typing goes back to the chat.
      if (inApp && contents.isFocused() && !inApp.window.isDestroyed()) inApp.window.webContents.focus();
      for (const one of chat.tabs.values()) { if (!one.win.isDestroyed()) one.local = localAddress(one.win.webContents.getURL()); one.errors.length = one.failed.length = 0; }
      return page(true);
    }
    await loaded();
    if (action === "read") return page(true);
    if (action === "text") {
      const from = Math.max(0, Math.round(Number(command.from) || 0));
      return page(false, await js<Record<string, unknown>>(`window.__demesneBrowser.text(${from}, ${PAGE_TEXT_CHARS})`));
    }
    if (action === "picture") {
      const view = TRY_WIDTHS[tab.width];
      hideMark(tab);
      // A page in a window that is hidden or minimised may not give a picture: say so, not wait.
      const taken = await Promise.race([contents.capturePage(), settle(5000).then(() => null)]);
      if (!taken || taken.isEmpty()) return { error: "A picture could not be taken just now (the Demesne window may be hidden). Read the outline or the text instead." };
      let image = taken;
      if (image.getSize().width > view.scaleTo) image = image.resize({ width: view.scaleTo, quality: "good" });
      return page(false, { png: image.toPNG().toString("base64") });
    }
    // What this computer's page asked its server, and what came back.
    if (action === "requests") {
      if (!tab.local) return { error: "Requests are read only on this computer's own pages." };
      return page(false, { requests: tab.requests.slice(-20).map((one) => `[${one.n}] ${one.method} ${shortUrl(one.url)} → ${one.status}${one.mime ? ` ${one.mime}` : ""}`) });
    }
    if (action === "response") {
      if (!tab.local) return { error: "Answers are read only on this computer's own pages." };
      const n = Math.round(Number(command.request)), seen = tab.requests.find((one) => one.n === n);
      if (!seen) return { error: `There is no request ${command.request}; read the list with action requests.` };
      try {
        const got = await contents.debugger.sendCommand("Network.getResponseBody", { requestId: seen.id }) as { body: string; base64Encoded: boolean };
        const body = got.base64Encoded ? (/^(text\/|application\/(json|xml|javascript))/.test(seen.mime) ? Buffer.from(got.body, "base64").toString("utf8") : `(${Math.ceil(got.body.length * 0.75 / 1024)} KB of ${seen.mime || "binary data"})`) : got.body;
        return page(false, { request: `${seen.method} ${shortUrl(seen.url)} → ${seen.status}`, body: body.slice(0, BODY_CHARS), ...(body.length > BODY_CHARS ? { body_more: `${body.length - BODY_CHARS} more characters not shown` } : {}) });
      } catch { return { error: "That answer is no longer kept; make the request again." }; }
    }
    // save: the page kept as a PDF or one full-length picture in the project's downloads, as a download would be (pass 289, 4).
    if (action === "save") {
      const folder = chat.downloads;
      if (!folder) return page(false, { ok: false, did: "this chat is not in a project, so there is nowhere to save the page" });
      const pdf = command.as !== "picture", ext = pdf ? "pdf" : "png";
      const base = safeFileName(String(command.name || contents.getTitle() || "page")).replace(/\.(pdf|png)$/i, "").slice(0, 80) || "page";
      let path = join(folder, `${base}.${ext}`);
      for (let i = 2; existsSync(path) && i < 100; i++) path = join(folder, `${base} (${i}).${ext}`);
      let data: Buffer, pages = 0;
      try {
        if (pdf) {
          data = await contents.printToPDF({ printBackground: true, preferCSSPageSize: true });
          pages = (data.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
        } else {
          // The whole length, not just what shows: laid out at full height for the picture, capped so a page that never ends still saves.
          const metrics = await contents.debugger.sendCommand("Page.getLayoutMetrics") as { cssContentSize: { width: number; height: number } };
          const width = Math.ceil(metrics.cssContentSize.width), height = Math.min(Math.ceil(metrics.cssContentSize.height), SAVE_PICTURE_MAX);
          // An offscreen page draws only its window, so it is made as tall as its content for the picture, then put back.
          await contents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: tab.width === "phone" });
          try {
            await settle(300);
            const shot = await contents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, fromSurface: true, clip: { x: 0, y: 0, width, height, scale: 1 } }) as { data: string };
            data = Buffer.from(shot.data, "base64");
          } finally {
            if (tab.sized) { const [w, h] = tab.win.getContentSize(); await contents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: chat.sharp, mobile: tab.width === "phone" }).catch(() => {}); }
            else await contents.debugger.sendCommand("Emulation.clearDeviceMetricsOverride").catch(() => {});
          }
        }
      } catch (error) { return page(false, { ok: false, did: `the page could not be saved: ${error instanceof Error ? error.message : String(error)}` }); }
      if (data.length > MAX_DOWNLOAD) return page(false, { ok: false, did: "the saved page would be over 50 MB" });
      mkdirSync(folder, { recursive: true });
      writeFileSync(path, data);
      inApp?.tell?.({ action: "browser-download", chat: chat.id, name: basename(path), path, bytes: data.length });
      const size = `${Math.ceil(data.length / 1024)} KB`;
      return page(false, { ok: true, did: `as ${basename(path)} · ${pdf ? `${pages} ${pages === 1 ? "page" : "pages"}` : size}`, saved: `${path} (${size}${pdf ? `, ${pages} ${pages === 1 ? "page" : "pages"}` : ""})` });
    }
    if (action === "extract") {
      type Got = { ok: boolean; said?: string; kind?: string; name?: string; columns?: string[]; rows?: string[][]; total?: number; others?: string[] };
      const got = await js<Got>(`window.__demesneBrowser.extract(${command.ref === undefined ? "null" : JSON.stringify(command.ref)}, 2000)`).catch((): Got => ({ ok: false, said: "the page could not be read" }));
      if (!got.ok) return page(false, { ok: false, did: got.said });
      return page(false, { extracted: { kind: got.kind, name: got.name, columns: got.columns, rows: got.rows, total: got.total, others: got.others } });
    }
    if (action === "inspect") {
      const seen = await js<Record<string, unknown>>(`window.__demesneBrowser.inspect(${Number(command.ref)})`).catch(() => ({ found: false }));
      if (!seen.found) return page(false, { ok: false, did: `${command.ref} is no longer on the page; read it again` });
      const { found: _found, ...rest } = seen;
      return page(false, { inspected: rest });
    }
    // Live app state: the components behind the page, their props, state and stores (app-state.ts).
    if (action === "state") {
      if (!tab.local) return { error: "App state is read only on this computer's own pages." };
      await loaded();
      await js(APP_STATE_RUNTIME).catch(() => {});
      const options = JSON.stringify({ component: typeof command.component === "string" ? command.component : undefined, depth: command.depth, max: command.max });
      const ref = command.ref === undefined ? "null" : String(Number(command.ref));
      type Read = { found: boolean; said?: string } & Record<string, unknown>;
      const read = await js<Read>(`(() => { const o = ${options}; if (${ref} !== null) { o.el = window.__demesneBrowser.element(${ref}); if (!o.el) return { found: false, said: "${Number(command.ref) || 0} is no longer on the page; read it again" }; } return window.__demesneState.read(o); })()`)
        .catch((error: unknown): Read => ({ found: false, said: `the page could not be read: ${error instanceof Error ? error.message : String(error)}` }));
      if (!read.found) return page(false, { ok: false, did: read.said });
      const { found: _found, ...rest } = read;
      return page(false, { app_state: rest });
    }
    // A project file into the page's file field: set on the field, as a person choosing it would.
    if (action === "upload") {
      type Marked = { ok: boolean; said?: string; what?: string; multiple?: boolean };
      const marked = await js<Marked>(`window.__demesneBrowser.markFile(${command.ref === undefined ? "null" : JSON.stringify(command.ref)})`).catch((): Marked => ({ ok: false, said: "the page could not be read" }));
      if (!marked.ok) return page(false, { ok: false, did: marked.said });
      const files = (Array.isArray(command.files) ? command.files : [command.files]).filter((one): one is string => typeof one === "string").slice(0, marked.multiple ? 10 : 1);
      const before = await js<Fingerprint>("window.__demesneTry.fingerprint()").catch(() => null);
      try {
        const root = await contents.debugger.sendCommand("DOM.getDocument", { depth: 0 }) as { root: { nodeId: number } };
        const field = await contents.debugger.sendCommand("DOM.querySelector", { nodeId: root.root.nodeId, selector: "[data-demesne-upload]" }) as { nodeId: number };
        await contents.debugger.sendCommand("DOM.setFileInputFiles", { files, nodeId: field.nodeId });
      } catch (error) { return page(false, { ok: false, did: `the file could not be given to the page: ${error instanceof Error ? error.message : String(error)}` }); }
      await settle(300);
      const after = before ? await js<Fingerprint>("window.__demesneTry.fingerprint()").catch(() => before) : null;
      const what = before && after ? changed(before, after, false, false) : null;
      return page(false, { ok: true, did: `${marked.what} ← ${files.map((one) => basename(one)).join(", ")}`, ...(what ? { changed: what } : {}) });
    }
    // The rest act on the page, then say what a person would have seen happen.
    const print = () => js<Fingerprint>("window.__demesneTry.fingerprint()");
    const find = (ref: unknown) => typeof ref === "number" || /^\d+$/.test(String(ref))
      ? js<Found>(`window.__demesneBrowser.locate(${Number(ref)})`) : js<Found>(`window.__demesneTry.find(${JSON.stringify(String(ref))})`);
    // Where the model last pointed shows as a soft ring on the picture.
    const point = (x: number, y: number) => { tab!.pointer = { x: Math.round(x), y: Math.round(y), at: Date.now() }; mark(tab!, x, y); };
    const click = async (x: number, y: number) => {
      point(x, y);
      send(contents, { type: "mouseMove", x, y });
      send(contents, { type: "mouseDown", x, y, button: "left", clickCount: 1 });
      send(contents, { type: "mouseUp", x, y, button: "left", clickCount: 1 });
    };
    const reach = async (ref: unknown, then: (x: number, y: number) => Promise<void>): Promise<{ ok: boolean; said: string }> => {
      const found = await find(ref);
      if (found.gone) return { ok: false, said: `${ref} is no longer on the page; read it again` };
      if (found.hidden) return { ok: false, said: `${found.what} is hidden now` };
      if (!found.found) return { ok: false, said: `nothing matches${found.names?.length ? `; the controls are ${found.names.map((n) => `“${n}”`).join(", ")}` : ""}` };
      if (found.covered) return { ok: false, said: `${found.what} is covered by ${found.covered}, so a person can't reach it` };
      if (found.disabled) return { ok: false, said: `${found.what} is disabled` };
      await then(found.x, found.y);
      return { ok: true, said: found.what };
    };
    const key = (keyCode: string) => {
      send(contents, { type: "keyDown", keyCode });
      if (keyCode === "Enter" || keyCode === "Space") send(contents, { type: "char", keyCode: keyCode === "Enter" ? "\r" : " " });
      send(contents, { type: "keyUp", keyCode });
    };
    // In the app the chat keeps the keyboard: the page is told it is in front (listen), and let take the model's input.
    if (!inApp) contents.focus();
    // On a site on the internet, a press that sends, buys, posts or signs in waits for the person's yes (pass 289).
    if (!tab.local && (action === "click" || (action === "type" && command.enter === true) || (action === "key" && command.key === "Enter"))) {
      const field = action === "click" ? command.ref : action === "type" && command.ref !== undefined && command.ref !== "" ? command.ref : null;
      // Enter after typing: the field it lands in decides, so look at the form the field is in.
      const words = await js<string>(`window.__demesneBrowser.risky(${field === null ? "null" : JSON.stringify(field)}, ${action !== "click"})`).catch(() => "");
      const said = typeof command.confirmed === "string" ? command.confirmed.toLowerCase() : "";
      if (words && !said) return page(false, { ok: false, did: `“${words}” sends, buys, posts or signs in on ${siteOf(contents.getURL()) ?? "this site"}: call ${action} again with confirm: "${words}" so the person is asked first` });
      if (words && !words.toLowerCase().includes(said) && !said.includes(words.toLowerCase())) return page(false, { ok: false, did: `the person was asked about “${command.confirmed}”, but this control says “${words}”: ask again with confirm: "${words}"` });
    }
    const before = await print(), at = contents.getURL(), y0 = await js<number>("scrollY"), tabsBefore = chat.tabs.size;
    let result: { ok: boolean; said: string } = { ok: true, said: "" };
    if (action === "click") result = await reach(command.ref, click);
    else if (action === "hover") result = await reach(command.ref, async (x, y) => { point(x, y); send(contents, { type: "mouseMove", x, y }); });
    else if (action === "type") {
      if (command.ref !== undefined && command.ref !== "") result = await reach(command.ref, click);
      if (result.ok) {
        await settle(80);
        if (command.clear === true) { await js("document.activeElement && 'value' in document.activeElement && document.activeElement.select && document.activeElement.select()").catch(() => {}); key("Backspace"); }
        await contents.insertText(String(command.text ?? ""));
        if (command.enter === true) { await settle(60); key("Enter"); }
      }
    } else if (action === "choose") {
      type Chose = { ok: boolean; said: string; done?: boolean; click?: boolean; open?: boolean; typing?: boolean; pick?: number };
      const ask = (code: string) => js<Chose>(code).catch((): Chose => ({ ok: false, said: "the page could not be read" }));
      const value = command.value, ref = command.ref;
      // Brought into view and pointed at first, so the picture shows where the pick was made.
      const seen = await find(ref).catch(() => null);
      if (seen?.found) point(seen.x, seen.y);
      const chose = await ask(`window.__demesneBrowser.choose(${JSON.stringify(ref)}, ${JSON.stringify(String(value))})`);
      result = { ok: chose.ok, said: chose.said };
      // A checkbox or switch is clicked for real, so the page's own handler runs.
      if (chose.ok && chose.click) { const clicked = await reach(ref, click); if (!clicked.ok) result = clicked; }
      // A custom dropdown: open it (typing to narrow a search box), then click the option it shows.
      else if (chose.ok && (chose.open || chose.pick)) {
        let n = chose.pick;
        if (!n) {
          const opened = await reach(ref, click);
          if (!opened.ok) result = opened;
          else {
            await settle(250);
            if (chose.typing) { await js("document.activeElement && document.activeElement.select && document.activeElement.select()").catch(() => {}); await contents.insertText(String(value)); await settle(400); }
            const found = await ask(`window.__demesneBrowser.option(${JSON.stringify(String(value))})`) as Chose & { n?: number; text?: string };
            if (!found.ok) { key("Escape"); result = { ok: false, said: `${chose.said}: ${found.said}` }; }
            else { n = found.n; result = { ok: true, said: `${chose.said} → “${found.text}”` }; }
          }
        }
        if (n && result.ok) { await settle(60); const picked = await reach(n, click); if (!picked.ok) result = picked; }
      }
    } else if (action === "key") key(String(command.key));
    else if (action === "scroll") await js(`scrollBy(0, ${Math.round(Number(command.px) || 600)})`);
    else if (action === "back") { if (contents.navigationHistory.canGoBack()) contents.navigationHistory.goBack(); else result = { ok: false, said: "there is no page to go back to" }; }
    else if (action === "forward") { if (contents.navigationHistory.canGoForward()) contents.navigationHistory.goForward(); else result = { ok: false, said: "there is no page to go forward to" }; }
    else if (action === "reload") contents.reload();
    else if (action === "wait") {
      const want = typeof command.for === "string" ? command.for : "", until = Date.now() + Math.min(Math.max(Number(command.ms) || (want ? 10_000 : 1000), 0), 15_000);
      if (!want) await settle(until - Date.now());
      else {
        let seen = false;
        while (!seen && Date.now() < until) { seen = await js<boolean>(`document.body.innerText.includes(${JSON.stringify(want)})`).catch(() => false); if (!seen) await settle(200); }
        result = seen ? { ok: true, said: `“${want}” is on the page` } : { ok: false, said: `“${want}” did not appear` };
      }
    } else return { error: `Unknown action ${action}` };
    if (!result.ok) return page(false, { ok: false, did: result.said });
    await settle(350);
    // A tab that closed itself (a sign-in popup, done): the chat is back on the tab before it.
    if (win.isDestroyed()) {
      if (!activeTab(chat)) return { ok: true, did: result.said, changed: "the tab closed itself; no page is open now", tabs: [] };
      return { ...(await run(chat, { action: "read" })), ok: true, did: result.said, changed: `the tab closed itself; now on tab ${chat.active}` };
    }
    // A click that opened a new tab: the model is now on it.
    if (chat.tabs.size > tabsBefore && chat.active !== tab.n) {
      const opened = activeTab(chat)!;
      await settle(400);
      const view = opened.win.webContents;
      if (view.isLoading()) await Promise.race([new Promise<void>((resolve) => view.once("did-stop-loading", () => resolve())), settle(8000)]);
      return { ...(await run(chat, { action: "read" })), ok: true, did: result.said, changed: `opened a new tab (${opened.n}) at ${view.getURL().slice(0, 200)}` };
    }
    await loaded();
    const moved = contents.getURL() !== at;
    const after = await print().catch(() => before), scrolled = (await js<number>("scrollY").catch(() => y0)) !== y0;
    const what = moved ? wentTo(at, contents.getURL()) : changed(before, after, scrolled, action === "key");
    // A new address is a new page: its outline comes with it. Otherwise the numbers still hold.
    return page(moved || action === "reload", { ok: true, ...(result.said ? { did: result.said } : {}), changed: what ?? (action === "wait" || action === "hover" ? "" : "nothing visible changed") });
  }

  const line = (text: string) => {
      let command: Command;
      try { command = JSON.parse(text) as Command; } catch { return; }
      // Sign-ins brought in from your other browsers (pass 261 A): into a project's kept profile, or taken out of it.
      if (command.action === "cookies_set" || command.action === "cookies_remove") { void signins(command).then((result) => answer(command.id, result), (error) => answer(command.id, { error: error instanceof Error ? error.message : String(error) })); return; }
      const id = String(command.chat ?? "");
      if (!id) { answer(command.id, { error: "chat is required" }); return; }
      let chat = chats.get(id);
      // Someone is showing this chat's browser: send pictures for a few seconds more, starting now.
      if (command.action === "watch") {
        watched.set(id, Date.now() + WATCH_MS);
        // Pages follow the app's own light or dark (prefers-color-scheme), not the computer's.
        if (!inApp && typeof command.dark === "boolean") { const want = command.dark ? "dark" : "light"; if (nativeTheme.themeSource !== want) nativeTheme.themeSource = want; }
        const aspect = Number(command.aspect);
        if (Number.isFinite(aspect) && aspect > 0) aspects.set(id, aspect);
        const wide = Number(command.width), dpr = Number(command.dpr);
        if (Number.isFinite(wide) && wide > 0) boxes.set(id, { width: wide, dpr: Number.isFinite(dpr) && dpr > 0 ? dpr : 1 });
        const tab = activeTab(chat);
        if (tab && !tab.win.isDestroyed()) { fit(tab); tab.framed = 0; frameSoon(tab); }
        answer(command.id, { watching: Boolean(tab && !tab.win.isDestroyed()) });
        return;
      }
      // Your clicks and keys, only while the page is yours. Not queued: a hand-over waits in the queue.
      if (command.action === "input") {
        const tab = activeTab(chat);
        if (!chat || !tab || tab.win.isDestroyed() || !chat.held) { answer(command.id, { error: "The page is not yours right now." }); return; }
        const contents = tab.win.webContents, events = Array.isArray(command.events) ? command.events.slice(0, 40) : [];
        contents.focus();
        for (const raw of events) {
          const event = handInput(raw);
          if (!event) continue;
          if (event.type === "text") void contents.insertText(event.text);
          else send(contents, event as Parameters<typeof contents.sendInputEvent>[0]);
        }
        chat.used = Date.now();
        frameSoon(tab);
        answer(command.id, { ok: true });
        return;
      }
      // Stop the page loading. Not queued: what it stops may be what the queue waits for.
      if (command.action === "go" && command.to === "stop") {
        const tab = activeTab(chat);
        if (tab && !tab.win.isDestroyed()) { tab.win.webContents.stop(); tab.pending = undefined; frameSoon(tab); }
        answer(command.id, { ok: true });
        return;
      }
      if (command.action === "close") { for (const tab of [...chat?.tabs.values() ?? []]) tab.win.destroy(); chats.delete(id); answer(command.id, { closed: true }); return; }
      if (!chat) {
        // The model opens a chat's browser, or the person does (⌘T: handed to them before any page, pass 289).
        if (command.action !== "open" && !(command.action === "handover" && command.on === true && command.fresh === true)) { answer(command.id, { error: "No page is open yet: start with action open." }); return; }
        chat = { sharp: sharpness(command.dpr), id, tabs: new Map(), active: 0, next: 1, held: false, queue: Promise.resolve(), used: Date.now(), profile: command.profile, downloads: typeof command.downloads === "string" && command.downloads ? command.downloads : null };
        chats.set(id, chat);
      }
      if ((command.action === "open" || command.fresh === true) && typeof command.downloads === "string" && command.downloads) chat.downloads = command.downloads;
      // The screen it is shown on, once known, decides how sharp its next tabs draw.
      if (command.action === "open" && command.dpr !== undefined) chat.sharp = sharpness(command.dpr);
      const mine = chat;
      mine.used = Date.now();
      // One command at a time in a chat's browser, in the order they came.
      mine.queue = mine.queue.then(async () => { const started = Date.now(), result = await run(mine, command); return command.shot === true && !result.error ? withShot(mine, result, started) : result; }).then((result) => answer(command.id, result), (error) => answer(command.id, { error: error instanceof Error ? error.message : String(error) }));
  };
  // A chat's browser left alone for 20 minutes closes, unless the person has it.
  { const timer = setInterval(() => { for (const [id, chat] of chats) if (!chat.held && Date.now() - chat.used > IDLE_MS) { for (const tab of [...chat.tabs.values()]) tab.win.destroy(); chats.delete(id); write({ event: "gone", chat: id }); } }, 60_000); timer.unref?.(); timers.push(timer); }
  /// How the page looks just after a step, small, with where the model pointed (pass 289, 8): for the replay, never for the model.
  async function withShot(chat: Chat, result: Record<string, unknown>, since: number): Promise<Record<string, unknown>> {
    const tab = activeTab(chat);
    if (!tab || tab.win.isDestroyed()) return result;
    const contents = tab.win.webContents;
    try {
      const image = await contents.capturePage();
      if (image.isEmpty()) return result;
      const size = image.getSize(), small = image.resize({ width: Math.min(800, size.width), quality: "good" }), out = small.getSize();
      const wide = await contents.mainFrame.executeJavaScript("innerWidth").catch(() => 0) as number, k = out.width / (wide || out.width);
      const pointer = tab.pointer && tab.pointer.at >= since ? { x: Math.round(tab.pointer.x * k), y: Math.round(tab.pointer.y * k) } : undefined;
      return { ...result, shot: { jpeg: small.toJPEG(72).toString("base64"), width: out.width, height: out.height, ...(pointer ? { pointer } : {}) } };
    } catch { return result; }
  }
  /// Looking at the page, not using it (the app's own window only): find on it, zoom it. Neither takes it from the model.
  async function view(id: string, command: { find?: unknown; back?: unknown; again?: unknown; stop?: unknown; zoom?: unknown; picture?: unknown }): Promise<Record<string, unknown>> {
    const tab = activeTab(chats.get(id));
    if (!tab || tab.win.isDestroyed()) return { error: "No page is open" };
    const contents = tab.win.webContents;
    // A small picture of what shows, for the page that goes with your next message (pass 289).
    if (command.picture === true) {
      const image = await contents.capturePage().catch(() => null);
      const small = image && !image.isEmpty() ? image.resize({ width: Math.min(640, image.getSize().width) }) : null;
      return { url: contents.getURL(), title: contents.getTitle(), ...(small ? { picture: small.toPNG().toString("base64") } : {}) };
    }
    if (command.zoom === "in" || command.zoom === "out" || command.zoom === "reset") {
      const zoom = nextZoom(contents.getZoomFactor(), command.zoom === "in" ? 1 : command.zoom === "out" ? -1 : 0);
      contents.setZoomFactor(zoom);
      tab.framed = 0; frameSoon(tab);
      return { zoom };
    }
    const text = typeof command.find === "string" ? command.find.slice(0, 200) : "";
    if (command.stop === true || !text) { contents.stopFindInPage("clearSelection"); return { matches: 0, at: 0 }; }
    return await new Promise((resolve) => {
      let asked = -1;
      const done = (result: { matches: number; at: number }) => { clearTimeout(timer); contents.off("found-in-page", found); resolve(result); };
      const found = (_event: unknown, result: Electron.Result) => { if (result.requestId === asked && result.finalUpdate) done({ matches: result.matches, at: result.activeMatchOrdinal }); };
      const timer = setTimeout(() => done({ matches: 0, at: 0 }), 2000);
      contents.on("found-in-page", found);
      asked = contents.findInPage(text, { forward: command.back !== true, findNext: command.again !== true });
    });
  }
  /// Point at it, on the page: the next click picks what is under it (Esc stops), and it goes in your next message.
  /// A public page is read from a world of its own, so its scripts can't see the picker or change what it reads.
  async function point(id: string, cancel: boolean): Promise<Record<string, unknown> | null> {
    const tab = activeTab(chats.get(id));
    if (!tab || tab.win.isDestroyed()) { if (cancel) return null; throw new Error("No page is open"); }
    const contents = tab.win.webContents;
    const runs = (code: string) => tab.local ? contents.mainFrame.executeJavaScript(code, true) : contents.executeJavaScriptInIsolatedWorld(POINT_WORLD, [{ code }], true);
    if (cancel) { await runs(POINT_CANCEL).catch(() => {}); return null; }
    tab.pointing = true;
    contents.focus();
    try {
      // Going to another page, or the tab closing, ends it with nothing picked.
      const away = new Promise<null>((resolve) => { contents.once("did-start-navigation", () => resolve(null)); contents.once("destroyed", () => resolve(null)); });
      const pick = await Promise.race([runs(POINT_SCRIPT) as Promise<Record<string, unknown> | null>, away]);
      if (!pick || typeof pick !== "object") return null;
      return { ...pick, page: contents.getURL().slice(0, 300), where: "browser", ...await pictureOf(contents, pick.rect) };
    } finally { tab.pointing = false; }
  }
  return { line, place, shutdown, view, point, has: (id: string) => chats.has(id) };
}

/// A picture of what was pointed at, with a little of the page around it so it reads in context: a PNG, never more
/// than 900 px on a side. The picker's outline is gone by the time it is taken. Nothing when it can't be taken.
async function pictureOf(contents: Electron.WebContents, rect: unknown): Promise<{ picture?: string }> {
  const r = rect as Record<string, number> | null;
  if (!r || ![r.x, r.y, r.width, r.height, r.wide, r.high].every((n) => typeof n === "number" && Number.isFinite(n)) || r.width! < 1 || r.height! < 1) return {};
  try {
    await new Promise((done) => setTimeout(done, 120));
    const k = contents.getZoomFactor(), pad = 24;
    const left = Math.max(0, r.x! - pad), top = Math.max(0, r.y! - pad), right = Math.min(r.wide!, r.x! + r.width! + pad), bottom = Math.min(r.high!, r.y! + r.height! + pad);
    if (right - left < 2 || bottom - top < 2) return {};
    let shot = await contents.capturePage({ x: Math.round(left * k), y: Math.round(top * k), width: Math.round((right - left) * k), height: Math.round((bottom - top) * k) });
    if (shot.isEmpty()) return {};
    const size = shot.getSize(), most = Math.max(size.width, size.height);
    if (most > 900) shot = shot.resize({ width: Math.round(size.width * 900 / most), height: Math.round(size.height * 900 / most), quality: "good" });
    return { picture: shot.toPNG().toString("base64") };
  } catch { return {}; }
}

/// The world the picker runs in on a public page: apart from the page's own scripts.
const POINT_WORLD = 1999;
function shortUrl(url: string): string {
  try { const parsed = new URL(url); return `${parsed.host === "" ? "" : parsed.pathname}${parsed.search}`.slice(0, 120) || url.slice(0, 120); } catch { return url.slice(0, 120); }
}
