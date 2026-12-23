/** Real Electron check: what you say on a mockup goes to the chat that made
 * it, wherever that chat is. The chat you have open stays open, with what you
 * typed in it; a chat that is working gets the notes when it is done. A
 * version you saved yourself still has its chat, the new version takes the
 * open one's place without the other mockups loading again, and Esc works
 * once you have clicked in a mockup. Run after `bun scripts/prepare-desktop.ts`,
 * under xvfb-run -a. */
import { _electron as electron, type Frame, type Page } from "playwright";
import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import { fixture, eventually } from "../apps/desktop/workspace/test/fixture.ts";

const step = async (line: number, check: () => Promise<boolean>, ms = 10000) => { try { await eventually(check, ms); } catch { throw new Error(`Did not happen: the wait on line ${line}`); } };
const board = (title: string) => `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font:15px system-ui;background:#faf7f2;color:#2b211b;padding:28px}h1{margin:0 0 200px}</style></head><body><h1>${title}</h1><p>Flat white, oat</p><button>Next order</button></body></html>`;
const WHY = { direction: "Calm, for patients booking a visit.", look_at: "The one button.", starts_from: "new", dropped: "Insurance details.",
  walkthrough: [{ what: "A booking page for the clinic's patients.", parts: [{ name: "Times", says: "The free times to pick from." }, { name: "Book button", says: "Books the chosen time." }], why: "One decision on the page." }] };

