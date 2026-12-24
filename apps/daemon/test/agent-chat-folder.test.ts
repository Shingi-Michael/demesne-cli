import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDaemonApp, type DaemonApp } from "../src/app.ts";
import { claudeRun, fakeProcess } from "./agent-cli-fakes.ts";

const cleanup: Array<() => void> = [];
afterEach(() => { for (const step of cleanup.splice(0).reverse()) step(); });

test("an agent chat with no project runs the tool in Demesne's own folder, and starts a new session once it moves to one", async () => {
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
  await call(`/v1/sessions/${session.id}`, { preferredModel: "agent:claude" }, "PATCH");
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

});
