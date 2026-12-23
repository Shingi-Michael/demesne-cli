import { describe, expect, test } from "bun:test";
import { classifyTurnPhase, isCheck, lastChecks } from "../src/turn-activity.ts";

describe("TurnActivityLedger", () => {

  test("classifies repository checks after a change as verification", () => {
    expect(classifyTurnPhase("git_diff", {}, true)).toBe("verify");
    expect(classifyTurnPhase("git_diff", {}, false)).toBe("inspect");
    expect(classifyTurnPhase("write_file")).toBe("change");
    expect(classifyTurnPhase("search_files")).toBe("inspect");
    expect(classifyTurnPhase("run_command", { argv: ["bun", "run", "test:unit"] })).toBe("verify");
    expect(classifyTurnPhase("run_command", { argv: ["bun", "run", "lint_fix"] })).toBe("verify");
    expect(classifyTurnPhase("run_command", { argv: ["bun", "run", "build-cli"] })).toBe("verify");
  });

  test("a test run is a check, a command left running is not", () => {
    expect(classifyTurnPhase("run_tests", {})).toBe("verify");
    expect(isCheck({ name: "run_tests", phase: "verify", input: {} })).toBe(true);
    expect(isCheck({ name: "run_command", phase: "verify", input: { argv: ["bun", "test"], background: true } })).toBe(false);
    expect(isCheck({ name: "git_diff", phase: "verify", input: {} })).toBe(false);
  });

  test("a check that ran again counts once, by its last run", () => {
    const run = (id: number, name: string, input: Record<string, unknown>, detail?: string) => ({ id, name, phase: "verify", input, ...(detail ? { detail } : {}) });
    const steps = [
      run(1, "run_command", { argv: ["bun", "test"] }, "bun test"),
      run(2, "run_command", { argv: ["tsc"] }, "tsc"),
      run(3, "run_command", { argv: ["bun", "test"] }, "bun test"),
    ];
    expect(lastChecks(steps).map((step) => step.id)).toEqual([2, 3]);
  });

  test("a whole test run stands for the parts that ran before it, not the ones after", () => {
    const run = (id: number, input: Record<string, unknown>) => ({ id, name: "run_tests", phase: "verify", input });
    expect(lastChecks([run(1, { files: ["a.test.ts"] }), run(2, { name: "totals" }), run(3, {})]).map((step) => step.id)).toEqual([3]);
    expect(lastChecks([run(1, {}), run(2, { files: ["a.test.ts"] })]).map((step) => step.id)).toEqual([1, 2]);
  });
});
