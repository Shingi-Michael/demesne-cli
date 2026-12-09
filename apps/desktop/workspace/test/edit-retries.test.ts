import { expect, test } from "bun:test";
import type { ToolEntry } from "@demesne/workbench/entries.ts";
import { editRetries } from "../edit-retries.ts";

function step(id: number, name: string, state: ToolEntry["state"], input: ToolEntry["input"], message?: string): ToolEntry {
  return { id, type: "tool", name, state, input, message, toolCallId: String(id), phase: "change", startedAt: id };
}
test("a retry survives intervening inspection and leaves other edits and later work independent", () => {
  const steps = [
    step(1, "edit_file", "failed", {path:"app/file.ts"}),
    step(2, "write_file", "denied", {path:"test/file.ts"}),
    step(3, "read_file", "done", {path:"app/file.ts"}),
    step(4, "edit_file", "failed", {path:"app/file.ts"}),
    step(5, "edit_file", "done", {path:"app/file.ts"}),
    step(6, "edit_file", "done", {path:"app/file.ts"}),
  ];
  const groups = editRetries(steps);
  expect(groups.get(1)?.attempts.map(t => t.id)).toEqual([1,4,5]);
  expect(groups.get(5)).toBe(groups.get(1));
  expect(groups.get(2)?.attempts.at(-1)?.state).toBe("denied");
  expect(groups.has(3) || groups.has(6)).toBe(false);
});
test("a token-only repair belongs to the actual rejected draft; a different option stays failed", () => {
  const token = "foundry-draft:00000000-0000-0000-0000-000000000001";
  const groups = editRetries([
    step(1,"foundry_save","failed",{title:"Toolbar"}, "Repair this draft with " + token),
    step(2,"foundry_save","failed",{title:"Other page"}),
    step(3,"foundry_save","done",{source:token,walkthrough_options:{A:1}}),
    step(4,"foundry_compare","failed",{id:"p",option:"B"}),
    step(5,"foundry_compare","done",{id:"p",option:"A"}),
  ]);
  expect(groups.get(3)?.label).toBe("Toolbar");
  expect(groups.get(3)?.attempts.map(t => t.id)).toEqual([1,3]);
  expect(groups.get(4)?.attempts.at(-1)?.state).toBe("failed");
  expect(groups.has(5)).toBe(false);
});
