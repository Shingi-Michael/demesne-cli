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

test("a path that isn't there reads as its name and folder, and names keep their case", () => {
  expect(failReason("Error: [NOT_FOUND] src/checkout/discount.ts: path does not exist. Hint: run list_files")).toBe("There's no file called discount.ts in src/checkout.");
  expect(failReason("[NOT_FOUND] src/checkout: path does not exist. Hint: look")).toBe("There's nothing called checkout in src.");
  expect(failReason("[NOT_FOUND] no file at notes.md. Hint: look")).toBe("There's no file called notes.md.");
  expect(failReason("[UNREACHABLE] example.com doesn't resolve. Hint: check")).toBe("example.com doesn't resolve.");
});
