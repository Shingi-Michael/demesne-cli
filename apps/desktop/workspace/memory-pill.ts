/// The memory pill (passes 249 A, 254 1, 255): when a turn ends having kept
/// something in Demesne's memory, a small silver pill centred above the composer says
/// "Demesne will remember 3 things". A silver light runs around its edge for
/// as long as it is up; it leaves by itself after six seconds, and resting on
/// it (or opening its list) keeps it there. Clicking it lists what was kept,
/// with × to drop one line and Undo all. The chat already shows each kept line
/// as a "Remembered" step, so nothing else is left behind.
///
/// Read more: https://www.nngroup.com/articles/progressive-disclosure/ (say
/// that it remembered, show what only when asked) and
/// https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable.html (why
/// a pop-up that leaves by itself stops while you rest on it).
import type { ToolEntry } from "@demesne/workbench/entries.ts";

export type MemoryScope = "you" | "project" | "lesson";
/// `back`: for a lesson, what brings it back ("src/brew.ts and bun test").
export interface KeptLine { scope: MemoryScope; text: string; back?: string }
/// The few facts about a turn the pill needs.
export interface PillRun { id: string; status: string; completedAt: string | null; entries: readonly { type: string }[] }

export const PILL_SECONDS = 6;
/// A turn that ended longer ago than this (an old chat opened again) gets no pill.
const FRESH_MS = 90_000;

/// What a finished turn kept in Demesne's memory, in the order it kept them.
export function keptLines(run: PillRun): KeptLine[] {
  const out: KeptLine[] = [];
  for (const entry of run.entries) {
    if (entry.type !== "tool") continue;
    const tool = entry as ToolEntry;
    if (tool.name !== "remember" || tool.state !== "done") continue;
    const scope = tool.input.learned;
    if ((scope !== "you" && scope !== "project" && scope !== "lesson") || tool.input.forget === true || tool.input.design === true) continue;
    const text = typeof tool.input.rule === "string" ? tool.input.rule.replace(/\s+/g, " ").trim() : "";
    if (!text || out.some((line) => line.text.toLowerCase() === text.toLowerCase())) continue;
    // A lesson says what brings it back: its files and the check that caught it (pass 293 A).
    const ties = scope === "lesson" ? [...(Array.isArray(tool.input.files) ? tool.input.files.filter((file): file is string => typeof file === "string") : []),
      ...(typeof tool.input.check === "string" && tool.input.check ? [tool.input.check] : [])] : [];
    out.push(ties.length ? { scope, text, back: ties.length > 2 ? `${ties.slice(0, -1).join(", ")} and ${ties.at(-1)}` : ties.join(" and ") } : { scope, text });
  }
  return out;
}

export const pillWords = (count: number) => count === 1 ? "Demesne will remember this" : `Demesne will remember ${count} things`;

/// Which turn's pill to show now, if any: the chat's newest turn, when it
/// finished just now, kept something, and hasn't had its pill yet. A chat seen
/// for the first time marks its finished turns as shown, so opening an old
/// chat never brings one up.
export function pillTurn(sessionId: string, runs: readonly PillRun[], seen: Map<string, Set<string>>, now: number): { run: PillRun; lines: KeptLine[] } | null {
  let shown = seen.get(sessionId);
  if (!shown) {
    shown = new Set(runs.filter((run) => run.status !== "running" && run.status !== "queued").map((run) => run.id));
    seen.set(sessionId, shown);
    return null;
  }
  const run = runs.at(-1);
  if (!run || shown.has(run.id) || run.status !== "completed") return null;
  shown.add(run.id);
  if (run.completedAt && now - Date.parse(run.completedAt) > FRESH_MS) return null;
  const lines = keptLines(run);
  return lines.length ? { run, lines } : null;
}

const esc = (text: string) => text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const KNOT = '<span class="mp-knot" aria-hidden="true"><svg viewBox="0 0 18 18"><path d="M4 12.5c0-4 2.4-7.5 5-7.5s5 3.5 5 7.5"/><path d="M6.5 13c.6-2.6 1.4-4.5 2.5-4.5s1.9 1.9 2.5 4.5"/><circle cx="9" cy="14.2" r="1.2"/></svg></span>';
const LAMP = '<svg class="mp-lamp" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.6 10.4C4.4 9.6 3.75 8.3 3.75 6.9a4.25 4.25 0 0 1 8.5 0c0 1.4-.65 2.7-1.85 3.5v1.35H5.6z"/><path d="M6.2 13.75h3.6"/></svg>';
const FOLDER = '<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M1.5 3.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/></svg>';

