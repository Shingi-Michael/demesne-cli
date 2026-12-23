/** Retakes every picture on the GitHub page (docs/assets/demesne-*.webp).
 * It opens the real desktop app at 2x on a made-up project, a small coffee
 * subscription shop, with a scripted model. Everything the model does is real:
 * the edit, the tests, the threads and their branches, the mockups, and the
 * page it opens in its browser, which the project's own server serves.
 * Run `bun scripts/prepare-desktop.ts` first (Linux: under xvfb-run -a).
 * bun scripts/shoot-readme.ts [dir] writes them to another folder;
 * --only=home,threads takes a few of them. */
import { _electron as electron, type Page } from "playwright";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { electronBrowser } from "../apps/daemon/src/browser.ts";
import { memoryFile } from "../apps/daemon/src/memory.ts";
import { eventually, fixture } from "../apps/desktop/workspace/test/fixture.ts";
import type { ProviderMessage, ProviderStreamEvent } from "../packages/providers/src/index.ts";

const root = resolve(import.meta.dir, ".."), stage = join(import.meta.dir, "readme-stage");
const output = resolve(process.argv.slice(2).find((arg) => !arg.startsWith("--")) ?? join(root, "docs/assets"));
const only = process.argv.find((arg) => arg.startsWith("--only="))?.slice(7).split(",");
const wants = (name: string) => !only || only.includes(name);
const sandbox = process.getuid?.() === 0 ? ["--no-sandbox"] : [];
const app = join(root, "apps/desktop/build/app");
const electronBin = join(root, "node_modules/electron/dist", process.platform === "darwin" ? "Electron.app/Contents/MacOS/Electron" : process.platform === "win32" ? "electron.exe" : "electron");
const PORT = 4173, SHOP = `http://localhost:${PORT}`;
mkdirSync(output, { recursive: true });

const ASK = {
  edit: "Show the yearly saving on the plans page, and test it",
  browser: "Try the plans page: can you choose the yearly plan?",
  board: "/foundry Map an order, door to door",
  diagram: "/foundry Draw how a yearly plan renews",
  doc: "/foundry Write the packing guide for gifts",
  sheet: "/foundry Put the November stock in a sheet",
  dashboard: "/foundry Show October in numbers",
  deck: "/foundry Make a short deck for the autumn launch",
  gift: "/foundry Design the gift page, two ways",
  threads: "For Friday: gift notes, smaller product pictures, and a weekly sales email",
};

// What the model says and does ----------------------------------------------
type Step = { say?: string; calls?: [name: string, input: unknown][] };
const words = (message?: ProviderMessage) => typeof message?.content === "string" ? message.content.replace(/\n\n<system-note>\n[\s\S]*\n<\/system-note>$/, "") : JSON.stringify(message?.content ?? "");
const source = (name: string) => Bun.file(join(stage, "foundry", name)).text();
const walk = (option: string, what: string, parts: [string, string, string][], why: string, differs: string, next: string) =>
  ({ option, what, parts: parts.map(([name, says, at]) => ({ name, says, at })), why, differs, next });

