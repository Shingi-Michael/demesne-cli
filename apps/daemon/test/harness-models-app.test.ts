import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TurnProcessor } from "../src/processor.ts";
import { createDaemonApp, type DaemonApp } from "../src/app.ts";
import { claudeRun, fakeProcess } from "./agent-cli-fakes.ts";

const cleanup: Array<() => void> = [];
afterEach(() => { for (const step of cleanup.splice(0).reverse()) step(); });

test("pass 281: a chat on a Claude Code model runs Claude Code, and the providers keep their model", async () => {
  const directory = mkdtempSync(join(tmpdir(), "demesne-harness-"));
  cleanup.push(() => rmSync(directory, { recursive: true, force: true }));
  const root = join(realpathSync(directory), "project");
  mkdirSync(root);
  const asked: string[] = [], runs: string[][] = [];
  const processor: TurnProcessor = {
    providerId: "Codex", modelId: "codex/gpt-6.2-sol",
    async listModels() { return [{ id: this.modelId, provider: this.providerId }]; },
    async *stream() { asked.push("codex"); yield { type: "text_delta" as const, delta: "from codex" }; },
  };
  const app: DaemonApp = createDaemonApp({ databasePath: join(directory, "data", "demesne.sqlite"), processor, agentCli: {
    which: (command) => command === "claude" ? "/usr/bin/claude" : null, home: directory,
    spawn: (argv) => { runs.push(argv); return fakeProcess(claudeRun(argv[argv.indexOf("--session-id") + 1]!, "Fixed by Claude Code.")); },
  } });
  const server = Bun.serve({ port: 0, fetch: app.fetch });
  cleanup.push(() => app.close(), () => server.stop(true));
  const call = async <T,>(path: string, body?: unknown, method = "POST") => (await (await fetch(new URL(path, server.url), body === undefined ? undefined
    : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json()) as T;

  const { models } = await call<{ models: { id: string; provider: string }[] }>("/v1/models");
  expect(models.map((model) => model.id)).toEqual(["codex/gpt-6.2-sol", "claude-code/claude-fable-5-2", "claude-code/claude-opus-5-5", "claude-code/claude-sonnet-5-5", "claude-code/claude-haiku-5-5"]);
  expect(await call("/v1/model", { model: "claude-code/claude-opus-5-5", reasoning: "high" })).toMatchObject({ status: "ok", model: "claude-code/claude-opus-5-5" });
  expect(await call<{ error?: unknown }>("/v1/model", { model: "antigravity/gemini-4-argon" })).toHaveProperty("error");

  const { session } = await call<{ session: { id: string } }>("/v1/sessions", { title: "x", workspacePath: root, trustWorkspace: true });
  await call(`/v1/sessions/${session.id}`, { preferredModel: "claude-code/claude-opus-5-5", preferredReasoning: "high" }, "PATCH");
  await call(`/v1/sessions/${session.id}/turns`, { content: "fix the greeting", permissionMode: "allow" });
  for (let tries = 0; tries < 100 && !runs.length; tries++) await Bun.sleep(20);
  await Bun.sleep(100);
  expect(asked).toEqual([]);
  expect(runs[0]).toContain("claude-opus-5-5");
  expect(runs[0]!.slice(runs[0]!.indexOf("--effort"), runs[0]!.indexOf("--effort") + 2)).toEqual(["--effort", "high"]);
});
