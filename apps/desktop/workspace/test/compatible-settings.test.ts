import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig, updateUserConfig } from "@demesne/config";
import { compatibleSettings } from "../compatible-settings.ts";
import { ProviderAccounts } from "../providers.ts";

const roots: string[] = [];
afterEach(() => { for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true }); });
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "compatible-key-")); roots.push(root);
  const path = join(root, "config.toml");
  const args = { key: "new:compatible", apiKey: "fixture-key-not-real", url: "https://api.openai.com/v1", model: "chat-fixture", remember: true };
  const fetcher = (async (url, init) => {
    expect(String(url)).toBe(`${args.url}/models`);
    expect(init?.redirect).toBe("manual");
    expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${args.apiKey}`);
    return Response.json({ data: [{ id: args.model, context_length: 8192 }] });
  }) as typeof fetch;
  const settings = (overrides = {}, save = false, useFetch = fetcher, signal = new AbortController().signal) => compatibleSettings(path, { ...args, ...overrides }, save, signal, useFetch);
  const config = () => loadConfig({ userConfigPath: path, includeProject: false, env: {} }).config;
  return { args, path, config, settings, accounts: new ProviderAccounts({ configPath: path, dataDirectory: root, open: async () => {} }) };
}

test("checks without saving, explicitly connects OpenAI as first provider, then replaces and removes its key", async () => {
  const { args, path, config, settings, accounts } = fixture();
  expect(await settings()).toEqual({ models: [{id: args.model}] });
  expect(existsSync(path)).toBe(false);
  await expect(settings({ remember: false }, true)).rejects.toThrow("locally");
  await settings({}, true);
  expect(statSync(path).mode & 0o777).toBe(0o600);
  expect(config().provider).toMatchObject({ url: args.url, id: "OpenAI", model: args.model, apiKey: args.apiKey, allowedModels: [args.model], contextWindow: 8192 });
  expect(JSON.stringify(await accounts.list("OpenAI"))).not.toContain(args.apiKey);
  const old = args.apiKey; args.apiKey = "replacement-fixture-key";
  await settings({ key: "provider" }, true);
  expect(config().provider.apiKey).toBe(args.apiKey);
  const env = { DEMESNE_PROVIDER_URL: "https://other.example/v1" };
  expect(loadConfig({ userConfigPath:path, includeProject:false, env }).config.provider.apiKey).toBeUndefined();
  expect(loadConfig({ userConfigPath:path, includeProject:false, env:{ ...env, DEMESNE_API_KEY:"different-fixture" } }).config.provider.apiKey).toBe("different-fixture");
  expect(readFileSync(path + ".bak", "utf8")).not.toContain(old);
  await accounts.signOut("provider");
  expect(config().provider.apiKey).toBeUndefined();
  expect(readFileSync(path + ".bak", "utf8")).not.toContain(args.apiKey);
});

test("adding a compatible endpoint keeps the existing primary and rejects editing its destination", async () => {
  const { args, path, config, settings } = fixture();
  updateUserConfig(path, { provider: { id: "Existing", url: "http://127.0.0.1:1234/v1", model: "existing", context_window: 4096, max_output_tokens: 1024, api_key: "unrelated-fixture-key" } });
  args.url = "https://gateway.example/api/v1";
  const primary = config().provider;
  await settings({}, true);
  expect(config().provider).toEqual(primary);
  expect(config().additionalProviders?.compatible).toMatchObject({ url: args.url, id: "gateway.example", apiKey: args.apiKey });
  await expect(settings()).rejects.toThrow("already has a row");
  await expect(settings({ key: "compatible", url: "https://another.example/v1" })).rejects.toThrow("provider changed");
});

test("invalid destinations, redirects, rejected credentials and cancellation do not save or echo secrets", async () => {
  const {args, path, settings} = fixture();
  let attempted = 0;
  const reject = (async () => { attempted++; throw new Error("unexpected transport"); }) as unknown as typeof fetch;
  for (const url of ["http://notlocal.example/v1", "https://name:password@host.example/", "https://host.example/v1?token=secret", "https://host.example/v1#fragment"]) {
    await expect(settings({url}, true, reject)).rejects.toThrow();
  }
  expect(attempted).toBe(0);
  for (const status of [302, 401]) {
    const transport = (async () => new Response(args.apiKey, { status, headers: {location:"https://elsewhere.example"} })) as unknown as typeof fetch;
    await expect(settings({}, true, transport)).rejects.toThrow(/^Could not list models\./);
  }
  const controller = new AbortController();
  await expect(settings({}, true, (async () => {controller.abort(); return Response.json({data:[{id:args.model}]});}) as unknown as typeof fetch, controller.signal)).rejects.toThrow();
  expect(existsSync(path)).toBe(false);
});
