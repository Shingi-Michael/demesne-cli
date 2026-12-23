import { expect, test } from "bun:test";
import { newNoteStore, type FoundryNote } from "../foundry-notes.ts";
import { outAfter, outOnPage, outUnsent, type FoundryOut } from "../foundry-out.ts";

const note = { text: "warmer" } as FoundryNote;
const out = (letter: string, over: Partial<FoundryOut> = {}): FoundryOut =>
  ({ letter, kind: "notes", id: "a", version: 2, about: 2, notes: [note], session: "s1", chat: "Orders", state: "working", ...over });

test("notes sent while others are being worked on keep their own line, and move to the version that came back", () => {
  const store = newNoteStore(), first = out("l1"), second = out("l2", { state: "line", notes: [note, note] });
  outOnPage([first, second], store);
  expect(store.working.get("a:2")).toBe(3);
  expect(store.to.get("a:2")).toEqual({ session: "s1", chat: "Orders", queued: false });
  const { left, back } = outAfter([first, second], [{ artifactId: "a", version: 3, sessionId: "s1" }, { artifactId: "a", version: 2, sessionId: "s1" }]);
  expect(back).toEqual([first]);
  expect(left).toEqual([second]);
  outOnPage(left, store);
  expect([...store.working]).toEqual([["a:3", 2]]);
  expect(store.to.get("a:3")!.queued).toBe(true);
});

test("a version you saved yourself meanwhile is not the answer to your notes", () => {
  const sent = out("l1"), { left, back } = outAfter([sent], [{ artifactId: "a", version: 3, sessionId: null }]);
  expect(back).toEqual([]);
  expect(left[0]).toMatchObject({ letter: "l1", version: 3, about: 2 });
  // The chat's own version after it is.
  expect(outAfter(left, [{ artifactId: "a", version: 4, sessionId: "s1" }]).back).toHaveLength(1);
  // Another mockup's news is nobody's here.
  expect(outAfter([out("l2")], [{ artifactId: "b", version: 9, sessionId: "s1" }]).left).toHaveLength(1);
});

test("notes a chat doesn't have yet are kept; sliders and errors show no notes line", () => {
  const items = [out("l1", { state: "sending" }), out("l2", { state: "line" }), out("l3"), out("l4", { state: "line", rides: true }), out("l5", { kind: "knobs", state: "line", notes: [] })];
  expect(outUnsent(items).map((item) => item.letter)).toEqual(["l1", "l2"]);
  const store = newNoteStore();
  outOnPage([items[4]!], store);
  expect(store.working.size + store.to.size).toBe(0);
});
