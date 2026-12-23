import { expect, test } from "bun:test";
import { askDetails, askNote, askVerb } from "../approval-words.ts";

const none = () => false, all = () => true;

test("an approval names what it wants to do in words, without the quotes a plain path doesn't need", () => {
  expect(askVerb({ name: "delete_path", summary: 'delete "src/checkout/receipt.ts"', input: {} })).toBe("Delete src/checkout/receipt.ts");
  expect(askVerb({ name: "move_path", summary: 'move "a.ts" to "lib/b.ts"', input: {} })).toBe("Move a.ts to lib/b.ts");
  // A path with anything odd in it keeps its quotes: that is worth a second look.
  expect(askVerb({ name: "delete_path", summary: 'delete "my notes; old.ts"', input: {} })).toBe('Delete "my notes; old.ts"');
});

test("a write says what it would leave: a new file or a replaced one, and how long", () => {
  const ask = { name: "write_file", summary: 'write "src/receipt.ts"', input: { path: "src/receipt.ts", content: "a\nb\nc\n" } };
  expect(askNote(ask, none)).toBe("new file, 3 lines");
  expect(askNote(ask, all)).toBe("replaces the file, 3 lines");
  expect(askNote({ ...ask, input: { path: "x", content: "one" } }, none)).toBe("new file, 1 line");
  expect(askDetails(ask)).toBe('<pre class="approval-diff"><span class="add">+ a</span><span class="add">+ b</span><span class="add">+ c</span></pre>');
});

test("a long write is cut and says how many lines are left, and an empty one has nothing to unfold", () => {
  const long = { name: "write_file", summary: "write", input: { path: "x", content: Array.from({ length: 401 }, (_, i) => `l${i}`).join("\n") } };
  expect(askDetails(long)).toContain("⋯ 1 more line</span>");
  expect(askDetails({ name: "write_file", summary: "write", input: { path: "x", content: "" } })).toBe("");
});

test("details hold only what the row leaves out", () => {
  expect(askDetails({ name: "delete_path", summary: 'delete "src/a.ts"', input: { path: "src/a.ts" } })).toBe("");
  expect(askDetails({ name: "make_ticket", summary: "make a ticket", input: { due_date: "Friday", labels: ["<b>"] } }))
    .toBe('<dl class="approval-input"><dt>due date</dt><dd>Friday</dd><dt>labels</dt><dd>[\n  &quot;&lt;b&gt;&quot;\n]</dd></dl>');
});

test("a tool with no words of its own is named", () => {
  const ask = { name: "make_ticket", summary: "", input: {} };
  expect(askVerb(ask)).toBe("Make ticket");
  expect(askNote(ask, none)).toBe("");
});