const TURNS: Record<string, () => Promise<Step[]>> = {
  [ASK.edit]: async () => [
    { calls: [["read_files", { files: [{ path: "src/plans.ts" }, { path: "src/page.ts" }] }]] },
    { calls: [["edit_file", { path: "src/plans.ts", edits: [{ oldText: "export const perYear = (plan: Plan) => plan.every === \"month\" ? plan.pounds * 12 : plan.pounds;\n", newText: "export const perYear = (plan: Plan) => plan.every === \"month\" ? plan.pounds * 12 : plan.pounds;\n\n/// What a year of this plan saves against paying by the month.\nexport const saves = (plan: Plan) => perYear(monthly) - perYear(plan);\n" }] }]] },
    { calls: [["edit_file", { path: "src/page.ts", edits: [{ oldText: "import { plans } from \"./plans.ts\";", newText: "import { plans, saves } from \"./plans.ts\";" }, { oldText: "      <p class=\"note\">${plan.note}</p>", newText: "      <p class=\"note\">${saves(plan) > 0 ? `Saves £${saves(plan)} a year` : plan.note}</p>" }] }]] },
    { calls: [["write_file", { path: "src/plans.test.ts", content: "import { expect, test } from \"bun:test\";\nimport { monthly, saves, yearly } from \"./plans.ts\";\n\ntest(\"a year up front saves two months\", () => {\n  expect(saves(yearly)).toBe(monthly.pounds * 2);\n});\n\ntest(\"paying by the month saves nothing\", () => {\n  expect(saves(monthly)).toBe(0);\n});\n" }]] },
    { calls: [["run_command", { argv: ["bun", "test"] }]] },
    { say: "The yearly plan now says **Saves £36 a year**, which is two months free.\n\n- The number comes from the prices in `src/plans.ts`, so it stays right when they change.\n- Two tests cover it, and both pass.\n" },
  ],
  [ASK.browser]: async () => [
    { calls: [["browser", { action: "open", url: `${SHOP}/` }]] },
    { calls: [["browser", { action: "click", ref: "Choose yearly" }]] },
    { calls: [["browser", { action: "picture" }]] },
    { say: "It works. Choosing the yearly plan marks it, and the bar at the foot shows **£180 a year** and the first delivery date. The saving reads £36, the same as the test says." },
  ],
  [ASK.board]: async () => [
    { calls: [["foundry_save", { title: "Order, door to door", kind: "board", description: "What happens between Buy and the first cup.", note: "First take", source: await source("order.json"), why: { direction: "Left to right, as the customer sees it.", look_at: "The two days nobody hears from us.", starts_from: "new", dropped: "Returns." } }]] },
    { say: "The map is on Foundry. The two quiet days stand out." },
  ],
  [ASK.diagram]: async () => [
    { calls: [["foundry_save", { title: "How a plan renews", kind: "mermaid", description: "The two weeks before a yearly plan ends.", note: "First take", source: await source("renewal.mmd"), why: { direction: "One line, one question.", look_at: "The reminder.", starts_from: "new", dropped: "Failed payments." } }]] },
    { say: "The diagram is on Foundry." },
  ],
  [ASK.doc]: async () => [
    { calls: [["foundry_save", { title: "Packing a gift box", kind: "doc", description: "One page for the Monday table.", note: "First take", source: await source("packing.md"), why: { direction: "Read standing up.", look_at: "The order.", starts_from: "new", dropped: "Courier rates." } }]] },
    { say: "The guide is on Foundry, one page." },
  ],
  [ASK.sheet]: async () => [
    { calls: [["foundry_save", { title: "Stock for November", kind: "sheet", description: "Every bean we hold, with when to order more.", note: "First take", source: await source("stock.csv"), why: { direction: "One row per bean.", look_at: "Weeks left.", starts_from: "new", dropped: "Prices from other roasters." } }]] },
    { say: "The stock sheet is on Foundry. Hillside and Small Lot 12 need ordering this week." },
  ],
  [ASK.dashboard]: async () => [
    { calls: [["foundry_save", { title: "October in numbers", kind: "dashboard", description: "Subscriptions, orders and what people buy.", note: "First take", source: await source("october.md"), why: { direction: "Numbers first.", look_at: "Yearly plans.", starts_from: "new", dropped: "Web traffic." } }]] },
    { say: "October is on Foundry. Yearly plans are now 41% of new orders." },
  ],
  [ASK.deck]: async () => [
    { calls: [["foundry_save", { title: "Autumn launch", kind: "deck", description: "The three new coffees, for the team.", note: "First take", source: await source("autumn.md"), why: { direction: "One idea a slide.", look_at: "The three coffees.", starts_from: "new", dropped: "Supplier detail." } }]] },
    { say: "The deck is on Foundry, three slides." },
  ],
  [ASK.gift]: async () => [
    { calls: [["foundry_save", { title: "Gift page", kind: "html", description: "Send someone coffee, with a note in your own words.", note: "First take", source: await source("gift.html"), why: {
      direction: "Warm and unhurried, for someone buying a present.", look_at: "The card with your note on it.", starts_from: "new", dropped: "A price table.",
      walkthrough: [
        walk("The note first", "You write the note, and the parcel fills in around it.", [["The card", "shows your words as they will be printed.", ".card"], ["How long", "sets how many bags they get.", ".long"]], "A present is about the words, so they come first.", "It starts with writing, not choosing.", "Say if the note should be handwritten."),
        walk("The coffee first", "You pick the bag, then add a note.", [["The three bags", "are this season's coffees.", ".bags"], ["The note", "is one line under them.", ".line"]], "It suits people who know their coffee.", "It leads with the product.", "Say which three bags to show."),
      ] } }]] },
    { say: "The gift page is on Foundry, two ways. I would build **The note first**: it is the part people remember." },
  ],
  [ASK.threads]: async () => [
    { calls: [["start_threads", { threads: [
      { title: "Gift notes at checkout", brief: "Let people add a short note to a gift order, and print it on the packing slip.", files: ["src/gift.ts"] },
      { title: "Smaller product pictures", brief: "Serve product pictures at the size they are shown, and measure the difference.", files: ["src/pictures.ts"] },
      { title: "Weekly sales email", brief: "Every Monday, send last week's orders and best sellers.", files: ["src/weekly.ts"] },
    ] }]] },
    { say: "Three threads are on it, each in its own copy of the project and on its own branch, and no file is shared. I read each one when it finishes and tell you what is ready to merge." },
  ],
};

