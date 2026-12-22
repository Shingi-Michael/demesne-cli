import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyTidy, BEFORE_FILE, lastTidy, MemoryTidy, projectFacts, putBackTidy, readTidy, tidyDue, tidyHalf, tidyMessages } from "../src/dream.ts";
import { editMemory, memoryFile, readMemory, type MemoryLine } from "../src/memory.ts";

// Pass 291: the nightly tidy of Demesne's memory.

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });
const temp = (name: string) => { const dir = mkdtempSync(join(tmpdir(), `demesne-dream-${name}-`)); dirs.push(dir); return dir; };
const line = (text: string, day = "2026-12-18", from = ""): MemoryLine => ({ text, from, day });
const LINES = [
  line("Keep pull requests small", "2026-12-02", "Tidy the checkout styles"),
  line("Roast day moves to Thursday from tomorrow", "2026-12-18"),
  line("Tests run with vitest", "2026-12-01"),
  line("One change per PR, please", "2026-12-09", "Ship the gift cards"),
  line("Uses bun, not npm", "2026-12-01"),
  line("Prices are stored in pence", "2026-12-08"),
];
const REPLY = JSON.stringify({ changes: [
  { kind: "merge", lines: [1, 4], text: "Prefers small PRs, one change each" },
  { kind: "date", line: 2, text: "Roast day moved to Thursday from 19 Dec 2026" },
  { kind: "drop", line: 3, why: "package.json runs bun test" },
] });

test("the model names lines by number; every line it didn't name stays exactly as it was", () => {
  const tidied = applyTidy(LINES, `Sure:\n${REPLY}`)!;
  expect(tidied.lines.map((item) => item.text)).toEqual([
    "Roast day moved to Thursday from 19 Dec 2026",
    "Prefers small PRs, one change each",
    "Uses bun, not npm",
    "Prices are stored in pence",
  ]);
  // A merged line takes the place, day and chat of the newest it merged.
  expect(tidied.lines[1]).toEqual({ text: "Prefers small PRs, one change each", from: "Ship the gift cards", day: "2026-12-09" });
  expect(tidied.lines[0]!.day).toBe("2026-12-18");
  expect(tidied.changes).toEqual([
    { kind: "merged", before: ["Keep pull requests small", "One change per PR, please"], after: "Prefers small PRs, one change each" },
    { kind: "dated", before: ["Roast day moves to Thursday from tomorrow"], after: "Roast day moved to Thursday from 19 Dec 2026" },
    { kind: "dropped", before: ["Tests run with vitest"], why: "package.json runs bun test" },
  ]);
  expect(applyTidy(LINES, '{"changes": []}')).toEqual({ lines: LINES, changes: [] });
});

test("a confused reply keeps nothing: bad numbers, a line named twice, or too many dropped", () => {
  expect(applyTidy(LINES, "no json here")).toBeNull();
  expect(applyTidy(LINES, '{"changes": [{"kind": "drop", "line": 9, "why": "x"}]}')).toBeNull();
  expect(applyTidy(LINES, '{"changes": [{"kind": "merge", "lines": [1], "text": "x"}]}')).toBeNull();
  expect(applyTidy(LINES, '{"changes": [{"kind": "drop", "line": 1, "why": "x"}, {"kind": "date", "line": 1, "text": "on 3 Dec"}]}')).toBeNull();
  expect(applyTidy(LINES, '{"changes": [{"kind": "drop", "line": 1}]}')).toBeNull();
  expect(applyTidy(LINES, '{"changes": [{"kind": "date", "line": 2, "text": "Roast day moves to Thursday"}]}')).toBeNull();
  expect(applyTidy(LINES, '{"changes": [{"kind": "rewrite", "line": 2, "text": "x"}]}')).toBeNull();
  const three = JSON.stringify({ changes: [1, 2, 3].map((n) => ({ kind: "drop", line: n, why: "old" })) });
  expect(applyTidy(LINES, three)).toBeNull();
});

test("the ask numbers the lines with the day each was learned, and gives a project's facts", () => {
  const root = temp("facts");
  writeFileSync(join(root, "package.json"), JSON.stringify({ packageManager: "bun@1.4.5", scripts: { test: "bun test" }, devDependencies: { typescript: "7" } }));
  writeFileSync(join(root, "bun.lock"), "");
  const facts = projectFacts(root);
  expect(facts.join("\n")).toContain("test: bun test");
  expect(facts.join("\n")).toContain("bun.lock");
  const [system, user] = tidyMessages("project", LINES, "2026-12-22", { name: "slow-pour", facts });
  expect(String(system!.content)).toContain("Today is 22 Dec 2026");
  expect(String(user!.content)).toContain("2. Roast day moves to Thursday from tomorrow (learned 18 Dec 2026)");
  expect(String(user!.content)).toContain("packageManager: bun@1.4.5");
});

