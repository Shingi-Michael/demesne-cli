import { describe, expect, test } from "bun:test";
import { cleanKnobs, knobAt, knobsHTML, knobsToSend, toldKnobs, type KnobStore } from "../foundry-knobs.ts";

const ROOM = { label: "Room", name: "--pad", min: 8, max: 24, unit: "px", value: 14 };

describe("Foundry knobs over an opened mockup", () => {
  test("only sound knobs a page reports are drawn, four at most", () => {
    expect(cleanKnobs([ROOM, { ...ROOM, name: "--pad" }, { ...ROOM, name: "color" }, { ...ROOM, name: "--x", min: 9, max: 1 }, { ...ROOM, name: "--y", unit: "furlong" }, { ...ROOM, name: "--z", value: 99 }, null, "x"]))
      .toEqual([ROOM, { ...ROOM, name: "--z", value: 24 }]);
    expect(cleanKnobs("nope")).toEqual([]);
    expect(cleanKnobs(Array.from({ length: 9 }, (_, at) => ({ ...ROOM, name: `--k${at}` }))).length).toBe(4);
  });
  test("a slider per knob, standing where you left it", () => {
    const html = knobsHTML({ knobs: [ROOM, { label: 'A "b" <c>', name: "--r", min: 0, max: 20, unit: "px", value: 10 }], set: { "--pad": 20 }, sent: {} });
    expect(html).toContain('<input type="range" min="8" max="24" step="0.5" value="20" data-knob="--pad"');
    expect(html).toContain("<output>20px</output>");
    expect(html).toContain("<output>10px</output>");
    expect(html).toContain("A &quot;b&quot; &lt;c&gt;");
    expect(knobsHTML({ knobs: [], set: {}, sent: {} })).toBe("");
  });
  test("what you moved goes along once, from where the chat last knew it", () => {
    const store: KnobStore = new Map(), state = toldKnobs(store, "a:1", [ROOM]);
    expect(knobsToSend(state)).toEqual([]);
    state.set["--pad"] = 20;
    expect(knobsToSend(state)).toEqual([ROOM]);
    state.sent["--pad"] = 20;
    expect(knobsToSend(state)).toEqual([]);
    // Moved on, then back to where the page began: both are news to the chat.
    state.set["--pad"] = 14;
    expect(knobsToSend(state)).toEqual([{ ...ROOM, value: 20 }]);
    // The page tells its knobs again (its demo started over): yours stay where you left them, inside what it now allows.
    state.set["--pad"] = 22;
    const again = toldKnobs(store, "a:1", [{ ...ROOM, max: 18 }]);
    expect(knobAt(again, again.knobs[0]!)).toBe(18);
    expect(again.sent).toEqual({ "--pad": 18 });
    expect(toldKnobs(store, "a:1", [{ ...ROOM, name: "--gap" }])).toMatchObject({ set: {}, sent: {} });
    expect(knobsToSend(undefined)).toEqual([]);
  });
});
