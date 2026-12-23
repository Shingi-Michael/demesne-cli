import { expect, test } from "bun:test";
import { awaySentences, lastAsk, lastPrompt, sinceWords, waitingAsk, waitingWords, type AwayInput, type AwayPart } from "../away.ts";

const base: AwayInput = {
  now: new Date(2026, 9, 24, 9, 0).getTime(),
  leftAt: new Date(2026, 9, 23, 23, 40).getTime(),
  waiting: [], busy: [], routines: [], asks: null,
  shown: { ask: null },
};
const words = (sentences: AwayPart[][]) => sentences.map((sentence) => sentence.map((part) => typeof part === "string" ? part : "name" in part ? part.name : "code" in part ? part.code : part.text).join("")).join(" ");

test("says when nothing moved, and since when", () => {
  expect(words(awaySentences(base))).toMatch(/^Nothing has moved since you left yesterday at [0-9:]+(?: [AP]M)?\.$/);
  expect(words(awaySentences({ ...base, leftAt: null }))).toBe("Nothing waits on you.");
});

test("what waits on you comes first", () => {
  const sentences = awaySentences({
    ...base,
    waiting: [{ sessionId: "s1", title: "Release script", ask: { kind: "permission", id: "p1", verb: "run", target: "git push", rule: null, allowedBefore: 0 } }],
  });
  expect(sentences).toHaveLength(1);
  expect(words(sentences)).toMatch(/^Release script is waiting on your yes to run git push\.$/);
  const ask = sentences[0]![0] as { action: string; tone: string };
  expect(ask.action).toBe("away-ask");
  expect(ask.tone).toBe("warn");
});

test("a question opens its chat; three chats are counted", () => {
  const question = awaySentences({ ...base, waiting: [{ sessionId: "s1", title: "Tests", ask: { kind: "question", text: "Which one?" } }] });
  expect((question[0]![0] as { action: string }).action).toBe("select-session");
  expect(words(question)).toStartWith("Tests has a question for you.");
  const three = ["A", "B", "C"].map((title) => ({ sessionId: title, title, ask: null }));
  expect(words(awaySentences({ ...base, waiting: three }))).toStartWith("A and two other chats are waiting on you.");
});

test("work going on now says so, and that nothing waits", () => {
  const sentences = awaySentences({ ...base, busy: [{ sessionId: "s2", title: "Release script" }] });
  expect(words(sentences)).toBe("Release script is still working. Nothing waits on you.");
});

test("routines and asks fill in, never more than three sentences", () => {
  const full = awaySentences({ ...base, asks: { thisWeek: 3, lastWeek: 5 }, busy: [{ sessionId: "s", title: "X" }], routines: [{ title: "Morning paper", at: new Date(2026, 9, 24, 8, 30).toISOString(), sessionId: "r" }] });
  expect(full).toHaveLength(3);
  expect(words(full)).toContain("Your Morning paper ran at ");
});

test("reads what an approval wants from its summary", () => {
  expect(waitingAsk([{ id: "p", turnId: "t", toolCallId: "c", summary: 'run_command: {"argv":["/usr/bin/git","push"]}', rule: "run_command:git push", allowedBefore: 2 }]))
    .toEqual({ kind: "permission", id: "p", verb: "run", target: "git push", rule: "run_command:git push", allowedBefore: 2 });
  expect(waitingAsk([{ id: "p", turnId: "t", toolCallId: "c", summary: 'edit_file: {"path":"hello.ts","edits":[{"oldText":"a", "newText":"b' }])).toMatchObject({ verb: "edit", target: "" });
  // One too long for the row goes along whole; one the summary cut can't be allowed from Home.
  const argv = ["sh", "-c", `echo ${"a".repeat(80)} && rm -rf out`];
  expect(waitingAsk([{ id: "p", turnId: "t", toolCallId: "c", summary: `run_command: ${JSON.stringify({ argv })}` }])).toMatchObject({ command: argv });
  expect(waitingAsk([{ id: "p", turnId: "t", toolCallId: "c", summary: `run_command: ${JSON.stringify({ argv })}`.slice(0, 90) }])).toMatchObject({ verb: "run", target: "", cut: true });
  expect(waitingAsk([])).toBeNull();
  expect(waitingWords(waitingAsk([{ id: "p", turnId: "t", toolCallId: "c", summary: 'run_command: {"argv":["git","push"]}' }])!)).toBe("Wants to run git push");
  expect(waitingWords(waitingAsk([{ id: "p", turnId: "t", toolCallId: "c", summary: 'run_command: {"argv":["git","comm' }])!)).toBe("Wants to run a long command");
});

test("the last thing you asked skips background turns, mail and compactions", () => {
  expect(lastAsk([{ content: "make the folder rows match the mock\nmore" }, { content: "Continue", fromDrive: true }, { content: "summary", kind: "compaction" }])).toBe("make the folder rows match the mock");
  expect(lastAsk([])).toBe("");
});

test("prompt recall preserves full text and ignores background and empty turns", () => {
  const prompt = `First line\n${"Full prompt. ".repeat(30)}\nLast line`;
  expect(lastPrompt([{ content: "Older prompt" }, { content: prompt }, { content: "Continue", fromDrive: true }, { content: "summary", kind: "compaction" }, { content: "   " }])).toBe(prompt);
  expect(lastPrompt([])).toBe("");
  expect(lastPrompt([{ content: "Continue", fromDrive: true }])).toBe("");
});

test("since words", () => {
  const now = new Date(2026, 9, 24, 9, 0).getTime();
  expect(sinceWords(new Date(2026, 9, 24, 7, 5).getTime(), now)).toMatch(/^at /);
  expect(sinceWords(new Date(2026, 9, 21, 7, 5).getTime(), now)).toBe(`on ${new Date(2026, 9, 21).toLocaleDateString(undefined, { weekday: "long" })}`);
});
