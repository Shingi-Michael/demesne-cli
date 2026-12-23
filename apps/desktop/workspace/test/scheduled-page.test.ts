import { expect, test } from "bun:test";
import type { Routine } from "@demesne/protocol";
import { clockWords, whenInClock } from "../clock.ts";
import { scheduledPage } from "../scheduled-page.ts";

const routine = (more: Partial<Routine> = {}): Routine => ({ id: "a", text: "Every Monday at 17:00, list the PRs", prompt: "List the PRs", days: [1], at: "17:00", workspace: "/work/shop", on: true, createdAt: "2026-12-01T09:00:00.000Z", runs: [], when: "Mondays · 17:00", ...more });

test("one row of Scheduled says every time in the same clock", () => {
  const now = new Date(2026, 11, 23, 9, 0), next = new Date(2026, 11, 28, 17, 0), five = clockWords(next);
  const html = scheduledPage({ routines: [routine({ next: next.toISOString() })], here: "/work/shop", error: "", draft: "" }, now.getTime());
  expect(html).toContain(`Mondays · ${five}`);
  expect(html).toContain(`Next Monday at ${five}`);
  expect(html).toContain('<b title="List the PRs">');
});

test("a when keeps its days and only its time changes clock", () => {
  expect(whenInClock("Weekdays · 8:30")).toBe(`Weekdays · ${clockWords(new Date(2026, 0, 1, 8, 30))}`);
  expect(whenInClock("Weekdays")).toBe("Weekdays");
});
