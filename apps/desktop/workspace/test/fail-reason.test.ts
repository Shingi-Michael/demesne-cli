import { expect, test } from "bun:test";
import { failReason } from "../fail-reason.ts";

test("a failed edit says why in words, not the code and hint written for the model", () => {
  expect(failReason("[EDIT_NOT_FOUND] old_text was not found in src/total.ts. Hint: read the file again.")).toBe("The words it meant to change aren't in the file.");
  expect(failReason("Error: [EDIT_NOT_UNIQUE] 3 matches")).toBe("The words it meant to change are in the file more than once.");
  expect(failReason("[SOMETHING_ELSE] the file is locked. Hint: wait a moment.")).toBe("The file is locked.");
});

test("only the first line shows, and an empty message falls back", () => {
  expect(failReason("ENOENT: no such file\n  at open")).toBe("ENOENT: no such file");
  expect(failReason("", "did not run")).toBe("did not run");
  expect(failReason("[CODE]")).toBe("failed");
});
