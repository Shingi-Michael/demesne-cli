/// The stages on Foundry's long page come alive (pass 221 A): each surface
/// is fitted to the page, a page that grows with its content gets the height
/// it says, a mockup with options gets one stage per option (named on the
/// line above it), and a demo plays while its stage is on screen. Moving
/// into a stage stops its demo and hands the page to you; a moment after you
/// leave, it starts again from a fresh page. Nothing here adds a control:
/// the demo's words go on the quiet line under the stage.

import { FOUNDRY_MAX_VARIANTS, isStyleColour } from "@demesne/protocol";
import { cleanKnobs, toldKnobs, type KnobStore } from "./foundry-knobs.ts";

const STEADY = 1800, AGAIN = 1400, SETTLED = 350;
const h = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

interface Live { ready: boolean; dirty: boolean; used?: boolean; visible: boolean; inside: boolean; lost: boolean; want: boolean; timer: number }

/// The words under a stage while its demo plays: a tick per beat and what it says.
export function demoLine(step: number, of: number, say: string) {
  const ticks = `<span class="fd-ticks" aria-hidden="true">${Array.from({ length: Math.min(of, 12) }, (_, k) => `<i${k <= step ? ' class="on"' : ""}></i>`).join("")}</span>`;
  return `${ticks}<span>${say ? h(say) : `Step ${step + 1} of ${of}`}</span>`;
}
export const YOURS = "Yours now. It plays again a moment after you leave.";
/// Once you pressed something in it, or typed: what you did stays.
export const USED = "Yours now. It stays as you left it.";

/// How much a surface shrinks to fit the width it has: never larger than real size.
export function fitScale(available: number, width: number) {
  return width > 0 && available > 0 ? Math.min(1, available / width) : 1;
}

/// One option of a mockup, as its page reports it. A style (pass 246 A) also has its colours.
export interface StageOption { name: string; note: string; colors?: string[] }

/// The line above an option's stage: its name, the pick in words, and what it
/// says about itself. A style shows its colours as small dots before that.
export function optionHead(option: StageOption, pick: boolean) {
  const dots = option.colors?.length ? `<span class="fd-sw" aria-hidden="true">${option.colors.map((colour) => `<i style="background:${h(colour)}"></i>`).join("")}</span>` : "";
  return `<div class="fd-opt"><b>${h(option.name)}</b>${pick ? '<span class="fd-rec-pill">recommended</span>' : ""}${dots}${option.note ? `<span>${h(option.note)}</span>` : ""}</div>`;
}

/// Pass 263 A, variants as tabs: the names over one stage, the pick first
/// with a small dot. Choosing one shows that variant in the stage and its
/// walkthrough under it; it only changes what you look at.
export function variantTabs(options: readonly StageOption[], shown: number, rec: number) {
  return `<div class="fd-tabs" role="tablist" aria-label="Variants">${options.map((option, index) =>
    `<button type="button" role="tab" class="fd-tab${index === shown ? " on" : ""}" data-variant="${index}" aria-selected="${index === shown}"${option.note ? ` title="${h(option.note)}"` : ""}>${h(option.name)}${index === rec ? '<i class="fd-tab-pick" aria-label="recommended" title="Recommended"></i>' : ""}</button>`).join("")}</div>`;
}

/// The walkthrough section for a variant: the one naming it (or the start of its name), else the only one.
export function walkSection(walk: Element | null | undefined, name: string | undefined): HTMLElement | null {
  if (!walk) return null;
  const all = [...walk.querySelectorAll<HTMLElement>(".fd-walk-v")];
  if (!name) return all[0] ?? null;
  const said = name.trim().toLowerCase();
  return all.find((item) => item.dataset.option?.toLowerCase() === said)
    ?? all.find((item) => { const option = item.dataset.option?.toLowerCase(); return !!option && (said.startsWith(option) || option.startsWith(said)); })
    ?? (all.length === 1 ? all[0]! : null);
}

