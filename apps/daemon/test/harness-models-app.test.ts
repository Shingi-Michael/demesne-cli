import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, statSync } from "node:fs";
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
  expect(models.map((model) => model.id)).toEqual(["codex/gpt-6.2-sol", "claude-code/claude-fable-5-2", "claude-code/claude-opus-5-6", "claude-code/claude-sonnet-5-6", "claude-code/claude-haiku-5-5"]);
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

test("a chat with no project runs the tool in Demesne's own folder, and starts a new session once it moves to one", async () => {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), "demesne-harness-")));
  cleanup.push(() => rmSync(directory, { recursive: true, force: true }));
  const root = join(directory, "project"), data = join(directory, "data");
  mkdirSync(root);
  const runs: { argv: string[]; cwd: string }[] = [];
  const app: DaemonApp = createDaemonApp({ databasePath: join(data, "demesne.sqlite"), agentCli: {
    which: (command) => command === "claude" ? "/usr/bin/claude" : null, home: directory,
    spawn: (argv, cwd) => { runs.push({ argv, cwd }); return fakeProcess(claudeRun(argv[argv.indexOf("--session-id") + 1] ?? "s", "Paris.")); },
  } });
  const server = Bun.serve({ port: 0, fetch: app.fetch });
  cleanup.push(() => app.close(), () => server.stop(true));
  const call = async <T,>(path: string, body: unknown, method = "POST") => (await (await fetch(new URL(path, server.url), { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json()) as T;
  const { session } = await call<{ session: { id: string } }>("/v1/sessions", { title: "x" });
  await call(`/v1/sessions/${session.id}`, { preferredModel: "claude-code/claude-opus-5-6" }, "PATCH");
  const ask = async (content: string) => {
    const before = runs.length;
    await call(`/v1/sessions/${session.id}/turns`, { content, permissionMode: "allow" });
    for (let tries = 0; tries < 100 && runs.length === before; tries++) await Bun.sleep(20);
    await Bun.sleep(100);
    return runs.at(-1)!;
  };
  const first = await ask("Capital of France?"), second = await ask("And its river?");
  expect(first.cwd).toBe(join(data, "chats"));
  expect(statSync(first.cwd).mode & 0o077).toBe(0);
  const own = first.argv[first.argv.indexOf("--session-id") + 1]!;
  expect(second.argv.slice(second.argv.indexOf("--resume"), second.argv.indexOf("--resume") + 2)).toEqual(["--resume", own]);

  await call(`/v1/sessions/${session.id}`, { workspacePath: root, trustWorkspace: true }, "PATCH");
  const moved = await ask("Write that down");
  expect(moved.cwd).toBe(root);
  expect(moved.argv).toContain("--session-id");
  expect(moved.argv).not.toContain(own);
  expect(moved.argv.at(-1)).toContain("Capital of France?");

  // A tool kept to some projects stays out of chats that have none.
  expect(await call("/v1/agent-choice", { agent: "claude", mode: "some", projects: [root] })).not.toHaveProperty("error");
  const { session: plain } = await call<{ session: { id: string } }>("/v1/sessions", { title: "y" });
  await call(`/v1/sessions/${plain.id}`, { preferredModel: "claude-code/claude-opus-5-6" }, "PATCH");
  const count = runs.length;
  await call(`/v1/sessions/${plain.id}/turns`, { content: "Hello", permissionMode: "allow" });
  await Bun.sleep(200);
  expect(runs).toHaveLength(count);
});
