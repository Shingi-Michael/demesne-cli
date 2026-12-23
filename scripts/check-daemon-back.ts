/// The daemon behind the window dies while a chat is open (a crash, a kill). The window notices by itself,
/// starts it again, keeps the chat and what you typed, and the next message goes. One silver pill at the foot
/// of the sidebar says so, and when the daemon isn't started for you, it has Start.
///   bun scripts/prepare-desktop.ts && xvfb-run -a bun scripts/check-daemon-back.ts [outdir]
import { _electron as electron, type Page } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const output = resolve(process.argv[2] ?? join(tmpdir(), "demesne-daemon-back"));
mkdirSync(output, { recursive: true });
const root = mkdtempSync(join(tmpdir(), "demesne-daemon-back-")), workspace = join(root, "work"), data = join(root, "data");
mkdirSync(workspace); mkdirSync(join(root, ".demesne"));
// Its own home, so it starts its own daemon, on the built-in test model.
const port = 20000 + Math.floor(Math.random() * 20000);
const config = (autoStart: "prompt" | "never") => Bun.write(join(root, ".demesne", "config.toml"), `data_dir = ${JSON.stringify(data)}\n[daemon]\nport = ${port}\nauto_start = "${autoStart}"\n`);
await config("prompt");
const launch = () => electron.launch({
  args: ["--no-sandbox", "--force-device-scale-factor=2", resolve("apps/desktop/build/app"), `--user-data-dir=${join(root, "electron")}`, `--workspace=${workspace}`],
  env: { ...process.env, HOME: root, DEMESNE_BUN: process.execPath } as Record<string, string>, timeout: 30_000,
});
let app = await launch();
/// Every pill the window shows, as it shows it.
const watchPills = (win: Page) => win.evaluate(() => {
  const said: string[] = (window as unknown as { said: string[] }).said = [];
  new MutationObserver((changes) => { for (const change of changes) for (const node of change.addedNodes) if (node instanceof HTMLElement && node.matches(".seat-pill")) said.push(node.innerText.replace(/\s+/g, " ").trim()); })
    .observe(document.body, { childList: true, subtree: true });
});
const said = (win: Page) => win.evaluate(() => (window as unknown as { said: string[] }).said);
const daemonPid = () => { try { return Number(/\d+/.exec(readFileSync(join(data, "daemon.pid"), "utf8"))?.[0]) || 0; } catch { return 0; } };
const alive = (pid: number) => { try { process.kill(pid, 0); return pid > 0; } catch { return false; } };
try {
  const win = await app.firstWindow();
  win.setDefaultTimeout(12_000);
  await win.locator("#composer-model").waitFor();
  const editor = win.locator("textarea").first();
  await editor.fill("first message");
  await editor.press("Enter");
  await win.locator("#conversation .turn").first().waitFor();
  const first = daemonPid();
  assert(alive(first), `the app started its daemon (${first})`);
  await watchPills(win);

  await editor.fill("typed before it died");
  process.kill(first, "SIGKILL");
  const started = Date.now();
  while (!(alive(daemonPid()) && daemonPid() !== first)) { assert(Date.now() - started < 15_000, "the window starts the daemon again by itself"); await Bun.sleep(100); }
  await win.locator(".seat-pill.stays:not(.leaving)").waitFor({ state: "detached" });
  await Bun.sleep(1500);
  await win.screenshot({ path: join(output, "back.png") });
  assert.equal(await editor.inputValue(), "typed before it died", "what you typed is still there");
  assert.equal(await win.locator("#conversation .turn").count(), 1, "the chat is the same one");
  assert.equal(await win.locator("#banner").isHidden(), true, "no banner over the chat");
  assert.deepEqual((await said(win)).filter((words) => words !== "Starting Demesne again"), [], "nothing else is said about it");
  console.log(`PASS: the window noticed its daemon was gone and had it back ${((Date.now() - started - 1500) / 1000).toFixed(1)} s later, with the chat and the typed words kept.`);

  // Killed again, and a message sent at once, before the window could notice: three times, as the first request
  // after a kill either is refused or finds its open connection cut.
  for (let turns = 2; turns <= 4; turns++) {
    const words = turns === 2 ? "typed before it died" : `message ${turns}`;
    if (turns > 2) await editor.fill(words);
    process.kill(daemonPid(), "SIGKILL");
    await editor.press("Enter");
    await win.locator("#conversation .turn").nth(turns - 1).waitFor();
    assert.match(await win.locator("#conversation .turn").nth(turns - 1).innerText(), new RegExp(words));
    await Bun.sleep(300);
    assert.equal(await win.locator("#conversation .turn").count(), turns, "the message is sent once");
    await win.waitForFunction(() => !document.querySelector<HTMLTextAreaElement>("textarea")?.value);
  }
  await win.screenshot({ path: join(output, "sent.png") });
  console.log("PASS: a message sent the moment the daemon died still goes, once.");

  // Not started for you: the pill has Start, and what you send waits above the composer.
  await app.close();
  await config("never");
  process.kill(daemonPid());
  while (alive(daemonPid())) await Bun.sleep(50);
  app = await launch();
  const again = await app.firstWindow();
  again.setDefaultTimeout(12_000);
  const pill = again.locator(".seat-pill.stays:not(.leaving)"), start = pill.locator(".pill-act");
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1470, 956));
  await again.locator("#sidebar-theme").click();
  await start.click();
  await pill.waitFor({ state: "detached" });
  await again.locator(".sidebar-session").filter({ hasText: "Request accepted" }).first().click();
  await again.locator("#conversation .turn").nth(3).waitFor();
  await watchPills(again);
  process.kill(daemonPid(), "SIGKILL");
  await start.waitFor();
  assert.match(await pill.innerText(), /^Demesne stopped\s+Start$/);
  const seat = (await pill.boundingBox())!, bar = (await again.locator("#desktop-sidebar").boundingBox())!, foot = (await again.locator(".sidebar-release").boundingBox())!;
  assert(seat.x >= bar.x && seat.x + seat.width <= bar.x + bar.width && seat.y + seat.height <= foot.y + 1, "the pill sits at the foot of the sidebar");
  const agents = await again.locator("#sidebar-housed").boundingBox();
  assert(!agents || agents.y + agents.height <= seat.y, "and covers no row of it");
  const box = again.locator("textarea").first();
  await box.fill("try it on a slow phone");
  await box.press("Enter");
  await box.fill("typed while it was away");
  const waiting = again.locator("#queue-label");
  await waiting.waitFor();
  assert.match(await waiting.innerText(), /try it on a slow phone\s+sends when Demesne is back/);
  assert.equal(await again.locator("#conversation .turn").count(), 4, "it hasn't gone yet");
  await Bun.sleep(700);
  await again.screenshot({ path: join(output, "stopped.png") });
  // The other theme, for the picture only: choosing one is saved by the daemon.
  await again.evaluate(() => { document.documentElement.dataset.theme = "demesne-light"; });
  await Bun.sleep(300);
  await again.screenshot({ path: join(output, "stopped-light.png") });
  await again.evaluate(() => { document.documentElement.dataset.theme = "demesne"; });
  // Taken back into the composer, ahead of what was typed since, and sent again.
  await waiting.locator(".held-words").click();
  await waiting.waitFor({ state: "hidden" });
  assert.equal(await box.inputValue(), "try it on a slow phone\n\ntyped while it was away");
  await box.fill("try it on a slow phone");
  await box.press("Enter");
  await box.fill("typed while it was away");
  await waiting.waitFor();
  await start.click();
  await again.locator("#conversation .turn").nth(4).waitFor();
  await pill.waitFor({ state: "detached" });
  await Bun.sleep(800);
  assert.equal(await again.locator("#conversation .turn").count(), 5, "it goes once");
  assert.match(await again.locator("#conversation .turn").nth(4).innerText(), /try it on a slow phone/);
  assert.equal(await box.inputValue(), "typed while it was away", "the words typed since stay");
  assert.equal(await waiting.isHidden(), true);
  assert.deepEqual((await said(again)).filter((words) => !/^(Demesne stopped Start|Starting Demesne again)$/.test(words)), [], "nothing else is said about it");
  await again.screenshot({ path: join(output, "started.png") });
  console.log("PASS: with auto_start = \"never\" the pill has Start; a message sent meanwhile waits, can be changed, and goes once.");
} catch (error) {
  const win = app.windows()[0];
  await win?.screenshot({ path: join(output, "failure.png") }).catch(() => {});
  console.error("pills:", win ? await said(win).catch(() => []) : []);
  throw error;
} finally {
  await app.close().catch(() => {});
  const last = daemonPid();
  if (alive(last)) process.kill(last);
}
process.exit(0);
