import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bareAddress, BrowserHistory } from "../src/browser-history.ts";

// Pass 289, 6: the address bar completes from where the chat's browsers have been.

test("an address reads as typed: no scheme, no www., no trailing slash", () => {
  expect(bareAddress("https://www.slowpour.co/")).toBe("slowpour.co");
  expect(bareAddress("http://localhost:5173/cart")).toBe("localhost:5173/cart");
});

test("this chat's pages and yours come first, the start of the address first; the model's pages elsewhere come apart, by chat", () => {
  const history = new BrowserHistory(null);
  history.add("c1", "https://slowpour.co/cart", "Cart", "model", 1);
  history.add("c1", "https://slowpour.co/pricing", "", "model", 2);
  history.add("c1", "https://slowpour.co/pricing", "Slow Pour · Pricing", "model", 3);
  history.add("c2", "https://slowpour.co/blog/brew-guide", "Brew guide", "you", 4);
  history.add("c3", "https://slowpokecoffee.com/plans", "Plans", "model", 5);
  history.add("c3", "https://example.com/slow", "Slow", "model", 6);
  history.add("c1", "about:blank", "", "model", 7);
  const got = history.suggest("c1", "slow", (chat) => chat === "c3" ? "Compare subscriptions" : undefined);
  expect(got.yours.map((one) => one.url)).toEqual(["https://slowpour.co/blog/brew-guide", "https://slowpour.co/pricing", "https://slowpour.co/cart"]);
  expect(got.yours[1]!.title).toBe("Slow Pour · Pricing");
  expect(got.others).toEqual([{ url: "https://slowpokecoffee.com/plans", title: "Plans", at: 5, chat: "Compare subscriptions" }, { url: "https://example.com/slow", title: "Slow", at: 6, chat: "Compare subscriptions" }]);
  expect(history.suggest("c1", "brew").yours.map((one) => one.title)).toEqual(["Brew guide"]);
  expect(history.suggest("c1", "nothing like it")).toEqual({ yours: [], others: [] });
  history.forgetChat("c3");
  expect(history.suggest("c1", "slow").others).toEqual([]);
});

test("the history is kept on disk and comes back", () => {
  const dir = mkdtempSync(join(tmpdir(), "demesne-history-")), file = join(dir, "browser-history.json");
  const history = new BrowserHistory(file);
  history.add("c1", "https://slowpour.co/", "Slow Pour", "you", 1);
  history.flush();
  expect(new BrowserHistory(file).suggest("c9", "slow").yours.map((one) => one.title)).toEqual(["Slow Pour"]);
  rmSync(dir, { recursive: true, force: true });
});
