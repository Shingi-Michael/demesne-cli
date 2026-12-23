/// What an approval says when it isn't a command or an edit: writing a
/// file, deleting or moving one, or any other tool. The row names it in
/// words, and "details" unfolds only what the row doesn't already say.
import type { WorkspaceApproval } from "./session-model.ts";

type Ask = Pick<WorkspaceApproval, "name" | "summary" | "input">;
const h = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
const inputOf = (ask: Ask) => (ask.input && typeof ask.input === "object" ? ask.input : {}) as Record<string, unknown>;
const written = (ask: Ask) => ask.name === "write_file" && typeof inputOf(ask).content === "string" ? inputOf(ask).content as string : null;
const linesOf = (text: string) => (text ? text.replace(/\n$/, "").split("\n") : []);
/// Lines a fold draws before it says how many more there are.
const MOST = 400;

/// "Write src/receipt.ts", "Delete src/old.ts". A path keeps its quotes only
/// when it holds something you should look at twice.
export function askVerb(ask: Ask): string {
  return (ask.summary || ask.name.replaceAll("_", " ")).replace(/"([\w./@+~ -]+)"/g, "$1").replace(/^./, (c) => c.toUpperCase());
}
/// The quiet words after it: what writing a file would do.
export function askNote(ask: Ask, exists: (path: string) => boolean): string {
  const text = written(ask);
  if (text === null) return "";
  const lines = linesOf(text).length;
  return `${exists(String(inputOf(ask).path ?? "")) ? "replaces the file" : "new file"}, ${lines} line${lines === 1 ? "" : "s"}`;
}
/// What unfolds under the row, or "" when the row says it all: the lines a
/// write would leave, or each thing the tool was given that the row leaves out.
export function askDetails(ask: Ask): string {
  const text = written(ask);
  if (text !== null) {
    const lines = linesOf(text);
    if (!lines.length) return "";
    const more = lines.length - MOST;
    return `<pre class="approval-diff">${lines.slice(0, MOST).map((line) => `<span class="add">+ ${h(line)}</span>`).join("")}${more > 0 ? `<span class="muted">⋯ ${more} more line${more === 1 ? "" : "s"}</span>` : ""}</pre>`;
  }
  const said = ask.summary ?? "";
  const rest = Object.entries(inputOf(ask)).filter(([, value]) => value !== undefined && value !== null && value !== "" && !(typeof value !== "object" && said.includes(String(value))));
  return rest.length ? `<dl class="approval-input">${rest.map(([key, value]) => `<dt>${h(key.replaceAll("_", " "))}</dt><dd>${h(typeof value === "object" ? JSON.stringify(value, null, 2) : value)}</dd>`).join("")}</dl>` : "";
}
