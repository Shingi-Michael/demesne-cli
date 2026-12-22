/** Memory against the real Electron app (pass 291): after a night's tidy the
 * first chat shows the morning pill, which lists what changed and can put it
 * back; Settings › Memory shows both halves with where each line came from,
 * unfolds the tidy, changes a line's words and forgets one.
 * bun scripts/check-memory-page.ts [dir]; run bun scripts/prepare-desktop.ts first (Linux: xvfb-run -a). */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { fixture } from "../apps/desktop/workspace/test/fixture.ts";
import { tidyHalf } from "../apps/daemon/src/dream.ts";
import { memoryFile, readMemory } from "../apps/daemon/src/memory.ts";

const root = resolve(import.meta.dir, ".."), desktop = join(root, "apps/desktop");
const output = resolve(process.argv[2] ?? "test-results/memory-page");
mkdirSync(output, { recursive: true });
const { _electron: electron } = await import("playwright");

const f = await fixture(undefined, { workspaceName: "slow-pour" });
// fixture() keeps its "About you" half in its own home (memoryHome).
const you = memoryFile("you", undefined, f.home)!, project = memoryFile("project", f.workspace)!;
const half = (path: string, title: string, lines: string[]) => { mkdirSync(join(path, ".."), { recursive: true }); writeFileSync(path, `# ${title}\n\n${lines.map((line) => `- ${line}`).join("\n")}\n`); };
half(you, "About you", ["Skip the summary at the end (Tidy the checkout styles, 2026-12-02)", "Ask before pushing to any branch (Ship the gift cards, 2026-12-04)", "Writes British English (2026-12-09)"]);
half(project, "This project", [
  "Keep pull requests small (2026-12-02)", "Roast day moves to Thursday from tomorrow (2026-12-18)", "Tests run with vitest (2026-12-01)",
  "One change per PR, please (Ship the gift cards, 2026-12-09)", "Uses bun, not npm (Fix the checkout test, 2026-12-01)", "Prices are stored in pence (2026-12-08)",
]);
const reply = JSON.stringify({ changes: [
  { kind: "merge", lines: [1, 4], text: "Prefers small PRs, one change each" },
  { kind: "date", line: 2, text: "Roast day moved to Thursday from 19 Dec 2026" },
  { kind: "drop", line: 3, why: "package.json runs bun test" },
] });
const untidied = readFileSync(project, "utf8");
assert(await tidyHalf(project, "project", async () => reply, new Date(Date.now() - 4 * 3_600_000), f.workspace), "last night's tidy ran");
const tidied = readFileSync(project, "utf8");

const app = await electron.launch({ args: [join(desktop, "build/app"), `--user-data-dir=${join(f.root, "electron")}`, `--workspace=${f.workspace}`, `--server=${f.server.url}`], env: { ...f.env, XDG_CONFIG_HOME: join(f.home, ".config") } });
try {
  const page = await app.firstWindow();
  await page.setViewportSize({ width: 1280, height: 860 });
  page.on("pageerror", (error) => console.error("page:", error.message));
  await page.locator("#composer-model").waitFor({ timeout: 20_000 });
  await page.locator("textarea").fill("Morning, anything new?");
  await page.locator("textarea").press("Enter");
  await page.locator("#conversation .turn").filter({ hasText: "Ready." }).waitFor();
  const pill = page.locator(".memory-pill .mp-pill");
  await pill.waitFor({ timeout: 10_000 });
  assert.match(await pill.innerText(), /Demesne tidied its memory overnight/);
  await pill.hover(); await pill.click();
  const list = page.locator(".memory-pill .mp-tidy");
  await list.waitFor();
  const said = await list.innerText();
  for (const words of ["Merged", "Prefers small PRs, one change each", "Roast day moved to Thursday from 19 Dec 2026", "Tests run with vitest", "package.json runs bun test"]) assert(said.includes(words), `the pill lists ${words}`);
  await page.screenshot({ path: join(output, "morning-pill.png") });
  console.log("PASS: the first chat after a tidy shows the morning pill with what changed.");

  // Settings › Memory before Put back, so What changed has something to show.
  for (let tries = 0; tries < 5 && !await page.locator('.st-nav[data-args*="memory"]').isVisible(); tries++) {
    await page.locator('[data-action="page-open"][data-args*="settings"]').first().click().catch(() => {});
    await page.waitForTimeout(600);
  }
  await page.locator('.st-nav[data-args*="memory"]').click();
  await page.getByText("Prices are stored in pence").waitFor({ timeout: 10_000 });
  const text = await page.locator("#page").innerText();
  for (const words of ["Last night", "Tidied at", "Merged 2 lines, dated 1, dropped 1 that no longer held", "About you", "every project", "This project", "“Ship the gift cards” · 4 Dec", "Skip the summary at the end"]) assert(text.includes(words), `the page says ${words}`);
  assert(!text.includes("Tests run with vitest"), "a dropped line is gone from the list");
  await page.locator('#page [data-action="settings-fold"][data-args*="tidy:project"]').click();
  await page.locator("#page .mem-changes").waitFor();
  await page.screenshot({ path: join(output, "settings-memory.png") });
  console.log("PASS: Settings › Memory lists both halves with where each came from, and unfolds last night's tidy.");

  await page.locator("#page .st-row", { hasText: "Writes British English" }).hover();
  await page.locator('#page [data-action="mem-edit-start"][data-args*="Writes British English"]').click();
  const input = page.locator("#page .mem-edit");
  await input.fill("Writes British English: colour, organise");
  await input.press("Enter");
  await page.getByText("Writes British English: colour, organise").waitFor();
  assert.equal(readMemory(you).find((line) => line.text.startsWith("Writes British"))?.text, "Writes British English: colour, organise");
  await page.locator('#page [data-action="mem-forget"][data-args*="Ask before pushing"]').click();
  await page.waitForFunction(() => !document.querySelector("#page")!.textContent!.includes("Ask before pushing"));
  assert(!readFileSync(you, "utf8").includes("Ask before pushing"), "forgotten in the file");
  console.log("PASS: Change rewrites a line and × forgets one, in the file too.");

  assert.equal(readFileSync(project, "utf8"), tidied);
  await page.locator('#page [data-action="mem-put-back"]').click();
  await page.getByText("Put back: it's as it was before the tidy").waitFor();
  assert.equal(readFileSync(project, "utf8"), untidied);
  await page.screenshot({ path: join(output, "settings-put-back.png") });
  console.log("PASS: Put back restores the half as it was before the tidy.");
} finally {
  await app.close();
  await f.close?.();
}
