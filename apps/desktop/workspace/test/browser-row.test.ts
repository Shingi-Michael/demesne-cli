import { expect, test } from "bun:test";
import { browserTarget } from "../browser-row.ts";

test("a browser step names the control the model used by number", () => {
  expect(browserTarget({ input: { action: "open", url: "http://localhost:5173/login" }, detail: "localhost:5173/login" })).toBe("localhost:5173/login");
  expect(browserTarget({ input: { action: "click", ref: 12 }, message: JSON.stringify({ did: 'button "Save"', changed: "new text" }) })).toBe("button “Save”");
  expect(browserTarget({ input: { action: "click", ref: 12 } })).toBe("");
  expect(browserTarget({ input: { action: "click", ref: "Save" }, detail: "“Save”", message: "not json" })).toBe("“Save”");
  expect(browserTarget({ input: { action: "type", ref: 3, text: "Ada" }, message: JSON.stringify({ did: 'textbox "Name"' }) })).toBe("“Ada” into textbox “Name”");
  expect(browserTarget({ input: { action: "type", text: "Ada" }, detail: "“Ada”" })).toBe("“Ada”");
  expect(browserTarget({ input: { action: "choose", ref: 4, value: "Ireland" }, message: JSON.stringify({ did: 'select "Country" → “Ireland”' }) })).toBe("select “Country” → “Ireland”");
  expect(browserTarget({ input: { action: "extract", save: "plans.csv" }, message: JSON.stringify({ extracted: { table: "Subscription plans", columns: ["Plan", "Bags", "Monthly", "Yearly"], rows: [[], [], []] }, saved: "data/plans.csv: 3 rows, 4 columns" }) })).toBe("“Subscription plans” · 3 rows, 4 columns · saved plans.csv");
  expect(browserTarget({ input: { action: "save" }, message: JSON.stringify({ did: "as pricing.pdf · 1 page" }) })).toBe("as pricing.pdf · 1 page");
  expect(browserTarget({ input: { action: "back" }, message: JSON.stringify({ title: "Sign in", changed: "went to /" }) })).toBe("Sign in");
  expect(browserTarget({ input: { action: "wait", for: "Saved" }, detail: "for “Saved”", message: JSON.stringify({ did: "“Saved” is on the page" }) })).toBe("for “Saved”");
});

test("a hand-over step says what the model asked of you", () => {
  expect(browserTarget({ input: { action: "hand_over", reason: "Sign in to the admin" } })).toBe("Sign in to the admin");
});
