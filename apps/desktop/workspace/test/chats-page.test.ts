import { expect, test } from "bun:test";
import { atWords, chatsPage, dayHead, type ChatsPageChat } from "../chats-page.ts";

const now = new Date(2026, 11, 23, 15, 0);
const at = (day: number, hour = 9, month = 11, year = 2026) => new Date(year, month, day, hour).toISOString();
const chat = (id: string, over: Partial<ChatsPageChat> = {}): ChatsPageChat => ({ id, title: `Chat ${id}`, at: at(23), workspace: "/p/demesne-cli", here: true, status: "completed", ...over });

test("chats stand under their day, and the row says only what the heading doesn't", () => {
  expect([at(23), at(22, 23), at(18), at(2), at(9, 9, 10), at(9, 9, 10, 2025)].map((day) => dayHead(day, now))).toEqual(["Today", "Yesterday", "This week", "December", "November", new Date(2025, 10, 9).toLocaleDateString([], { month: "long", year: "numeric" })]);
  expect(atWords(at(23, 9), now)).toBe(new Date(2026, 11, 23, 9).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
  expect(atWords(at(18), now)).toBe(new Date(2026, 11, 18).toLocaleDateString([], { weekday: "short" }));
  const html = chatsPage("active", [chat("old", { at: at(18) }), chat("new"), chat("newer", { at: at(23, 12) })], null, undefined, now);
  expect(html.match(/cp-day-head">[^<]*/g)).toEqual(['cp-day-head">Today', 'cp-day-head">This week']);
  expect(html.indexOf("Chat newer")).toBeLessThan(html.indexOf("Chat new<"));
});

test("a row says what the chat waits on, does, or was last asked", () => {
  const html = chatsPage("active", [
    chat("a", { waiting: true, ask: { kind: "permission", id: "p", verb: "run", target: "git push", rule: null, allowedBefore: 0 } }),
    chat("b", { waiting: true, ask: { kind: "question", text: "Which one <first>?" } }),
    chat("c", { status: "running" }), chat("d", { status: "failed" }), chat("e", { lastAsk: "Make it calmer" }), chat("f", { lastAsk: "Chat f" }),
  ], null, undefined, now);
  for (const words of ["Wants to run git push", "Which one &lt;first&gt;?", "Working", "Stopped with an error", "Make it calmer"]) expect(html).toContain(`<small>${words}</small>`);
  expect(html.match(/cp-mark (ask|run|bad)"/g)).toEqual(['cp-mark ask"', 'cp-mark ask"', 'cp-mark run"', 'cp-mark bad"']);
  expect(html).not.toContain("<small>Chat f</small>");
});

test("a search shows the words that were said, chat by chat, and opens at the message", () => {
  const hit = (sessionId: string, turnId: string, snippet: string, role: "user" | "assistant" = "assistant") => ({ sessionId, title: `Chat ${sessionId}`, workspace: null, turnId, role, at: at(22), snippet });
  const hits = [hit("x", "t1", "the \u0002flicker\u0003 came from <b>"), hit("y", "t2", "a \u0002flicker\u0003", "user"), ...["t3", "t4", "t5", "t6"].map((turn) => hit("x", turn, "\u0002flicker\u0003"))];
  const html = chatsPage("active", [chat("z", { title: "Fix the flicker" })], null, { query: "flick", hits }, now);
  expect(html).toContain("6 messages in 2 chats");
  expect(html).toContain("the <mark>flicker</mark> came from &lt;b&gt;");
  expect(html).toContain("<b>You</b>");
  expect(html).toContain("&quot;turn&quot;:&quot;t1&quot;");
  expect(html).toContain("1 more message in this chat");
  // A chat named so comes first, and the tabs step back while you search.
  expect(html.indexOf("Fix the flicker")).toBeLessThan(html.indexOf("Chat x"));
  expect(html).not.toContain('role="tab"');
  expect(chatsPage("active", [], null, { query: "zzz", hits: null }, now)).toContain("Looking…");
  expect(chatsPage("active", [], null, { query: "<zzz>", hits: [] }, now)).toContain("No chat says “&lt;zzz&gt;”");
});

test("the archive keeps Restore on each row", () => {
  const html = chatsPage("archived", [], [chat("gone")], undefined, now);
  expect(html).toContain('aria-label="Restore Chat gone"');
  expect(html).toContain('aria-selected="true"');
});
