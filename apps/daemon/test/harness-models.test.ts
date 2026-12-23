import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentCli, agentArgs, agyGroups, harnessChoice, harnessOf } from "../src/agent-cli.ts";
import { claudeRun, fakeProcess } from "./agent-cli-fakes.ts";

const agyList = "gemini-4-argon-low  Gemini 4 Argon (Low)\ngemini-4-argon-high  Gemini 4 Argon (High)\ngemini-3.5-flash-lite  Gemini 3.5 Flash-Lite\n";

test("a picker model names the tool that runs it", () => {
  expect(harnessOf("claude-code/claude-opus-5-5")).toEqual({ id: "claude", model: "claude-opus-5-5" });
  expect(harnessOf("antigravity/gemini-4-argon")).toEqual({ id: "gemini", model: "gemini-4-argon" });
  expect(harnessOf("codex/gpt-6.2-sol")).toBeNull();
  expect(harnessOf("claude-code/bad name")).toBeNull();
});

test("Antigravity's levels become one row with a thinking groove", () => {
  expect(agyGroups([{ id: "gemini-4-argon-high", label: "Gemini 4 Argon (High)", note: "" }, { id: "gemini-4-argon-low", label: "Gemini 4 Argon (Low)", note: "" }, { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", note: "" }]))
    .toEqual([{ base: "gemini-4-argon", name: "Gemini 4 Argon", levels: ["low", "high"] }, { base: "gemini-3.5-flash-lite", name: "Gemini 3.5 Flash-Lite", levels: [] }]);
  expect(harnessChoice("gemini", "gemini-4-argon", "low", ["gemini-4-argon-low", "gemini-4-argon-high"])).toEqual({ model: "gemini-4-argon-low" });
  expect(harnessChoice("gemini", "gemini-3.5-flash-lite", "high", [])).toEqual({ model: "gemini-3.5-flash-lite" });
  expect(harnessChoice("claude", "claude-opus-5-5", "xhigh")).toEqual({ model: "claude-opus-5-5", level: "xhigh" });
  expect(harnessChoice("claude", "claude-opus-5-5", "ultra")).toEqual({ model: "claude-opus-5-5" });
});

test("Claude Code is given the model and its effort", () => {
  const argv = agentArgs("claude", "go", null, { model: "claude-fable-5-2", level: "max" });
  expect(argv.slice(argv.indexOf("--model"), argv.indexOf("--model") + 4)).toEqual(["--model", "claude-fable-5-2", "--effort", "max"]);
  expect(agentArgs("claude", "go", null, { model: "opus" })).not.toContain("--effort");
});

test("the picker lists the models of the tools installed and allowed", async () => {
  const directory = mkdtempSync(join(tmpdir(), "harness-"));
  try {
    const both = new AgentCli(directory, { which: (c) => c === "claude" || c === "agy" ? `/bin/${c}` : null, home: directory, agyModels: () => agyList });
    const rows = await both.harnessModelsSoon();
    expect(rows.map((row) => row.id)).toEqual(["claude-code/claude-fable-5-2", "claude-code/claude-opus-5-6", "claude-code/claude-sonnet-5-6", "claude-code/claude-haiku-5-5", "antigravity/gemini-4-argon", "antigravity/gemini-3.5-flash-lite"]);
    expect(rows[1]).toMatchObject({ displayName: "Claude Opus 5.6", provider: "Claude Code", reasoningLevels: ["low", "medium", "high", "xhigh", "max"], defaultReasoningLevel: "medium" });
    expect(rows[4]).toMatchObject({ displayName: "Gemini 4 Argon", provider: "Antigravity", reasoningLevels: ["low", "high"], defaultReasoningLevel: "high" });
    expect(await both.harnessModelsSoon((id) => id !== "gemini")).toHaveLength(4);
    const none = new AgentCli(directory, { which: () => null, home: directory });
    expect(await none.harnessModelsSoon()).toEqual([]);
    // A chat started on a model that has since left the list still runs on it.
    expect(await both.runsHarnessModel("claude-code/claude-opus-5-5")).toBe(true);
    expect(await both.runsHarnessModel("antigravity/gemini-2-gone")).toBe(false);
    expect(await none.runsHarnessModel("claude-code/claude-opus-5-6")).toBe(false);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("a chat on Claude Opus 5.5 runs Claude Code with that model, under the model's name", async () => {
  const directory = mkdtempSync(join(tmpdir(), "harness-"));
  try {
    const runs: string[][] = [];
    const cli = new AgentCli(directory, { which: (c) => c === "claude" ? "/bin/claude" : null, home: directory,
      spawn: (argv) => { runs.push(argv); return fakeProcess(claudeRun(argv[argv.indexOf("--session-id") + 1]!, "Done.")); } });
    const inference = cli.harnessInference("claude-code/claude-opus-5-5", "high", "chat", "/w")!;
    expect(inference).toMatchObject({ providerId: "Claude Code", modelId: "claude-code/claude-opus-5-5", external: true });
    let text = "";
    for await (const event of inference.stream([{ role: "user", content: "fix it" }], [], new AbortController().signal)) if (event.type === "text_delta") text += event.delta;
    expect(text).toBe("Done.");
    expect(runs[0]).toContain("claude-opus-5-5");
    expect(runs[0]!.slice(runs[0]!.indexOf("--effort"), runs[0]!.indexOf("--effort") + 2)).toEqual(["--effort", "high"]);
    expect(cli.harnessInference("codex/gpt-6.2-sol", null, "chat", "/w")).toBeNull();
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
