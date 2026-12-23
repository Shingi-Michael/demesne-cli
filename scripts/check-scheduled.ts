/** Real Electron check: Scheduled (pass 295 A). The sentence is read back as
 * you write it, each routine says what its last run said, waits for or
 * stopped on, and a row opens in place to rewrite, run now, turn off and
 * delete, with Undo. Pictures, dark and light, go to the folder you name. */
import { _electron as electron } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fixture } from "../apps/desktop/workspace/test/fixture.ts";

const out = resolve(process.argv[2] ?? "test-results/desktop");
mkdirSync(out, { recursive: true });
const ANSWERS: [RegExp, string][] = [
  [/pull requests waiting/, "**Two wait on you:** the pricing page and the new checkout.\n\n- Pricing page, 3 days old\n- New checkout, its checks pass"],
  [/what I did/, "You merged three pull requests and closed the checkout bug. Tomorrow starts with the menu photos."],
  [/dependency/, "Opened pull request 48 with six updates, tests pass."],
];
const f = await fixture({
  providerId: "fixture", modelId: "scheduled", contextCapacity: 262144, maxOutputTokens: 4096,
  async listModels() { return [{ id: "scheduled", provider: "fixture", contextWindow: 262144 }]; },
  async *stream(messages: readonly { role: string; content: unknown }[]) {
    const asked = String(messages.findLast((message) => message.role === "user")?.content);
    if (/failing checks/.test(asked)) throw new Error("The model is out of usage until 10:00 am");
    if (/live site/.test(asked) && !messages.some((message) => message.role === "tool")) {
      yield { type: "tool_call_delta", index: 0, idDelta: "push", nameDelta: "run_command", argumentsDelta: JSON.stringify({ argv: ["git", "push", "origin", "status"] }) };
      yield { type: "finish", reason: "tool_calls" }; return;
    }
    yield { type: "text_delta", delta: ANSWERS.find(([words]) => words.test(asked))?.[1] ?? "Done." };
    yield { type: "finish", reason: "stop" };
  },
} as never, { workspaceName: "slow-pour" });
const other = join(f.root, "roaster");
mkdirSync(other);
writeFileSync(join(f.root, "data", "trusted-workspaces.json"), JSON.stringify({ trusted: [f.workspace, other] }));
const until = async (what: string, done: () => Promise<boolean>, seconds = 15) => {
  for (const end = Date.now() + seconds * 1000; Date.now() < end;) { if (await done()) return; await Bun.sleep(100); }
  throw new Error(`waited ${seconds}s: ${what}`);
};
const kept: Record<string, string> = {};
for (const [name, text, workspace, runs] of [
  ["prs", "Every weekday at 9, list the pull requests waiting on me", f.workspace, 2],
  ["checks", "Every day at 7:30, read the failing checks", other, 1],
  ["site", "Every 2 hours from 9 to 5, check the live site for errors", f.workspace, 1],
  ["day", "Every evening, tell me what I did today", null, 1],
  ["deps", "Every Monday at 17:00, take safe dependency updates and open a pull request", other, 1],
  ["weekend", "Fridays at 16:00, plan the weekend", null, 0],
] as const) {
  const { id } = (await f.client.addRoutine(text, workspace)).routines.at(-1)!;
  kept[name] = id;
  for (let run = 0; run < runs; run++) {
    await f.client.runRoutine(id);
    await until(`${name} finishes`, async () => (await f.client.routines()).routines.find((routine) => routine.id === id)!.runs.at(-1)?.state !== "working");
  }
}
await f.client.setRoutine(kept.weekend!, false);
const app = await electron.launch({ args: [resolve("apps/desktop/build/app"), "--no-sandbox", "--force-device-scale-factor=2", `--user-data-dir=${join(f.root, "electron")}`, `--workspace=${f.workspace}`, `--server=${f.server.url}`],
  env: { ...f.env, DEMESNE_BUN: process.execPath } as Record<string, string>, timeout: 30_000 });
