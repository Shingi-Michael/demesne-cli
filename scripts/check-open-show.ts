/** Real Electron check (pass 210 A, pass 286 A): show puts the app being built
 * (live) on the right as just the picture, no buttons; resting on it floats a
 * bigger copy over the chat, a click fills the window, and the card goes once
 * you send your next message. A picture from the project goes to the file
 * preview. The chat keeps the keyboard and never scrolls. */
import { _electron as electron, type Page } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fixture } from "../apps/desktop/workspace/test/fixture.ts";

// The app being built: a page on a local port.
const app = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("<!doctype html><title>Roaster</title><body style=\"margin:0;font:48px system-ui;background:#f3efe6\"><h1 style=\"padding:40px\">Roaster pricing</h1><p style=\"padding:0 40px\">Three plans, one page.</p></body>", { headers: { "content-type": "text/html" } }) });
const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const f = await fixture({
  providerId: "fixture", modelId: "open-show",
  async listModels() { return [{ id: "open-show", provider: "fixture", contextWindow: 262144 }]; },
  async *stream(messages, tools) {
    const at = messages.findLastIndex(message => message.role === "user");
    const request = messages[at]?.content ?? "";
    const current = messages.slice(at + 1).filter(message => message.role === "tool");
    if (!current.length && !/thanks/.test(request)) {
      assert(tools.some(tool => tool.name === "show"), "show is offered in a chat you're in");
      assert(tools.some(tool => tool.name === "open"), "open is offered in a chat you're in");
      const input = /picture/.test(request) ? { path: "design.png" } : { url: `http://127.0.0.1:${app.port}/`, title: "Roaster pricing" };
      yield { type: "tool_call_delta" as const, index: 0, idDelta: `show-${at}`, nameDelta: "show", argumentsDelta: JSON.stringify(input) };
      yield { type: "finish", reason: "tool_calls" }; return;
    }
    yield { type: "text_delta", delta: "It's on the right." };
    yield { type: "finish", reason: "stop" };
  },
});
writeFileSync(join(f.workspace, "design.png"), pixel);
let desktop: Awaited<ReturnType<typeof electron.launch>> | undefined, page: Page | undefined;
const output = resolve("test-results/desktop");
mkdirSync(output, { recursive: true });
try {
  desktop = await electron.launch({ args: [resolve("apps/desktop/build/app"), `--user-data-dir=${join(f.root, "electron-open-show")}`, `--workspace=${f.workspace}`, `--server=${f.server.url}`],
    env: { ...f.env, DEMESNE_BUN: process.execPath }, timeout: 30000 });
  page = await desktop.firstWindow();
  page.setDefaultTimeout(10000);
  await desktop.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1400, 900));
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.locator("#composer-model").waitFor();
  const editor = page.locator("textarea");
  const send = async (text: string) => {
    await page!.waitForFunction(() => !(window.demesneInspect?.() as { host?: { busy?: boolean } })?.host?.busy);
    await page!.waitForTimeout(200);
    await editor.fill(text); await editor.press("Enter");
  };
  await send("show me the app");
  const card = page.locator('#cards [data-card="shown"]');
  await card.waitFor();
  const box = card.locator(".sh-box");
  assert.equal(await box.getAttribute("data-name"), "Roaster pricing");
  assert.equal(await card.locator("button").count(), 0, "no buttons on the picture");
  assert.equal(await card.locator(".sh-live").count(), 1, "a live dot");
  assert.equal(await card.locator(`iframe[src="http://127.0.0.1:${app.port}/"]`).count(), 1, "the app runs live in the card");
  await page.locator("#conversation .turn").filter({ hasText: "It's on the right." }).waitFor();
  assert.equal(await page.evaluate(() => document.activeElement?.tagName), "TEXTAREA", "the chat keeps the keyboard");
  const rect = (await box.boundingBox())!;
  assert(Math.abs(rect.width / rect.height - 1.6) < 0.05, `a 16:10 picture (${rect.width}×${rect.height})`);
  const column = (await page.locator("#cards").boundingBox())!;
  assert(rect.width > column.width - 30, `edge to edge in the column (${rect.width} of ${column.width})`);
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(output, "open-show-live.png") });
  console.log("PASS: show puts the running app live on the right as just the picture, 16:10, no buttons, and the chat keeps the keyboard.");
  // Resting on it floats a bigger copy over the chat; the column doesn't move.
  const before = (await box.boundingBox())!;
  await box.hover();
  const peek = page.locator(".sh-peek");
  await peek.waitFor();
  await page.waitForTimeout(400);
  const big = (await peek.boundingBox())!;
  assert(big.width >= 600, `the copy is bigger (${big.width})`);
  const now = (await box.boundingBox())!;
  assert(Math.abs(big.x + big.width - (now.x + now.width)) < 2, "its right edge on the card's");
  assert.deepEqual(now, before, "the card stays where it was");
  await page.screenshot({ path: join(output, "open-show-peek.png") });
  await page.mouse.move(300, 300);
  await peek.waitFor({ state: "detached" });
  console.log("PASS: resting on it floats a bigger copy over the chat, and it goes when the pointer leaves.");
  // A click fills the window, live; Esc comes back.
  await box.click();
  const look = page.locator(".sh-look");
  await look.waitFor();
  assert.equal(await look.locator(`iframe[src="http://127.0.0.1:${app.port}/"]`).count(), 1, "the live page fills the window");
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(output, "open-show-look.png") });
  await page.keyboard.press("Escape");
  await look.waitFor({ state: "detached" });
  console.log("PASS: a click fills the window with the live page, and Esc comes back.");
  // A picture goes to the file preview, and the app's card goes with the next message.
  await send("show the picture");
  await page.locator('#cards [data-card="file-preview"]').waitFor();
  await card.waitFor({ state: "detached" });
  await page.screenshot({ path: join(output, "open-show-file.png") });
  console.log("PASS: a file shows in the file preview card, and the picture card goes with your next message.");
  // Shown again, then any next message takes it away.
  await send("show me the app");
  await card.waitFor();
  await page.locator('#cards [data-card="file-preview"]').waitFor({ state: "detached" });
  await send("thanks");
  await card.waitFor({ state: "detached" });
  console.log("PASS: the picture card goes once you send your next message.");
  assert.deepEqual(errors, []);
} catch (error) {
  if (page) await page.screenshot({ path: join(output, "open-show-failure.png") }).catch(() => {});
  throw error;
} finally {
  await desktop?.close();
  await f.close();
  app.stop(true);
}
