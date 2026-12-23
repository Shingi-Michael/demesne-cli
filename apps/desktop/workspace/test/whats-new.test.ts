import { expect, test } from "bun:test";
import { releaseLine } from "../release-line.ts";
import { isSettingsSection } from "../settings-page.ts";
import { keepNews, NEWS, newsSeen, newsWaits, startNews, unopened, whatsNewPage } from "../whats-new.ts";

const store = () => { const kept = new Map<string, string>(); return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) }; };

test("every entry is dated, newest first, short, and leads somewhere", () => {
  expect(new Set(NEWS.map((entry) => entry.id)).size).toBe(NEWS.length);
  expect(NEWS.map((entry) => entry.day)).toEqual(NEWS.map((entry) => entry.day).sort().reverse());
  for (const entry of NEWS) {
    expect(entry.day).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(entry.title.length).toBeLessThanOrEqual(44);
    expect(entry.line.length).toBeLessThanOrEqual(92);
    expect(entry.line).toEndWith(".");
    expect(Boolean(entry.open || entry.ask || entry.read)).toBe(true);
    expect(Boolean(entry.open && entry.ask)).toBe(false);
    if (entry.read) expect(entry.read).toStartWith("https://");
    if (entry.open && "settings" in entry.open) expect(isSettingsSection(entry.open.settings)).toBe(true);
  }
});

test("a computer with chats starts with everything new, a fresh one with nothing", () => {
  const old = store();
  expect(newsWaits(newsSeen(old))).toBe(false);
  expect(startNews(old, true)).toBe(true);
  expect(newsWaits(newsSeen(old))).toBe(true);
  expect(startNews(old, true)).toBe(false);
  const fresh = store();
  expect(startNews(fresh, false)).toBe(false);
  expect(unopened(newsSeen(fresh))).toEqual([]);
  const next = [{ id: "later", day: "2027-01-04", title: "Later", line: "Later." }, ...NEWS];
  expect(newsWaits(newsSeen(fresh), next)).toBe(true);
  expect(unopened(newsSeen(fresh), next).map((entry) => entry.id)).toEqual(["later"]);
});

test("looking at the page quiets the line, and opening one takes its dot", () => {
  const kept = store();
  startNews(kept, true);
  keepNews(kept, { opened: [NEWS[0]!.id], looked: NEWS[0]!.id });
  const seen = newsSeen(kept), html = whatsNewPage(seen);
  expect(newsWaits(seen)).toBe(false);
  expect(html).toContain("Not opened yet");
  expect(html.match(/nw-dot on/g)).toHaveLength(NEWS.length - 1);
  expect(html.indexOf(NEWS[0]!.title)).toBeGreaterThan(html.indexOf("<span>Opened</span>"));
  expect(whatsNewPage(newsSeen(store()))).toContain("You have seen all of it");
  const broken = store(); broken.setItem("demesne-news", "{");
  expect(newsWaits(newsSeen(broken))).toBe(false);
});

test("the line above your name says what's new until you look, and an update still comes first", () => {
  const idle = { state: "idle", version: "0.10.47", enabled: true } as const;
  expect(releaseLine(idle, null, true).html).toContain("What's new in 0.10.47");
  expect(releaseLine(null, null, true).html).toContain("What's new</button>");
  expect(releaseLine(idle, null, false).html).not.toContain("What's new");
  expect(releaseLine({ state: "ready", version: "0.10.47", to: "0.10.48" }, null, true).html).not.toContain("data-whats-new");
});
