/** Real Electron check for the line at an opened mockup's foot (pass 298 A):
 * you say what to change while you look at the design. Typing anywhere writes
 * in it; a slider, a pin and your words go as one message; it says the next
 * version is being drawn, and what changed when it takes its place. A plain
 * question is answered there; a question or a yes the model waits on is asked
 * and answered there, also when its chat isn't the one you have open; and the
 * way back leads where you came from.
 * Run after `bun scripts/prepare-desktop.ts`, under xvfb-run -a. */
import { _electron as electron, type Frame, type Page } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fixture, eventually } from "../apps/desktop/workspace/test/fixture.ts";

const step = async (what: string, check: () => Promise<boolean>, ms = 10000) => { try { await eventually(check, ms); } catch { throw new Error(`Did not happen: ${what}`); } };
const times = (days: string) => `<header>Harbor Clinic</header><main><h1>Book a visit</h1><div class="slots">${days}</div><button class="go">Book 10:30</button></main>`;
const PAGE = `<!doctype html><html><head><link rel="stylesheet" href="foundry://kit/base.css"><script src="foundry://kit/parts.js"></script><meta name="knob" content="Room | --pad | 12 | 40 | px">`
  + `<style>:root{--pad:24px;--paper:#fbfaf7;--ink:#1c2422} body{margin:0;background:var(--paper);color:var(--ink)} header{padding:14px var(--pad);border-bottom:1px solid #ddd} main{padding:var(--pad);height:420px} .slots{display:flex;gap:10px;margin:16px 0} .slots b{padding:9px 14px;border:1px solid #ccc;border-radius:10px;font-weight:500} .go{padding:10px 16px}</style></head>`
  + `<body><d-compare recommended="Week grid"><section data-option="Week grid" note="the whole week">${times("<b>9:00</b><b>10:30</b><b>14:00</b>")}</section><section data-option="Soonest first" note="one answer">${times("<b>10:30 today</b>")}</section></d-compare></body></html>`;
const WALK = (name: string) => ({ option: name, what: `${name}, for a patient at home.`, parts: [{ name: "Times", says: "the free ones.", at: ".slots" }, { name: "Book", says: "books the chosen time.", at: ".go" }], why: "People plan around work.", differs: "It shows more at once.", next: "Say how long a visit is." });
const WHY = { direction: "Calm, for someone who is not feeling well.", look_at: "The free times.", starts_from: "new", dropped: "A month view.", walkthrough: [WALK("Week grid"), WALK("Soonest first")] };

