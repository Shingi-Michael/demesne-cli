import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cscArguments, cscPaths, WIN_HANDS, windowsHelper } from "../src/hands-windows.ts";
import { MAC_HANDS } from "../src/hands.ts";

test("the Windows helper is built with the .NET Framework's own compiler", () => {
  expect(cscPaths({ WINDIR: "C:\\Windows" })).toEqual([
    "C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe",
    "C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe",
  ]);
  const args = cscArguments("C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe", "h.cs", "h.exe");
  expect(args).toContain("/lib:C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\WPF");
  expect(args).toContain("/r:UIAutomationClient.dll");
  expect(args).toContain("/out:h.exe");
  expect(args.at(-1)).toBe("h.cs");
});

test("it speaks the Mac helper's commands", () => {
  // Every command the computer tool sends has an answer on both systems.
  for (const command of ["access", "sign", "look", "open", "screen", "press", "focus", "click", "move", "drag", "scroll", "type", "select", "key"]) {
    expect(MAC_HANDS).toContain(`case "${command}"`);
    expect(WIN_HANDS).toContain(`case "${command}"`);
  }
  // Written for the C# 5 compiler in the .NET Framework: no newer syntax.
  expect(WIN_HANDS).not.toMatch(/\$"/);
  expect(WIN_HANDS).not.toMatch(/\?\.\w/);
  expect(WIN_HANDS).not.toMatch(/\bout var\b/);
  expect(WIN_HANDS).not.toMatch(/\bnameof\(/);
});

test("it is compiled once per version and then reused", async () => {
  const root = await mkdtemp(join(tmpdir(), "demesne-hands-win-"));
  try {
    const csc = join(root, "csc.exe");
    const calls: string[][] = [];
    const run = async (command: string, args: string[]) => {
      calls.push([command, ...args]);
      const out = args.find((arg) => arg.startsWith("/out:"))!.slice(5);
      await writeFile(out, "exe");
      return { code: 0, stdout: Buffer.from(""), stderr: "" };
    };
    await writeFile(csc, "");
    const first = await windowsHelper("class A {}", "demesne-hands", { cacheDir: root, run, compilers: [csc] });
    expect(first.command).toMatch(/demesne-hands-[0-9a-f]{12}\.exe$/);
    expect(await readFile(first.command, "utf8")).toBe("exe");
    const again = await windowsHelper("class A {}", "demesne-hands", { cacheDir: root, run, compilers: [csc] });
    expect(again.command).toBe(first.command);
    expect(calls.length).toBe(1);
    expect(existsSync(first.command.replace(/\.exe$/, ".cs"))).toBe(true);
    await expect(windowsHelper("class B {}", "demesne-hands", { cacheDir: root, run, compilers: [join(root, "none.exe")] })).rejects.toThrow(".NET Framework 4");
  } finally { await rm(root, { recursive: true, force: true }); }
});