export function pillHTML(lines: readonly KeptLine[], words = pillWords(lines.length)): string {
  return `<button type="button" class="mp-pill" aria-expanded="false" aria-label="${esc(words)}. Show what">${KNOT}<span class="mp-words">${esc(words)}</span>`
    + `<span class="mp-ring" aria-hidden="true"><svg viewBox="0 0 16 16"><circle class="mp-ring-bg" cx="8" cy="8" r="7"/><circle class="mp-ring-fg" cx="8" cy="8" r="7"/></svg></span></button>`;
}

const WHO: Record<MemoryScope, { title: string; mark: string }> = {
  you: { title: "About you, every project", mark: "You" },
  project: { title: "This project", mark: FOLDER },
  lesson: { title: "A lesson from what went wrong", mark: LAMP },
};

export function listHTML(lines: readonly KeptLine[]): string {
  const lesson = lines.some((line) => line.scope === "lesson");
  // Lessons come first: they are what this turn learned the hard way.
  const order = lines.map((line, index) => ({ line, index })).sort((a, b) => Number(b.line.scope === "lesson") - Number(a.line.scope === "lesson"));
  return `<div class="mp-list${lesson ? " has-lesson" : ""}" role="group" aria-label="What Demesne will remember">${order.map(({ line, index }) => `<div class="mp-line${line.scope === "lesson" ? " lesson" : ""}" data-index="${index}">`
    + `<span class="mp-who${line.scope === "you" ? "" : ` ${line.scope}`}" title="${WHO[line.scope].title}">${WHO[line.scope].mark}</span>`
    + `<span class="mp-text">${esc(line.text)}${line.back ? `<span class="mp-back">Comes back with ${esc(line.back)}</span>` : ""}</span><button type="button" class="mp-drop" data-drop="${index}" aria-label="Don't keep this">×</button></div>`).join("")}`
    + `<div class="mp-foot"><button type="button" class="mp-undo" data-undo>${lines.length > 1 ? "Undo all" : "Undo"}</button><span>${lesson ? "A lesson comes back with similar work" : "About you goes to every project"}</span></div></div>`;
}

/// The night's tidy of memory (pass 291), as the morning pill shows it.
export interface TidyChange { kind: "merged" | "dated" | "dropped"; before: string[]; after?: string; why?: string }
export interface TidyShown { scope: MemoryScope; at: string; changes: TidyChange[] }
export const TIDY_WORDS = "Demesne tidied its memory overnight";
const KIND_WORDS: Record<TidyChange["kind"], string> = { merged: "Merged", dated: "Dated", dropped: "Dropped" };

export function tidyListHTML(tidies: readonly TidyShown[]): string {
  const rows = tidies.flatMap((tidy) => tidy.changes).map((change) => `<div class="mp-change"><em>${KIND_WORDS[change.kind]}</em><div>${change.before.map((text) => `<s>${esc(text)}</s>`).join("")}${change.after ? `<b>${esc(change.after)}</b>` : ""}${change.why ? `<small>${esc(change.why)}</small>` : ""}</div></div>`).join("");
  return `<div class="mp-list mp-tidy" role="group" aria-label="What the tidy changed">${rows}<div class="mp-foot"><button type="button" class="mp-undo" data-undo>Put back</button><span>Settings › Memory has the rest</span></div></div>`;
}

/// Which tidies the morning pill should show: newer than any it showed,
/// not put back, and with something changed. `seen` holds the times shown.
export function tidiesToShow(tidies: readonly (TidyShown & { putBack?: string })[], seen: readonly string[]): TidyShown[] {
  return tidies.filter((tidy) => tidy.changes.length && !tidy.putBack && !seen.includes(tidy.at));
}

/// The one pill on screen. `forget` drops a line from the memory (the daemon's Undo).
export class MemoryPill {
  private host: HTMLElement | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private left = 0;
  private held = false;
  private lines: KeptLine[] = [];
  private readonly dropped = new Set<number>();
  private sessionId = "";
  private readonly seen = new Map<string, Set<string>>();

