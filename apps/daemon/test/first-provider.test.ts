import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig, updateUserConfig } from "@demesne/config";
import { createDaemonApp } from "../src/app.ts";
import { createProcessor, readyProviders } from "../src/providers-from-config.ts";

const cleanup: Array<() => void> = [];
afterEach(() => { for (const step of cleanup.splice(0).reverse()) step(); });

test("a daemon with nothing connected says so, and takes its first provider without a restart", async () => {
  const directory = mkdtempSync(join(tmpdir(), "demesne-first-")), path = join(directory, "config.toml"), data = join(directory, "data");
  cleanup.push(() => rmSync(directory, { recursive: true, force: true }));
  // A model server on this computer.
  const models = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => Response.json({ data: [{ id: "own-model", context_length: 32768 }] }) });
  cleanup.push(() => models.stop(true));
  const config = () => loadConfig({ userConfigPath: path, includeProject: false, env: {} }).config;
  const processor = createProcessor(config(), data, new Set());
  const app = createDaemonApp({ databasePath: join(data, "demesne.sqlite"), processor, agentCli: { which: () => null }, reloadProviders: async () => {
    const { processors, allowed, local } = readyProviders(config(), data, new Set());
    return processor.replaceFromCatalog(processors, allowed, local);
  } });
  cleanup.push(() => app.close());
  const call = async (route: string, body?: unknown) => (await app.fetch(new Request(`http://localhost${route}`, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }))).json() as Promise<Record<string, any>>;

  expect(await call("/healthz")).toMatchObject({ provider: "none", model: "none" });
  expect((await call("/v1/models")).models).toEqual([]);
  const { session } = await call("/v1/sessions", { title: "x" });
  await call(`/v1/sessions/${session.id}/turns`, { content: "Hello", permissionMode: "ask" });
  let turn: Record<string, any> | undefined;
  for (let tries = 0; tries < 100 && turn?.status !== "failed"; tries++) { await Bun.sleep(20); turn = (await call(`/v1/sessions/${session.id}`)).session.turns.at(-1); }
  expect(turn?.status).toBe("failed");
  await expect((async () => { for await (const _ of processor.createTurnInference(false).stream([], [], new AbortController().signal)) { /* drain */ } })()).rejects.toThrow("Nothing is connected to answer yet");

  updateUserConfig(path, { provider: { id: "Own", url: `http://127.0.0.1:${models.port}/v1`, model: "own-model", context_window: 32768, max_output_tokens: 1536 } });
  expect(await call("/v1/providers/reload", {})).toMatchObject({ switched: true, model: "own-model", provider: "Own" });
  expect(await call("/healthz")).toMatchObject({ provider: "Own", model: "own-model" });
  expect((await call("/v1/models")).models.map((model: { id: string }) => model.id)).toEqual(["own-model"]);
  // It took nobody's place, so connecting another later doesn't jump "back" to nothing.
  expect(await call("/v1/providers/reload", {})).toMatchObject({ switched: false, model: "own-model" });
});
