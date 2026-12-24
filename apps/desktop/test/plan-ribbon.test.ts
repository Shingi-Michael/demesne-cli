import { expect, test } from "bun:test";
import { finishedPlan, planRibbonHTML } from "../workspace/plan-ribbon.ts";

test("a finished turn's checklist shows every step done, even without a last update", () => {
  const plan = [
    { step: "Find it", status: "completed" as const },
    { step: "Fix it", status: "completed" as const },
    { step: "Test it", status: "in_progress" as const },
  ];
  expect(planRibbonHTML(plan, { runId: "r", live: false, open: false })).toContain("2 of 3 steps");
  const html = planRibbonHTML(finishedPlan(plan), { runId: "r", live: false, open: false });
  expect(html).toContain("3 steps");
  expect(html).not.toContain("of 3 steps<");
  expect(plan[2]!.status).toBe("in_progress");
});
