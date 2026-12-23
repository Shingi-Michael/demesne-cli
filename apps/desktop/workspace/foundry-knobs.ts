/// Piece 5 of pass 274, knobs: the sliders of an opened mockup, one per
/// value the page named as a knob (foundry-kit/knobs.js reads them off the
/// page). Moving one changes the page at once, with no model run. They sit
/// in the line at the mockup's foot (foundry-line.ts, pass 298 A), beside
/// the design they change, and where you leave them goes with what you ask
/// for, to become the next version.
import { KNOBS_MAX, KNOB_UNITS, knobStep, knobValue, type FoundryKnob } from "@demesne/protocol";

const h = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

/// The knobs a page reported, kept only as far as they are sound: the page is the model's, so nothing is trusted.
export function cleanKnobs(value: unknown): FoundryKnob[] {
  const knobs: FoundryKnob[] = [];
  for (const item of Array.isArray(value) ? value : []) {
    if (!item || typeof item !== "object" || knobs.length >= KNOBS_MAX) continue;
    const { label, name, min, max, unit, value: at } = item as Record<string, unknown>;
    if (typeof label !== "string" || !label.trim() || label.length > 24) continue;
    if (typeof name !== "string" || !/^--[A-Za-z][\w-]{0,40}$/.test(name) || knobs.some((one) => one.name === name)) continue;
    if (typeof min !== "number" || typeof max !== "number" || typeof at !== "number" || ![min, max, at].every(Number.isFinite) || min >= max) continue;
    if (typeof unit !== "string" || !(KNOB_UNITS as readonly string[]).includes(unit)) continue;
    knobs.push({ label: label.trim(), name, min, max, unit, value: Math.min(max, Math.max(min, at)) });
  }
  return knobs;
}

/// A version's sliders: the values its page named, where you moved them, and where they stood when you last sent them.
export interface KnobState { knobs: FoundryKnob[]; set: Record<string, number>; sent: Record<string, number> }
/// Every version's sliders by "id:version", so they stand where you left them when you come back to it.
export type KnobStore = Map<string, KnobState>;

/// A page said which knobs it has. Told again (its demo starting over, another tab), what you moved stays moved.
export function toldKnobs(store: KnobStore, key: string, knobs: FoundryKnob[]): KnobState {
  const was = store.get(key), still = (values: Record<string, number> = {}) => Object.fromEntries(knobs.flatMap((knob) => values[knob.name] === undefined ? [] : [[knob.name, Math.min(knob.max, Math.max(knob.min, values[knob.name]!))]]));
  const state = { knobs, set: still(was?.set), sent: still(was?.sent) };
  store.set(key, state);
  return state;
}
/// The sliders you moved and have not sent, each from where its chat last knew it: they go with what you ask for.
export function knobsToSend(state: KnobState | undefined): FoundryKnob[] {
  return (state?.knobs ?? []).map((knob) => ({ ...knob, value: state!.sent[knob.name] ?? knob.value })).filter((knob) => (state!.set[knob.name] ?? knob.value) !== knob.value);
}
export const knobAt = (state: KnobState, knob: FoundryKnob) => state.set[knob.name] ?? knob.value;

/// A slider per knob, standing where you left it.
export function knobsHTML(state: KnobState): string {
  return state.knobs.map((knob) => `<label class="fl-knob"><span>${h(knob.label)}</span><input type="range" min="${knob.min}" max="${knob.max}" step="${knobStep(knob)}" value="${knobAt(state, knob)}" data-knob="${h(knob.name)}" aria-label="${h(knob.label)}"><output>${h(knobValue(knob, knobAt(state, knob)))}</output></label>`).join("");
}