/// A whole flow's screens, as the page tells them (parts.js, d-flow): their names in order, the one showing, and where its own controls lead.
export interface StageFlow { screens: string[]; now: number; exits: { says: string; to: string }[] }
/// A flow told by a page, made safe; null when it is not one.
export function readFlow(data: Record<string, unknown>): StageFlow | null {
  const screens = Array.isArray(data.screens) ? data.screens.filter((one): one is string => typeof one === "string" && !!one.trim()).slice(0, 24).map((one) => one.slice(0, 60)) : [];
  if (screens.length < 2) return null;
  const now = typeof data.now === "number" && Number.isSafeInteger(data.now) && data.now >= 0 && data.now < screens.length ? data.now : 0;
  const exits = Array.isArray(data.exits) ? (data.exits as unknown[]).filter((one): one is { says?: unknown; to: string } => !!one && typeof (one as { to?: unknown }).to === "string").slice(0, 4).map((one) => ({ says: typeof one.says === "string" ? one.says.slice(0, 40) : "", to: one.to.slice(0, 60) })) : [];
  return { screens, now, exits };
}
/// The map of a flow, over its stage and never on the mockup (inside a phone it was cut by the phone's corners):
/// every screen by name, the one showing marked, and where that screen leads. A name goes there.
export function flowMap(flow: StageFlow) {
  const leads = flow.exits.length ? `from here: ${flow.exits.map((one) => `${one.says ? `<b>${h(one.says)}</b> ` : ""}→ ${h(one.to)}`).join(" · ")}` : "the end of this flow";
  return `<nav class="fd-flow" aria-label="Screens of this flow">${flow.screens.map((name, at) =>
    `${at ? '<span class="fd-flow-to" aria-hidden="true">→</span>' : ""}<button type="button" class="fd-tab${at === flow.now ? " on" : ""}" data-flow="${at}"${at === flow.now ? ' aria-current="step"' : ""}>${h(name)}</button>`).join("")}`
    + `<span class="fd-flow-says">Screen ${flow.now + 1} of ${flow.screens.length} · ${leads}</span></nav>`;
}

/// At most this much of a tall page shows in the row of small ones: three quarters of its width.
const GLANCE_TALL = 0.75;
/// Pass 246 A, styles at a glance: one row of the same page in each style,
/// small, so they can be compared without scrolling between three full
/// screens. Only to look at: nothing in it takes the pointer.
export function glanceRow(src: string, title: string, options: readonly StageOption[], rec: number, width: number, height: number) {
  const shown = Math.min(height, Math.round(width * GLANCE_TALL));
  return `<div class="fd-glance" data-ow="${width}" data-oh="${shown}" role="group" aria-label="The styles side by side">${options.map((option, index) =>
    `<figure><div class="fd-mini" style="--ow:${width}px;--oh:${shown}px"><iframe class="fd-mini-frame" src="${h(`${src}&option=${index}`)}" loading="lazy" tabindex="-1" aria-hidden="true" sandbox="allow-scripts" referrerpolicy="no-referrer" title="${h(`${title}, ${option.name}, small`)}"></iframe></div>`
    + `<figcaption><b>${h(option.name)}</b>${index === rec ? '<span class="fd-rec-pill">recommended</span>' : ""}</figcaption></figure>`).join("")}</div>`;
}

