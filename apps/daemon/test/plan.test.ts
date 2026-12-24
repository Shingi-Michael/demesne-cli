import { expect, test } from "bun:test";
import { planSteps, updatePlanTool } from "../src/plan.ts";

const run = (input: unknown) => updatePlanTool().execute(input, { workspaceRoot: "", signal: new AbortController().signal });

test("update_plan reports how far the plan is", async () => {
  expect(await run({ steps: [{ step: "Find it", status: "completed" }, { step: "Fix it", status: "in_progress" }, { step: "Test it", status: "pending" }] }))
    .toBe("Plan updated: 1 of 3 done.");
  expect(updatePlanTool().permission({})).toBeNull();
});

test("plan steps are cleaned: blanks dropped, one in progress, unknown status pending", () => {
  expect(planSteps({ steps: [
    { step: "  Find   it ", status: "in_progress" },
    { step: "", status: "pending" },
    { step: "Fix it", status: "in_progress" },
    { step: "Test it", status: "maybe" },
  ] })).toEqual([
    { step: "Find it", status: "in_progress" },
    { step: "Fix it", status: "pending" },
    { step: "Test it", status: "pending" },
  ]);
});

test("a plan needs steps, and not too many", async () => {
  await expect(run({})).rejects.toThrow("MISSING_STEPS");
  await expect(run({ steps: [{ step: " ", status: "pending" }] })).rejects.toThrow("MISSING_STEPS");
  await expect(run({ steps: Array.from({ length: 21 }, (_, i) => ({ step: `Step ${i}`, status: "pending" })) })).rejects.toThrow("TOO_MANY_STEPS");
});

test("the plan's size is the model's call: no step count is named anywhere it reads", async () => {
  const { defaultSystemPrompt } = await import("../src/engine.ts");
  const description = updatePlanTool().definition.description;
  const prompt = defaultSystemPrompt("/repo");
  for (const words of [description, prompt]) {
    // A threshold like "3 or more steps" anchored every plan at three.
    expect(words).not.toMatch(/\b(3|three) or more\b/i);
  }
  expect(description).toContain("no target count");
  expect(prompt).toContain("there is no set number");
  // A single step still draws; the schema only bars an empty list.
  expect(planSteps({ steps: [{ step: "Fix it", status: "in_progress" }] })).toHaveLength(1);
});

test("the model is told a lone checklist update costs a request, and that the last tick is free", async () => {
  const { defaultSystemPrompt } = await import("../src/engine.ts");
  const { LONE_PLAN_NOTE } = await import("../src/plan.ts");
  expect(LONE_PLAN_NOTE).toContain("whole request");
  for (const words of [updatePlanTool().definition.description, defaultSystemPrompt("/repo")]) expect(words).toContain("ticked when your turn ends");
});
