import { expect, test } from "bun:test";
import type { ToolEntry } from "@demesne/workbench/entries.ts";
import { resultHTML, resultOpens, stepWhy } from "../step-result.ts";

const step = (over: Partial<ToolEntry>): ToolEntry => ({ id: 1, type: "tool", toolCallId: "c", name: "read_file", input: {}, state: "done", startedAt: 0, phase: "explore", ...over }) as ToolEntry;
const words = (html: string) => html.replace(/<(?=(b|dt|div|span|pre|small|p|td|th|dd)[ >])/g, " <").replace(/<[^>]*>/g, "").replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&").replace(/\s+/g, " ").trim();

test("a finished read, search or test run opens; one whose row says it all doesn't", () => {
  for (const name of ["read_file", "read_files", "search_files", "list_files", "git_diff", "web_fetch", "mcp__linear__search_issues"]) expect(resultOpens(step({ name }))).toBe(true);
  for (const name of ["move_path", "delete_path", "browser", "computer", "foundry_save", "ask_user", "notify_phone"]) expect(resultOpens(step({ name }))).toBe(false);
  expect(resultOpens(step({ state: "running" }))).toBe(false);
  expect(resultOpens(step({ state: "failed" }))).toBe(false);
  expect(resultOpens(step({ waiting: true }))).toBe(false);
  expect(resultOpens(step({ phase: "change", name: "write_file" }))).toBe(false);
  // A failing run is a run all the same: its failures are what you open it for.
  expect(resultOpens(step({ name: "run_tests", state: "failed" }))).toBe(true);
});

test("a step that failed says why in one line; one you turned down says nothing more", () => {
  expect(stepWhy(step({ state: "failed", message: "Error: [NOT_FOUND] src/checkout/discount.ts: path does not exist. Hint: run list_files to inspect the tree" }))).toBe("There's no file called discount.ts in src/checkout.");
  expect(stepWhy(step({ state: "failed", message: "Error: [UNREACHABLE] nope.invalid doesn't resolve. Hint: check the address" }))).toBe("nope.invalid doesn't resolve.");
  expect(stepWhy(step({ state: "denied", message: "Permission denied by user" }))).toBe("");
  expect(stepWhy(step({ state: "done", message: "anything" }))).toBe("");
  expect(stepWhy(step({ state: "failed" }))).toBe("");
});

test("a failed test run names the first test and what it wanted", () => {
  const message = "2 failed, 3 passed\n\nthree coffees round once\nerror: expect(received).toBe(expected)\nExpected: 14.99\nReceived: 15\n      at <anonymous> (/w/src/total.test.ts:6:5)\n\nother\nerror: boom";
  expect(stepWhy(step({ name: "run_tests", state: "failed", message }))).toBe("three coffees round once: expected 14.99, received 15 (and 1 more)");
  expect(stepWhy(step({ name: "run_tests", state: "failed", message: "1 failed\n\nadds\nAssertionError: expected 3 to be 4 // Object.is equality" }))).toBe("adds: expected 4, received 3");
  expect(stepWhy(step({ name: "run_tests", state: "failed", message: "1 failed\n\nparses\nTypeError: x is not a function" }))).toBe("parses: TypeError: x is not a function");
  expect(stepWhy(step({ name: "run_tests", state: "failed", message: "failed" }))).toBe("");
});

test("a failed command says its own first complaint, and stays quiet when it made none", () => {
  const why = (message: string) => stepWhy(step({ name: "run_command", state: "failed", message }));
  expect(why("checking\nstderr:\nls: cannot access 'src/nope': No such file or directory")).toBe("ls: cannot access 'src/nope': No such file or directory");
  expect(why("stderr:\nwarming up\nerror: script \"build\" exited with code 2\n[Recorded output truncated]")).toBe('Script "build" exited with code 2');
  expect(why("src/a.ts(3,5): error TS2322: Type 'string' is not assignable to type 'number'.")).toBe("src/a.ts(3,5): error TS2322: Type 'string' is not assignable to type 'number'.");
  expect(why("nothing matched")).toBe("");
});

test("a read shows its numbered lines, and which part of the file they were", () => {
  const html = resultHTML("read_file", {}, JSON.stringify({ path: "a.ts", totalLines: 900, range: { from: 41, to: 42 }, content: "41: const a = \"<b>\";\n42: " }));
  expect(words(html)).toBe('41 const a = "<b>"; 42 Lines 41–42 of 900');
  expect(html).not.toContain("<b>\"");
  expect(words(resultHTML("read_file", {}, JSON.stringify({ path: "a.ts", unchanged: true, note: "for the model" })))).toContain("hadn't changed");
  const several = words(resultHTML("read_files", {}, JSON.stringify({ results: [{ path: "src/a.ts", content: "1: x", totalLines: 1, range: { from: 1, to: 1 } }, { path: "src/no.ts", error: "[NOT_FOUND] src/no.ts: path does not exist. Hint: look" }] })));
  expect(several).toBe("a.ts src 1 x no.ts src There's no file called no.ts in src.");
});

