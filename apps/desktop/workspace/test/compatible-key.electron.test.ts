import { expect, test } from "bun:test";
import { join, resolve } from "node:path";
import { _electron } from "playwright";
import { loadConfig } from "@demesne/config";
import { fixture } from "./fixture.ts";

// Run against a desktop prepared by scripts/prepare-desktop.ts. No personal config or real provider.
test.skipIf(process.env.DEMESNE_KEY_E2E !== "1")("connect and remove an OpenAI-compatible key through Accounts", async () => {
  const f = await fixture(), secret = "fixture-not-a-real-credential", model = "fixture-chat-model";
  let checks = 0;
  const endpoint = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch(req) {
    if (new URL(req.url).pathname !== "/v1/models" || req.headers.get("Authorization") !== `Bearer ${secret}`) return new Response(null, {status:401});
    checks++; return Response.json({data:[{id:model}]});
  } });
  const dir = resolve(import.meta.dir, "../../build/app");
  const app = await _electron.launch({ args:[dir, `--workspace=${f.workspace}`, `--server=${f.server.url}`, `--user-data-dir=${join(f.root,"electron")}`], env:{ ...f.env, XDG_CONFIG_HOME:join(f.home,".config"), DEMESNE_BUN:process.execPath } });
  try {
    const page = await app.firstWindow(); page.setDefaultTimeout(10000);
    await page.locator("#app:not([hidden])").waitFor({timeout:20000});
    await page.locator(".sidebar-settings:visible").first().click();
    await page.locator(".st-nav").filter({hasText:"Accounts"}).click();
    await page.locator('[data-action="compatible-open"]').first().click();
    const url = page.getByLabel("Base URL",{exact:true}), key = page.getByLabel("OpenAI-compatible API key",{exact:true});
    expect(await url.inputValue()).toBe("https://api.openai.com/v1");
    await key.fill("unsaved-fixture"); await url.fill(`${endpoint.url.href}v1`);
    expect(await key.inputValue()).toBe("");
    await key.fill(secret); await page.getByRole("button",{name:"Check key",exact:true}).click();
    await page.getByText("Model list received.",{exact:false}).waitFor();
    expect(await page.locator(".st-google select").inputValue()).toBe(model);
    const save = page.getByRole("button",{name:"Save & connect"});
    expect(await save.isDisabled()).toBe(true);
    if (process.env.DEMESNE_KEY_SCREENSHOT) await page.locator(".st-google").screenshot({path:process.env.DEMESNE_KEY_SCREENSHOT,scale:"css"});
    await page.locator('.st-google input[type="checkbox"]').check(); await save.click();
    await page.getByRole("button",{name:"Manage API key",exact:true}).waitFor();
    const config = () => loadConfig({userConfigPath:join(f.home,".demesne/config.toml"),includeProject:false,env:{}}).config;
    expect(config().provider).toMatchObject({apiKey:secret,model}); expect(checks).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(await page.evaluate(() => (window as any).demesneInspect()))).not.toContain(secret);
    const remove = page.getByRole("button",{name:"Remove saved key",exact:true}); await remove.click(); await remove.waitFor({state:"detached"});
    expect(config().provider.apiKey).toBeUndefined();
  } finally { await app.close(); endpoint.stop(true); await f.close(); }
}, 45000);
