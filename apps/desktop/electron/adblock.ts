/// Ads, trackers and cookie banners kept off the chats' pages (pass 289, 7). The lists are the ones uBlock
/// Origin and Ghostery use (EasyList, EasyPrivacy, uBlock's own, the cookie-notice lists), built by Ghostery
/// into one engine that is fetched once a week and kept on disk. Only sites on the internet are filtered:
/// this computer's own pages (a dev server) are shown exactly as they are. A site you turn it off for stays off.
/// Kept free of Electron so a test can run it.
import { FiltersEngine, Request } from "@ghostery/adblocker";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const WEEK_MS = 7 * 24 * 60 * 60_000;
/// Electron's resource types, as the engine names them.
const TYPES: Record<string, string> = { mainFrame: "main_frame", subFrame: "sub_frame", stylesheet: "stylesheet", script: "script", image: "image", font: "font", object: "object", xhr: "xhr", ping: "ping", cspReport: "csp_report", media: "media", webSocket: "websocket" };

export class Shields {
  private engine: FiltersEngine | null = null;
  private off: Set<string>;
  private readonly offFile: string | null;

  /// folder: where the engine and the sites you turned it off for are kept (null: in memory only).
  /// lists: filter lists as text, instead of the prebuilt engine (a check uses its own small list).
  constructor(private readonly folder: string | null, lists?: string, private readonly fetcher: typeof fetch = fetch) {
    this.offFile = folder ? join(folder, "shields-off.json") : null;
    let off: string[] = [];
    try { if (this.offFile && existsSync(this.offFile)) off = JSON.parse(readFileSync(this.offFile, "utf8")) as string[]; } catch {}
    this.off = new Set(Array.isArray(off) ? off.filter((one) => typeof one === "string") : []);
    if (lists !== undefined) this.engine = FiltersEngine.parse(lists, { loadCosmeticFilters: true, loadNetworkFilters: true });
  }

  /// The prebuilt lists: from disk while under a week old, else fetched again (the old copy serves if that fails).
  async load(): Promise<boolean> {
    if (this.engine) return true;
    const file = this.folder ? join(this.folder, "shields-engine.bin") : null;
    const kept = () => { try { return file && existsSync(file) ? FiltersEngine.deserialize(readFileSync(file)) : null; } catch { return null; } };
    if (file && existsSync(file) && Date.now() - statSync(file).mtimeMs < WEEK_MS) this.engine = kept();
    if (!this.engine) {
      try {
        this.engine = await FiltersEngine.fromPrebuiltFull(this.fetcher);
        if (file) { mkdirSync(this.folder!, { recursive: true }); writeFileSync(`${file}.tmp`, this.engine.serialize()); renameSync(`${file}.tmp`, file); }
      } catch { this.engine = kept(); }
    }
    return this.engine !== null;
  }

  get ready(): boolean { return this.engine !== null; }

  /// Whether blocking is on for a site ("slowpour.co"); null for a page of this computer.
  on(site: string | null): boolean { return site !== null && !this.off.has(site); }

  /// You turned it off (or on again) for a site: kept for every chat, and after a restart.
  set(site: string, on: boolean): void {
    if (on) this.off.delete(site); else this.off.add(site);
    if (!this.offFile || !this.folder) return;
    try { mkdirSync(this.folder, { recursive: true }); writeFileSync(this.offFile, JSON.stringify([...this.off])); } catch {}
  }

  /// A request a page on `site` makes, blocked when a list says it is an ad or a tracker. The page itself never is.
  blocks(site: string | null, url: string, pageUrl: string, type: string): boolean {
    if (!this.engine || !this.on(site) || type === "mainFrame" || !/^(https?|wss?):/.test(url)) return false;
    try { return this.engine.match(Request.fromRawDetails({ url, sourceUrl: pageUrl, type: (TYPES[type] ?? "other") as never })).match; } catch { return false; }
  }

  /// The styles that hide a page's ad slots and cookie banners: the site's own rules, and the generic ones its classes and ids call for.
  styles(site: string | null, pageUrl: string, seen: { classes: string[]; ids: string[]; hrefs: string[] } = { classes: [], ids: [], hrefs: [] }): string {
    if (!this.engine || !this.on(site) || site === null) return "";
    let hostname = site; try { hostname = new URL(pageUrl).hostname; } catch {}
    try {
      return this.engine.getCosmeticsFilters({ url: pageUrl, hostname, domain: site, classes: seen.classes.slice(0, 2000), ids: seen.ids.slice(0, 2000), hrefs: seen.hrefs.slice(0, 500),
        getBaseRules: true, getInjectionRules: false, getExtendedRules: false, getRulesFromHostname: true, getRulesFromDOM: true }).styles;
    } catch { return ""; }
  }
}

/// What a page shows that the generic hiding rules look for: its class names, ids and link targets (run in the page).
export const PAGE_MARKS = `(() => {
  const classes = new Set(), ids = new Set(), hrefs = new Set();
  for (const el of document.querySelectorAll("[class],[id],a[href]")) {
    if (el.classList) for (const one of el.classList) if (classes.size < 2000) classes.add(one);
    if (el.id && ids.size < 2000) ids.add(el.id);
    if (el.tagName === "A" && hrefs.size < 500) hrefs.add(el.href);
  }
  return { classes: [...classes], ids: [...ids], hrefs: [...hrefs] };
})()`;
