/** The sidebar's Agents list against the real Electron app: an installed
 * agent tool shows under the project, opens its own chat, and answers there.
 * bun scripts/check-agents.ts [dir]; run bun scripts/prepare-desktop.ts first. */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fixture } from "../apps/desktop/workspace/test/fixture.ts";
import { claudeRun, fakeProcess } from "../apps/daemon/test/agent-cli-fakes.ts";

const root = resolve(import.meta.dir, ".."), desktop = join(root, "apps/desktop");
const output = resolve(process.argv[2] ?? "test-results/agents");
mkdirSync(output, { recursive: true });
const { _electron: electron } = await import("playwright");
const runs: string[][] = [];
const sharp = (await import("sharp")).default;
// The tools' own settings, read for "Runs on" (pass 143 B): Codex says gpt-6-astra at medium.
const toolHome = join(output, "tool-home");
mkdirSync(join(toolHome, ".codex"), { recursive: true });
writeFileSync(join(toolHome, ".codex", "config.toml"), 'model = "gpt-6-astra"\nmodel_reasoning_effort = "medium"\n');
const f = await fixture(undefined, { agentCli: {
  which: (command) => command === "claude" || command === "codex" ? `/usr/local/bin/${command}` : null,
  home: toolHome,
  spawn: (argv) => { runs.push(argv); return fakeProcess(claudeRun(argv[argv.indexOf("--session-id") + 1] ?? "s", "The bundle step type-checks twice. Dropping the second pass saves about 40s.")); },
} });
const browser = await electron.launch({ args: [join(desktop, "build/app"), `--user-data-dir=${join(f.root, "electron")}`, `--workspace=${f.workspace}`, `--server=${f.server.url}`], env: { ...f.env, XDG_CONFIG_HOME: join(f.home, ".config") } });
const failures: string[] = [];
const expect = (ok: boolean, what: string) => { if (!ok) failures.push(what); console.log(ok ? "ok  " : "FAIL", what); };
try {
  const page = await browser.firstWindow();
  await page.setViewportSize({ width: 1180, height: 760 });
  const rows = page.locator(".sidebar-housed-row");
  // Pass 217 C: one row of stacked round faces, opened with a click.
  const group = page.locator(".sidebar-agents-group");
  await group.waitFor({ timeout: 20_000 });
  expect((await group.innerText()).includes("2 agents") && await page.locator(".sidebar-agents-stack .agent-face").count() === 2, "the agents fold into one row of two faces");
  expect(await page.locator(".sidebar-agents-stack .agent-face").first().evaluate((node) => getComputedStyle(node).borderRadius === "50%" && getComputedStyle(node).overflow === "hidden"), "the faces are cut round");
  expect(await rows.first().isHidden(), "the rows wait behind the group");
  await page.screenshot({ path: join(output, "agents-folded.png") });
  await group.click();
  await rows.first().waitFor();
  expect(await rows.count() === 2, "two installed agents listed");
  expect(await page.locator("#sidebar-housed .sidebar-housed-row").count() === 2 && await page.locator(".sidebar-project .sidebar-housed-row").count() === 0, "agents sit on their own line at the bottom, not under a project");
  expect((await rows.first().innerText()).includes("Claude Code") && (await rows.first().getAttribute("aria-label"))?.includes("ready") === true, "Claude Code is ready");
  await page.screenshot({ path: join(output, "agents-listed.png") });
  await rows.first().click();
  await page.waitForFunction(() => document.querySelector(".sidebar-housed-row.on") !== null, undefined, { timeout: 10_000 });
  expect(true, "clicking it opens its chat");
  const editor = page.locator("#composer [contenteditable], #composer textarea, [contenteditable='true']").first();
  await editor.click();
  await page.keyboard.type("Check why the macOS build is slow");
  await page.keyboard.press("Enter");
  await page.getByText("Dropping the second pass").first().waitFor({ timeout: 20_000 });
  expect(runs.length === 1 && runs[0]!.includes("--session-id"), "the message ran Claude Code once, in a new session of its own");
  expect(await page.locator(".sidebar-session", { hasText: "Claude Code" }).count() === 0, "its chat isn't listed again among the chats");
  await page.screenshot({ path: join(output, "agent-answered.png") });
  // Today (pass 299 A): the agent's chat shows on the day's record, under what was worked on.
  await page.locator('.sidebar-nav [data-args*=\'"today"\']').click();
  await page.locator("#page .dr-sec", { hasText: "Worked on" }).waitFor({ timeout: 10_000 }).catch(() => {});
  expect(await page.locator("#page .dr-sec", { hasText: "Worked on" }).locator(".dr-row", { hasText: "The bundle step type-checks twice" }).count() === 1, "Today lists the agent's chat under Worked on, with its answer");
  expect(await page.locator("#page .dr-sum").count() === 1 && (await page.locator("#page .dr-sum").innerText()).includes("1 chat"), "the summary counts the chat");
  await page.screenshot({ path: join(output, "today.png") });
  const noise = new Uint8Array(3200 * 2000 * 3).map(() => Math.floor(Math.random() * 256));
  const big = await sharp(noise, { raw: { width: 3200, height: 2000, channels: 3 } }).png({ compressionLevel: 0 }).toBuffer();
  // The same big screenshot attaches to a chat message (it used to hit the window's 260 KB request limit).
  await page.locator(".sidebar-housed-row").first().click();
  await page.locator("#attach-input").setInputFiles({ name: "big.png", mimeType: "image/png", buffer: big });
  await page.waitForFunction(() => { const row = document.getElementById("attach-row"); return !!row && !row.hidden && row.querySelector("img") !== null; }, undefined, { timeout: 20_000 }).catch(() => {});
  expect(await page.locator("#attach-row img").count() === 1, "a big screenshot attaches to a chat");
} finally {
  await browser.close();
  await f.close?.();
}
if (failures.length) { console.error(`${failures.length} failed`); process.exit(1); }
console.log("agents check passed");