const heard: { chat: string; text: string }[] = [];
/// The model holds a turn until the check lets it go.
let letGo = () => {};
let held = Promise.resolve();
const hold = () => { held = new Promise<void>((done) => { letGo = done; }); };
const f = await fixture({
  providerId: "fixture", modelId: "foundry-own-chat",
  async listModels() { return [{ id: "foundry-own-chat", provider: "fixture", contextWindow: 262144 }]; },
  async *stream(messages) {
    const at = messages.findLastIndex((message) => message.role === "user"), said = messages[at]?.content;
    const request = typeof said === "string" ? said : JSON.stringify(said ?? ""), first = messages.find((message) => message.role === "user")?.content;
    const after = messages.slice(at + 1).filter((message) => message.role === "tool");
    const id = /\(id ([\w-]+), v\d+\)/.exec(request)?.[1];
    const call = (name: string, input: unknown) => ({ type: "tool_call_delta" as const, index: 0, idDelta: `${name}-${at}-${after.length}`, nameDelta: name, argumentsDelta: JSON.stringify(input) });
    if (after.length || !/foundry|```parts/i.test(request)) {
      if (!after.length) await held;
      yield { type: "text_delta", delta: "Done." }; yield { type: "finish", reason: "stop" }; return;
    }
    if (id) {
      heard.push({ chat: typeof first === "string" ? first : JSON.stringify(first), text: request });
      await held;
      const now = await f.client.foundryGet(id);
      yield call("foundry_save", { id, note: "Notes taken in", source: now.source.replace("<p>", "<p>Changed. "), why: WHY });
    } else yield call("foundry_save", { title: /menu/.test(request) ? "Menu board" : "Orders board", kind: "html", description: "For the counter.", note: "First take", source: board(/menu/.test(request) ? "Menu" : "Orders"), why: WHY });
    yield { type: "finish", reason: "tool_calls" };
  },
});
let desktop: Awaited<ReturnType<typeof electron.launch>> | undefined;
try {
  desktop = await electron.launch({ args: [resolve("apps/desktop/build/app"), ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), `--user-data-dir=${join(f.root, "electron-own-chat")}`, `--workspace=${f.workspace}`, `--server=${f.server.url}`],
    env: { ...f.env, DEMESNE_BUN: process.execPath }, timeout: 30000 });
  const page: Page = await desktop.firstWindow();
  page.setDefaultTimeout(15000);
  await desktop.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.locator("#composer-model").waitFor();
  const editor = page.locator("#composer textarea"), chips = page.locator("#conversation .fd-chip");
  const host = () => page.evaluate(() => (window.demesneInspect?.() as { host?: { session?: string; busy?: boolean } })?.host ?? {});
  const idle = () => step(58, async () => { const now = await host(); return !!now.session && !now.busy; });
  const ask = async (text: string) => { await editor.fill(text); await editor.press("Enter"); };
  await idle(); await page.waitForTimeout(200);

  // One chat makes two mockups; then another chat is opened, with something typed in it.
  await ask("/foundry an orders board for the counter");
  await chips.filter({ hasText: "Orders board" }).waitFor();
  await idle(); await page.waitForTimeout(300);
  await ask("/foundry a menu board to go with it");
  await chips.filter({ hasText: "Menu board" }).waitFor();
  const made = async (title: string) => (await f.client.foundryList()).artifacts.find((item) => item.title === title)!;
  const orders = await made("Orders board"), menu = await made("Menu board"), maker = orders.sessionId!;
  const turns = async (id: string) => (await f.client.getSessionState(id)).session.turns;
  await step(71, async () => (await turns(maker)).at(-1)?.status === "completed");
  await page.locator('[data-action="new-session"]').first().click();
  await step(73, async () => { const now = await host(); return !!now.session && now.session !== maker && !now.busy; });
  await ask("Say hello");
  const other = (await host()).session!;
  await step(76, async () => (await turns(other)).at(-1)?.status === "completed");
  await editor.fill("half a thought about the");

  // Foundry, on the orders board; a version saved by hand has no chat of its own.
  await f.client.foundrySave({ id: orders.id, source: board("Orders today"), baseVersion: 1 });
  await page.locator('[data-action="page-open"][data-args*="foundry"]').first().click();
  await page.locator("#page .fg-card", { hasText: "Orders board" }).locator(".fg-go").click();
  const item = (id: string, version: number) => page.locator(`#page [data-fd="${id}:${version}"]`);
  const frameOf = async (id: string, version: number): Promise<Frame> => (await (await item(id, version).locator("iframe.fd-frame").first().elementHandle())!.contentFrame())!;
  await step(86, async () => (await item(orders.id, 2).getAttribute("class"))!.includes("fd-open"));
  assert.match((await item(orders.id, 2).locator(".fd-chat-go").textContent())!, /Open chat/, "a version you saved yourself still has its chat");
  await step(88, async () => (await frameOf(menu.id, 1)).evaluate(() => { (window as unknown as { kept: boolean }).kept = true; return !!(window as { __demesneNote?: boolean }).__demesneNote; }).catch(() => false));
  await step(89, async () => (await frameOf(orders.id, 2)).evaluate(() => !!(window as { __demesneNote?: boolean }).__demesneNote).catch(() => false));

  // A note, sent while the chat that made it works on something else: it waits in line there.
  const pin = async (version: number, words: string) => {
    const box = (await item(orders.id, version).locator("iframe.fd-frame").first().boundingBox())!;
    await page.mouse.move(box.x + 60, box.y + 30); await page.mouse.move(box.x + 90, box.y + 45, { steps: 3 });
    await page.mouse.click(box.x + 90, box.y + 45);
    await item(orders.id, version).locator(".fn-box input").waitFor();
    await page.keyboard.type(words); await page.keyboard.press("Control+Enter");
  };
  hold();
  await f.client.submitTurn(maker, { content: "Something else first", permissionMode: "ask" });
  await pin(2, "Bigger title");
  // The line at the mockup's foot says it waits, and for which chat (pass 298 A).
  const says = page.locator("#foundry-line .fl-say");
  await step(103, async () => /^Waiting for “.+” to be free 1 note$/.test((await says.textContent()) ?? ""));
  assert.equal(heard.length, 0, "never in the middle of a turn");
  assert.equal((await host()).session, other, "the chat you have open stays open");
  letGo();
  await step(107, async () => heard.length === 1);
  hold(); letGo();
  assert.match(heard[0]!.chat, /orders board/, "they went to the chat that made it");
  assert.match(heard[0]!.text, /Bigger title/);

  // The new version takes the open one's place; the other mockup never loaded again.
  await step(113, async () => (await item(orders.id, 3).getAttribute("class").catch(() => ""))?.includes("fd-open") ?? false);
  assert.equal(await page.locator("#page .fd-ver-pill").textContent(), "v3 of 3");
  assert.ok(await (await frameOf(menu.id, 1)).evaluate(() => (window as unknown as { kept?: boolean }).kept === true), "the other mockup was not loaded again");
  assert.deepEqual((await turns(other)).map((turn) => turn.content), ["Say hello"], "nothing went to the chat you have open");
  console.log("PASS: notes go to the chat that made the mockup, in line behind its turn, and the new version takes its place.");

  // Esc with the keyboard inside the mockup: out of comparing first, then out of the mockup.
  await item(orders.id, 3).getByRole("button", { name: "Compare with v2" }).click();
  await item(orders.id, 3).locator(".fd-wipe").waitFor();
  const press = async () => { await step(122, async () => (await frameOf(orders.id, 3)).evaluate(() => !!(window as { __demesneNote?: boolean }).__demesneNote).catch(() => false)); await item(orders.id, 3).locator("iframe.fd-frame").last().focus(); await page.keyboard.press("Escape"); };
  await press();
  await step(124, async () => await item(orders.id, 3).locator(".fd-wipe").count() === 0);
  assert.equal(await page.locator("#page .fd-open").count(), 1, "still open");
  await press();
  await step(127, async () => await page.locator("#page .fd-open").count() === 0);

  // Back in the chat you had open: what you typed is still there.
  await page.evaluate(() => { if (document.getElementById("desktop-shell")?.classList.contains("sidebar-collapsed")) document.getElementById("desktop-toggle-sidebar")?.click(); });
  await page.locator(`#sidebar-chats [data-args*="${other}"], #sidebar-sessions [data-args*="${other}"]`).first().click();
  await step(132, async () => await page.locator("#page").isHidden());
  assert.equal(await editor.inputValue(), "half a thought about the", "what you typed is still there");
  assert.deepEqual(errors, []);
  console.log("PASS: Esc steps out one thing at a time from inside a mockup, and the open chat kept what you typed.");
} finally {
  await desktop?.close().catch(() => {});
  await f.close();
}
process.exit(0);
