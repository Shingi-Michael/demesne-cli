import { expect, test } from "bun:test";
import type { FoundryArtifact } from "@demesne/protocol";
import { chatOf, askSaid, foundryPage, openFoot, openHead, pictureURL, savedLine, shelfKey, stageHTML, wipeHTML } from "../foundry-page.ts";

const artifact = (id: string, title: string, kind: FoundryArtifact["kind"] = "html"): FoundryArtifact =>
  ({ id, title, kind, workspace: null, sessionId: "s1", createdAt: "2026-11-07T10:00:00Z", updatedAt: "2026-11-08T10:00:00Z", version: 2, description: "", basedOn: null });
const now = new Date();
const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9).toISOString();
const earlier = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 9).toISOString();

test("Foundry is one long page: every version, newest first, under its day, at real size", () => {
  const html = foundryPage({
    list: [artifact("a1", "Coffee pricing"), artifact("b2", "Brief", "markdown")],
    versions: [
      { artifactId: "a1", version: 2, createdAt: today, sessionId: "s1", note: "Blue" },
      { artifactId: "b2", version: 1, createdAt: today, sessionId: null, note: "" },
      { artifactId: "a1", version: 1, createdAt: earlier, sessionId: "s1", note: "" },
      { artifactId: "gone", version: 1, createdAt: earlier, sessionId: null, note: "" },
    ],
    error: "",
    chatTitle: (id) => id === "s1" ? "Pricing page" : null,
  });
  // Two days, the newest first.
  expect(html.match(/class="fd-day"/g)?.length).toBe(2);
  expect(html.indexOf(">Today<")).toBeLessThan(html.indexOf(">Yesterday<"));
  expect(html).not.toContain("fd-days");
  // Each version once, its line and its page; a deleted artifact's versions drop out.
  expect(html.match(/class="fd-item"/g)?.length).toBe(3);
  expect(html).toContain(`data-fd="${shelfKey("a1", 2)}"`);
  expect(html).toMatch(/from <button[^>]*data-action="select-session"[^>]*>“Pricing page”<\/button>/);
  expect(html).toContain("<b>v2 · Blue</b>");
  expect(html).toContain("foundry://artifact/a1?v=1&amp;stack=1");
  expect(html).toContain('loading="lazy"');
  // A document renders through the sanitizer once it scrolls near.
  expect(html).toContain(`data-md="${shelfKey("b2", 1)}"`);
  // Nothing to press on a mockup: only links to where it came from.
  expect(html).not.toMatch(/<button[^>]*data-action="foundry-(version|close|delete|export)/);
});

test("an empty Foundry says how mockups get there", () => {
  expect(foundryPage({ list: [], versions: [], error: "", chatTitle: () => null })).toContain("Nothing made yet");
  expect(foundryPage({ list: null, versions: null, error: "", chatTitle: () => null })).toContain("Reading Foundry");
});

test("a mockup shows its description, its version's name and what it was based on (pass 208 A)", () => {
  const html = foundryPage({
    list: [{ ...artifact("a1", "Roaster pricing"), description: "Three plans. Try the yearly switch." }, { ...artifact("p2", "Roaster pricing, phone"), basedOn: { id: "a1", version: 2 } }],
    versions: [{ artifactId: "p2", version: 1, createdAt: today, sessionId: null, note: "First take" }],
    error: "",
    chatTitle: () => null,
  });
  expect(html).not.toContain("Three plans");
  expect(html).toContain("<b>v1 · First take</b>");
  expect(html).toMatch(/based on <button[^>]*data-action="foundry-open"[^>]*>Roaster pricing v2<\/button>/);
  expect(html).toContain('data-args="{&quot;id&quot;:&quot;a1&quot;,&quot;version&quot;:2}"');
});

test("what one ask made sits together, the one it would use first and marked (pass 208 A)", () => {
  const list = [{ ...artifact("calm", "Calm"), description: "Quiet." }, artifact("bold", "Bold"), artifact("old", "Old")];
  const versions = [
    { artifactId: "calm", version: 1, createdAt: today, sessionId: "s1", turnId: "t1", note: "", recommended: false },
    { artifactId: "bold", version: 1, createdAt: today, sessionId: "s1", turnId: "t1", note: "", recommended: true },
    { artifactId: "old", version: 3, createdAt: today, sessionId: "s1", turnId: "t0", note: "", recommended: true },
  ];
  const html = foundryPage({ list, versions, error: "", chatTitle: () => null });
  expect(html.indexOf('data-fd="bold:1"')).toBeLessThan(html.indexOf('data-fd="calm:1"'));
  expect(html).toContain("<p class=\"fd-desc\">Quiet.</p>");
  // Only where one ask made several does the pick show.
  expect(html.match(/fd-rec-pill/g)?.length).toBe(1);
  expect(html).toMatch(/class="fd-item fd-rec" data-fd="bold:1"/);
});

test("each version says why it looks the way it does, quietly under the description (pass 218 A)", () => {
  const html = foundryPage({
    list: [{ ...artifact("a1", "Roastery pricing"), description: "Three plans." }],
    versions: [
      { artifactId: "a1", version: 2, createdAt: today, sessionId: null, note: "Middle leads", why: { direction: "Warm paper & a serif.", look: "The dark middle plan.", dropped: "" } },
      { artifactId: "a1", version: 1, createdAt: today, sessionId: null, note: "" },
    ],
    error: "",
    chatTitle: () => null,
  });
  // Direction and what to look at; a line with nothing dropped is left out, and so is a version saved before.
  expect(html.match(/class="fd-why"/g)?.length).toBe(1);
  expect(html).toContain("<dt>Direction</dt><dd>Warm paper &amp; a serif.</dd><dt>Look at</dt><dd>The dark middle plan.</dd></dl>");
  expect(html).not.toContain("<dt>Dropped</dt>");
  expect(html.indexOf("fd-desc")).toBeLessThan(html.indexOf("fd-why"));
  expect(html.indexOf("fd-why")).toBeLessThan(html.indexOf("fd-ver"));
});

test("a version that follows what you liked before says so in a fourth quiet line (pass 245 A)", () => {
  const page = (followed: string) => foundryPage({
    list: [{ ...artifact("a1", "Checkout page"), description: "The last step." }],
    versions: [{ artifactId: "a1", version: 1, createdAt: today, sessionId: null, note: "", why: { direction: "Warm paper.", look: "The total.", dropped: "A coupon box.", followed } }],
    error: "",
    chatTitle: () => null,
  });
  expect(page("Serif headings; one accent, on Pay only")).toContain("<dt>Dropped</dt><dd>A coupon box.</dd><dt>Your taste</dt><dd>Serif headings; one accent, on Pay only</dd></dl>");
  // Nothing learned applied: no line, never an empty one.
  for (const none of ["none", "None apply here.", ""]) expect(page(none)).not.toContain("Your taste");
});

test("a version quotes the ask that made it, and says which merged pull request built it (pass 219 A)", () => {
  const prOpened = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10).toISOString();
  const later = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 11).toISOString();
  const long = `Make the middle plan the obvious choice, ${"and keep it calm ".repeat(12)}please`;
  const html = foundryPage({
    list: [artifact("a1", "Roastery pricing"), artifact("p2", "Roastery pricing, phone"), artifact("o3", "Opening hours")],
    versions: [
      { artifactId: "p2", version: 1, createdAt: later, sessionId: "s1", note: "", ask: "Now show me the pricing on a phone" },
      { artifactId: "a1", version: 2, createdAt: today, sessionId: "s1", note: "", ask: long },
      { artifactId: "a1", version: 1, createdAt: earlier, sessionId: "s1", note: "" },
      { artifactId: "o3", version: 1, createdAt: today, sessionId: "s2", note: "", ask: "Hours <card>" },
    ],
    error: "",
    chatTitle: () => null,
    builtIn: (id) => id === "s1" ? { number: 622, createdAt: prOpened } : null,
  });
  expect(html).toContain('<p class="fd-ask">You asked <q title="Now show me the pricing on a phone">Now show me the pricing on a phone</q></p>');
  // A long ask is cut on the page and whole on hover; it is escaped.
  expect(html).toContain(`title="${long}"`);
  expect(html).toMatch(/<q title="[^"]+">Make the middle plan[^<]{100,160}…<\/q>/);
  expect(html).toContain("Hours &lt;card&gt;");
  // Built: only the newest version of each mockup the chat made before it opened the pull request.
  expect(html.match(/class="fd-built"/g)?.length).toBe(1);
  expect(html).toMatch(/data-fd="a1:2"[\s\S]*?built in <button[^>]*data-action="pr-github"[^>]*data-args="\{&quot;id&quot;:&quot;s1&quot;\}"[^>]*>#622<\/button>/);
  expect(html.slice(html.indexOf('data-fd="p2:1"'), html.indexOf('data-fd="a1:2"'))).not.toContain("fd-built");
  // Older versions saved before asks were kept show no line.
  expect(html.match(/class="fd-ask"/g)?.length).toBe(3);
});

