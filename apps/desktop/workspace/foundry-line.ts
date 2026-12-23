/// The line at an opened mockup's foot (pass 298 A): where you ask for a
/// change without leaving the design. It knows the mockup and the variant
/// on screen, so "make it warmer" is enough. Type in it, or just start
/// typing anywhere on the page; the notes you pinned and the sliders you
/// moved gather in it, and one send carries all of it to the chat that made
/// the mockup. While the next version is drawn it says so, and says what
/// changed when it lands; when the chat has a question or wants a yes
/// first, that is asked here, and answered here.
///
/// It is one element beside the page, never part of it, so the page can be
/// drawn again under it without losing a word you typed.
///
/// Read more: https://www.nngroup.com/articles/direct-manipulation/ (why
/// acting on the thing itself beats describing it from somewhere else) and
/// https://www.nngroup.com/articles/two-ux-gulfs-evaluation-execution/ (the
/// distance between wanting something, doing it and seeing that it worked).
import { knobValue } from "@demesne/protocol";
import { knobAt, knobsHTML, knobsToSend, type KnobState } from "./foundry-knobs.ts";

const h = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
const cut = (text: string, most: number) => { const clean = text.replace(/\s+/g, " ").trim(); return clean.length > most ? `${clean.slice(0, most - 1).trimEnd()}…` : clean; };
const word = (label: string, action: string, args?: Record<string, unknown>, tip = "", look = "") =>
  `<button type="button" class="fl-do${look ? ` ${look}` : ""}" data-action="${action}"${args ? ` data-args="${h(JSON.stringify(args))}"` : ""}${tip ? ` title="${h(tip)}"` : ""}>${h(label)}</button>`;

/// What the chat waits on you for before it goes on.
export type LineAsk =
  /// `open`: the chat goes on without the answer meanwhile, so you may also leave it at that.
  | { kind: "question"; text: string; suggestions: readonly string[]; open?: boolean }
  /// `what` is the command or the file; `whole` is false when only part of it is known here: then you read it in the chat.
  | { kind: "yes"; wants: string; what: string; whole: boolean };

/// What there is to say at a mockup's foot, before what matters most is picked.
export interface LineNews {
  chat?: { id: string; title: string } | null;
  /// You are editing its text: what that does, and nothing to type here.
  editing?: string;
  ask?: LineAsk | null;
  /// A word after a save or while sharing, with its buttons (foundry-page.ts, savedLine).
  saved?: string;
  /// Something wasn't sent, or a dropped file couldn't be used, and why.
  failed?: string;
  drawing?: { version: number; says: string; queued: boolean; behind: number } | null;
  landed?: { version: number; note: string; before?: number } | null;
  /// The chat answered without making a new version.
  answer?: string;
}
/// The one thing the line says. `holds`: it stays over your words while you type; `question`: those words answer it;
/// `lit`: something is being drawn.
export interface LineSays { html: string; lit?: boolean; holds?: boolean; question?: boolean; kind: "editing" | "ask" | "saved" | "failed" | "drawing" | "landed" | "answer" }

