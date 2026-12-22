import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CRASH_LOG_MAX_BYTES, describeError, formatCrash, RecentLines, redactSecrets, writeCrash } from "../src/crash-log.ts";

const computer = { version: "0.10.26", platform: "darwin", arch: "arm64", osRelease: "24.2.0" };

test("an entry opens with its own line: time, part and what happened, then the computer", () => {
  const text = formatCrash({ ...computer, part: "desktop", what: "backend exited\n(SIGKILL)", detail: "last line", at: new Date("2026-12-22T17:40:00Z") });
  expect(text).toBe("=== 2026-12-22T17:40:00.000Z · desktop · backend exited (SIGKILL)\nDemesne 0.10.26 · darwin arm64 · 24.2.0\nlast line\n\n");
});

test("secrets never reach the file", () => {
  const leaked = [
    "Authorization: Bearer abcdefghijklmnop123", "sk-proj-0123456789abcdefXYZ", "ghp_0123456789abcdefghij0123456789",
    "https://x.test/v1?key=AIzaSyA-123&mode=1", '{"api_key":"supersecretvalue"}', "github_pat_11ABCDEFG0123456789_abcdef",
  ].join("\n");
  const shown = redactSecrets(leaked);
  for (const secret of ["abcdefghijklmnop123", "0123456789abcdefXYZ", "ghp_0123456789", "AIzaSyA-123", "supersecretvalue", "11ABCDEFG0123456789"]) expect(shown).not.toContain(secret);
  expect(shown).toContain("mode=1");
  expect(redactSecrets("at run (/Users/me/app/main.ts:12:3)")).toBe("at run (/Users/me/app/main.ts:12:3)");
});

test("an error is written as its stack, anything else as text", () => {
  const error = new Error("boom");
  expect(describeError(error)).toContain("boom");
  expect(describeError(error)).toContain("crash-log.test.ts");
  expect(describeError({ code: 7 })).toBe('{"code":7}');
  expect(describeError("plain")).toBe("plain");
});

test("the log adds entries and moves aside once it grows too big", () => {
  const dir = mkdtempSync(join(tmpdir(), "crash-log-"));
  try {
    const file = join(dir, "nested", "crashes.log");
    expect(writeCrash(file, { ...computer, part: "daemon", what: "first" })).toBe(true);
    expect(writeCrash(file, { ...computer, part: "daemon", what: "second" })).toBe(true);
    expect(readFileSync(file, "utf8").match(/^=== /gm)?.length).toBe(2);
    writeFileSync(file, "x".repeat(CRASH_LOG_MAX_BYTES + 1));
    writeCrash(file, { ...computer, part: "daemon", what: "third" });
    expect(existsSync(`${file}.1`)).toBe(true);
    expect(readFileSync(file, "utf8")).toContain("third");
    expect(readFileSync(file, "utf8")).not.toContain("xxxx");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("writing never throws, even where it can't", () => {
  const dir = mkdtempSync(join(tmpdir(), "crash-log-"));
  try {
    const blocked = join(dir, "file");
    writeFileSync(blocked, "");
    expect(writeCrash(join(blocked, "crashes.log"), { ...computer, part: "daemon", what: "nowhere" })).toBe(false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("recent lines keep only the newest, joining output split mid-line", () => {
  const recent = new RecentLines(3);
  recent.add("one\ntw");
  recent.add("o\nthree\n\nfour\nfi");
  expect(recent.text()).toBe("two\nthree\nfour\nfi");
});
