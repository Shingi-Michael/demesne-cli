import { expect, test } from "bun:test";
import { chatShown, latestShown, shownCardHTML, shownRatio } from "../workspace/shown-card.ts";
import { chatPile } from "../workspace/shot-pile.ts";

const picture = { id: "0f8fad5b-d9cb-469f-a165-70867728950e", width: 800, height: 600 };
const step = (toolCallId: string, name: string, message: Record<string, unknown>, state = "done") =>
  ({ type: "tool", toolCallId, name, state, input: {}, message: JSON.stringify(message) });
const figma = step("c1", "open", { shown: "window", name: "Figma", app: "Figma", title: "Roaster", kind: "app", picture });
const live = step("c2", "show", { shown: "app", name: "localhost:5173", url: "http://localhost:5173/", live: true });
const file = step("c3", "show", { shown: "file", name: "design.png", path: "design.png" });

test("the newest thing the last answer opened or showed gets the card", () => {
  const all = chatShown([{ entries: [figma, live] }]);
  expect(all.map((one) => one.id)).toEqual(["c1", "c2"]);
  expect(latestShown(all)?.id).toBe("c2");
  // Nothing in the last answer: no card (it went when you sent your next message).
  expect(latestShown([])).toBeNull();
  // A file goes to the file preview card instead.
  expect(latestShown(chatShown([{ entries: [figma, file] }]))).toBeNull();
  // A window with no picture has nothing to show.
  expect(latestShown(chatShown([{ entries: [step("c4", "open", { shown: "window", name: "Notes", app: "Notes", kind: "app" })] }]))).toBeNull();
  expect(chatShown([{ entries: [step("c5", "open", {}, "failed")] }])).toEqual([]);
});

test("the card is just the picture: no buttons, its own shape, never the keyboard", () => {
  const [window, app] = chatShown([{ entries: [figma, live] }]);
  const html = shownCardHTML(window!, () => "data:image/png;base64,AQ==");
  expect(html).toContain('data-name="Roaster"');
  expect(html).toContain('src="data:image/png;base64,AQ=="');
  expect(html).toContain('data-action="shown-look"');
  expect(html).not.toContain("<button");
  expect(html).not.toContain("Bring to front");
  expect(html).toContain("aspect-ratio:1.333");
  expect(html).not.toContain("sh-live");
  const liveHtml = shownCardHTML(app!, () => undefined);
  expect(liveHtml).toContain('class="card sh"');
  expect(liveHtml).toContain('<iframe src="http://localhost:5173/"');
  expect(liveHtml).toContain('data-live="http://localhost:5173/"');
  expect(liveHtml).toContain('tabindex="-1"');
  expect(liveHtml).toContain('class="sh-live"');
  expect(liveHtml).not.toContain("Open ↗");
  expect(shownRatio(app!)).toBe(1.6);
  // A very tall or very wide picture is kept between square and 2:1.
  expect(shownRatio({ ...window!, picture: { ...picture, width: 300, height: 900 } })).toBe(1);
  expect(shownRatio({ ...window!, picture: { ...picture, width: 3000, height: 900 } })).toBe(2);
});

test("earlier pictures fold into the screenshots pile", () => {
  const pile = chatPile([{ entries: [figma, live] }]);
  expect(pile).toEqual([{ id: picture.id, caption: "Roaster", by: "chat" }]);
});