test("a search groups what it found by file and lights the words", () => {
  const html = resultHTML("search_files", { query: "tofixed" }, JSON.stringify({ matches: ["src/a.ts:2:x.toFixed(2)", "src/a.ts:9:y.toFixed(1)", "b.ts:1:<i>.toFixed"], truncated: false }));
  expect(html.match(/sr-path/g)).toHaveLength(2);
  expect(html.match(/<mark>toFixed<\/mark>/g)).toHaveLength(3);
  expect(html).toContain("&lt;i&gt;.");
  expect(words(html)).toEndWith("3 matches in 2 files");
  expect(words(resultHTML("search_files", { query: "zebra" }, '{"matches":[],"truncated":false}'))).toBe("Nothing found.");
  // A dot is a dot unless it searched with a pattern; a broken pattern is only unlit.
  expect(resultHTML("search_files", { query: "a.c" }, '{"matches":["f:1:abc a.c"]}')).toContain("abc <mark>a.c</mark>");
  expect(resultHTML("search_files", { query: "(", regex: true }, '{"matches":["f:1:("]}')).toContain("<span>(</span>");
});

test("lines around a match are quieter, and a gap says it skipped some", () => {
  const html = resultHTML("search_files", { query: "hit", context: 1 }, JSON.stringify({ matches: ["my-dir/a-1.ts-4-before hit\nmy-dir/a-1.ts:5:hit\nmy-dir/a-1.ts-6-after", "my-dir/a-1.ts:20:hit"] }));
  expect(html).toContain('<b>4</b><span class="near">before hit</span><b>5</b><span><mark>hit</mark></span><b>6</b><span class="near">after</span>');
  expect(html.match(/sr-path/g)).toHaveLength(1);
});

test("a test run lists each failure with what it wanted, what came, and where", () => {
  const value = { command: "bun test", ok: false, passed: 3, failed: 1, failures: [{ name: "three coffees round once", message: "5 | expect(\nerror: expect(received).toBe(expected)\nExpected: 14.99\nReceived: 15\n      at <anonymous> (/w/shop/src/total.test.ts:6:12)" }] };
  expect(words(resultHTML("run_tests", {}, JSON.stringify(value), "/w/shop"))).toBe("$ bun test ×three coffees round once expected 14.99 received 15 src/total.test.ts:6 3 passed");
  expect(words(resultHTML("run_tests", {}, JSON.stringify({ command: "bun test", ok: true, passed: 12, skipped: 1 })))).toBe("$ bun test 12 passed, 1 skipped");
  expect(words(resultHTML("run_tests", {}, JSON.stringify({ command: "bun test", ok: false, tail: "SyntaxError: nope" })))).toBe("$ bun test SyntaxError: nope");
});

test("a patch, a status, pages and rows each read as what they are", () => {
  const patch = resultHTML("git_diff", {}, JSON.stringify({ empty: false, diff: "diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-old\n+new <b>\n same" }));
  expect(patch).toContain('<span class="rm">-old</span><span class="ad">+new &lt;b&gt;</span><span> same</span>');
  expect(patch).toContain('<span class="head">--- a/x</span>');
  expect(words(resultHTML("git_status", {}, '{"branch":"main","clean":false,"entries":[{"status":"M","path":"a.ts"},{"status":"??","path":"b.ts"}]}'))).toBe("a.ts changed b.ts new");
  const pages = resultHTML("web_search", {}, JSON.stringify({ results: [{ title: "Rounding", url: "https://www.example.com/a", snippet: "How to" }, { title: "Odd", url: "javascript:alert(1)", snippet: "" }] }));
  expect(pages).toContain('<a href="https://www.example.com/a">Rounding</a><small>example.com</small>');
  expect(pages).not.toContain('href="javascript');
  expect(words(resultHTML("database", {}, '{"database":"shop","columns":["id","note"],"rows":[[1,null],[2,"x"]]}'))).toBe("id note 1 null 2 x 2 rows");
});

test("anything else shows its long text, its fields, or that there was nothing", () => {
  expect(words(resultHTML("web_fetch", {}, '{"url":"https://a.b","content":"The page"}'))).toBe("The page");
  expect(words(resultHTML("mcp__x__y", {}, "plain <words>"))).toBe("plain <words>");
  expect(words(resultHTML("mcp__x__y", {}, '{"id":7}'))).toBe('{ "id": 7 }');
  expect(words(resultHTML("mcp__x__y", {}, ""))).toBe("It gave nothing back.");
  expect(words(resultHTML("command_logs", {}, '{"stdout":"ready\\n","stderr":""}'))).toBe("ready");
  expect(words(resultHTML("web_fetch", {}, JSON.stringify({ content: Array.from({ length: 700 }, (_, i) => `l${i}`).join("\n") })))).toEndWith("l599 100 more lines");
});
