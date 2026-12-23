import { describe, expect, test } from "bun:test";
import { lineSays, plainAnswer } from "../foundry-line.ts";

const chat = { id: "s1", title: "Booking <page>" };
const drawing = { version: 4, says: "bigger times", queued: false, behind: 0 };
const landed = { version: 4, note: "Bigger times", before: 3 };

describe("what the line at a mockup's foot says (pass 298 A)", () => {
  test("nothing, until there is something to say", () => expect(lineSays({ chat })).toBeNull());

  test("what waits on you comes before anything else", () => {
    const question = { kind: "question" as const, text: "Keep <closed> days?", suggestions: ["Grey", "Hide"], open: true };
    const says = lineSays({ chat, ask: question, drawing, landed, failed: "Not sent" })!;
    expect(says).toMatchObject({ kind: "ask", question: true, holds: true });
    expect(says.html).toContain("<b>Keep &lt;closed&gt; days?</b>");
    expect(says.html).toContain(`data-action="foundry-line-answer" data-args="{&quot;index&quot;:1}" title="Hide">Hide</button>`);
    // It goes on without the answer, so you may leave it at that; one that waits can't be waved away here.
    expect(says.html).toContain("foundry-line-dismiss");
    expect(lineSays({ chat, ask: { ...question, open: false } })!.html).not.toContain("foundry-line-dismiss");
    const yes = lineSays({ chat, ask: { kind: "yes", wants: "Wants to run", what: "npm test", whole: true }, drawing })!;
    expect(yes.html).toContain("<b>Wants to run</b> <code>npm test</code>");
    expect(yes.html).toContain(">Allow once</button>");
    expect(yes.question).toBeUndefined();
    // Only part of the command is known here: it is never allowed unread.
    const part = lineSays({ chat, ask: { kind: "yes", wants: "Wants to run", what: "rm -rf build && …", whole: false } })!;
    expect(part.html).not.toContain("Allow once");
    expect(part.html).toContain(">See it in the chat ↗</button>");
  });

  test("being drawn, waiting in line, and here", () => {
    expect(lineSays({ chat, drawing, landed })).toMatchObject({ kind: "drawing", lit: true });
    expect(lineSays({ chat, drawing })!.html).toContain("<b>Drawing v4</b> bigger times");
    expect(lineSays({ chat, drawing: { ...drawing, behind: 2 } })!.html).toContain("2 more after it");
    const waits = lineSays({ chat, drawing: { ...drawing, queued: true } })!;
    expect(waits).toMatchObject({ kind: "drawing", lit: false });
    expect(waits.html).toContain("Waiting for “Booking &lt;page&gt;” to be free");
    expect(lineSays({ chat, landed })!.html).toBe('<span class="fl-w one"><b>v4 is here.</b> Bigger times</span><button type="button" class="fl-do" data-action="foundry-compare">Compare with v3</button>');
    expect(lineSays({ chat, landed: { version: 1, note: "" } })!.html).toBe('<span class="fl-w one"><b>v1 is here.</b></span>');
  });

  test("an answer, a failure and a text being edited", () => {
    expect(lineSays({ chat, answer: "It is 26px & fine" })!.html).toMatch(/It is 26px &amp; fine<\/span><button.*Open chat ↗/);
    expect(lineSays({ chat, failed: "Not sent: gone", answer: "x" })).toMatchObject({ kind: "failed", holds: true });
    expect(lineSays({ chat, editing: "Click any text", ask: { kind: "yes", wants: "x", what: "", whole: true } })!.kind).toBe("editing");
  });

  test("the chat's answer in plain words, short enough for a line", () => {
    expect(plainAnswer("## Why\n\nThe gap is **26px** because `times` are [tapped](https://x.y).\n\n- one\n- *two*\n\n```css\n.a{}\n```")).toBe("Why The gap is 26px because times are tapped. one two");
    expect(plainAnswer("a snake_case_name and 2 * 3 * 4")).toBe("a snake_case_name and 2 * 3 * 4");
    expect(plainAnswer("word ".repeat(100)).length).toBeLessThanOrEqual(260);
    expect(plainAnswer("```\nonly code\n```")).toBe("");
  });
});
