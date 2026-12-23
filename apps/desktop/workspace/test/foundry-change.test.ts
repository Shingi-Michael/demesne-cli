import { describe, expect, test } from "bun:test";
import { changeMessage, changeSaid } from "../foundry-change.ts";
import type { FoundryNote } from "../foundry-notes.ts";
import { splitPastes } from "../pastes.ts";

const ROOM = { label: "Room", name: "--pad", min: 8, max: 40, unit: "px", value: 14 };
const page = { id: "a1", title: "Booking page", version: 3 };
const note: FoundryNote = { part: { tag: "button", role: "", type: "", cls: "", label: "", text: "Save", heading: "", kids: 0, selector: "button", html: "<button>Save</button>" }, name: "Save button", text: "Make it green" };

describe("what you ask for from the line at a mockup's foot (pass 298 A)", () => {
  test("your words come first, as you wrote them; which mockup, which variant and what to do is folded under them", () => {
    const [said, detail] = splitPastes(changeMessage(page, { words: " Bigger times,\nand warmer ", variant: "Week grid" }));
    expect(said).toEqual({ kind: "text", text: "Bigger times,\nand warmer" });
    expect(detail).toEqual({ kind: "parts", text: 'Said on the Foundry mockup "Booking page" (id a1, v3), looking at its variant "Week grid". The person\'s words come first in the message and are about this mockup, and about that variant unless they name another. For a change: foundry_read it, then one foundry_edit, so it all lands as one new version. Leave everything they did not mention exactly as it is. If they only ask something, answer it in a line or two and make no new version.' });
    expect(changeMessage(page, { words: "Bigger" })).not.toContain("variant");
    expect(changeMessage(page, { words: "  " })).toBe("");
  });

  test("words, sliders and notes go as one message, so they land as one version", () => {
    const [said, detail] = splitPastes(changeMessage(page, { words: "Warmer", notes: [note], knobs: [ROOM], set: { "--pad": 18 }, variant: "Week grid" }));
    expect((said as { text: string }).text).toBe("Warmer\n\nRoom to 18px\n\nOn “Booking page”:\n1 · Save button: Make it green");
    const text = (detail as { text: string }).text;
    expect(text).toStartWith('Notes pinned on the Foundry mockup "Booking page" (id a1, v3). The person is looking at its variant "Week grid". The person\'s words come first in the message');
    expect(text).toContain("so it all lands as one new version");
    expect(text).toContain("Change the part with the numbered note, as its note says.");
    expect(text).toContain("- Room: --pad 18px (was 14px)");
    // With something to change among them, it is never only a question.
    expect(text).not.toContain("If they only ask something");
    // Sliders alone are a change too.
    expect(changeMessage(page, { knobs: [ROOM], set: { "--pad": 18 } })).toStartWith("Room to 18px\n\n```parts\nSaid on the Foundry mockup");
    // Notes alone read as they always have.
    expect(changeMessage(page, { notes: [note] })).toContain("Change only the part with the numbered note, as its note says, and leave everything else exactly as it is");
  });

  test("a change to an older version starts from it and becomes the newest", () => {
    const text = changeMessage({ ...page, version: 1 }, { words: "Use this one, but bigger", newest: 3 });
    expect(text).toContain("They are looking at v1, not the newest (v3): start from it. foundry_read version 1, make the change there, and foundry_save the whole page as this mockup's next version (base_version 3).");
    expect(text).not.toContain("foundry_edit");
  });

  test("while it is drawn it says what you asked for", () => {
    expect(changeSaid({ words: "Bigger\n times", notes: [note] })).toBe("Bigger times");
    expect(changeSaid({ knobs: [ROOM], set: { "--pad": 18 }, notes: [note, note] })).toBe("Room to 18px, 2 notes");
    expect(changeSaid({ notes: [note] })).toBe("1 note");
  });
});