const page = await app.firstWindow();
page.setDefaultTimeout(15_000);
try {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1470, 956));
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.waitForSelector("#composer-model");
  const shot = async (name: string) => { await page.mouse.move(1400, 940); await page.waitForTimeout(350); await page.screenshot({ path: join(out, `scheduled-${name}.png`) }); };
  await page.locator('[data-action="page-open"][data-args*="scheduled"]').first().click();
  const rows = page.locator("#page .sd-item"), row = (words: string) => page.locator("#page .sd-item", { hasText: words });
  await rows.nth(5).waitFor();

  const first = await rows.allInnerTexts();
  assert.match(first[0]!, /live site[\s\S]*Wants to run git push origin status[\s\S]*Every 2 hours/);
  assert.match(first[1]!, /failing checks · roaster[\s\S]*Stopped: The model is out of usage until 10:00 am/);
  assert.match(first[5]!, /weekend[\s\S]*off/);
  assert.match(await row("pull requests waiting").innerText(), /Two wait on you: the pricing page and the new checkout/);
  assert.equal(await page.locator("#page .sd-item.need, #page .sd-item.bad").count(), 2);
  await shot("page");
  console.log("PASS: each routine says what came back, what needs you first.");

  const field = page.locator("#routine-new input"), read = page.locator('#page [data-read="new"]');
  await field.click();
  await field.pressSequentially("Every 2 hours on weekdays from 9 to 5, check the queue", { delay: 5 });
  await until("the sentence is read back", async () => /Weekdays, every 2 hours, 9.* to 5.*first run .*a chat in slow-pour/.test(await read.innerText()));
  await shot("typing");
  // The page follows its runs while you write; the words and the caret stay.
  await field.press("Home"); await f.client.runRoutine(kept.prs!);
  await page.waitForTimeout(5600);
  assert.equal(await field.inputValue(), "Every 2 hours on weekdays from 9 to 5, check the queue");
  assert.equal(await field.evaluate((input: HTMLInputElement) => document.activeElement === input && input.selectionStart === 0), true);
  await field.fill("check the queue sometimes"); await field.press("Enter");
  await page.locator('#page .sd-read.bad', { hasText: "Say when first" }).waitFor();
  await field.fill("Tomorrow at 3, check the queue"); await field.press("Enter");
  await row("Check the queue").waitFor();
  assert.equal(await field.inputValue(), "");
  assert.match(await row("Check the queue").innerText(), /Hasn’t run yet[\s\S]*3:00 pm|15:00/);
  console.log("PASS: a sentence is read back as it is written, and kept on Enter.");

  await row("pull requests waiting").locator(".sd-row").click();
  const open = page.locator("#page .sd-item.open");
  assert.equal(await open.locator("input").inputValue(), "Every weekday at 9, list the pull requests waiting on me");
  assert.equal(await open.locator(".sd-run").count(), 3);
  await shot("open");
  await open.locator("input").fill("Every weekday at 8:30, list the pull requests waiting on me");
  await until("the edit is read back", async () => /8:30.*next run/.test(await open.locator(".sd-read").innerText()));
  await shot("edit");
  await open.locator("input").press("Enter");
  await until("the edit is kept", async () => /8:30/.test(await open.locator(".sd-when").innerText()));
  await open.getByRole("button", { name: "Turn off" }).click();
  await open.getByRole("button", { name: "Turn on" }).click();
  await open.getByRole("button", { name: "Run now" }).click();
  await until("it ran", async () => await open.locator(".sd-run").count() === 4);
  await open.locator("input").press("Escape");
  assert.equal(await open.count(), 0);
  console.log("PASS: a row opens in place: rewritten, off, on, run now.");

  await row("pull requests waiting").locator(".sd-row").click();
  await open.getByRole("button", { name: "Delete" }).click();
  await until("it is gone", async () => await row("pull requests waiting").count() === 0);
  await shot("deleted");
  await page.locator(".seat-pill .pill-act", { hasText: "Undo" }).click();
  await row("pull requests waiting").waitFor();
  console.log("PASS: a deleted routine comes back with Undo.");

  await page.locator("#sidebar-theme").click();
  await page.waitForTimeout(700);
  await shot("light");
  await row("live site").locator(".sd-row").click();
  await open.locator(".sd-run").first().click();
  await page.locator("#conversation .turn", { hasText: "Check the live site" }).waitFor();
  console.log("PASS: a run opens its chat.");
  assert.deepEqual(errors, []);
} catch (error) {
  await page.screenshot({ path: join(out, "scheduled-failure.png") }).catch(() => {});
  throw error;
} finally { await app.close(); await f.close(); }