const THREADS: Record<string, Step[]> = {
  "Gift notes at checkout": [
    { say: "The order already carries a `gift` flag, so the note can sit beside it.", calls: [["read_file", { path: "src/plans.ts" }]] },
    { calls: [["write_file", { path: "src/gift.ts", content: "/// A gift note, as it is printed on the packing slip.\nexport const NOTE_LENGTH = 180;\n\nexport function giftNote(text: string) {\n  const note = text.trim().replace(/\\s+/g, \" \");\n  if (note.length > NOTE_LENGTH) throw new Error(`A note holds ${NOTE_LENGTH} letters`);\n  return note;\n}\n" }]] },
    { calls: [["run_command", { argv: ["bun", "test"] }]] },
    { say: "Gift orders take a note of up to 180 letters, and it prints on the packing slip. The tests pass." },
  ],
  "Smaller product pictures": [
    { say: "The page asks for full-size photos and shows them at 320 points. I'll serve each at the size it is shown, and twice that for sharp screens.", calls: [["read_file", { path: "src/page.ts" }]] },
    { calls: [["write_file", { path: "src/pictures.ts", content: "/// The sizes a product picture is shown at, and twice that for sharp screens.\nexport const WIDTHS = [320, 640];\n\nexport const srcset = (name: string) =>\n  WIDTHS.map((width) => `/pictures/${name}-${width}.webp ${width}w`).join(\", \");\n" }]] },
    { say: "Now the plans page with the new pictures, timed against the old one.", calls: [["run_command", { argv: ["bun", "run", "measure"] }]] },
    { say: "Measured." },
  ],
  "Weekly sales email": [
    { say: "The brief doesn't say who gets it.", calls: [["ask_user", { questions: [{ question: "Who should get the Monday email?", reason: "The project lists two addresses.", suggestions: ["Just the owner", "The whole team"] }] }]] },
    { say: "Ready." },
  ],
};

let release = () => {};
const held = new Promise<void>((done) => { release = done; });
async function* play(steps: Step[], at: number, done: number): AsyncGenerator<ProviderStreamEvent> {
  const step = steps[Math.min(done, steps.length - 1)]!;
  await Bun.sleep(350);
  if (step.say) yield { type: "text_delta", delta: step.say };
  for (const [index, [name, input]] of (step.calls ?? []).entries()) yield { type: "tool_call_delta", index, idDelta: `call-${at}-${done}-${index}`, nameDelta: name, argumentsDelta: JSON.stringify(input) };
  yield { type: "finish", reason: step.calls ? "tool_calls" : "stop" };
}