const heard: string[] = [], answers: string[] = [];
let letGo = () => {}, held = Promise.resolve();
const hold = () => { held = new Promise<void>((done) => { letGo = done; }); };
const f = await fixture({
  providerId: "fixture", modelId: "foundry-line",
  async listModels() { return [{ id: "foundry-line", provider: "fixture", contextWindow: 262144 }]; },
  async *stream(messages) {
    const at = messages.findLastIndex((message) => message.role === "user"), request = String(messages[at]?.content ?? ""), first = request.split("\n")[0]!;
    const after = messages.slice(at + 1).filter((message) => message.role === "tool");
    const say = (delta: string) => [{ type: "text_delta" as const, delta }, { type: "finish" as const, reason: "stop" as const }];
    const call = (name: string, input: unknown) => [{ type: "tool_call_delta" as const, index: 0, idDelta: `${name}-${at}-${after.length}`, nameDelta: name, argumentsDelta: JSON.stringify(input) }, { type: "finish" as const, reason: "tool_calls" as const }];
    const next = async (note: string) => { const now = (await f.client.foundryList()).artifacts.find((item) => item.title === "Booking page")!, page = await f.client.foundryGet(now.id); return call("foundry_save", { id: now.id, note, source: page.source.replace("</main>", "<p>New.</p></main>"), why: WHY }); };
    if (/\/foundry|^Foundry/.test(request) && !after.length) { yield* call("foundry_save", { title: "Booking page", kind: "html", description: "How a patient picks a time, two ways.", note: "First take", source: PAGE, why: WHY }); return; }
    const mine = /Said on the Foundry|Notes pinned/.test(request), answer = /^Answer to your question/.test(request);
    if (!after.length && mine) heard.push(request);
    if (answer && !after.length) { answers.push(request); yield* await next("Closed days greyed"); return; }
    if (!mine) { yield* say("Done."); return; }
    if (/\?$/.test(first)) { yield* say("The gap is **24px**: times are tapped with a thumb."); return; }
    if (/closed days/.test(first)) { yield* after.length ? say("I wait to hear about closed days.") : call("ask_user", { questions: [{ question: "Should closed days stay on the grid?", suggestions: ["Show them greyed", "Hide them"] }] }); return; }
    if (/run/.test(first) && !after.length) { yield* call("run_command", { argv: ["npm", "test", "--", "booking"] }); return; }
    if (after.length < (/run/.test(first) ? 2 : 1)) { await held; yield* await next(/run/.test(first) ? "Checked first" : "Bigger times"); return; }
    yield* say("It is on Foundry.");
  },
});
let desktop: Awaited<ReturnType<typeof electron.launch>> | undefined;
try {
  desktop = await electron.launch({ args: [resolve("apps/desktop/build/app"), ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), `--user-data-dir=${join(f.root, "electron-line")}`, `--workspace=${f.workspace}`, `--server=${f.server.url}`],
    env: { ...f.env, DEMESNE_BUN: process.execPath }, timeout: 30000 });
  const page: Page = await desktop.firstWindow();
  page.setDefaultTimeout(15000);
  await desktop.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.locator("#composer-model").waitFor();
  const editor = page.locator("#composer textarea"), chip = page.locator("#conversation .fd-chip").first(), output = resolve("test-results/desktop");
  mkdirSync(output, { recursive: true });
  const host = () => page.evaluate(() => (window.demesneInspect?.() as { host?: { session?: string; busy?: boolean } })?.host ?? {});
  const idle = () => step("the chat is ready", async () => { const now = await host(); return !!now.session && !now.busy; });
  await idle(); await page.waitForTimeout(200);
  await editor.fill("/foundry a booking page for the clinic, two ways"); await editor.press("Enter");
  await chip.filter({ hasText: "Booking page" }).waitFor();
  await idle();
  const maker = (await host()).session!, id = (await f.client.foundryList()).artifacts.find((item) => item.title === "Booking page")!.id;
  const line = page.locator("#foundry-line"), words = line.locator("textarea"), says = line.locator(".fl-say"), send = line.locator(".fl-go"), notes = line.locator(".fl-notes"), knob = line.locator(".fl-knob input");
  const item = (version: number) => page.locator(`#page [data-fd="${id}:${version}"]`), said = async () => (await says.textContent()) ?? "", opened = () => page.locator("#page .fd-open .fd-ver-pill").textContent();
  const version = async () => (await f.client.foundryGet(id)).version;
  const frame = (at: number) => page.frames().find((one) => one.url().startsWith(`foundry://artifact/${id}?v=${at}&`) && one.url().includes("stack=1")) as Frame | undefined;
  const ready = (at: number) => step(`v${at} is drawn`, async () => !!frame(at) && await frame(at)!.evaluate(() => !!(window as { __demesneNote?: boolean }).__demesneNote && !!document.querySelector("main")).catch(() => false));
  const numbers = (at: number) => frame(at)!.evaluate(() => document.querySelectorAll("#demesne-marks i").length);

  // Opened from the chat, the line offers a change to the variant on screen, with the page's slider beside it.
  await chip.click(); await ready(1);
  await step("the line knows the variant", async () => (await words.getAttribute("placeholder")) === "Change Week grid…" && await knob.count() === 1);
  assert.equal(await words.evaluate((area) => area === document.activeElement), false, "opening never takes the keyboard");
  assert.equal(await line.evaluate((form) => form.classList.contains("ready")), false, "nothing to send yet");
  assert.equal(await numbers(1), 0, "no numbers on the design while you look at it");

  // Typing anywhere writes in it; Esc leaves it with the words kept, also over a visit to the chat.
  await page.mouse.move(5, 5);
  await page.keyboard.type("big");
  await step("the letters land in the line", async () => (await words.inputValue()) === "big" && await words.evaluate((area) => area === document.activeElement));
  await page.keyboard.press("Escape");
  assert.equal(await words.evaluate((area) => area === document.activeElement), false);
  assert.equal(await page.locator("#page").isVisible(), true, "one step at a time");
  await page.keyboard.press("Escape");
  await step("Esc leads back to the chat it was opened from", async () => await page.locator("#page").isHidden() && await line.isHidden() && await chip.isVisible());
  await chip.click(); await ready(1);
  await step("the words are still there", async () => (await words.inputValue()) === "big");

  // Inside the mockup the keyboard is the page's own: letters it has no use for go to the line too.
  await page.locator("#page .fd-open [role=tab]", { hasText: "Soonest first" }).click();
  await step("another variant, another offer", async () => (await words.getAttribute("placeholder")) === "Change Soonest first…");
  await page.locator("#page .fd-open [role=tab]", { hasText: "Week grid" }).click(); await ready(1);
  await frame(1)!.locator(".go").first().click();
  await page.keyboard.type("ger times", { delay: 20 });
  await step("letters typed inside the mockup land in the line", async () => (await words.inputValue()) === "bigger times");
  await page.keyboard.press("Escape");

  // A pin, the slider and the words go together, once.
  const spot = (await frame(1)!.locator("main").first().boundingBox())!;
  await page.mouse.click(Math.round(spot.x + spot.width * .7), Math.round(spot.y + 200));
  await item(1).locator(".fn-box input").waitFor();
  await page.keyboard.type("closed from noon"); await page.keyboard.press("Enter");
  await step("the note waits in the line", async () => (await notes.textContent()) === "1 note");
  await knob.evaluate((input: HTMLInputElement) => { input.value = "32"; input.dispatchEvent(new Event("input", { bubbles: true })); });
  await step("the slider moves the page at once", async () => frame(1)!.evaluate(() => getComputedStyle(document.querySelector("main")!).paddingTop === "32px"));
  await page.mouse.move(5, 5);
  await page.screenshot({ path: join(output, "foundry-line-gathered.png") });
  hold();
  await send.click();
  await step("one message went", async () => heard.length === 1);
  assert.ok(heard[0]!.startsWith("bigger times\n\nRoom to 32px\n\nOn “Booking page”:\n1 · "), heard[0]!.slice(0, 200));
  assert.match(heard[0]!, /closed from noon\n\n```parts\nNotes pinned on the Foundry mockup "Booking page" \(id [\w-]+, v1\)\. The person is looking at its variant "Week grid"\./);
  assert.match(heard[0]!, /- Room: --pad 32px \(was 24px\)/);
  await step("it says what is being drawn", async () => (await said()) === "Drawing v2 bigger times" && await line.evaluate((form) => form.classList.contains("lit")));
  assert.deepEqual([await words.inputValue(), await notes.isVisible(), await item(1).locator(".fn-pin[data-n]").count()], ["", false, 0], "what went is gone from the line and the design");
  await page.screenshot({ path: join(output, "foundry-line-drawing.png") });
  letGo();
  await step("v2 takes its place and says what changed", async () => (await opened()) === "v2 of 2" && /^v2 is here\. Bigger timesCompare with v1$/.test(await said()), 20000);
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(output, "foundry-line-landed.png") });
  console.log("PASS: words typed anywhere, a pin and a slider go as one message; the line says the next version is being drawn, and what changed when it lands.");

  // Only asked something: answered there, in plain words, and no new version.
  await ready(2); await idle();
  await page.keyboard.type("why is there so much room?"); await page.keyboard.press("Enter");
  await step("the answer is in the line", async () => (await said()) === "The gap is 24px: times are tapped with a thumb.Open chat ↗", 20000);
  assert.equal(await version(), 2);

  // The model needs to know something and ends its turn: asked and answered here, and drawn from there.
  await page.keyboard.type("grey the closed days"); await page.keyboard.press("Enter");
  await step("its question is in the line", async () => /^Should closed days stay on the grid\?Show them greyedHide themDismiss$/.test(await said()), 20000);
  await idle(); await page.waitForTimeout(1500);
  assert.match(await said(), /^Should closed days stay/, "it waits for you after the turn is over");
  assert.equal(await words.getAttribute("placeholder"), "Your answer");
  await page.screenshot({ path: join(output, "foundry-line-question.png") });
  await line.getByRole("button", { name: "Show them greyed" }).click();
  await step("the answer went, and v3 came of it", async () => /Show them greyed/.test(answers[0] ?? "") && (await opened()) === "v3 of 3" && /^v3 is here\. Closed days greyed/.test(await said()), 20000);
  console.log("PASS: a question to the model is answered in the line; one from the model is asked and answered there.");

  // From another chat: the front page, the mockup, a change that needs a yes. The chat you have open never changes.
  await page.keyboard.press("Escape");
  await step("back in the chat", async () => await page.locator("#page").isHidden());
  await page.locator('[data-action="new-session"]:visible').first().click();
  await step("a new chat", async () => { const now = await host(); return !!now.session && now.session !== maker && !now.busy; });
  await editor.fill("Say hello"); await editor.press("Enter");
  const other = (await host()).session!;
  await step("it answered", async () => (await f.client.getSessionState(other)).session.turns.at(-1)?.status === "completed");
  await page.locator('[data-action="page-open"][data-args*="foundry"]:visible').first().click();
  await page.locator("#page .fg-card", { hasText: "Booking page" }).locator(".fg-go").click();
  await ready(3);
  await step("the line is there", async () => (await words.getAttribute("placeholder")) === "Change Week grid…");
  // A chat the app makes says yes on its own; this one asks first.
  await f.client.updateSession(maker, { autoApprove: false });
  await page.keyboard.type("run the tests, then tidy it"); await page.keyboard.press("Enter");
  await step("the yes it needs is asked in the line", async () => (await said()) === "Wants to run npm test -- bookingDenyAllow once", 20000);
  await page.screenshot({ path: join(output, "foundry-line-yes.png") });
  assert.equal(await version(), 3);
  await line.getByRole("button", { name: "Deny" }).click();
  await step("it goes on without it, and v4 lands", async () => (await opened()) === "v4 of 4" && /^v4 is here\. Checked first/.test(await said()), 20000);
  assert.equal((await host()).session, other, "the chat you have open stays open");
  assert.deepEqual((await f.client.getSessionState(other)).session.turns.map((turn) => turn.content), ["Say hello"]);
  console.log("PASS: a yes the model needs is asked and answered in the line, without opening its chat.");

  // The numbers of the parts are on the design only while you read about them.
  await ready(4);
  assert.equal(await numbers(4), 0);
  await item(4).locator(".fd-walk").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await step("the numbers show with the words about them", async () => await numbers(4) === 2);
  // Esc leads back to the front page it was opened from.
  await page.keyboard.press("Escape");
  await step("the front page", async () => await page.locator("#page .fg-grid").isVisible() && await line.isHidden());
  assert.deepEqual(errors, []);
  console.log("PASS: part numbers show while you read about them, and Esc leads back where you came from.");
} finally {
  await desktop?.close().catch(() => {});
  await f.close();
}
process.exit(0);
