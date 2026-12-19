import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Shields } from "../electron/adblock.ts";

// Pass 289, 7: ads, trackers and cookie banners kept off sites on the internet, never this computer's own pages.
const LISTS = "||ads.test^\n||track.test^$third-party\n##.cookie-banner\nshop.test###promo";

test("a site's ads and trackers are blocked, the page itself and this computer's pages never", () => {
  const shields = new Shields(null, LISTS);
  expect(shields.ready).toBe(true);
  expect(shields.blocks("shop.test", "http://ads.test/banner.js", "http://shop.test/", "script")).toBe(true);
  expect(shields.blocks("shop.test", "http://track.test/pixel.gif", "http://shop.test/", "image")).toBe(true);
  expect(shields.blocks("shop.test", "http://shop.test/app.js", "http://shop.test/", "script")).toBe(false);
  expect(shields.blocks("shop.test", "http://ads.test/", "http://shop.test/", "mainFrame")).toBe(false);
  expect(shields.blocks(null, "http://ads.test/banner.js", "http://localhost:5173/", "script")).toBe(false);
});

test("cookie banners and ad slots are hidden by style; turning it off for a site lasts", () => {
  const folder = mkdtempSync(join(tmpdir(), "demesne-shields-"));
  const shields = new Shields(folder, LISTS);
  expect(shields.styles("shop.test", "http://shop.test/", { classes: ["cookie-banner", "card"], ids: ["promo"], hrefs: [] })).toMatch(/#promo,\n\.cookie-banner \{ display: none !important; \}/);
  expect(shields.styles(null, "http://localhost:5173/")).toBe("");
  shields.set("shop.test", false);
  expect(shields.on("shop.test")).toBe(false);
  expect(shields.blocks("shop.test", "http://ads.test/banner.js", "http://shop.test/", "script")).toBe(false);
  expect(new Shields(folder, LISTS).on("shop.test")).toBe(false);
  shields.set("shop.test", true);
  expect(new Shields(folder, LISTS).on("shop.test")).toBe(true);
  rmSync(folder, { recursive: true, force: true });
});

test("with no lists yet, nothing is blocked", async () => {
  const shields = new Shields(null, undefined, (async () => { throw new Error("offline"); }) as never);
  expect(await shields.load()).toBe(false);
  expect(shields.blocks("shop.test", "http://ads.test/x.js", "http://shop.test/", "script")).toBe(false);
});
