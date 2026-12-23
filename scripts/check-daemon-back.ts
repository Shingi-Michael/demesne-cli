/// The daemon behind the window dies while a chat is open (a crash, a kill). The window notices by itself,
/// starts it again, keeps the chat and what you typed, and the next message goes.
///   bun scripts/prepare-desktop.ts && xvfb-run -a bun scripts/check-daemon-back.ts [outdir]
import { _electron as electron } from "playwright";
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
await Bun.write(join(root, ".demesne", "config.toml"), `data_dir = ${JSON.stringify(data)}\n[daemon]\nport = ${port}\n`);
const app = await electron.launch({
  args: ["--no-sandbox", resolve("apps/desktop/build/app"), `--user-data-dir=${join(root, "electron")}`, `--workspace=${workspace}`],
  env: { ...process.env, HOME: root, DEMESNE_BUN: process.execPath } as Record<string, string>, timeout: 30_000,
});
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

  await editor.fill("typed before it died");
  process.kill(first, "SIGKILL");
  const started = Date.now();
  while (!(alive(daemonPid()) && daemonPid() !== first)) { assert(Date.now() - started < 15_000, "the window starts the daemon again by itself"); await Bun.sleep(100); }
  await win.waitForFunction(() => document.querySelector<HTMLElement>("#banner")?.hidden !== false);
  await Bun.sleep(1500);
  await win.screenshot({ path: join(output, "back.png") });
  assert.equal(await editor.inputValue(), "typed before it died", "what you typed is still there");
  assert.equal(await win.locator("#conversation .turn").count(), 1, "the chat is the same one");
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
} finally {
  await app.close().catch(() => {});
  const last = daemonPid();
  if (alive(last)) process.kill(last);
}
process.exit(0);
