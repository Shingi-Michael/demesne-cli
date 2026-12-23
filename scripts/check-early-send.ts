/** Real Electron check: what you type the moment the window shows, before it
 * has its first chat, stays; and Enter pressed that early sends it once the
 * chat is there. The words go in as soon as the composer is on screen, which
 * is before the interface has loaded: then nothing listens yet, so an Enter is
 * only a new line in the field.
 * Run bun scripts/prepare-desktop.ts first (Linux: xvfb-run -a). */
import { _electron as electron, type Page } from "playwright";
import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import { fixture } from "../apps/desktop/workspace/test/fixture.ts";

const f = await fixture({
  providerId: "fixture", modelId: "early", contextCapacity: 262144, maxOutputTokens: 4096,
  async listModels() { return [{ id: "early", provider: "fixture", contextWindow: 262144 }]; },
  async *stream() { yield { type: "text_delta", delta: "Read it." }; yield { type: "finish", reason: "stop" }; },
});
const desktop = await electron.launch({ args: [...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), resolve("apps/desktop/build/app"), `--user-data-dir=${join(f.root, "electron-early")}`, `--workspace=${f.workspace}`, `--server=${f.server.url}`],
  env: { ...f.env, DEMESNE_BUN: process.execPath }, timeout: 30000 });
/// Opens the window again with `text` in the composer from the moment it shows.
async function openTyping(win: Page, text: string) {
  await win.evaluate((text) => sessionStorage.setItem("early", text), text);
  await win.reload();
  await win.waitForFunction(() => Boolean((window.demesneInspect?.() as { host: { session?: string } } | undefined)?.host.session));
  assert.equal(await win.evaluate(() => sessionStorage.getItem("early-state")), "none", "typed before the window had its chat");
}
try {
  const win = await desktop.firstWindow();
  win.setDefaultTimeout(15000);
  await win.locator("textarea").waitFor();
  await win.addInitScript(() => {
    const text = sessionStorage.getItem("early");
    if (!text) return;
    sessionStorage.removeItem("early");
    const watch = new MutationObserver(() => {
      const app = document.getElementById("app"), field = document.querySelector<HTMLTextAreaElement>("#composer textarea");
      if (!app || app.hidden || !field) return;
      watch.disconnect();
      sessionStorage.setItem("early-state", (window.demesneInspect?.() as { host: { session?: string } } | undefined)?.host.session ?? "none");
      field.focus();
      field.value = text;
      field.dispatchEvent(new InputEvent("input", { bubbles: true, data: text }));
    });
    watch.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden"] });
  });

  await openTyping(win, "Read the notes");
  await win.waitForTimeout(500);
  assert.equal(await win.locator("textarea").inputValue(), "Read the notes");
  console.log("PASS: words typed while the window opens its first chat stay in the composer.");

  await openTyping(win, "Read the notes\n");
  await win.locator("#conversation .turn").filter({ hasText: "Read it." }).waitFor();
  assert.equal(await win.locator("#conversation .turn").count(), 1);
  assert.equal(await win.locator("textarea").inputValue(), "");
  console.log("PASS: Enter pressed that early sends the message once the chat is there.");
} finally { await desktop.close(); await f.close(); }