/// `turned` keeps where each version's sliders stand; `changed` hears when an opened mockup said which sliders it has,
/// or shows another variant (the line at its foot, foundry-line.ts, draws both).
export function watchFoundryStages(root: HTMLElement, turned: KnobStore = new Map(), changed?: () => void): { redrawn(): void; showing(key: string): string; turn(key: string, name: string, value: number): void; stop(): void } {
  const lives = new WeakMap<HTMLElement, Live>();
  const stages = () => [...root.querySelectorAll<HTMLElement>(".fd-stage")];
  const frameOf = (stage: HTMLElement) => stage.querySelector<HTMLIFrameElement>("iframe.fd-frame");
  const lineOf = (stage: HTMLElement) => stage.nextElementSibling instanceof HTMLElement && stage.nextElementSibling.classList.contains("fd-demo") ? stage.nextElementSibling : null;
  const plays = (stage: HTMLElement) => stage.dataset.demo !== undefined || stage.dataset.deck !== undefined;
  const live = (stage: HTMLElement) => {
    let known = lives.get(stage);
    if (!known) { known = { ready: false, dirty: false, visible: false, inside: false, lost: false, want: false, timer: 0 }; lives.set(stage, known); }
    return known;
  };
  const steps = (stage: HTMLElement) => { try { return stage.dataset.demo ? JSON.parse(stage.dataset.demo) as unknown[] : []; } catch { return []; } };
  const post = (stage: HTMLElement, message: Record<string, unknown>) => { try { frameOf(stage)?.contentWindow?.postMessage({ demesne: "demo", ...message }, "*"); } catch {} };

  /// How far each surface is drawn down to fit. All are measured before any is set: a long page has hundreds.
  function fit(some: HTMLElement[]) {
    const sizes = some.filter((stage) => stage.classList.contains("fd-s") && !stage.classList.contains("fd-fluid")).map((stage) => {
      const style = getComputedStyle(stage), pad = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const bezel = stage.classList.contains("s-phone") ? 24 : 0;
      return [stage, String(fitScale(stage.clientWidth - pad - bezel, Number(stage.dataset.ow) || 0))] as const;
    });
    for (const [stage, scale] of sizes) if (stage.style.getPropertyValue("--s") !== scale) stage.style.setProperty("--s", scale);
  }

  function play(stage: HTMLElement) {
    const state = live(stage);
    if (!plays(stage) || state.lost || state.inside || !state.visible) return;
    const deck = stage.dataset.deck !== undefined && !stage.dataset.demo;
    if (state.used && !deck) return;
    // A demo changes the page; the next run starts from a fresh one.
    if (state.dirty && !deck) {
      state.ready = false; state.want = true; state.dirty = false;
      const frame = frameOf(stage);
      if (frame) frame.src = frame.src;
      return;
    }
    if (!state.ready) { state.want = true; return; }
    state.want = false;
    if (!deck) state.dirty = true;
    post(stage, { action: "play", steps: steps(stage) });
  }
  /// A demo starts once its stage has settled: while a page grows to its height the stage comes and goes, and a demo
  /// started then was stopped at once and its page loaded over again.
  function playSoon(stage: HTMLElement) { const state = live(stage); clearTimeout(state.timer); state.timer = window.setTimeout(() => play(stage), SETTLED); }
  function stop(stage: HTMLElement, said?: string) {
    const state = live(stage);
    clearTimeout(state.timer);
    state.want = false;
    post(stage, { action: "stop" });
    const line = lineOf(stage);
    if (line && said !== undefined) line.innerHTML = said ? `<span class="fd-quiet">${h(said)}</span>` : "";
  }

  const seen = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const stage = entry.target as HTMLElement, state = live(stage);
      state.visible = entry.isIntersecting;
      if (state.visible) playSoon(stage); else stop(stage);
    }
  }, { threshold: 0.5 });
  const enter = (event: Event) => {
    const stage = event.currentTarget as HTMLElement, state = live(stage);
    state.inside = true;
    if (!plays(stage) || state.lost) return;
    stop(stage, state.used ? USED : YOURS);
    // What you do to the page is yours; the demo starts over on a fresh one.
    state.dirty = stage.dataset.deck === undefined || !!stage.dataset.demo;
  };
  const leave = (event: Event) => {
    const stage = event.currentTarget as HTMLElement, state = live(stage);
    // Onto a note's tag, or while a note is typed (foundry-notes.ts): still with the mockup.
    const onto = (event as PointerEvent).relatedTarget;
    if ((onto instanceof Element && onto.closest(".fn-layer")) || stage.closest(".fd-item")?.classList.contains("fn-noting")) return;
    state.inside = false;
    clearTimeout(state.timer);
    state.timer = window.setTimeout(() => play(stage), STEADY);
  };
  const watched = new WeakSet<HTMLElement>();
  function watch(stage: HTMLElement) {
    watched.add(stage);
    if (!plays(stage)) return;
    seen.observe(stage);
    stage.addEventListener("pointerenter", enter);
    stage.addEventListener("pointerleave", leave);
  }

  /// The small ones keep the page's own width and are scaled to the room each has.
  function fitGlance(row: HTMLElement) {
    const width = Number(row.dataset.ow) || 0;
    for (const mini of row.querySelectorAll<HTMLElement>(".fd-mini")) mini.style.setProperty("--k", String(width > 0 && mini.clientWidth > 0 ? mini.clientWidth / width : 1));
  }
  const glances = () => [...root.querySelectorAll<HTMLElement>(".fd-glance")];

  /// Options get a stage each: the one the page shows first, then the rest.
  /// Styles (pass 246 A) get the row of small ones above them first.
  function split(stage: HTMLElement, options: StageOption[], shown: number, rec: number, styles = false) {
    if (stage.dataset.split !== undefined || options.length < 2) return;
    stage.dataset.split = String(shown);
    if (!styles) { tabbed(stage, options, shown, rec); return; }
    const head = (option: StageOption, index: number) => optionHead(option, index === rec);
    const first = frameOf(stage);
    if (styles && first) {
      const surfaced = stage.classList.contains("fd-s") && !stage.classList.contains("fd-fluid");
      const width = surfaced ? Number(stage.dataset.ow) || 0 : Math.round(first.clientWidth), height = surfaced ? (Number(stage.dataset.oh) || 0) - (Number(stage.dataset.bar) || 0) : Math.round(first.clientHeight);
      if (width > 0 && height > 0) {
        stage.insertAdjacentHTML("beforebegin", glanceRow((first.getAttribute("src") ?? "").replace("&first=1", ""), first.title, options, rec, width, height));
        fitGlance(stage.previousElementSibling as HTMLElement);
      }
    }
    stage.insertAdjacentHTML("beforebegin", head(options[shown]!, shown));
    let after: Element = lineOf(stage) ?? stage;
    options.forEach((option, index) => {
      if (index === shown) return;
      const copy = stage.cloneNode(true) as HTMLElement;
      copy.dataset.split = String(index);
      const frame = copy.querySelector<HTMLIFrameElement>("iframe.fd-frame");
      if (frame) frame.src = `${frame.getAttribute("src")}&option=${index}`;
      after.insertAdjacentHTML("afterend", head(option, index));
      after = after.nextElementSibling!;
      after.insertAdjacentElement("afterend", copy);
      after = copy;
      const line = lineOf(stage);
      if (line) { const copied = line.cloneNode(false) as HTMLElement; after.insertAdjacentElement("afterend", copied); after = copied; }
      watch(copy); fit([copy]);
    });
  }

  /// Pass 263 A: the variants as tabs over the one stage; a tab loads its variant there.
  const walkOf = (stage: HTMLElement) => stage.closest(".fd-item")?.querySelector(":scope > .fd-walk") ?? null;
  const names = new WeakMap<HTMLElement, StageOption[]>();
  function showWalk(stage: HTMLElement, name: string | undefined) {
    const walk = walkOf(stage), section = walkSection(walk, name);
    if (!walk) return;
    for (const item of walk.querySelectorAll<HTMLElement>(".fd-walk-v")) item.hidden = item !== section;
  }
  const picks = new WeakMap<HTMLElement, number>(), overs = new WeakMap<HTMLElement, HTMLElement>();
  /// The middle of an opened mockup's bar, where its tabs or its flow go.
  const slotOf = (stage: HTMLElement) => stage.closest(".fd-wipe-before") ? null : stage.closest(".fd-item.fd-open")?.querySelector<HTMLElement>(":scope > .fd-ln .fd-bar-mid") ?? null;
  /// Puts a line of names over a stage: in the bar of an opened mockup, else straight above it. Told again, it takes the last one's place.
  function putOver(stage: HTMLElement, html: string, takeSlot = true) {
    const had = overs.get(stage), slot = takeSlot ? slotOf(stage) : null;
    if (slot) { had?.remove(); slot.innerHTML = html; overs.set(stage, slot.firstElementChild as HTMLElement); }
    else if (had?.isConnected && had.nextElementSibling === stage) { had.insertAdjacentHTML("afterend", html); overs.set(stage, had.nextElementSibling as HTMLElement); had.remove(); }
    else { had?.remove(); stage.insertAdjacentHTML("beforebegin", html); overs.set(stage, stage.previousElementSibling as HTMLElement); }
    return overs.get(stage)!;
  }
  function tabbed(stage: HTMLElement, options: StageOption[], shown: number, rec: number) {
    names.set(stage, options); picks.set(stage, rec);
    // Compared, the newer version's tabs speak for both.
    if (stage.closest(".fd-wipe-before")) return;
    const tabs = putOver(stage, variantTabs(options, shown, rec));
    showWalk(stage, options[shown]?.name);
    if (stage.closest(".fd-open")) changed?.();
    tabs.addEventListener("click", (event) => {
      const tab = (event.target as Element).closest<HTMLElement>("[data-variant]");
      const frame = frameOf(stage), index = Number(tab?.dataset.variant);
      if (!tab || !frame || String(index) === stage.dataset.split) return;
      // Two versions laid over each other show the same variant: the other one goes along, by its name.
      for (const other of stage.closest(".fd-wipe")?.querySelectorAll<HTMLElement>(".fd-stage") ?? []) if (other !== stage) {
        const beside = frameOf(other), same = names.get(other)?.findIndex((one) => one.name === options[index]?.name) ?? -1;
        if (beside && same >= 0) { other.dataset.split = String(same); beside.src = `${(beside.getAttribute("src") ?? "").replace(/&option=\d+|&want=[^&]*/g, "")}&option=${same}`; }
      }
      stage.dataset.split = String(index);
      for (const item of tabs.querySelectorAll<HTMLElement>("[data-variant]")) { const on = item === tab; item.classList.toggle("on", on); item.setAttribute("aria-selected", String(on)); }
      const state = live(stage);
      state.ready = false; state.dirty = false; state.lost = false;
      frame.src = `${(frame.getAttribute("src") ?? "").replace(/&option=\d+/, "").replace(/&want=[^&]*/, "").replace("&first=1", "")}&option=${index}`;
      showWalk(stage, options[index]?.name);
      changed?.();
    });
  }
  /// Piece 2 of pass 274, a whole flow: its page says which screens it has and which one shows; the map of them is over the stage.
  const flows = new WeakMap<HTMLElement, StageFlow>();
  function mapped(stage: HTMLElement, flow: StageFlow) {
    flows.set(stage, flow);
    // Variants have the bar's middle to themselves: a flow drawn a few ways has its map straight over the stage.
    // Laid over another version, nothing goes between the two: the newer one's map is in the bar and moves both.
    const variants = names.has(stage), wipe = stage.closest(".fd-wipe");
    if (variants ? wipe || slotOf(stage) === null : stage.closest(".fd-wipe-before")) return;
    const map = variants ? putFlow(stage, flowMap(flow)) : putOver(stage, flowMap(flow));
    map.addEventListener("click", (event) => {
      const to = (event.target as Element).closest<HTMLElement>("[data-flow]");
      if (to) for (const one of wipe?.querySelectorAll<HTMLElement>(".fd-stage") ?? [stage]) try { frameOf(one)?.contentWindow?.postMessage({ demesne: "flow", to: Number(to.dataset.flow) }, "*"); } catch {}
    });
  }
  function putFlow(stage: HTMLElement, html: string) {
    if (stage.previousElementSibling?.classList.contains("fd-flow")) stage.previousElementSibling.remove();
    stage.insertAdjacentHTML("beforebegin", html);
    return stage.previousElementSibling as HTMLElement;
  }
  /// The numbers of the shown variant's parts, for its page to draw where they point. They belong to the words that
  /// explain them, so they are only there while those are on screen (pass 298): on a design you just look at, they read
  /// as notes someone left.
  const reading = new WeakSet<Element>();
  function marks(stage: HTMLElement) {
    const options = names.get(stage), name = options?.[Number(stage.dataset.split) || 0]?.name;
    const walk = walkOf(stage), section = walk && reading.has(walk) ? walkSection(walk, options ? name : undefined) : null;
    const list = section ? [...section.querySelectorAll<HTMLElement>("li[data-at]")].map((item) => ({ n: Number(item.dataset.n), at: item.dataset.at! })) : [];
    try { frameOf(stage)?.contentWindow?.postMessage({ demesne: "marks", marks: list }, "*"); } catch {}
  }
  const read = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) reading.add(target); else reading.delete(target);
      target.closest(".fd-item")?.querySelectorAll<HTMLElement>(".fd-stage").forEach(marks);
    }
  }, { rootMargin: "0px 0px -90px 0px" });
  const walks = () => root.querySelectorAll<HTMLElement>(".fd-item > .fd-walk").forEach((walk) => read.observe(walk));
  const lit = (event: Event) => {
    const item = (event.target as Element).closest?.<HTMLElement>(".fd-walk-parts li[data-n]");
    const walk = (event.target as Element).closest?.(".fd-walk");
    const stage = walk?.closest(".fd-item")?.querySelector<HTMLElement>(".fd-stage");
    if (!stage) return;
    try { frameOf(stage)?.contentWindow?.postMessage({ demesne: "marks", hl: event.type === "pointerover" && item ? Number(item.dataset.n) : 0 }, "*"); } catch {}
  };
  root.addEventListener("pointerover", lit);
  root.addEventListener("pointerout", lit);

  /// Piece 5 of pass 274, knobs: the page named some of its values; the opened mockup gets a slider for each, in the
  /// line at its foot. A page that loads again (its demo starting over, another tab) is put back on what they say.
  const setKnobs = (stage: HTMLElement, set: Record<string, number>) => { if (Object.keys(set).length) try { frameOf(stage)?.contentWindow?.postMessage({ demesne: "knobs", set }, "*"); } catch {} };
  const named = new WeakMap<HTMLElement, ReturnType<typeof cleanKnobs>>();
  function knobs(stage: HTMLElement, reported: unknown) {
    const list = cleanKnobs(reported);
    named.set(stage, list);
    slide(stage, list);
  }
  function slide(stage: HTMLElement, list: ReturnType<typeof cleanKnobs>) {
    const key = stage.closest<HTMLElement>(".fd-item.fd-open")?.dataset.fd;
    // Under the newer one laid over it, an earlier version keeps its own values: what you compare is what each was.
    if (!key || !list.length || stage.closest(".fd-wipe-before")) return;
    setKnobs(stage, toldKnobs(turned, key, list).set);
    changed?.();
  }
  /// A slider moved: every stage that shows the opened mockup follows it.
  function turn(key: string, name: string, value: number) {
    const state = turned.get(key), knob = state?.knobs.find((one) => one.name === name);
    if (!state || !knob || !Number.isFinite(value)) return;
    state.set[name] = Math.min(knob.max, Math.max(knob.min, value));
    for (const stage of root.querySelector(`.fd-item.fd-open[data-fd="${CSS.escape(key)}"]`)?.querySelectorAll<HTMLElement>(".fd-stage") ?? []) if (!stage.closest(".fd-wipe-before")) setKnobs(stage, { [name]: state.set[name]! });
  }

  const stageFor = (source: MessageEventSource | null) => stages().find((stage) => frameOf(stage)?.contentWindow === source) ?? null;
  const heard = (event: MessageEvent) => {
    const data = event.data as Record<string, unknown> | null;
    if (!data || typeof data !== "object") return;
    const stage = stageFor(event.source);
    if (!stage) return;
    const state = live(stage);
    if (data.demesne === "size" && stage.dataset.grow !== undefined && typeof data.height === "number") {
      const height = Math.max(120, Math.min(6000, Math.round(data.height))) + (Number(stage.dataset.bar) || 0);
      stage.dataset.oh = String(height);
      stage.querySelector<HTMLElement>(".fd-fit")?.style.setProperty("--oh", `${height}px`);
      // The row of small ones above the first style follows the page's real height, up to its cap.
      const row = stage.previousElementSibling?.previousElementSibling;
      if (row instanceof HTMLElement && row.classList.contains("fd-glance")) {
        const shown = Math.min(height - (Number(stage.dataset.bar) || 0), Math.round((Number(row.dataset.ow) || 0) * GLANCE_TALL));
        if (shown > 0) for (const mini of row.querySelectorAll<HTMLElement>(".fd-mini")) mini.style.setProperty("--oh", `${shown}px`);
      }
      return;
    }
    if (data.demesne === "options" && Array.isArray(data.options)) {
      const options = (data.options as unknown[]).filter((item): item is { name: string; note: string; colors?: unknown } => !!item && typeof (item as { name?: unknown }).name === "string")
        .slice(0, FOUNDRY_MAX_VARIANTS).map((item): StageOption => ({ name: item.name.slice(0, 120), note: typeof item.note === "string" ? item.note.slice(0, 200) : "",
          // The colours come from the page, so only plain colour values are drawn.
          ...(Array.isArray(item.colors) ? { colors: item.colors.filter(isStyleColour).slice(0, 5) } : {}) }));
      split(stage, options, Number(data.shown) || 0, typeof data.rec === "number" ? data.rec : -1, data.styles === true);
      return;
    }
    if (data.demesne === "knobs") { if (data.state === "ready") knobs(stage, data.knobs); return; }
    if (data.demesne === "flow") { const flow = readFlow(data); if (flow) mapped(stage, flow); return; }
    if (data.demesne === "marks") {
      if (data.state === "ready") marks(stage);
      else if (typeof data.over === "number") {
        const section = walkSection(walkOf(stage), names.get(stage)?.[Number(stage.dataset.split) || 0]?.name);
        for (const item of walkOf(stage)?.querySelectorAll<HTMLElement>(".fd-walk-parts li") ?? []) item.classList.toggle("lit", item.closest(".fd-walk-v") === section && Number(item.dataset.n) === data.over);
      }
      return;
    }
    const line = lineOf(stage);
    if (data.demesne === "note" && data.state === "used" && stage.dataset.demo) { state.used = true; stop(stage, USED); return; }
    if (data.demesne !== "demo") return;
    if (data.state === "ready") { state.ready = true; state.used = false; if (state.want || (state.visible && !state.inside)) playSoon(stage); }
    else if (data.state === "step" && line && !state.inside) line.innerHTML = demoLine(Number(data.step) || 0, Math.max(1, Number(data.of) || 1), typeof data.say === "string" ? data.say : "");
    else if (data.state === "done") { clearTimeout(state.timer); state.timer = window.setTimeout(() => play(stage), AGAIN); }
    // A step that finds nothing: the demo stops quietly rather than miming at empty space.
    else if (data.state === "lost") { state.lost = true; if (line) line.innerHTML = ""; }
  };
  window.addEventListener("message", heard);
  const resized = new ResizeObserver(() => { fit(stages()); glances().forEach(fitGlance); });
  resized.observe(root);
  fit(stages());
  stages().forEach(watch);
  walks();
  /// The page was redrawn around its stages (foundry-keep.ts): a new one is watched, and one that was kept
  /// has its tabs, its walkthrough and its sliders put where its mockup has them now.
  function redrawn() {
    fit(stages());
    for (const stage of stages()) {
      if (!watched.has(stage)) { watch(stage); continue; }
      if (stage.closest(".fd-wipe")) continue;
      const options = names.get(stage), flow = flows.get(stage), list = named.get(stage), shown = Number(stage.dataset.split) || 0;
      const over = overs.get(stage), slot = slotOf(stage), placed = over?.isConnected && (slot ? slot.contains(over) : over.nextElementSibling === stage);
      if (options) { if (!placed) tabbed(stage, options, shown, picks.get(stage) ?? -1); else showWalk(stage, options[shown]?.name); }
      if (flow && (!placed || options)) mapped(stage, flow);
      // Sliders belong to the opened mockup: closed, its page goes back to what it was drawn with.
      if (list?.length) { if (stage.closest(".fd-open")) slide(stage, list); else setKnobs(stage, Object.fromEntries(list.map((one) => [one.name, one.value]))); }
    }
    glances().forEach(fitGlance);
    walks();
  }
  /// The variant a mockup shows, by its name ("" when it has only the one).
  function showing(key: string) {
    const item = root.querySelector<HTMLElement>(`.fd-item[data-fd="${CSS.escape(key)}"]`);
    const stage = item?.querySelector<HTMLElement>(":scope > .fd-stage, :scope > .fd-wipe > .fd-wipe-after > .fd-stage");
    return stage ? names.get(stage)?.[Number(stage.dataset.split) || 0]?.name ?? "" : "";
  }
  return { redrawn, showing, turn, stop() { window.removeEventListener("message", heard); root.removeEventListener("pointerover", lit); root.removeEventListener("pointerout", lit); seen.disconnect(); read.disconnect(); resized.disconnect(); } };
}