/// An answer in plain words, short enough for a line: its first lines, without Markdown's marks.
export function plainAnswer(text: string, most = 260): string {
  return cut(text.replace(/```[\s\S]*?(```|$)/g, " ").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^\s*(?:#{1,6}|>|[-*+]|\d+\.)\s+/gm, "").replace(/(\*\*|__|`)/g, "").replace(/(^|\s)[*_](\S[^*_\n]*\S|\S)[*_](?=[\s.,;:!?)]|$)/g, "$1$2"), most);
}

const DOT = '<i class="fl-dot" aria-hidden="true"></i>', NEED = '<i class="fl-dot need" aria-hidden="true"></i>';
export function lineSays(news: LineNews): LineSays | null {
  const chat = (label = "Open chat ↗") => news.chat ? word(label, "select-session", { id: news.chat.id }, `Open “${news.chat.title}”`) : "";
  if (news.editing) return { kind: "editing", html: `<span class="fl-w told">${h(news.editing)}</span>` };
  if (news.ask?.kind === "question") return { kind: "ask", holds: true, question: true, html: `${NEED}<span class="fl-w"><b>${h(news.ask.text)}</b></span>${news.ask.suggestions.map((one, index) => word(cut(one, 44), "foundry-line-answer", { index }, one)).join("")}${news.ask.open ? word("Dismiss", "foundry-line-dismiss", undefined, "Leave it unanswered", "quiet") : ""}` };
  if (news.ask) return { kind: "ask", holds: true, html: `${NEED}<span class="fl-w"><b>${h(news.ask.wants)}</b>${news.ask.what ? ` <code>${h(news.ask.what)}</code>` : ""}</span>`
    + (news.ask.whole ? word("Deny", "foundry-line-yes", { allow: false }) + word("Allow once", "foundry-line-yes", { allow: true }) : chat("See it in the chat ↗")) };
  if (news.saved) return { kind: "saved", html: `<span class="fl-w told">${news.saved}</span>` };
  if (news.failed) return { kind: "failed", holds: true, html: `<span class="fl-w">${h(news.failed)}</span>${chat()}` };
  if (news.drawing) {
    const { version, says, queued, behind } = news.drawing;
    const waits = queued ? `Waiting for “${h(cut(news.chat?.title ?? "the chat", 40))}” to be free` : `Drawing v${version}`;
    return { kind: "drawing", lit: !queued, html: `${DOT}<span class="fl-w one"><b>${waits}</b>${says ? ` ${h(cut(says, 200))}` : ""}</span>${behind ? `<span class="fl-more">${behind} more after it</span>` : ""}` };
  }
  if (news.landed) return { kind: "landed", html: `<span class="fl-w one"><b>v${news.landed.version} is here.</b>${news.landed.note ? ` ${h(news.landed.note)}` : ""}</span>${news.landed.before !== undefined ? word(`Compare with v${news.landed.before}`, "foundry-compare") : ""}` };
  if (news.answer) return { kind: "answer", html: `<span class="fl-w told">${h(news.answer)}</span>${chat()}` };
  return null;
}

/// What the line shows now.
export interface LineView {
  /// The mockup: each keeps the words you had not sent.
  id: string;
  /// What an empty line offers: "Change Week grid…".
  offer: string;
  chat: string;
  notes: readonly string[];
  knobs?: KnobState;
  says: LineSays | null;
  /// Nothing to ask for here (a build's record, a text being edited): the line only speaks.
  still?: boolean;
}
export interface LineHost {
  /// Enter, or the round button: everything in the line goes (`words` may be empty when notes or sliders are there).
  send(words: string): void;
  /// A question waits: what you wrote answers it.
  answer(words: string): void;
  turn(knob: string, value: number): void;
  /// The first letter of something new: what the line last said is over.
  typed(): void;
}

const UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
const PIN = '<i class="fl-pin" aria-hidden="true"></i>';
/// What you wrote for a mockup and didn't send is kept through a restart, as the chat's own drafts are.
const DRAFTS = "demesne-foundry-words";
function readDrafts(): Map<string, string> {
  try {
    const kept = JSON.parse(localStorage.getItem(DRAFTS) ?? "[]") as unknown;
    return new Map(Array.isArray(kept) ? kept.filter((one): one is [string, string] => Array.isArray(one) && typeof one[0] === "string" && typeof one[1] === "string") : []);
  } catch { return new Map(); }
}
/// More sliders than this don't fit beside the words: they get a row of their own.
const BESIDE = 2;

export class FoundryLine {
  readonly form: HTMLFormElement;
  readonly area: HTMLTextAreaElement;
  private view: LineView | null = null;
  private readonly drafts = readDrafts();
  private readonly part: Record<"say" | "notes" | "knobs" | "set", HTMLElement>;
  private readonly go: HTMLButtonElement;
  private drawnKnobs = "";

  constructor(private readonly host: LineHost, parent: HTMLElement) {
    const form = document.createElement("form");
    form.id = "foundry-line";
    form.className = "fl";
    form.hidden = true;
    form.setAttribute("aria-label", "Ask for a change to this mockup");
    form.innerHTML = `<div class="fl-in"><span class="fl-notes" hidden></span><div class="fl-say" role="status"></div><textarea rows="1" spellcheck="true" maxlength="8000"></textarea>`
      + `<div class="fl-knobs" role="group" aria-label="Sliders for this page" hidden></div><span class="fl-set"></span><button type="submit" class="fl-go" aria-label="Send">${UP}</button></div>`;
    this.form = form;
    this.area = form.querySelector("textarea")!;
    this.go = form.querySelector<HTMLButtonElement>(".fl-go")!;
    const part = (name: string) => form.querySelector<HTMLElement>(`.fl-${name}`)!;
    this.part = { say: part("say"), notes: part("notes"), knobs: part("knobs"), set: part("set") };
    form.addEventListener("submit", (event) => { event.preventDefault(); this.submit(); });
    this.area.addEventListener("keydown", (event) => {
      if (event.isComposing) return;
      if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.stopPropagation(); this.submit(); }
      // One step at a time: out of the line first, with your words kept in it; the next Esc is the page's.
      else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); this.area.blur(); }
    });
    this.area.addEventListener("input", () => { if (this.words()) this.host.typed(); this.keep(); this.paint(); });
    this.area.addEventListener("focus", () => this.paint());
    this.area.addEventListener("blur", () => this.paint());
    // A press anywhere on the line that isn't on something in it is a press on its words; one on a button leaves the keyboard where it was.
    form.addEventListener("mousedown", (event) => {
      const on = event.target as Element;
      if (event.button !== 0 || on.closest("input, label, textarea, .fl-w")) return;
      event.preventDefault();
      if (!on.closest("button") && !this.view?.still) this.area.focus({ preventScroll: true });
    });
    // What it says can be selected, and a plain press on it starts your own words.
    this.part.say.addEventListener("click", (event) => { if (!(event.target as Element).closest("button") && !this.view?.still && !getSelection()?.toString()) this.area.focus({ preventScroll: true }); });
    // The sliders you moved, while you type: pressed, they are sliders again.
    this.part.set.addEventListener("click", (event) => { event.preventDefault(); this.area.blur(); });
    this.part.knobs.addEventListener("input", (event) => {
      const input = event.target as HTMLInputElement, knob = this.view?.knobs?.knobs.find((one) => one.name === input.dataset.knob);
      if (!knob) return;
      this.host.turn(knob.name, Number(input.value));
      input.nextElementSibling!.textContent = knobValue(knob, knobAt(this.view!.knobs!, knob));
      this.paint();
    });
    parent.append(form);
  }

  words() { return this.area.value.trim(); }
  get shown() { return !this.form.hidden; }
  /// There is something here to send.
  get ready() { return Boolean(this.words() || this.view?.notes.length || knobsToSend(this.view?.knobs).length); }

  /// Shows the line for a mockup, or puts it away. What you wrote for one mockup waits there while you look at another.
  show(view: LineView | null) {
    if (view?.id !== this.view?.id) {
      this.keep();
      if (!view && this.form.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
      if (view) this.area.value = this.drafts.get(view.id) ?? "";
    }
    this.view = view;
    this.form.hidden = !view || (!!view.still && !view.says);
    this.paint();
  }
  /// A key pressed on the page: the line takes the keyboard. A key the page handed on (pressed inside the mockup) is typed here.
  type(letter = "") {
    if (!this.view || this.view.still) return;
    this.area.focus({ preventScroll: true });
    if (!letter) return;
    this.area.setRangeText(letter, this.area.selectionStart, this.area.selectionEnd, "end");
    this.area.dispatchEvent(new Event("input", { bubbles: true }));
  }
  /// The words went: the line is empty again, and says how far they are.
  sent() { this.area.value = ""; this.keep(); this.area.blur(); this.paint(); }
  /// Not sent: they come back, before anything you wrote meanwhile.
  back(id: string, words: string) {
    if (this.view?.id === id) this.keep();
    const joined = [words, this.drafts.get(id)].filter(Boolean).join("\n");
    this.wrote(id, joined);
    if (this.view?.id === id) { this.area.value = joined; this.paint(); }
  }
  submit() {
    if (!this.view || this.view.still) return;
    if (this.view.says?.question && this.words()) return this.host.answer(this.words());
    if (this.ready) this.host.send(this.words()); else this.area.focus({ preventScroll: true });
  }

  private keep() {
    if (!this.view) return;
    this.wrote(this.view.id, this.area.value.trim() ? this.area.value : "");
  }
  private wrote(id: string, words: string) {
    if ((this.drafts.get(id) ?? "") === words) return;
    this.drafts.delete(id);
    if (words) this.drafts.set(id, words);
    try { localStorage.setItem(DRAFTS, JSON.stringify([...this.drafts].slice(-20))); } catch { /* storage may be off */ }
  }
  /// Draws what is there now; only what changed is touched, so a slider under your finger and a word being read stay put.
  paint() {
    const { view, form, part, area } = this;
    if (!view) return;
    const typing = document.activeElement === area, written = this.words() !== "", says = view.says;
    const moved = knobsToSend(view.knobs), many = (view.knobs?.knobs.length ?? 0) > BESIDE;
    // Alone, it has the line to itself. With words of yours there, what matters goes over them; being drawn is only the light.
    const over = !!says && !view.still && (says.question || (typing ? !!says.holds : written && says.kind !== "drawing"));
    const alone = !!says && !over && !typing && !written || !!view.still;
    const sliders = !view.still && !!view.knobs?.knobs.length && !typing && !alone && !over;
    form.classList.toggle("lit", !!says?.lit);
    form.classList.toggle("typing", typing);
    form.classList.toggle("over", over);
    form.classList.toggle("alone", alone);
    form.classList.toggle("still", !!view.still);
    form.classList.toggle("many", many && sliders);
    form.classList.toggle("ready", this.ready);
    html(part.say, says && (over || alone) ? says.html : "");
    part.notes.hidden = !view.notes.length || !!view.still;
    html(part.notes, `${PIN}${view.notes.length} note${view.notes.length === 1 ? "" : "s"}`);
    part.notes.title = view.notes.join("\n");
    part.knobs.hidden = !sliders;
    // The row is only made again when the page has other sliders: one being dragged is never replaced.
    const knobs = view.knobs && sliders ? `${view.id}|${JSON.stringify(view.knobs.knobs)}` : "";
    if (knobs !== this.drawnKnobs) { this.drawnKnobs = knobs; part.knobs.innerHTML = knobs ? knobsHTML(view.knobs!) : ""; }
    html(part.set, sliders || !moved.length || view.still ? "" : `<button type="button" class="fl-chip" title="Moved, and sent with your words. Press to move them again.">${moved.map((knob) => `${h(knob.label)} ${h(knobValue(knob, knobAt(view.knobs!, knob)))}`).join(", ")}</button>`);
    const offer = says?.question ? "Your answer" : view.offer;
    if (area.placeholder !== offer) { area.placeholder = offer; area.setAttribute("aria-label", offer.replace(/…$/, "")); }
    // Put by, long words show how they begin.
    if (!typing) area.scrollTop = 0;
    this.go.title = `Send to “${view.chat}” (Enter)`;
  }
}
function html(element: HTMLElement, inner: string) { if (element.dataset.html !== inner) { element.dataset.html = inner; element.innerHTML = inner; } }
