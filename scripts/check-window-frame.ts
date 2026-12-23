/** Real Electron check for the frame around the chat: a folded sidebar opens
 * for Settings and folds again after it, the window starts in the look you
 * left (look.ts) even before the app is up, and a start that fails says which
 * file and why instead of only that the backend exited. */
import { _electron as electron, type Page } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fixture } from "../apps/desktop/workspace/test/fixture.ts";

const f = await fixture({
  providerId: "fixture", modelId: "window-frame",
  async listModels() { return [{ id: "window-frame", provider: "fixture", contextWindow: 262144 }]; },
  async *stream() { yield { type: "text_delta", delta: "ok" }; yield { type: "finish", reason: "stop" }; },
});
let desktop: Awaited<ReturnType<typeof electron.launch>> | undefined, page: Page | undefined;
const output = resolve("test-results/desktop");
mkdirSync(output, { recursive: true });
try {
  const executable = process.argv[2];
  desktop = await electron.launch({ ...(executable ? { executablePath: resolve(executable) } : {}),
    args: [...(executable ? [] : [resolve("apps/desktop/build/app")]), `--user-data-dir=${join(f.root, "electron-frame")}`, `--workspace=${f.workspace}`, `--server=${f.server.url}`],
    env: { ...f.env, DEMESNE_BUN: process.execPath }, timeout: 30000 });
  page = await desktop.firstWindow();
  page.setDefaultTimeout(10000);
  await page.locator("#composer-model").waitFor();

  // Folded, Settings still has its list of pages and a way back; the fold you chose comes back after it.
  const shell = page.locator("#desktop-shell"), folded = () => shell.evaluate(el => el.classList.contains("sidebar-collapsed"));
  await page.locator("#desktop-toggle-sidebar").click();
  assert.equal(await folded(), true);
  await page.locator(".sidebar-rail [data-tip='Settings']").click();
  await page.locator("#settings-nav .st-nav").first().waitFor();
  assert.equal(await folded(), false, "Settings unfolds the sidebar");
  assert.equal(await page.evaluate(() => localStorage.getItem("demesne-sidebar-collapsed")), "true", "without saving it");
  await page.locator(".st-back").click();
  assert.equal(await folded(), true, "leaving folds it again");
  await page.locator("#desktop-toggle-sidebar").click();

  // A picked theme is there before the app is: the page is stopped at its own scripts, so only look.ts has run.
  await page.locator(".sidebar-settings").click();
  await page.locator("#settings-nav .st-nav", { hasText: "Appearance" }).click();
  await page.locator(".ap-card", { hasText: "Dracula" }).click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === "dracula");
  await page.route("**/frontend.js", route => route.abort());
  await page.reload();
  assert.deepEqual(await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, look: document.documentElement.dataset.appearance, ink: document.documentElement.style.getPropertyValue("--ink") !== "" })), { theme: "dracula", look: "dark", ink: true });
  await page.screenshot({ path: join(output, "frame-start.png") });
  await page.unroute("**/frontend.js");
  await desktop.close();

  // A settings file it can't read: the window says which one, and what is wrong in it.
  const config = join(f.home, ".demesne", "config.toml"), kept = readFileSync(config, "utf8");
  writeFileSync(config, `${kept}\n[mcp_servers.github]\ncommand = "npx"\n`);
  desktop = await electron.launch({ ...(executable ? { executablePath: resolve(executable) } : {}),
    args: [...(executable ? [] : [resolve("apps/desktop/build/app")]), `--user-data-dir=${join(f.root, "electron-frame")}`, `--workspace=${f.workspace}`, `--server=${f.server.url}`],
    env: { ...f.env, DEMESNE_BUN: process.execPath }, timeout: 30000 });
  page = await desktop.firstWindow();
  await page.locator("#desktop-error:not([hidden])").waitFor({ timeout: 15000 });
  const said = await page.locator("#desktop-error-message").innerText();
  assert(said.startsWith(`${config}: unknown key "mcp_servers"`), said);
  await page.screenshot({ path: join(output, "frame-error.png") });
  writeFileSync(config, kept);
  await page.locator("#desktop-retry").click();
  await page.locator("#composer-model").waitFor({ timeout: 15000 });
  console.log("PASS: Settings from a folded sidebar, the look before the app, a start that fails says why, and Try again.");
} catch (error) {
  if (page) await page.screenshot({ path: join(output, "window-frame-failure.png") }).catch(() => {});
  throw error;
} finally {
  await desktop?.close().catch(() => {});
  await f.close();
}
