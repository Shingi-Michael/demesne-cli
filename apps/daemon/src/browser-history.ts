/// Where the chat's browsers have been (pass 289, 6): every page a chat's browser went to, by you or by the
/// model, kept beside the database so the address bar can complete what you type. Pages the model opened in
/// other chats are offered apart, named by their chat, since you never saw them.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export interface Visit { url: string; title: string; at: number; chat: string; by: "you" | "model" }
export interface Suggestion { url: string; title: string; at: number; chat?: string }
export interface Suggestions { yours: Suggestion[]; others: Suggestion[] }

const MAX_VISITS = 2000;
/// An address as a person reads and types it: no scheme, no www., no trailing slash.
export const bareAddress = (url: string) => url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");

export class BrowserHistory {
  private visits: Visit[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly file: string | null) {
    if (!file || !existsSync(file)) return;
    try {
      const kept = JSON.parse(readFileSync(file, "utf8")) as unknown;
      if (Array.isArray(kept)) this.visits = kept.filter((one): one is Visit => !!one && typeof one === "object" && typeof (one as Visit).url === "string" && typeof (one as Visit).chat === "string").slice(0, MAX_VISITS);
    } catch { /* a broken file starts the history again */ }
  }

  /// A page a chat's browser went to, or its title arriving: the newest visit of that page in that chat is updated.
  add(chat: string, url: string, title: string, by: "you" | "model", at = Date.now()): void {
    if (!chat || !/^(https?|file):/i.test(url) || url.length > 2000) return;
    const clean = title.replace(/\s+/g, " ").trim().slice(0, 200);
    const at0 = this.visits.findIndex((one) => one.chat === chat && one.url === url);
    const was = at0 >= 0 ? this.visits.splice(at0, 1)[0]! : null;
    // The person going to a page makes it theirs, even if the model had been there first.
    this.visits.unshift({ url, title: clean || was?.title || "", at, chat, by: was?.by === "you" ? "you" : by });
    if (this.visits.length > MAX_VISITS) this.visits.length = MAX_VISITS;
    this.save();
  }

  /// What the address bar offers for what you typed: pages of this chat and pages you went to anywhere, then
  /// pages the model opened in other chats. Matches the start of the address first, then anywhere in it or its title.
  suggest(chat: string, typed: string, chatTitle: (chat: string) => string | undefined = () => undefined, max = 6): Suggestions {
    const want = bareAddress(typed.trim().toLowerCase());
    const rank = (one: Visit) => {
      const bare = bareAddress(one.url).toLowerCase(), title = one.title.toLowerCase();
      if (!want) return 1;
      if (bare.startsWith(want)) return 3;
      if (bare.split(/[./]/).some((part) => part.startsWith(want))) return 2;
      return bare.includes(want) || title.includes(want) ? 1 : 0;
    };
    const seen = new Set<string>(), mine: [Visit, number][] = [], theirs: [Visit, number][] = [];
    for (const one of this.visits) {
      const score = rank(one), key = bareAddress(one.url);
      if (!score || seen.has(key)) continue;
      if (one.chat === chat || one.by === "you") { seen.add(key); mine.push([one, score]); }
    }
    for (const one of this.visits) {
      const score = rank(one), key = bareAddress(one.url);
      if (!score || seen.has(key) || one.chat === chat || one.by === "you") continue;
      seen.add(key); theirs.push([one, score]);
    }
    const order = (list: [Visit, number][]) => list.sort((a, b) => b[1] - a[1] || b[0].at - a[0].at);
    return {
      yours: order(mine).slice(0, max).map(([one]) => ({ url: one.url, title: one.title, at: one.at })),
      others: order(theirs).slice(0, 3).map(([one]) => ({ url: one.url, title: one.title, at: one.at, chat: chatTitle(one.chat) ?? "another chat" })),
    };
  }

  /// A chat deleted: its pages go from the history too.
  forgetChat(chat: string): void {
    const before = this.visits.length;
    this.visits = this.visits.filter((one) => one.chat !== chat);
    if (this.visits.length !== before) this.save();
  }

  private save(): void {
    if (!this.file || this.timer) return;
    this.timer = setTimeout(() => this.flush(), 800);
    this.timer.unref?.();
  }

  flush(): void {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (!this.file) return;
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(`${this.file}.tmp`, JSON.stringify(this.visits), { mode: 0o600 });
      renameSync(`${this.file}.tmp`, this.file);
    } catch { /* kept in memory until the next visit */ }
  }
}
