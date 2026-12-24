import { isRecord } from "@demesne/protocol";
import { toolError, type AgentTool } from "./tools.ts";

/// The plan checklist (pass 172): on a task of several steps the model lists
/// them once, then marks each one as it goes. How many steps is the model's
/// call, sized to the work; nothing here or in the prompt names a count, since
/// a threshold like "3 or more steps" made nearly every plan exactly three.
/// The chat draws the latest list as a ribbon at the top of the turn, so the
/// person sees the checklist run. It changes nothing and asks nothing.

export const UPDATE_PLAN = "update_plan";
/// Added to what the model reads when update_plan was the only call of its
/// round: that round cost a whole request (the chat read again) for a
/// checklist. Said in the turn, where the model acts on it next round; the
/// stored step keeps its plain result.
export const LONE_PLAN_NOTE = " Sent alone, this update cost a whole request: send update_plan in the same round as your next tool call. No need to tick the last step either: every step is ticked when your turn ends.";
export type PlanStatus = "pending" | "in_progress" | "completed";
export interface PlanStep { step: string; status: PlanStatus }

const STATUSES: readonly PlanStatus[] = ["pending", "in_progress", "completed"];
const MAX_STEPS = 20;
const STEP_MAX = 120;

/// The steps a call carries, cleaned: blank ones dropped, long ones cut, at most one in progress.
export function planSteps(input: unknown): PlanStep[] {
  if (!isRecord(input) || !Array.isArray(input.steps)) throw toolError("MISSING_STEPS", "update_plan needs steps", "pass the whole plan as steps: [{ step, status }]");
  const steps: PlanStep[] = [];
  for (const item of input.steps) {
    if (!isRecord(item) || typeof item.step !== "string") continue;
    const step = item.step.replace(/\s+/g, " ").trim().slice(0, STEP_MAX);
    if (!step) continue;
    const status = STATUSES.includes(item.status as PlanStatus) ? item.status as PlanStatus : "pending";
    steps.push({ step, status });
  }
  if (!steps.length) throw toolError("MISSING_STEPS", "the plan has no steps", "list the steps, each a few words");
  if (steps.length > MAX_STEPS) throw toolError("TOO_MANY_STEPS", `the plan has over ${MAX_STEPS} steps`, "group them into fewer, larger steps");
  // One step in progress at a time: later ones wait.
  let running = false;
  for (const step of steps) if (step.status === "in_progress") { if (running) step.status = "pending"; running = true; }
  return steps;
}

export function updatePlanTool(): AgentTool {
  return {
    definition: {
      name: UPDATE_PLAN,
      description: "Show the person a checklist of your plan. Use as many steps as the work truly has, a few words each; there is no target count. Call it with the first step in_progress, and again with the whole list as each step completes or the plan changes. Always send it alongside that step's first real tool call in the same round, never in a round of its own, and don't send one just to tick the last step: every step is ticked when your turn ends. Skip it for asks that take only a few tool calls.",
      inputSchema: {
        type: "object",
        properties: {
          steps: {
            type: "array",
            minItems: 1,
            maxItems: MAX_STEPS,
            items: {
              type: "object",
              properties: {
                step: { type: "string", minLength: 1, maxLength: STEP_MAX },
                status: { type: "string", enum: [...STATUSES] },
              },
              required: ["step", "status"],
              additionalProperties: false,
            },
          },
        },
        required: ["steps"],
        additionalProperties: false,
      },
    },
    permission: () => null,
    async execute(input) {
      const steps = planSteps(input);
      const done = steps.filter((step) => step.status === "completed").length;
      return `Plan updated: ${done} of ${steps.length} done.`;
    },
  };
}
