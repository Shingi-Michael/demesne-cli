import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";

// Foundry's long page redraws around the mockups it already shows, and a
// mockup loads only when it is near what you see.
describe.skipIf(process.env.DEMESNE_DOM_TESTS !== "1")("Foundry's page keeps its mockups", () => {
  let browser: Browser, page: Page;
  const item = (key: string, title: string, version = 1, extra = "") =>
    `<section class="fd-item" data-fd="${key}"><div class="fd-ln">${title}</div><div class="fd-stage"><iframe class="fd-frame" src="about:blank?${key}&v=${version}" loading="lazy"></iframe></div>${extra}</section>`;
  type Win = Window & { drawKept(root: HTMLElement, html: string): void; frameSrc(frame: Element): string; was: Record<string, unknown> };
  const draw = (html: string) => page.evaluate((html) => (window as unknown as Win).drawKept(document.getElementById("page")!, html), html);
  const frames = () => page.evaluate(() => [...document.querySelectorAll<HTMLIFrameElement>("#page iframe")].map((frame) => frame.getAttribute("src")));
  const loaded = (count: number) => page.waitForFunction((count) => document.querySelectorAll("#page iframe").length === count, count);
  beforeAll(async () => {
    browser = await chromium.launch({ headless: true, channel: process.env.DEMESNE_BROWSER_CHANNEL || undefined, executablePath: process.env.DEMESNE_CHROMIUM || undefined });
    page = await browser.newPage({ viewport: { width: 900, height: 700 } });
    const built = await Bun.build({ entrypoints: [new URL("../foundry-keep.ts", import.meta.url).pathname, new URL("../foundry-near.ts", import.meta.url).pathname], target: "browser", format: "esm", splitting: false });
    const code = await built.outputs.find((one) => /foundry-keep/.test(one.path))!.text();
    await page.setContent('<style>body{margin:0}#stage{height:700px;overflow:auto}.fd-item{height:800px}.fd-frame{display:block;width:300px;height:200px}</style><div id="stage"><div id="page"></div></div>');
    await page.addScriptTag({ content: `${code.replace(/export\s*\{[\s\S]*?\};?\s*$/, "")}\nwindow.drawKept = drawKept;` });
  });
  beforeEach(async () => { await page.evaluate(() => { document.getElementById("page")!.replaceChildren(); document.getElementById("stage")!.scrollTop = 0; }); });
  afterAll(async () => { await browser?.close(); });

  test("a new mockup, or a word around one, loads none of the others again", async () => {
    await draw(item("a:1", "Orders") + item("b:1", "Booking"));
    await loaded(2);
    await page.evaluate(() => {
      for (const frame of document.querySelectorAll<HTMLIFrameElement>("#page iframe")) (frame.contentWindow as unknown as { mark: string }).mark = frame.getAttribute("src")!;
      document.querySelector("#page .fd-stage")!.insertAdjacentHTML("beforebegin", '<div class="fd-tabs">tabs</div>');
    });
    await draw(item("c:1", "New one") + item("a:1", "Orders, opened") + item("b:1", "Booking"));
    await loaded(3);
    expect(await page.evaluate(() => [...document.querySelectorAll<HTMLIFrameElement>("#page iframe")].map((frame) => (frame.contentWindow as unknown as { mark?: string }).mark ?? null))).toEqual([null, "about:blank?a:1&v=1", "about:blank?b:1&v=1"]);
    // What came alive around the stage came with it, and the words around it are the new ones.
    expect(await page.evaluate(() => [...document.querySelectorAll("#page .fd-item")].map((section) => [...section.children].map((child) => child.textContent!.trim())))).toEqual([["New one", ""], ["Orders, opened", "tabs", ""], ["Booking", ""]]);
  });

  test("a mockup that did change loads the new one, and one that is gone goes", async () => {
    await draw(item("a:1", "Orders") + item("b:1", "Booking"));
    await loaded(2);
    await draw(item("a:1", "Orders", 2));
    await loaded(1);
    expect(await frames()).toEqual(["about:blank?a:1&v=2"]);
    expect(await page.evaluate(() => document.querySelectorAll("#page > *").length)).toBe(1);
  });

  test("only the mockups near what you see load; the rest hold their place until you come near", async () => {
    await draw(Array.from({ length: 30 }, (_, at) => item(`m${at}:1`, `Mockup ${at}`)).join(""));
    await loaded(3);
    expect(await page.evaluate(() => [document.querySelectorAll("#page .fd-frame").length, document.getElementById("stage")!.scrollHeight, (document.querySelectorAll("#page .fd-frame")[29] as HTMLElement).offsetHeight])).toEqual([30, 24000, 200]);
    // Redrawn before it was ever near: it still waits, and still knows its page.
    await draw(Array.from({ length: 30 }, (_, at) => item(`m${at}:1`, `Mockup ${at}${at === 20 ? ", renamed" : ""}`)).join(""));
    await page.evaluate(() => { document.getElementById("stage")!.scrollTop = 20 * 800; });
    await page.waitForFunction(() => [...document.querySelectorAll("#page iframe")].some((frame) => frame.getAttribute("src") === "about:blank?m20:1&v=1"));
    const shown = await frames();
    expect(shown.length).toBeLessThan(10);
    expect(shown).toContain("about:blank?m0:1&v=1");
    expect(shown).not.toContain("about:blank?m10:1&v=1");
  });
});
