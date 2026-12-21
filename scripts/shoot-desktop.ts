/** Capture the real Electron app against an isolated deterministic daemon.
 * bun scripts/shoot-desktop.ts [dir]; --readme updates the published images.
 * Run bun scripts/prepare-desktop.ts first.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { fixture } from "../apps/desktop/workspace/test/fixture.ts";

const root = resolve(import.meta.dir, ".."), desktop = join(root, "apps/desktop");
const readme = process.argv.includes("--readme");
const output = readme ? join(root, "docs/assets") : resolve(process.argv.slice(2).find(arg => !arg.startsWith("--")) ?? "test-results/shots");
const { _electron: electron } = await import("playwright");
mkdirSync(output, { recursive: true });

const prompt = "Make the greeting configurable and check it";
// A fixed, readable project path for the published images.
const demoRoot = join(tmpdir(), "demesne-demo");
if (readme) rmSync(demoRoot, { recursive: true, force: true });
let round = 0;
const f = await fixture({
  providerId: "test", modelId: "qwen3.8-27b", contextCapacity: 262144,
  async listModels() { return [{ id: "qwen3.8-27b", provider: "test", contextWindow: 262144 }, { id: "llama4-scout", provider: "test", contextWindow: 131072 }]; },
  async *stream(messages) {
    const user = messages.findLast(message => message.role === "user")?.content;
    const asked = String(user).includes(prompt);
    if (!asked) { yield { type: "text_delta", delta: "Ready." }; yield { type: "finish", reason: "stop" }; return; }
    const operation = [
      { name: "edit_file", input: { path: "hello.ts", edits: [{ oldText: "export const greeting = 'Hello';", newText: "export const greeting = process.env.GREETING ?? 'Hello';" }] } },
      { name: "run_command", input: { argv: [process.execPath, "run", "check"] } },
    ][round++];
    if (operation) {
      yield { type: "tool_call_delta", index: 0, idDelta: `op-${round}`, nameDelta: operation.name, argumentsDelta: JSON.stringify(operation.input) };
      yield { type: "finish", reason: "tool_calls" };
    } else {
      yield { type: "text_delta", delta: "The greeting now reads `GREETING` from the environment and falls back to `Hello`.\n\n- Updated `hello.ts`.\n- `bun run check` passed.\n" };
      yield { type: "finish", reason: "stop" };
    }
  },
}, readme ? { root: demoRoot, workspaceName: "greeter" } : {});
writeFileSync(join(f.workspace, "hello.ts"), "export const greeting = 'Hello';\n// TODO: greet('') returns 'Hello, !'\nexport const greet = (name: string) => `${greeting}, ${name}!`;\n");
writeFileSync(join(f.workspace, "package.json"), JSON.stringify({ name: "hello", scripts: { check: "bun check.ts" } }));
writeFileSync(join(f.workspace, "check.ts"), "import {greet} from './hello.ts';if(!greet('a').includes('a'))throw new Error('bad');console.log('CHECK_PASSED');\n");
const git = (...values: string[]) => execFileSync("git", ["-C", f.workspace, ...values], { stdio: "pipe" });
git("init", "-q"); git("add", ".");
git("-c", "user.name=Shots", "-c", "user.email=shots@example.com", "commit", "-qm", "Baseline");

// The published images are taken at 2x so they stay sharp on the README.
const browser = await electron.launch({ args: [join(desktop, "build/app"), ...(readme ? ["--force-device-scale-factor=2"] : []), `--user-data-dir=${join(f.root, "electron")}`, `--workspace=${f.workspace}`, `--server=${f.server.url}`], env: { ...f.env, XDG_CONFIG_HOME: join(f.home, ".config") } });
try {
const page = await browser.firstWindow();
await browser.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]!.setSize(size.width, size.height), readme ? { width: 1280, height: 800 } : { width: 1440, height: 900 });
await page.emulateMedia({ colorScheme: (process.env.THEME ?? "dark") as "dark" | "light" });
const pageErrors: string[] = [];
page.on("pageerror", (error: Error) => { pageErrors.push(error.message); console.error("page:", error.message); });
await page.waitForSelector("#app:not([hidden])", { timeout: 30_000 });
await page.waitForTimeout(3000);
// A Mac draws scrollbars over the page and only while you scroll; Linux draws
// them always, so the published pictures leave them out.
if (readme) await page.addStyleTag({ content: "::-webkit-scrollbar{display:none}*{scrollbar-width:none!important}" });
const shot = async (name: string) => { await page.screenshot({ path: join(output, `${name}.png`) }); console.log("shot", name); };
const toggle = async (selector: string, name: string) => {
  if (!(await page.locator(selector).count())) return;
  await page.locator(selector).first().click(); await page.waitForTimeout(800);
  await shot(name);
  await page.locator(selector).first().click(); await page.waitForTimeout(400);
};
const named = (scratch: string, published: string) => readme ? `demesne-${published}` : scratch;
await shot(named("01-start", "home"));
await page.fill("textarea", prompt); await page.keyboard.press("Enter");
for (let i = 0; i < 40; i++) {
  const approve = page.locator(".approval-row button.allow").first();
  if (await approve.count() && await approve.isVisible()) { await approve.click(); await page.waitForTimeout(500); }
  if (await page.evaluate(() => document.body.innerText.includes("falls back to"))) break;
  await page.waitForTimeout(500);
}
await page.waitForTimeout(1500);
if (!readme) {
  await shot("02-turn");
  await page.locator("#sidebar-sessions .sidebar-item").first().hover(); await page.waitForTimeout(300);
  await shot("02-sidebar-delete");
  await toggle('.turn-receipt button[data-action="toggle-steps"]', "02-steps");
  await page.locator("#desktop-toggle-sidebar").click(); await page.waitForTimeout(500);
  await shot("02-rail");
  await page.locator("#desktop-toggle-sidebar").click(); await page.waitForTimeout(500);
  await page.locator("#sidebar-search").focus(); await page.waitForTimeout(500);
  await shot("02-projects");
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  // The slash list: commands and skills, then what you used recently.
  await page.locator("textarea").click(); await page.keyboard.type("/"); await page.waitForTimeout(900);
  await shot("02-slash");
  await page.fill("textarea", ""); await page.keyboard.press("Escape"); await page.waitForTimeout(300);
}
// The turn's steps open and the edit's row unfolds its diff in place.
await page.locator('.turn-receipt button[data-action="toggle-steps"]').first().click(); await page.waitForTimeout(500);
await page.locator('.steps button[data-action="step"]').first().click(); await page.waitForTimeout(800);
await shot(named("03-inline-diff", "ask"));
if (readme) {
  // Settings, read as a sentence.
  await page.locator(".sidebar-settings").first().click(); await page.waitForTimeout(900);
  await shot("demesne-settings");
  await page.locator(".st-back").first().click(); await page.waitForTimeout(600);
}
} finally { await browser.close(); await f.close(); }
