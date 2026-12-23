import { expect, test } from "bun:test";
import { firstRunHtml, foundTools, openProjectRow, type FirstRunView } from "../first-run.ts";

const view = (change: Partial<FirstRunView> = {}): FirstRunView => ({ found: { tools: [], codex: false, servers: [] }, signingIn: null, busy: "", error: "", computer: "Mac", ...change });
/// The rows as you read them: title, line, button, whether it can be pressed.
const rows = (html: string) => [...html.matchAll(/<b>(.*?)<\/b><small>(.*?)<\/small><\/div><button [^>]*?data-action="(.*?)" data-args="(.*?)"[^>]*?( disabled)?>(.*?)<\/button>/g)]
  .map(([, title, line, action, args, off, label]) => ({ title, line, action, args: JSON.parse(args!.replaceAll("&quot;", '"')) as Record<string, unknown>, off: Boolean(off), label }));

test("a tool found here offers its best everyday model, and tools that aren't here don't show", () => {
  const model = (id: string, provider: string, displayName: string) => ({ id, provider, displayName });
  expect(foundTools([
    model("claude-code/claude-fable-5-2", "Claude Code", "Claude Fable 5.2"),
    model("claude-code/claude-opus-5-6", "Claude Code", "Claude Opus 5.6"),
    model("opencode/opencode/big-pickle", "OpenCode", "Big Pickle"),
    model("gpt", "Codex", "GPT"),
  ]).map((tool) => [tool.name, tool.model])).toEqual([["Claude Code", "claude-code/claude-opus-5-6"], ["OpenCode", "opencode/opencode/big-pickle"]]);
  expect(foundTools([])).toEqual([]);
});

test("what this computer has comes first, one press each", () => {
  const html = firstRunHtml(view({ found: { tools: [{ name: "Claude Code", line: "Uses your Claude plan, no key needed", model: "claude-code/claude-opus-5-6" }], codex: true, servers: [{ id: "ollama", name: "Ollama", line: "Running here with 2 models, no key needed" }] } }));
  expect([...html.matchAll(/<h2 class="fr-head">(.*?)<\/h2>/g)].map((match) => match[1])).toEqual(["Found on this Mac", "Or connect"]);
  expect(rows(html).map((row) => [row.title, row.label, row.action])).toEqual([
    ["Claude Code", "Use it", "first-run-use"], ["Codex", "Sign in", "provider-signin"], ["Ollama", "Use it", "first-run-use"],
    ["OpenRouter", "Sign in", "provider-signin"], ["An API key or your own server", "Add", "first-run-key"],
  ]);
  expect(rows(html)[0]!.args).toEqual({ id: "tool:Claude Code", model: "claude-code/claude-opus-5-6" });
  expect(rows(html)[2]!.args).toEqual({ id: "server:ollama", server: "ollama" });
});

test("a computer with nothing on it still has three ways in", () => {
  expect(rows(firstRunHtml(view())).map((row) => row.title)).toEqual(["ChatGPT", "OpenRouter", "An API key or your own server"]);
  expect(firstRunHtml(view())).toContain("Connect one to start");
  const looking = firstRunHtml(view({ found: null, computer: "computer" }));
  expect(looking).toContain("Looking for what this computer already has…");
  expect(rows(looking)).toHaveLength(3);
});

test("while one connects the others wait, a sign-in can be cancelled, and a failure says why", () => {
  const found = { tools: [{ name: "Claude Code", line: "x", model: "m" }], codex: false, servers: [] };
  const busy = rows(firstRunHtml(view({ found, busy: "tool:Claude Code" })));
  expect(busy[0]!.line).toBe("Connecting…");
  expect(busy.every((row) => row.off)).toBe(true);
  const signing = rows(firstRunHtml(view({ found, signingIn: "new:openrouter" }))).find((row) => row.title === "OpenRouter")!;
  expect([signing.line, signing.label, signing.action, signing.off]).toEqual(["Finish in your browser…", "Cancel", "provider-cancel", false]);
  expect(firstRunHtml(view({ error: "That server stopped <answering>" }))).toContain('<p class="fr-error" role="alert">That server stopped &lt;answering&gt;</p>');
});

test("once something answers, the next step is a project", () => {
  expect(rows(openProjectRow())).toMatchObject([{ title: "Open a project", label: "Choose a folder", action: "first-run-project" }]);
});