// The project ---------------------------------------------------------------
const demo = join(tmpdir(), "demesne-readme");
rmSync(demo, { recursive: true, force: true });
const f = await fixture({
  providerId: "Local", modelId: "qwen3.8-27b", contextCapacity: 262144, maxOutputTokens: 8192,
  async listModels() { return [{ id: "qwen3.8-27b", provider: "Local", contextWindow: 262144 }]; },
  async *stream(messages) {
    const at = messages.findLastIndex((message) => message.role === "user"), asked = words(messages[at]);
    const opened = words(messages.find((message) => message.role === "user"));
    if (asked.startsWith("Thread report: ")) { yield* play([{ say: "**Gift notes at checkout** is ready. I read the change and ran the tests: it stayed inside `src/gift.ts`." }], at, 0); return; }
    // How many rounds this turn has had: a round can hold several calls.
    const rounds = messages.slice(at + 1).filter((message) => message.role === "assistant").length;
    if (opened.startsWith("You're one of the threads")) {
      const steps = Object.entries(THREADS).find(([title]) => opened.includes(title))?.[1] ?? [{ say: "Ready." }];
      yield* play(steps, at, rounds); return;
    }
    const turn = Object.entries(TURNS).find(([ask]) => asked.includes(ask.replace(/^\/foundry /, "")))?.[1];
    const steps = turn ? await turn() : [{ say: "Done." }];
    if (asked.includes(ASK.browser) && rounds === steps.length - 1) await held;
    yield* play(steps, at, rounds);
  },
}, { root: demo, workspaceName: "slow-pour", browser: electronBrowser([electronBin, app, ...sandbox]),
  // Three agent tools are found on this computer; nothing here sends them work.
  agentCli: { which: (command) => ["claude", "codex", "agy"].includes(command) ? `/usr/local/bin/${command}` : null, spawn: () => { throw new Error("not run"); }, agyModels: () => "" } });
cpSync(join(stage, "slow-pour"), f.workspace, { recursive: true });
writeFileSync(join(f.home, ".gitconfig"), "[user]\n\tname = Sam\n\temail = sam@example.com\n[init]\n\tdefaultBranch = main\n");
const git = (cwd: string, ...values: string[]) => execFileSync("git", ["-C", cwd, ...values], { stdio: "pipe", env: { ...process.env, HOME: f.home } });
git(f.workspace, "init", "-q", "-b", "main"); git(f.workspace, "add", "."); git(f.workspace, "commit", "-qm", "Slow Pour");
/// What it already remembers, for Settings › Memory.
const remember = (half: "you" | "project", title: string, lines: string[]) => {
  const path = memoryFile(half, f.workspace, f.home)!;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `# ${title}\n\n${lines.map((line) => `- ${line}`).join("\n")}\n`);
};
remember("you", "About you", ["Writes British English (Autumn launch, 2026-12-09)", "Prefers small changes, one at a time (Gift page, 2026-12-11)", "Likes warm, quiet colours in mockups (Gift page, 2026-12-11)"]);
remember("project", "This project", ["Uses bun, not npm (Set up the shop, 2026-12-01)", "Prices are kept in whole pounds (Yearly plan, 2026-12-08)", "Coffee is roasted on Mondays (Order map, 2026-12-10)"]);
const shop = Bun.spawn(["bun", "--hot", "src/server.ts"], { cwd: f.workspace, env: { ...process.env, PORT: String(PORT) }, stdout: "ignore", stderr: "inherit" });

