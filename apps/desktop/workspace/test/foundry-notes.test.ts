import { describe, expect, test } from "bun:test";
import { keptNote, likes, newNoteStore, notesLine, readKeptNote, notesMessage, partName, partWord, readPart, type FoundryNote, type NotePart } from "../foundry-notes.ts";
import { splitPastes } from "../pastes.ts";

const part = (given: Partial<NotePart>): NotePart => ({ tag: "div", role: "", type: "", cls: "", label: "", text: "", heading: "", kids: 0, selector: "div", html: "<div></div>", ...given });

describe("notes on a mockup (pass 233 A, pinned where you point in pass 242 A)", () => {
  test("a part is called what a person would call it", () => {
    expect(partWord(part({ tag: "button" }))).toBe("button");
    expect(partWord(part({ tag: "div", role: "tab" }))).toBe("tab");
    expect(partWord(part({ tag: "input", type: "checkbox" }))).toBe("tick box");
    expect(partWord(part({ tag: "input", type: "text" }))).toBe("field");
    expect(partWord(part({ tag: "d-toggle" }))).toBe("switch");
    expect(partWord(part({ tag: "div", cls: "stat-card wide" }))).toBe("card");
    expect(partWord(part({ tag: "div", cls: "toolbar" }))).toBe("bar");
    expect(partWord(part({ tag: "div", cls: "starboard" }))).toBe("part");
  });

  test("the tag's name is the part's own short words, then what it is", () => {
    expect(partName(part({ tag: "button", text: "Save" }))).toBe("Save button");
    expect(partName(part({ tag: "button", label: "Pin Fix sidebar", text: "📌" }))).toBe("Pin Fix sidebar button");
    expect(partName(part({ tag: "div", cls: "card", heading: "Overdue", text: "Overdue 12 invoices £4,200", kids: 3 }))).toBe("Overdue card");
    // A piece that holds several things is never named by all the words inside it.
    expect(partName(part({ tag: "nav", cls: "tabs", text: "All Open Paid Overdue", kids: 4 }))).toBe("Bar");
    expect(partName(part({ tag: "div", role: "tablist", text: "All Open Paid", kids: 3 }))).toBe("Tabs");
    expect(partName(part({ tag: "div", cls: "r", heading: "Fix sidebar", text: "Fix sidebar 📌", kids: 2 }))).toBe("Fix sidebar");
    expect(partName(part({ tag: "h3", text: "Pinned" }))).toBe("Pinned heading");
    expect(partName(part({ tag: "p", text: "Orders, beans and what is running low this week" }))).toBe("“Orders, beans and what…”");
    expect(partName(part({ tag: "div" }))).toBe("Part");
    // A pin on no part is on the page.
    expect(partName(part({ tag: "html", selector: "html", html: "" }))).toBe("The page");
    expect(partName(part({ tag: "div", role: "tab", text: "Tab" }))).toBe("Tab");
  });

  const save: FoundryNote = { part: part({ tag: "button", text: "Save", selector: "form > button.primary", html: '<button class="primary">Save</button>' }), name: "Save button", text: "Make it green", spot: { fx: 0.25, fy: 0.5 } };
  const tabs: FoundryNote = { part: part({ tag: "nav", selector: "nav.tabs", html: "<nav class=\"tabs\">…</nav>" }), name: "Tabs", text: "Drop the last one", option: { index: 1, name: "B · Tabs on top" } };
  const tag: FoundryNote = { part: part({ tag: "span", cls: "tag", selector: "span.tag", html: '<span class="tag">Most chosen</span>' }), name: "“Most chosen”", text: "Keep this tag, it reads warm", keep: true, spot: { fx: 0.6, fy: 0.1 }, around: { x: 50, y: 41.4 } };

  test("a note says what to change, or what the person likes, read from the words", () => {
    expect(likes("Keep this tag, it reads warm")).toBe(true);
    expect(likes("Love the serif heading")).toBe(true);
    expect(likes("This works")).toBe(true);
    expect(likes("Make it green")).toBe(false);
    expect(likes("I like it but make it bigger")).toBe(false);
    expect(likes("Don't keep the shadow")).toBe(false);
    expect(likes("")).toBe(false);
  });

  test("the notes go as one message: what the person said, then the detail for the model folded under it", () => {
    const sent = notesMessage({ id: "a1", title: "Ledger invoices", version: 3 }, [save, tag, tabs], [0, 1]);
    const [said, detail] = splitPastes(sent);
    // Changes are numbered; a keep starts with a heart, so it is found again on later asks.
    expect(said).toEqual({ kind: "text", text: "On “Ledger invoices”:\n1 · Save button: Make it green\n♥ · “Most chosen”: Keep this tag, it reads warm\n2 · Tabs in B · Tabs on top: Drop the last one" });
    expect(detail?.kind).toBe("parts");
    expect(detail!.text.split("\n")).toEqual([
      'Notes pinned on the Foundry mockup "Ledger invoices" (id a1, v3). Change only the parts with numbered notes, each as its note says; the ♥ note is what the person likes, so keep that exactly as it is, and leave everything else exactly as it is: foundry_read it, then one foundry_edit. What they like is their taste too: when a ♥ note says something general, keep it as one short rule with remember {design: true, learned_from: \"♥ on Ledger invoices\"}, unless their design guide already says it. The attached pictures show the place around pins 1, ♥ as the person saw them, in that order.',
      "1. change, Save button: Make it green", "   selector `form > button.primary`, pinned 25% across and 50% down it", '   <button class="primary">Save</button>',
      "♥. keep, “Most chosen”: Keep this tag, it reads warm", "   selector `span.tag`, pinned 60% across and 10% down it", "   in its picture the pin is 50% across and 41% down", '   <span class="tag">Most chosen</span>',
      "2. change, Tabs in B · Tabs on top: Drop the last one", "   selector `nav.tabs`", '   <nav class="tabs">…</nav>',
    ]);
    const one = notesMessage({ id: "a1", title: "Ledger invoices", version: 3 }, [save]);
    expect(one).toContain("Change only the part with the numbered note, as its note says, and leave everything else");
    expect(one).not.toContain("attached");
    // A pin on the page itself has no markup to quote.
    const page = notesMessage({ id: "a1", title: "x", version: 1 }, [{ part: part({ tag: "html", selector: "html", html: "" }), name: "The page", text: "More room at the top", spot: { fx: 0.5, fy: 0.02 } }]);
    expect(page).toContain("selector `html`, pinned 50% across and 2% down the page\n```");
    // Only keeps: nothing to change, and no new version.
    expect(notesMessage({ id: "a1", title: "x", version: 1 }, [tag])).toContain("Nothing to change: the person marked what they like. Keep this as it is in every later version, make no new version now");
    // Pass 245 A: what they like is taste to keep for later mockups; a message with changes only says nothing of it.
    expect(notesMessage({ id: "a1", title: "Plans page", version: 1 }, [tag])).toContain('keep it as one short rule with remember {design: true, learned_from: "♥ on Plans page"}');
    expect(notesMessage({ id: "a1", title: "Plans page", version: 1 }, [save])).not.toContain("learned_from");
    expect(notesMessage({ id: "a1", title: "x", version: 1 }, [])).toBe("");
  });

  test("the line under a mockup says what waits and how to send it, or that notes are being worked on", () => {
    const none = undefined;
    expect(notesLine(0, none)).toBe("");
    expect(notesLine(1, none)).toMatch(/^<button type="button" class="fd-notes-send" data-notes-send>1 to change · send <kbd>(⌘↵|Ctrl ↵)<\/kbd><\/button>$/);
    expect(notesLine(3, none, "", 1)).toContain("2 to change, 1 to keep · send");
    expect(notesLine(2, none, "", 2)).toContain(">2 to keep · send");
    expect(notesLine(0, 2)).toBe('<i class="fd-notes-work" aria-hidden="true"></i><span>Working on 2 notes…</span>');
    // More notes written while the first ones are with the model.
    expect(notesLine(1, 2)).toContain("Working on 2 notes…</span><button");
    expect(notesLine(0, none, "No new version came back. <b>")).toBe('<span class="fd-quiet">No new version came back. &lt;b&gt;</span>');
    // Notes that didn't go say why, and can be sent again.
    expect(notesLine(2, none, "Not sent: the chat is gone")).toMatch(/^<span class="fd-quiet">Not sent: the chat is gone<\/span><button.*2 to change · send/);
    // Words sent from the line at a mockup's foot, with no notes among them.
    expect(notesLine(0, 0, "", 0, { session: "s1", chat: "Plans", queued: false })).toContain("<span>Working on your change in “Plans”…</span>");
    expect(notesLine(0, 0, "", 0, { session: "s1", chat: "Plans", queued: true })).toContain("<span>Your change in line in “Plans”, behind the turn running there</span>");
    // Where they went, and whether they wait behind a turn running there.
    expect(notesLine(0, 2, "", 0, { session: "s1", chat: "Plans <page>", queued: false })).toContain("<span>Working on 2 notes in “Plans &lt;page&gt;”…</span>");
    expect(notesLine(0, 1, "", 0, { session: "s1", chat: "Plans", queued: true })).toContain("<span>1 note in line in “Plans”, behind the turn running there</span>");
  });

  test("a note kept by the daemon comes back as it was, and anything odd in it is dropped", () => {
    const note: FoundryNote = { part: { tag: "h4", role: "", type: "", cls: "", label: "", text: "Office", heading: "", kids: 0, selector: "div > h4", html: "<h4>Office</h4>" }, name: "Office heading", text: "Shorter name", spot: { fx: 0.4, fy: 0.2 }, picture: "iVBORw0KGgo=", around: { x: 50, y: 50 }, picturing: Promise.resolve() };
    const kept = keptNote(note);
    expect(kept.picturing).toBeUndefined();
    const { picturing: _, ...plain } = note;
    expect(readKeptNote(JSON.parse(JSON.stringify(kept)))).toEqual(plain);
    expect(readKeptNote({ ...kept, keep: true })!.keep).toBe(true);
    expect(readKeptNote({ ...kept, text: " " })).toBeNull();
    expect(readKeptNote({ ...kept, part: null })).toBeNull();
    expect(readKeptNote({ ...kept, picture: "not base64!" })!.picture).toBeUndefined();
    expect(readKeptNote({ ...kept, spot: { fx: 7, fy: -1 } })!.spot).toEqual({ fx: 1, fy: 0 });
  });

  test("what a frame says about a part is taken with care: the page in it was written by a model", () => {
    const rect = { x: 10, y: 20, w: 100, h: 30 };
    expect(readPart(null)).toBeNull();
    expect(readPart({ selector: "div", rect: { x: 1, y: 2, w: "3", h: 4 } })).toBeNull();
    expect(readPart({ rect })).toBeNull();
    const read = readPart({ tag: "BUTTON", role: 7, selector: "button", text: "x".repeat(500), html: "y".repeat(5000), kids: 4.7, rect: { ...rect, extra: 1 } })!;
    expect(read).toMatchObject({ tag: "button", role: "", selector: "button", kids: 4, rect });
    expect(read.text.length).toBe(120);
    expect(read.html.length).toBe(700);
    expect(readPart({ selector: "a", kids: -3, rect })!.kids).toBe(0);
  });

  test("a new store holds nothing", () => {
    const store = newNoteStore();
    expect([store.waiting.size, store.working.size, store.said.size, store.draft]).toEqual([0, 0, 0, null]);
  });
});
