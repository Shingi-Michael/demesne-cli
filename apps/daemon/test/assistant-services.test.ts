import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { loadConfig } from "@demesne/config";

const assistant = resolve(import.meta.dir, "../../../scripts/assistant");
// The same parsing keep-running.ps1 does: "--flag value" per line, # comments skipped.
const serverArgs = new Map(readFileSync(join(assistant, "llama-server.args"), "utf8").split(/\r?\n/)
  .map((line) => line.trim()).filter((line) => line && !line.startsWith("#"))
  .map((line) => { const [flag, value = ""] = line.split(/\s+(.*)/); return [flag!, value] as const; }));

describe("assistant services", () => {
  const { config } = loadConfig({ userConfigPath: join(assistant, "assistant.toml"), includeProject: false, env: {} });

  test("Demesne's config and the model server agree on the 128K cap, the port and the model", () => {
    expect(Number(serverArgs.get("--ctx-size"))).toBe(131_072);
    expect(config.provider.contextWindow).toBe(Number(serverArgs.get("--ctx-size")));
    expect(config.provider.url).toBe(`http://127.0.0.1:${serverArgs.get("--port")}/v1`);
    expect(config.provider.model).toBe(serverArgs.get("--alias")!);
    // Qwen3.8-27B stops generating past ~130K prompt tokens.
    expect(config.provider.contextWindow! - config.provider.maxOutputTokens!).toBeLessThan(130_000);
  });

  test("the model server only listens on this machine and runs one request at a time", () => {
    expect(serverArgs.get("--host")).toBe("127.0.0.1");
    expect(serverArgs.get("--parallel")).toBe("1");
    expect(config.inferenceSlots).toBe(1);
  });

  test("the installer fills in the model and names files that exist", () => {
    expect(serverArgs.get("--model")).toBe("@MODEL@");
    const installer = readFileSync(join(assistant, "install.ps1"), "utf8");
    for (const file of installer.matchAll(/Join-Path \$here '(\w[^']+)'/g)) expect(() => readFileSync(join(assistant, ...file[1]!.split("\\")))).not.toThrow();
  });

  test("the task owns its program, and tells the window it owns the daemon", () => {
    const loop = readFileSync(join(assistant, "keep-running.ps1"), "utf8");
    // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE, so stopping the task stops the program.
    expect(loop).toContain("0x2000");
    expect(loop).toContain("AssignProcessToJobObject");
    expect(loop).toContain("Stop-LeftOver $Program $arguments");
    // Task Scheduler ends the headless console host, not PowerShell: the loop
    // watches its parent and exits with it, so the job closes and the
    // program goes too.
    expect(loop).toContain("parent.Exited +=");
    expect(loop).toContain("System.Environment.Exit(0)");
    expect(loop).toContain("Stop-WithParent");
    const installer = readFileSync(join(assistant, "install.ps1"), "utf8");
    // A headless console host: Windows Terminal never adopts the task as a
    // tab, so closing a Terminal window can't send it Ctrl+C.
    expect(installer).toContain("conhost.exe");
    expect(installer).toContain("--headless powershell.exe");
    expect(installer).not.toContain("Bypass -WindowStyle Hidden -File");
    expect(installer).toContain("daemon.managed");
    expect(installer).toContain("Set-Content -LiteralPath $managedFile");
    // Removing the task means removing the file, and the guide says so.
    const guide = readFileSync(join(assistant, "..", "..", "docs", "assistant.md"), "utf8");
    expect(guide).toContain("Remove-Item $HOME\\.demesne\\daemon.managed");
  });

  test("paths with spaces or $ survive, and the log is bounded while the program runs", () => {
    const loop = readFileSync(join(assistant, "keep-running.ps1"), "utf8");
    // Only a flag's line splits: bun's script path from a checkout with spaces stays one argument.
    expect(loop).toContain("if ($line.StartsWith('-')) { $arguments += $line -split '\\s+', 2 }");
    expect(loop).toContain("else { $arguments += $line }");
    // The size is checked inside the output pipeline, not only between launches.
    expect(loop).not.toContain("*>> $Log");
    expect(loop).toMatch(/& \$Program @arguments 2>&1 \| ForEach-Object \{[^}]*Add-Content[^}]*Limit-Log/);
    const installer = readFileSync(join(assistant, "install.ps1"), "utf8");
    // A model path like C:\models\Qwen$&.gguf is put in as written.
    expect(installer).not.toContain("-replace '@MODEL@'");
    expect(installer).toContain(".Replace('@MODEL@', $modelPath)");
  });

  test("the installer's header explains every option it takes", () => {
    const installer = readFileSync(join(assistant, "install.ps1"), "utf8");
    const options = [...installer.slice(installer.indexOf("param(")).split(")\n")[0]!.matchAll(/\] \$(\w+)/g)].map((match) => match[1]!);
    expect(options).toContain("NoModel");
    expect(options).toContain("LlamaArgs");
    for (const option of options) expect(installer).toMatch(new RegExp(`^#\\s+-${option}\\b`, "m"));
  });
});