const desktop = await electron.launch({
  args: [app, ...sandbox, "--force-device-scale-factor=2", `--user-data-dir=${join(f.root, "electron")}`, `--workspace=${f.workspace}`, `--server=${f.server.url}`],
  env: { ...f.env, DEMESNE_BUN: process.execPath, XDG_CONFIG_HOME: join(f.home, ".config") }, timeout: 30_000,
});
let failed = false;
let page: Page | undefined;
try {
  page = await desktop.firstWindow();
  const win = page;
  win.setDefaultTimeout(30_000);
  win.on("pageerror", (error) => { failed = true; console.error("page:", error.message); });
  await desktop.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  await win.emulateMedia({ colorScheme: "dark" });
  await win.locator("#composer-model").waitFor();
  await win.waitForTimeout(2000);
  // A Mac draws scrollbars over the page and only while you scroll; Linux draws them always.
  await win.addStyleTag({ content: "::-webkit-scrollbar{display:none}*{scrollbar-width:none!important}" });
  const shot = async (name: string) => {
    if (!wants(name)) return;
    await win.mouse.move(720, 896); await win.waitForTimeout(1200);
    // WebP, drawn by the window itself: a tenth of the PNG, and just as sharp.
    const png = (await win.screenshot()).toString("base64");
    const webp = await win.evaluate(async (data) => {
      const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode();
      const canvas = document.createElement("canvas"); canvas.width = image.width; canvas.height = image.height;
      canvas.getContext("2d")!.drawImage(image, 0, 0);
      return canvas.toDataURL("image/webp", 0.9).split(",")[1]!;
    }, png);
    writeFileSync(join(output, `demesne-${name}.webp`), Buffer.from(webp, "base64")); console.log("shot", name);
  };
  const editor = win.locator("#composer textarea");
  const idle = () => win.waitForFunction(() => { const host = (window.demesneInspect?.() as { host?: { session?: string; busy?: boolean } })?.host; return !!host?.session && !host.busy; });
  const newChat = async () => { await win.locator(".sidebar-project.active .sidebar-project-header").first().hover(); await win.locator(".sidebar-project.active .sidebar-project-new").first().click(); await win.waitForTimeout(1200); };
  const ask = async (text: string, fresh = true) => {
    if (fresh) await newChat();
    await idle(); await editor.fill(text); await editor.press("Enter");
  };
  const says = (text: string) => win.locator("#conversation").getByText(text).first().waitFor();

  // A finished turn, its steps open and the edit's diff with them.
  await ask(ASK.edit, false);
  await says("two months free");
  await idle(); await win.waitForTimeout(800);
  const steps = win.locator('.turn-receipt button[data-action="toggle-steps"]').first();
  if (!/hide/.test(await steps.innerText())) { await steps.click(); await win.waitForTimeout(600); }
  await win.locator(".steps details.stretch summary").first().click(); await win.waitForTimeout(500);
  await win.locator('.steps button[data-action="step"]').filter({ hasText: /Edit.*plans\.ts/s }).first().click();
  await shot("ask");
  // The threads branch from what is committed: they get the new test too.
  git(f.workspace, "add", "."); git(f.workspace, "commit", "-qm", "Show the yearly saving");

  // The mockups, then Foundry's front page and one of them opened.
  for (const [index, one] of (["board", "diagram", "doc", "sheet", "dashboard", "deck"] as const).entries()) {
    await ask(ASK[one], index === 0); await win.locator("#conversation .fd-chip").nth(index).waitFor(); await idle();
  }
  await ask(ASK.gift, false); await says("two ways. I would build"); await idle();
  await win.locator('[data-action="page-open"][data-args*="foundry"]').first().click();
  await eventually(async () => await win.locator("#page .fg-card").count() === 7, 20_000);
  // The diagram is drawn by a library that takes a moment to load.
  await eventually(async () => (await Promise.all(win.frames().map((frame) => frame.locator("svg .node").count().catch(() => 0)))).some((count) => count >= 6), 15_000);
  await win.waitForTimeout(2000);
  await shot("foundry");
  await win.locator("#page .fg-card").filter({ hasText: "Gift page" }).locator(".fg-go").click();
  await win.locator("#page .fd-open").waitFor(); await win.waitForTimeout(2500);
  await shot("mockup");
  await win.locator("#page .fg-back").click(); await win.waitForTimeout(600);

  // The model's browser beside the chat, on the page it just changed.
  await ask(ASK.browser);
  await win.locator("#browser-split").waitFor();
  await win.waitForFunction(() => (document.querySelector<HTMLCanvasElement>("#browser-split .bs-page")?.width ?? 0) > 400);
  await win.waitForTimeout(4000);
  await shot("browser");
  release(); await says("It works."); await idle();

  // Home, with the work above in the sidebar.
  await newChat(); await win.waitForTimeout(1800);
  await shot("home");

  // Three threads at once, one of them open beside the chat that started them.
  await ask(ASK.threads, false);
  await says("Three threads are on it");
  const ribbon = win.locator("#threads-ribbon");
  await ribbon.waitFor();
  await eventually(async () => (await ribbon.locator(".pr-name").innerText()).includes("asks you"), 30_000);
  await win.waitForTimeout(4000);
  await ribbon.locator(".pr-bar").click(); await win.waitForTimeout(800);
  await ribbon.locator(".tr-row", { hasText: "Smaller product pictures" }).click();
  await win.locator("#thread-side").waitFor(); await win.waitForTimeout(1500);
  await shot("threads");

  await win.locator(".sidebar-settings").first().click(); await win.waitForTimeout(1000);
  for (const [name, title] of [["models", "Models and agents"], ["memory", "Memory"]] as const) {
    await win.locator("#settings-nav .st-nav").filter({ hasText: title }).click(); await win.waitForTimeout(1200);
    await shot(name);
  }
} catch (error) {
  failed = true;
  await page?.screenshot({ path: join(tmpdir(), "shoot-readme-failed.png") }).catch(() => {});
  console.error(error);
} finally {
  release(); shop.kill();
  await desktop.close().catch(() => {});
  await f.close().catch(() => {});
  process.exit(failed ? 1 : 0);
}
