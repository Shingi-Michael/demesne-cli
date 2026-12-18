import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";

// Every click on a [data-action] goes to dispatch() in live.ts. A name it
// doesn't know used to do nothing at all, so a misspelt action was a dead button.
const dir = new URL("../", import.meta.url);
const live = readFileSync(new URL("live.ts", dir), "utf8");
const body = (name: string) => {
  const start = live.indexOf(`async function ${name}(`);
  expect(start).toBeGreaterThan(0);
  return live.slice(start, live.indexOf("\n}\n", start) + 2).trimEnd();
};
const dispatch = body("dispatch");
const compared = (source: string) => new Set([...source.matchAll(/action === "([\w-]+)"/g)].map((match) => match[1]!));
// Handled in dispatch: compared by name, or in a list it checks (not the
// pageOpen list at the top, which only closes the page first).
const handled = compared(dispatch.split("\n").filter((line) => !line.includes("pageOpen && [")).join("\n"));
for (const list of dispatch.matchAll(/\[([^\]]*)\]\s*\.includes\(action\)/g)) {
  if (dispatch.slice(Math.max(0, list.index! - 12), list.index).includes("pageOpen &&")) continue;
  for (const name of list[1]!.matchAll(/"([\w-]+)"/g)) handled.add(name[1]!);
}
// Whole families sent on to the backend as they are.
const families = [...dispatch.matchAll(/action\.startsWith\("([\w-]+)"\)\) return act\(\(\) => api\(action/g)].map((match) => match[1]!);
// foundry-… go to foundryAction (and foundryOpenAction for an open mockup).
const foundry = new Set([...compared(body("foundryAction")), ...compared(body("foundryOpenAction"))]);
// Fixed by its own change: it adds this to dispatch's last list.
const pending = new Set(["permission-mode"]);

test("every data-action the workspace draws has a handler", () => {
  const found = new Map<string, string>();
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".ts"))) {
    const text = readFileSync(new URL(file, dir), "utf8");
    for (const match of text.matchAll(/data-action="([\w-]+)"|dataset\.action = "([\w-]+)"/g)) found.set(match[1] ?? match[2]!, file);
  }
  expect(found.size).toBeGreaterThan(40);
  expect(dispatch).toContain('action.startsWith("foundry-")) return foundryAction(action, args)');
  const dead = [...found].filter(([action]) => {
    if (pending.has(action)) return false;
    if (action.startsWith("foundry-")) return !foundry.has(action);
    return !handled.has(action) && !families.some((family) => action.startsWith(family));
  }).map(([action, file]) => `${action} (${file})`);
  expect(dead).toEqual([]);
});

test("an action nothing handles says so in the console", () => {
  // The warning is the last thing dispatch does, after the list sent straight to the backend.
  const end = dispatch.lastIndexOf("return api(action, args);");
  const warn = dispatch.indexOf("console.warn(");
  expect(warn).toBeGreaterThan(end);
  expect(dispatch.slice(warn)).toMatch(/^console\.warn\(`[^`]*\$\{action\}[^`]*`\);\n\}$/);
  // choose-row with no row (an empty list) is handled, not unknown.
  const chooseRow = dispatch.slice(dispatch.indexOf('if (action === "choose-row")'), dispatch.indexOf('if (action === "complete-command")'));
  expect(chooseRow.trimEnd()).toEndWith("return;\n  }");
});