  /// The tidies the pill shows when it's the morning one (pass 291), else null.
  private tidies: TidyShown[] | null = null;

  constructor(private readonly slot: () => HTMLElement | null, private readonly forget: (session: string, line: KeptLine) => Promise<unknown>, private readonly putBack?: (session: string, scope: MemoryScope) => Promise<unknown>) {}

  /// The morning pill: what last night's tidy changed. A pill already up stays.
  showTidy(sessionId: string, tidies: TidyShown[]): void {
    if (this.host || !tidies.length) return;
    this.show(sessionId, [], TIDY_WORDS);
    this.tidies = tidies;
  }

  /// Called on every redraw with the chat on screen (null: no chat, or a page is open).
  sync(sessionId: string | null, runs: readonly PillRun[], now = Date.now()): void {
    if (this.host && sessionId !== this.sessionId) this.close();
    if (!sessionId) return;
    const next = pillTurn(sessionId, runs, this.seen, now);
    if (next) this.show(sessionId, next.lines);
  }

  private show(sessionId: string, lines: KeptLine[], words?: string): void {
    const slot = this.slot();
    if (!slot) return;
    this.close();
    this.sessionId = sessionId;
    this.lines = lines;
    this.tidies = null;
    this.dropped.clear();
    const host = document.createElement("div");
    host.className = "memory-pill";
    host.setAttribute("role", "status");
    host.innerHTML = pillHTML(lines, words);
    host.style.setProperty("--mp-seconds", `${PILL_SECONDS}s`);
    host.addEventListener("pointerenter", () => this.hold(true));
    host.addEventListener("pointerleave", () => { if (!host.querySelector(".mp-list")) this.hold(false); });
    host.addEventListener("focusin", () => this.hold(true));
    host.addEventListener("click", (event) => this.click(event));
    host.addEventListener("keydown", (event) => { if (event.key === "Escape") this.close(); });
    slot.append(host);
    this.host = host;
    this.left = PILL_SECONDS * 1000;
    this.held = false;
    this.timer = setInterval(() => {
      if (this.held) return;
      this.left -= 100;
      if (this.left <= 0) this.leave();
    }, 100);
  }

  private hold(on: boolean): void {
    this.held = on;
    this.host?.classList.toggle("held", on);
  }

  private click(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    const host = this.host;
    if (!host) return;
    if (target.closest(".mp-pill")) {
      const open = host.querySelector(".mp-list");
      if (open) { open.remove(); host.querySelector(".mp-pill")?.setAttribute("aria-expanded", "false"); return; }
      host.insertAdjacentHTML("afterbegin", this.tidies ? tidyListHTML(this.tidies) : listHTML(this.lines));
      host.querySelector(".mp-pill")?.setAttribute("aria-expanded", "true");
      this.hold(true);
      return;
    }
    const drop = target.closest<HTMLElement>("[data-drop]");
    if (drop) {
      const line = this.lines[Number(drop.dataset.drop)];
      if (!line || this.dropped.has(Number(drop.dataset.drop))) return;
      this.dropped.add(Number(drop.dataset.drop));
      void this.forget(this.sessionId, line).catch(() => {});
      drop.closest(".mp-line")?.classList.add("gone");
      drop.remove();
      return;
    }
    if (target.closest("[data-undo]") && this.tidies) {
      for (const tidy of this.tidies) void this.putBack?.(this.sessionId, tidy.scope).catch(() => {});
      const words = host.querySelector(".mp-words");
      if (words) words.textContent = "Put back as it was";
      host.querySelector(".mp-list")?.remove();
      this.held = false;
      this.left = 1200;
      return;
    }
    if (target.closest("[data-undo]")) {
      this.lines.forEach((line, index) => { if (!this.dropped.has(index)) void this.forget(this.sessionId, line).catch(() => {}); });
      const words = host.querySelector(".mp-words");
      if (words) words.textContent = "Forgotten";
      host.querySelector(".mp-list")?.remove();
      this.held = false;
      this.left = 900;
    }
  }

  private leave(): void {
    const host = this.host;
    this.stop();
    if (!host) return;
    host.classList.add("leaving");
    setTimeout(() => host.remove(), 450);
    this.host = null;
  }

  private stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  close(): void {
    this.stop();
    this.host?.remove();
    this.host = null;
  }
}