const write = (path: string, lines: MemoryLine[]) => {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, `# This project\n\nMine.\n\n${lines.map((item) => `- ${item.text}${item.from || item.day ? ` (${[item.from, item.day].filter(Boolean).join(", ")})` : ""}`).join("\n")}\n`);
};

test("a tidy keeps the file from before, and putting it back restores it once", async () => {
  const root = temp("half"), path = memoryFile("project", root)!;
  write(path, LINES);
  const original = readFileSync(path, "utf8");
  const now = new Date("2026-12-22T03:12:00");
  const record = await tidyHalf(path, "project", async () => REPLY, now, root);
  expect(record!.changes).toHaveLength(3);
  expect(readFileSync(path, "utf8")).toStartWith("# This project\n\nMine.\n\n- Roast day moved to Thursday");
  expect(readFileSync(join(root, ".demesne", "memory", BEFORE_FILE), "utf8")).toBe(original);
  expect(lastTidy(path, now.getTime())!.changes).toHaveLength(3);
  expect(putBackTidy(path)).toBe(true);
  expect(readFileSync(path, "utf8")).toBe(original);
  expect(putBackTidy(path)).toBe(false);
  expect(readTidy(path).last!.putBack).toBeTruthy();
  // Seen a week later, last night's tidy is old news.
  expect(lastTidy(path, now.getTime() + 8 * 86_400_000)).toBeNull();
});

test("a reply that never came tries again; one that fails the checks waits; a file changed meanwhile is kept", async () => {
  const root = temp("retry"), path = memoryFile("project", root)!;
  write(path, LINES);
  const now = new Date("2026-12-22T03:00:00");
  expect(await tidyHalf(path, "project", async () => null, now, root)).toBeNull();
  expect(readTidy(path).tidiedAt).toBe(0);
  expect(await tidyHalf(path, "project", async () => "nonsense", now, root)).toBeNull();
  expect(readTidy(path).tidiedAt).toBe(now.getTime());
  const before = readFileSync(path, "utf8");
  expect(await tidyHalf(path, "project", async () => { writeFileSync(path, `${before}- Learned meanwhile\n`); return REPLY; }, now, root)).toBeNull();
  expect(readFileSync(path, "utf8")).toContain("Learned meanwhile");
  expect(existsSync(join(root, ".demesne", "memory", BEFORE_FILE))).toBe(false);
});

test("a half is due when it changed since its tidy: at night, or after six quiet hours", () => {
  const root = temp("due"), path = memoryFile("project", root)!;
  expect(tidyDue(path, new Date())).toBe(false);
  write(path, LINES);
  const learned = new Date("2026-12-21T15:00:00");
  utimesSync(path, learned, learned);
  expect(tidyDue(path, new Date("2026-12-21T17:00:00"))).toBe(false);
  expect(tidyDue(path, new Date("2026-12-21T21:30:00"))).toBe(true);
  expect(tidyDue(path, new Date("2026-12-22T03:00:00"))).toBe(true);
  writeFileSync(join(root, ".demesne", "memory", "tidy.json"), JSON.stringify({ tidiedAt: new Date("2026-12-21T16:00:00").getTime(), last: null }));
  expect(tidyDue(path, new Date("2026-12-22T03:00:00"))).toBe(false);
});

test("the tidy goes through you and each project once, skipping what isn't due", async () => {
  const home = temp("home"), root = temp("proj"), you = memoryFile("you", undefined, home)!, project = memoryFile("project", root)!;
  write(you, LINES); write(project, LINES.slice(0, 2));
  const old = new Date("2026-12-20T10:00:00");
  utimesSync(you, old, old); utimesSync(project, old, old);
  const asked: string[] = [];
  const tidy = new MemoryTidy({ home, roots: () => [root, root, home], now: () => new Date("2026-12-22T03:00:00"), call: async (messages) => { asked.push(String(messages[0]!.content)); return REPLY; } });
  const done = await tidy.tick();
  expect(asked).toHaveLength(1);
  expect(asked[0]).toContain("how the person likes to work");
  expect(done).toHaveLength(1);
  // The project half is too short to tidy, but counts as looked at.
  expect(readTidy(project).tidiedAt).toBeGreaterThan(0);
  expect(await tidy.tick()).toEqual([]);
});

test("Settings changes a line's words and keeps where it came from", () => {
  const root = temp("edit"), path = memoryFile("project", root)!;
  write(path, LINES);
  expect(editMemory(path, "project", "keep pull requests small", "Keep PRs (small)")).toEqual({ edited: true, text: "Keep PRs small" });
  expect(readMemory(path)[0]).toEqual({ text: "Keep PRs small", from: "Tidy the checkout styles", day: "2026-12-02" });
  expect(editMemory(path, "project", "not there", "x").edited).toBe(false);
});