test("the newest version of a page can take notes, and a version made from notes shows what changed (pass 233 A)", () => {
  const html = foundryPage({
    list: [artifact("a1", "Coffee pricing"), artifact("b2", "Brief", "markdown"), artifact("c3", "Badge", "svg")],
    versions: [
      { artifactId: "a1", version: 2, createdAt: today, sessionId: "s1", note: "Blue" },
      { artifactId: "a1", version: 1, createdAt: earlier, sessionId: "s1", note: "" },
      { artifactId: "b2", version: 2, createdAt: today, sessionId: null, note: "" },
      { artifactId: "c3", version: 2, createdAt: today, sessionId: null, note: "" },
    ],
    error: "", chatTitle: () => null, changed: new Set([shelfKey("a1", 2)]),
  });
  const section = (key: string) => html.slice(html.indexOf(`data-fd="${key}"`)).split("</section>")[0]!;
  // The line that says notes wait is there, empty and hidden, only under the newest version of a page with parts.
  expect(section(shelfKey("a1", 2))).toContain('<p class="fd-notes" aria-live="polite" hidden></p>');
  expect(section(shelfKey("a1", 1))).not.toContain("fd-notes");
  expect(section(shelfKey("b2", 2))).not.toContain("fd-notes");
  expect(section(shelfKey("c3", 2))).not.toContain("fd-notes");
  // At rest nothing new shows: no button, no field.
  expect(section(shelfKey("a1", 2))).not.toMatch(/fn-|<input|<form/);
  // The version the notes made outlines what changed, once.
  expect(section(shelfKey("a1", 2))).toMatch(/v=2&amp;stack=1&amp;at=\d+&amp;first=1"/);
  expect(section(shelfKey("a1", 1))).not.toContain("first=1");
});

test("pass 262 C: the mockup you open grows under one calm canvas bar, with rare tools quietly below", () => {
  const view = {
    list: [artifact("a1", "Orders board"), artifact("b2", "Menu")],
    versions: [
      { artifactId: "a1", version: 2, createdAt: today, sessionId: "s1", note: "Timers" },
      { artifactId: "b2", version: 2, createdAt: today, sessionId: null, note: "" },
      { artifactId: "a1", version: 1, createdAt: earlier, sessionId: "s1", note: "First" },
    ],
    error: "",
    chatTitle: (id: string) => id === "s1" ? "Orders chat" : null,
  };
  // Closed: every name opens its mockup here; no canvas bar or utility footer anywhere.
  const closed = foundryPage(view);
  expect(closed).toMatch(/data-action="foundry-grow"[^>]*data-args="\{&quot;id&quot;:&quot;a1&quot;,&quot;version&quot;:2\}"/);
  expect(closed).not.toContain("fd-bar");
  expect(closed).not.toContain("fd-utils");
  // Open at v2: only that one grows with the calm top bar (back, title, v2 pill, variant slot, Open chat).
  const open = foundryPage({ ...view, open: { id: "a1", at: 2, shown: 2 } });
  expect(open.match(/fd-item[^"]*fd-open/g)?.length).toBe(1);
  expect(open).toContain(`fd-open" data-fd="${shelfKey("a1", 2)}"`);
  expect(open.match(/class="fd-ln fd-bar"/g)?.length).toBe(1);
  expect(open).toContain('data-action="foundry-shrink"');
  expect(open).toContain('<span class="fd-ver-pill" aria-live="polite" title="1 other generation below">v2<span class="fd-ver-of"> of 2</span></span>');
  expect(open).not.toContain("foundry-versions");
  expect(open).toContain('<div class="fd-bar-mid"></div>');
  expect(open).toContain('data-action="select-session"');
  expect(open).toContain(">Open chat ↗</button>");
  // Rare actions sit below the fold as plain words, not icon buttons in the top bar.
  const bar = open.split('<div class="fd-ln fd-bar">')[1]!.split('<div class="fd-stage')[0]!;
  for (const rare of ["foundry-code", "foundry-compare", "foundry-branch", "foundry-copy", "foundry-share"]) {
    expect(bar).not.toContain(`data-action="${rare}"`);
    expect(open).toContain(`data-action="${rare}"`);
  }
  // Every other generation stacks inline right under the open one, at real size: none hidden behind a picker.
  const gens = open.split('<section class="fd-item fd-open"')[1]!;
  expect(gens).toContain('<div class="fd-gens" aria-label="1 other generation">');
  expect(gens).toContain(`class="fd-item fd-gen" data-fd="${shelfKey("a1", 1)}"`);
  expect(gens).toContain("foundry://artifact/a1?v=1&amp;stack=1");
  expect(gens).toMatch(/data-action="foundry-shown" data-args="\{&quot;version&quot;:1\}"[^>]*>v1 · First</);
  // It left yesterday's day: each generation shows once, and the day with nothing left drops out.
  expect(open.match(new RegExp(`data-fd="${shelfKey("a1", 1)}"`, "g"))?.length).toBe(1);
  expect(open).not.toContain(">Yesterday<");
  // Bringing v1 to the top opens it in place, with v2 stacked under it; notes stay with the newest version.
  const back = foundryPage({ ...view, open: { id: "a1", at: 1, shown: 1 } });
  expect(back).toContain(`fd-open" data-fd="${shelfKey("a1", 1)}"`);
  expect(back.indexOf(`fd-open" data-fd="${shelfKey("a1", 1)}"`)).toBeLessThan(back.indexOf(`fd-gen" data-fd="${shelfKey("a1", 2)}"`));
  expect(back).toContain("<b>v1 · First</b>");
  expect(back.split(`data-fd="${shelfKey("a1", 1)}"`)[1]!.split("</section>")[0]).not.toContain("fd-notes");
  expect(back.split(`data-fd="${shelfKey("a1", 2)}"`)[1]!.split("</section>")[0]).toContain("fd-notes");
  // The code view replaces the page with its source, escaped; the top bar offers Show design to return.
  const code = foundryPage({ ...view, open: { id: "a1", at: 2, shown: 2, code: "<div class=\"x\">hi</div>" } });
  expect(code).toContain('<pre class="fd-code"');
  expect(code).toContain("&lt;div class=&quot;x&quot;&gt;hi&lt;/div&gt;");
  expect(code).toContain('>Show design</button>');
  // Back says where it goes: the front page, the chat whose link brought you, or just the long page.
  for (const [from, says] of [["front", "Back to Foundry (Esc)"], ["chat", "Back to the chat (Esc)"], [undefined, "Close (Esc)"]] as const)
    expect(foundryPage({ ...view, open: { id: "a1", at: 2, shown: 2, ...(from ? { from } : {}) } })).toContain(`title="${says}"`);
  // What a save or a share says is in the line at the mockup's foot (pass 298 A), beside the page: saving never reloads the mockups.
  expect(open).not.toContain("fd-said");
  expect(savedLine({ id: "a1", at: 2, shown: 2, said: "Saved Orders board v2.html to Downloads", saved: { path: "/x", pdf: false, ready: false } }, "html"))
    .toBe('Saved Orders board v2.html to Downloads<button type="button" class="fd-said-b" data-action="foundry-copy-show">Show</button>');
  // Piece 6 of pass 274: a deck saves as PowerPoint; the other files are offered once, in words.
  const deckLine = savedLine({ id: "d", at: 1, shown: 1, said: "Saved Plan v1.pptx to Downloads", saved: { path: "/y", pdf: false, ready: true, others: ["pdf", "html"] } }, "deck");
  expect(deckLine).toContain(`data-args='{&quot;format&quot;:&quot;pdf&quot;}'>Also as PDF</button>`);
  expect(deckLine).toContain(">Also as a web page</button>");
  expect(savedLine({ id: "s", at: 1, shown: 1, said: "Saved Budget v1.xlsx to Downloads", saved: { path: "/y", pdf: false, ready: true, others: ["csv"] } }, "sheet")).toContain(">Also as CSV</button>");
  expect(savedLine({ id: "d", at: 1, shown: 1, said: "Saved Plan v1.pdf to Downloads", saved: { path: "/y", pdf: true, ready: false, others: [] } }, "deck")).not.toContain("Also as");
  expect(savedLine({ id: "r", at: 1, shown: 1, said: "Saved Counter v1.html to Downloads", saved: { path: "/z", pdf: false, ready: true } }, "react")).toContain(">Also as the .jsx</button>");
  expect(savedLine({ id: "a1", at: 2, shown: 2 }, "html")).toBe("");
});

test("step 3: a deck, doc or dashboard's newest version can be edited in place", () => {
  const open = { id: "d", at: 3, shown: 3 };
  expect(openFoot(open, [1, 2, 3], "doc")).toContain(">Edit text</button>");
  expect(openFoot(open, [1, 2, 3], "html")).not.toContain("Edit text");
  expect(openFoot({ ...open, shown: 2 }, [1, 2, 3], "doc")).not.toContain("Edit text");
  // While editing: Done editing sits once in the top bar, version pill locks, and view source hides.
  const editingOpen = { ...open, editing: { source: "# Hi", base: 3, changes: 1 } };
  const bar = openHead(editingOpen, [1, 2, 3], { title: "Plan", kind: "doc", sessionId: "s1" });
  expect(bar).toContain(">Done editing</button>");
  expect(bar).toContain('<span class="fd-ver-pill" aria-live="polite">v3</span>');
  const foot = openFoot(editingOpen, [1, 2, 3], "doc");
  expect(foot).not.toContain("Done editing");
  expect(foot).not.toContain("View source");
  // The frame comes with its text editable, and nothing plays on it.
  const stage = stageHTML({ id: "d", title: "Plan", kind: "deck" }, { version: 3, createdAt: "2026-11-22T10:00:00Z", stage: null }, false, true);
  expect(stage).toContain("&amp;edit=1");
  expect(stage).not.toContain("data-deck");
  expect(stageHTML({ id: "d", title: "Plan", kind: "deck" }, { version: 3, createdAt: "2026-11-22T10:00:00Z", stage: null })).toContain("data-deck");
});

test("step 4: compare lays the version before over the shown one", () => {
  const open = { id: "d", at: 2, shown: 2 };
  expect(openFoot(open, [1, 2], "html")).toContain(">Compare with v1</button>");
  expect(openFoot({ ...open, shown: 1 }, [1, 2], "html")).not.toContain("foundry-compare");
  const comparing = openFoot({ ...open, compare: true }, [1, 2], "doc");
  expect(comparing).not.toContain("Stop comparing");
  expect(comparing).not.toContain("Edit text");
  expect(openHead({ ...open, compare: true }, [1, 2], { title: "Plan", kind: "doc", sessionId: "s1" })).toContain(">Stop comparing</button>");
  const wipe = wipeHTML("<i>one</i>", "<i>two</i>", 1, 2);
  expect(wipe).toContain('class="fd-wipe-before"><i>one</i>');
  expect(wipe).toContain('role="slider"');
  expect(wipe).toContain('aria-label="Drag to compare v1 and v2"');
  expect(stageHTML({ id: "d", title: "Plan", kind: "deck" }, { version: 1, createdAt: "2026-11-22T10:00:00Z", stage: null }, false, false, true)).not.toContain("data-deck");
});

test("step 7: a new mockup can start from the version shown, but not while you edit", () => {
  const open = { id: "d", at: 3, shown: 2 };
  expect(openFoot(open, [1, 2, 3], "html")).toContain('data-action="foundry-branch"');
  expect(openFoot(open, [1, 2, 3], "html")).toContain('title="Start a new one from v2"');
  expect(openFoot({ ...open, shown: 3, editing: { source: "# Hi", base: 3, changes: 0 } }, [1, 2, 3], "doc")).not.toContain("foundry-branch");
});

test("step 8: share asks first, then shows the link to copy, open or take down", () => {
  const open = { id: "d", at: 3, shown: 3 };
  expect(openFoot(open, [1, 2, 3], "html")).toContain('title="Share v3 as a link"');
  const asking = savedLine({ ...open, share: { asking: true } }, "html");
  expect(asking).toContain("Publish v3 to a link anyone can open, on your GitHub Pages?");
  expect(asking).toContain(">Publish</button>");
  expect(asking).toContain(">Not now</button>");
  const shared = savedLine({ ...open, said: "Shared v3:", share: { url: "https://me.github.io/demesne-shares/abc/", version: 3 } }, "html");
  expect(shared).toContain("me.github.io/demesne-shares/abc/");
  expect(shared).toContain(">Copy link</button>");
  expect(shared).toContain(">Stop sharing</button>");
});

test("words about a mockup go to the chat that made it, whoever saved the version you look at", () => {
  const list = [{ id: "a", basedOn: null }, { id: "copy", basedOn: { id: "a", version: 2 } }, { id: "lone", basedOn: null }, { id: "x", basedOn: { id: "y", version: 1 } }, { id: "y", basedOn: { id: "x", version: 1 } }];
  const saved = (artifactId: string, version: number, sessionId: string | null) => ({ artifactId, version, sessionId, createdAt: today, note: "" });
  const versions = [saved("a", 1, "s1"), saved("a", 2, "s2"), saved("a", 3, null), saved("copy", 1, null), saved("lone", 1, null), saved("x", 1, null), saved("y", 1, null)];
  const to = (id: string, version: number, gone: string[] = []) => chatOf(list, versions, id, version, (chat) => !gone.includes(chat));
  expect(to("a", 1)).toBe("s1");
  // Its words edited on the page: the version before it has the chat. A new one started from it: that one's.
  expect(to("a", 3)).toBe("s2");
  expect(to("copy", 1)).toBe("s2");
  // A chat that was deleted is passed over; one that never was is nobody's.
  expect(to("a", 3, ["s2"])).toBe("s1");
  expect(to("a", 1, ["s1"])).toBe("s2");
  expect(to("lone", 1)).toBeNull();
  expect(to("x", 1)).toBeNull();
  // Open chat goes there too.
  const page = foundryPage({ list: [{ ...artifact("a", "Orders"), version: 3 }], versions: [...versions].reverse(), error: "", chatTitle: (id) => id === "s2" ? "Counter orders" : null, open: { id: "a", at: 3, shown: 3 } });
  expect(page).toMatch(/class="fd-chat-go quiet" data-action="select-session" data-args="\{&quot;id&quot;:&quot;s2&quot;\}" title="Open “Counter orders”"/);
});

test("a mockup's picture is the page and nothing else, and a new version keeps the variant you were on", () => {
  expect(pictureURL("a b", 3)).toBe("foundry://artifact/a%20b?thumb=1&v=3");
  expect(pictureURL("a", 3, "2026-11-07T10:00:00Z")).toBe(`foundry://artifact/a?thumb=1&v=3&at=${Date.parse("2026-11-07T10:00:00Z")}`);
  const page = foundryPage({ list: [artifact("a", "Orders")], versions: [{ artifactId: "a", version: 2, createdAt: today, sessionId: "s1", note: "" }], error: "", chatTitle: () => null, want: new Map([["a:2", "Plain list"]]) });
  expect(page).toContain("&amp;want=Plain%20list");
});

test("what you asked reads as you said it; notes sent along with it are counted", () => {
  expect(askSaid("Make the <middle> one bigger")).toBe('<q title="Make the &lt;middle&gt; one bigger">Make the &lt;middle&gt; one bigger</q>');
  expect(askSaid("bigger times On “Booking page”: 1 · The page: closed from noon ♥ · Tag: keep it")).toMatch(/>bigger times<\/q>, with 2 notes$/);
  expect(askSaid("bigger times On “Booking page”: 1 · The page: closed from noon")).toMatch(/>bigger times<\/q>, with 1 note$/);
  // Notes alone are all there is to say.
  expect(askSaid("On “Booking page”: 1 · The page: closed from noon")).toContain(">On “Booking page”: 1 · The page: closed from noon</q>");
  expect(askSaid("x".repeat(400))).toMatch(/x…<\/q>$/);
});
