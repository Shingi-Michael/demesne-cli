import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";
import type { FoundryLine, LineView } from "../foundry-line.ts";

// The line at an opened mockup's foot (pass 298 A): what it keeps, shows and sends as you write in it.
describe.skipIf(process.env.DEMESNE_DOM_TESTS !== "1")("the line at a mockup's foot", () => {
  let browser: Browser, page: Page, again: () => Promise<void>;
  type Win = Window & { FoundryLine: typeof FoundryLine; line: FoundryLine; did: string[] };
  const ROOM = { label: "Room", name: "--pad", min: 8, max: 40, unit: "px", value: 14 };
  const view = (over: Partial<LineView> = {}): LineView => ({ id: "a", offer: "Change Week grid…", chat: "Booking", notes: [], says: null, ...over });
  const show = (next: LineView | null) => page.evaluate((next) => (window as unknown as Win).line.show(next), next);
  const now = () => page.evaluate(() => {
    const { line, did } = window as unknown as Win, seen = (part: string) => { const el = line.form.querySelector<HTMLElement>(`.fl-${part}`)!; return el.hidden || !el.innerText.trim() ? "" : el.innerText.replace(/\s+/g, " ").trim(); };
    return { looks: line.form.className.split(" ").slice(1).sort().join(" "), shown: line.shown, words: line.area.value, offer: line.area.placeholder, says: seen("say"), notes: seen("notes"), set: seen("set"), knobs: seen("knobs"), typing: document.activeElement === line.area, did: did.splice(0) };
  });
  beforeAll(async () => {
    browser = await chromium.launch({ headless: true, channel: process.env.DEMESNE_BROWSER_CHANNEL || undefined, executablePath: process.env.DEMESNE_CHROMIUM || undefined });
    page = await browser.newPage({ viewport: { width: 900, height: 500 } });
    const built = await Bun.build({ entrypoints: [new URL("../foundry-line.ts", import.meta.url).pathname], target: "browser", format: "esm" });
    // A page with an address, so what it keeps in the window's storage can be kept.
    await page.route("http://line.test/", (route) => route.fulfill({ contentType: "text/html", body: "<main id=main></main>" }));
    const code = (await built.outputs[0]!.text()).replace(/export\s*\{[\s\S]*?\};?\s*$/, "");
    again = async () => {
      await page.goto("http://line.test/");
      await page.addScriptTag({ content: `${code}\nwindow.did = []; window.line = new FoundryLine({ send: (words) => did.push("send " + words), answer: (words) => did.push("answer " + words), turn: (knob, value) => did.push(knob + " " + value), typed: () => did.push("typed") }, document.getElementById("main"));` });
    };
  });
  beforeEach(async () => { await page.goto("http://line.test/"); await page.evaluate(() => localStorage.clear()); await again(); });
  afterAll(async () => { await browser?.close(); });

  test("a key pressed on the page begins your words; Enter sends them, Shift and Enter begins a new line, Esc leaves them there", async () => {
    await show(view());
    expect(await now()).toMatchObject({ shown: true, looks: "", offer: "Change Week grid…", typing: false });
    await page.evaluate(() => (window as unknown as Win).line.type("b"));
    await page.keyboard.type("igger");
    expect(await now()).toMatchObject({ words: "bigger", typing: true, looks: "ready typing", did: Array(6).fill("typed") });
    await page.keyboard.press("Shift+Enter"); await page.keyboard.type("warmer");
    await page.keyboard.press("Escape");
    expect(await now()).toMatchObject({ words: "bigger\nwarmer", typing: false, looks: "ready" });
    await page.evaluate(() => (window as unknown as Win).line.type());
    await page.keyboard.press("Enter");
    expect((await now()).did.at(-1)).toBe("send bigger\nwarmer");
    // Nothing in it: Enter has nothing to send.
    await page.evaluate(() => (window as unknown as Win).line.sent());
    await page.evaluate(() => (window as unknown as Win).line.type());
    await page.keyboard.press("Enter");
    expect(await now()).toMatchObject({ words: "", did: [] });
  });

  test("each mockup keeps the words you didn't send, through a restart too", async () => {
    await show(view());
    await page.evaluate(() => (window as unknown as Win).line.type("w")); await page.keyboard.type("armer");
    await show(view({ id: "b", offer: "Change Orders…" }));
    expect(await now()).toMatchObject({ words: "", offer: "Change Orders…" });
    await show(null);
    expect(await now()).toMatchObject({ shown: false, typing: false });
    await again();
    await show(view());
    expect((await now()).words).toBe("warmer");
    // What couldn't be sent comes back before what you wrote since; for a mockup you have left, it waits there.
    await page.evaluate(() => (window as unknown as Win).line.back("a", "bigger"));
    expect((await now()).words).toBe("bigger\nwarmer");
    await page.evaluate(() => (window as unknown as Win).line.back("b", "bluer"));
    expect((await now()).words).toBe("bigger\nwarmer");
    await show(view({ id: "b" }));
    expect((await now()).words).toBe("bluer");
  });

  test("sliders sit beside the words, move the page, and wait as one chip while you type; three get a row of their own", async () => {
    const knobs = { knobs: [ROOM], set: {} as Record<string, number>, sent: {} };
    // The page's own state, as the app holds it: turning a slider changes it.
    await page.evaluate(({ knobs, view }) => { const win = window as unknown as Win & { state: typeof knobs }; win.state = knobs; (win.line as unknown as { host: { turn(name: string, value: number): void } }).host.turn = (name, value) => { win.state.set[name] = value; win.did.push(`${name} ${value}`); }; win.line.show({ ...view, knobs: win.state }); }, { knobs, view: view() });
    expect(await now()).toMatchObject({ knobs: "Room14px", set: "", looks: "" });
    await page.locator(".fl-knob input").evaluate((input: HTMLInputElement) => { input.value = "20"; input.dispatchEvent(new Event("input", { bubbles: true })); });
    expect(await now()).toMatchObject({ knobs: "Room20px", looks: "ready", did: ["--pad 20"] });
    await page.evaluate(() => (window as unknown as Win).line.type("x"));
    expect(await now()).toMatchObject({ knobs: "", set: "Room 20px", typing: true });
    // The chip gives the sliders back, still where you left them.
    await page.locator(".fl-chip").click();
    expect(await now()).toMatchObject({ knobs: "Room20px", typing: false });
    await show(view({ knobs: { knobs: [ROOM, { ...ROOM, name: "--b", label: "B" }, { ...ROOM, name: "--c", label: "C" }], set: {}, sent: {} } }));
    expect((await now()).looks.split(" ")).toContain("many");
  });

  test("what waits on you stays over your words, and those words answer a question; the rest makes way for them", async () => {
    const ask = { kind: "ask" as const, holds: true, question: true, html: "<span class=fl-w>Grey or hidden?</span>" }, landed = { kind: "landed" as const, html: "<span class=fl-w>v4 is here.</span>" };
    await show(view({ says: ask, notes: ["The page: closed"] }));
    expect(await now()).toMatchObject({ looks: "over ready", says: "Grey or hidden?", offer: "Your answer", notes: "1 note" });
    await page.evaluate(() => (window as unknown as Win).line.type("g")); await page.keyboard.type("rey"); await page.keyboard.press("Enter");
    expect((await now()).did.at(-1)).toBe("answer grey");
    await page.evaluate(() => (window as unknown as Win).line.sent());
    await show(view({ says: landed }));
    expect(await now()).toMatchObject({ looks: "alone", says: "v4 is here." });
    // The first letter takes the whole line; put by, what it said is over your words again.
    await page.evaluate(() => (window as unknown as Win).line.type("x"));
    expect(await now()).toMatchObject({ looks: "ready typing", says: "" });
    await page.keyboard.press("Escape");
    expect(await now()).toMatchObject({ looks: "over ready", says: "v4 is here.", words: "x" });
    // Being drawn is only the light at its edge while you have words there.
    await show(view({ says: { kind: "drawing", lit: true, html: "<span class=fl-w>Drawing v5</span>" } }));
    expect(await now()).toMatchObject({ looks: "lit ready", says: "" });
  });

  test("a record of a build, or a text being edited, only speaks", async () => {
    await show(view({ still: true }));
    expect((await now()).shown).toBe(false);
    await show(view({ still: true, says: { kind: "editing", html: "<span class=fl-w>Click any text to change it</span>" } }));
    await page.evaluate(() => (window as unknown as Win).line.type("x"));
    expect(await now()).toMatchObject({ shown: true, says: "Click any text to change it", words: "", typing: false });
  });
});
