/// What a finished step did, opened under its row (pass 297 A): the lines a
/// read gave the model, what a search found, the test that failed. The text
/// is the tool's own recorded result; this only lays it out for a person.
/// A step that failed says why in one quiet line without being opened.
/// Read more: https://www.nngroup.com/articles/progressive-disclosure/
import type { ToolEntry } from "@demesne/workbench/entries.ts";
import { failReason, sentence } from "./fail-reason.ts";

const h = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
type Json = Record<string, unknown>;
const record = (value: unknown): Json | null => typeof value === "object" && value !== null && !Array.isArray(value) ? value as Json : null;
const parsed = (text: string): unknown => { try { return JSON.parse(text); } catch { return undefined; } };
const words = (value: unknown) => typeof value === "string" ? value : "";
const list = (value: unknown) => Array.isArray(value) ? value : [];
/// The objects in a list, whatever else is in it.
const records = (value: unknown): Json[] => list(value).map(record).filter((one): one is Json => one !== null);
const plural = (n: number, word: string, many = `${word}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? word : many}`;

/// Lines a fold draws before it says how many more there are, and how much
/// of one line: a fold is for a look, the file itself is a click away.
const MOST = 600, WIDE = 2_000;

/// Steps whose row already says it all, or that show what they made another
/// way (a picture, a card, the page beside the chat): these don't open.
const SAID = new Set(["move_path", "delete_path", "command_stop", "notify_phone", "remember", "routine", "open", "show", "view_image", "generate_image",
  "capture_window", "computer", "browser", "look_at_page", "wait_for", "research", "ask_user", "start_threads", "message_thread", "propose_threads", "upload", "heartbeat", "ship"]);

/// Whether a finished step has something to show under its row. Edits,
/// commands and sub-agents have folds of their own.
export function resultOpens(tool: ToolEntry): boolean {
  if (tool.phase === "change" || tool.waiting || tool.drafting || !tool.toolCallId || SAID.has(tool.name) || tool.name.startsWith("foundry_")) return false;
  if (tool.name === "run_tests") return tool.state === "done" || tool.state === "failed";
  return tool.state === "done";
}

/// Why a step didn't work, for the quiet line under its row: "" when there is
/// nothing to add to the row (you said no, it was stopped).
export function stepWhy(tool: ToolEntry): string {
  if (tool.state !== "failed" && tool.state !== "denied") return "";
  const message = (tool.message ?? "").trim();
  if (!message || /^(Error: )?Permission denied by user\.?$/i.test(message)) return "";
  if (tool.name === "run_tests") return testsWhy(message);
  if (tool.name === "run_command") return commandWhy(message);
  return clip(failReason(message, ""), 220);
}
const clip = (text: string, most: number) => text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text;

const TROUBLE = /\b(error|fatal|failed|not found|no such|denied|cannot|can't|unable|refused)\b/i;
/// A command's own first complaint: from what it wrote as errors, or, for the
/// tools that print theirs as output (tsc), the first line that says "error".
function commandWhy(message: string): string {
  message = message.replace(/\n?\[Recorded output truncated\]$/, "");
  const at = message.lastIndexOf("stderr:\n"), lines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);
  const errors = at >= 0 && (at === 0 || message[at - 1] === "\n") ? lines(message.slice(at + 8)) : [];
  const said = errors.length ? errors.find((line) => TROUBLE.test(line)) ?? errors.at(-1)! : lines(at >= 0 ? message.slice(0, at) : message).find((line) => /\berror\b/i.test(line)) ?? "";
  return clip(sentence(said.replace(/^error: /i, "")), 220);
}

/// The first test that failed and what it wanted: "adds up: expected 3, received 4".
function testsWhy(message: string): string {
  const [, first = "", ...rest] = message.split("\n\n");
  const [name = "", ...body] = first.split("\n");
  if (!name.trim()) return "";
  const { expected, received, error } = failure([body.join("\n"), ...rest].join("\n"));
  const why = expected && received ? `expected ${expected}, received ${received}` : error;
  const failed = Number(/^(?:timed out, )?(\d+) failed/.exec(message)?.[1] ?? 1);
  return clip(`${name.trim()}${why ? `: ${why}` : ""}`, 200) + (failed > 1 ? ` (and ${failed - 1} more)` : "");
}
/// What a test wanted, what it got and where, out of its runner's own words.
function failure(message: string): { expected: string; received: string; error: string; at: string } {
  const one = (pattern: RegExp) => pattern.exec(message)?.[1]?.trim() ?? "";
  const vitest = /expected (.+?) to (?:be|equal|deeply equal|strictly equal) (.+?)(?: \/\/.*)?$/m.exec(message);
  return {
    expected: one(/^\s*Expected:\s*(.+)$/m) || vitest?.[2]?.trim() || "",
    received: one(/^\s*Received:\s*(.+)$/m) || vitest?.[1]?.trim() || "",
    error: one(/^\s*(?:E\s+)?((?:\w*Error|assert|panicked|thread '.+' panicked)\b.*)$/m) || one(/^\s*error:\s*(.+)$/m) || one(/^\s*(?:E\s+)(.+)$/m),
    at: [...message.matchAll(/([\w@./\\-]+\.\w+):(\d+)(?::\d+)?\)?\s*$/gm)].map((match) => `${match[1]}:${match[2]}`).find((place) => !place.includes("node_modules")) ?? "",
  };
}

const more = (text: string) => `<div class="sr-more">${h(text)}</div>`;
const pathLine = (path: string) => {
  const parts = path.replaceAll("\\", "/").split("/"), name = parts.pop() || path;
  return `<div class="sr-path" title="${h(path)}"><b>${h(name)}</b>${parts.length ? ` ${h(parts.join("/"))}` : ""}</div>`;
};
/// Numbered lines. `mark` lights what was looked for in the lines that hold it.
function code(lines: { n: string; text: string; near?: boolean }[], mark?: RegExp): string {
  const drawn = lines.slice(0, MOST).map(({ n, text, near }) => `<b>${h(n)}</b><span${near ? ' class="near"' : ""}>${lit(clip(text, WIDE), near ? undefined : mark) || " "}</span>`).join("");
  return `<div class="sr-code">${drawn}</div>${lines.length > MOST ? more(`${plural(lines.length - MOST, "more line")}`) : ""}`;
}
function lit(text: string, mark?: RegExp): string {
  if (!mark) return h(text);
  let out = "", at = 0;
  for (const match of text.matchAll(mark)) {
    if (!match[0]) continue;
    out += `${h(text.slice(at, match.index))}<mark>${h(match[0])}</mark>`;
    at = match.index + match[0].length;
  }
  return out + h(text.slice(at));
}
const plain = (text: string) => {
  const lines = text.replace(/\s+$/, "").split("\n");
  return `<pre class="out">${h(lines.slice(0, MOST).join("\n"))}</pre>${lines.length > MOST ? more(plural(lines.length - MOST, "more line")) : ""}`;
};
const nothing = (text: string) => `<div class="out muted">${h(text)}</div>`;

/// A read: its numbered lines, and which part of the file they were.
function read(value: Json, named: boolean): string {
  const path = words(value.path), head = named && path ? pathLine(path) : "";
  if (typeof value.error === "string") return head + nothing(failReason(value.error));
  if (value.unchanged === true) return head + nothing("It had read these lines earlier in this answer, and they hadn't changed.");
  const text = words(value.content);
  if (!text) return head + nothing("The file is empty.");
  const lines = text.split("\n").map((line) => { const at = /^(\d+): ?(.*)$/s.exec(line); return at ? { n: at[1]!, text: at[2]! } : { n: "", text: line }; });
  const range = record(value.range), total = typeof value.totalLines === "number" ? value.totalLines : 0;
  const part = range && total && (Number(range.from) > 1 || Number(range.to) < total) ? more(`Lines ${Number(range.from).toLocaleString("en-US")}–${Number(range.to).toLocaleString("en-US")} of ${total.toLocaleString("en-US")}`) : "";
  return head + code(lines) + part;
}

/// A search: the lines it found, file by file, with what it looked for lit.
function found(value: Json, input: Json): string {
  const files = new Map<string, { n: string; text: string; near?: boolean }[]>();
  let hits = 0;
  for (const block of list(value.matches).filter((one): one is string => typeof one === "string")) {
    // With context, a block holds neighbours too: "path-12-text" beside "path:13:text".
    const file = /^(.*?):(\d+):/m.exec(block)?.[1];
    if (file === undefined) continue;
    const lines = files.get(file) ?? [];
    if (lines.length) { if (block.includes("\n")) lines.push({ n: "⋯", text: "", near: true }); } else files.set(file, lines);
    for (const line of block.split("\n")) {
      const at = line.startsWith(file) ? /^([:-])(\d+)[:-](.*)$/s.exec(line.slice(file.length)) : null;
      if (!at) continue;
      if (at[1] === ":") hits++;
      lines.push({ n: at[2]!, text: at[3]!, near: at[1] === "-" });
    }
  }
  if (!hits) return nothing("Nothing found.");
  let mark: RegExp | undefined;
  const query = words(input.query);
  if (query) try { mark = new RegExp(input.regex === true ? query : query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), input.caseSensitive === true ? "gu" : "giu"); } catch { /* shown without the light */ }
  let left = MOST;
  const drawn = [...files].map(([path, lines]) => { if (left <= 0) return ""; const part = lines.slice(0, left); left -= part.length; return pathLine(path) + code(part, mark); }).join("");
  return drawn + (value.truncated === true || left <= 0 ? more(`The first ${plural(hits, "match", "matches")}; there are more`) : files.size > 1 ? more(`${plural(hits, "match", "matches")} in ${plural(files.size, "file")}`) : "");
}

/// A place as the project calls it; one outside it goes by its file alone.
const inside = (at: string, root: string) => root && at.startsWith(`${root}/`) ? at.slice(root.length + 1) : at.startsWith("/") ? at.split("/").at(-1)! : at;
/// A test run: each failure with what it wanted, what it got and where.
function tests(value: Json, root: string): string {
  const failures = records(value.failures);
  const command = words(value.command) ? `<div class="fold-cmd">$ ${h(value.command)}</div>` : "";
  const drawn = failures.map((one) => {
    const { expected, received, at } = failure(words(one.message));
    const rows = expected && received ? `<dl><dt>expected</dt><dd>${h(clip(expected, WIDE))}</dd><dt>received</dt><dd>${h(clip(received, WIDE))}</dd></dl>${at ? `<small title="${h(at)}">${h(inside(at, root))}</small>` : ""}` : `<pre>${h(words(one.message).trim())}</pre>`;
    return `<div class="sr-fail"><b><i aria-hidden="true">×</i>${h(words(one.name))}</b>${rows}</div>`;
  }).join("");
  const count = (n: unknown, word: string) => typeof n === "number" && n > 0 ? `${n.toLocaleString("en-US")} ${word}` : "";
  const said = [value.timedOut === true ? "Ran out of time" : "", count(value.passed, "passed"), count(value.skipped, "skipped"), count(value.moreFailures, "more failed")].filter(Boolean).join(", ");
  return command + drawn + (words(value.tail) ? plain(words(value.tail)) : "") + (said ? more(said) : "");
}

/// A patch, its added and removed lines on their own ground.
function patch(text: string): string {
  const lines = text.replace(/\s+$/, "").split("\n");
  return `<pre class="out sr-patch">${lines.slice(0, MOST).map((line) => {
    const kind = /^(diff --git |index |--- |\+\+\+ |new file|deleted file|similarity|rename )/.test(line) ? "head" : line.startsWith("@@") ? "at" : line.startsWith("+") ? "ad" : line.startsWith("-") ? "rm" : "";
    return `<span${kind ? ` class="${kind}"` : ""}>${h(clip(line, WIDE)) || " "}</span>`;
  }).join("")}</pre>${lines.length > MOST ? more(plural(lines.length - MOST, "more line")) : ""}`;
}

const STATUS: Record<string, string> = { M: "changed", A: "added", D: "deleted", R: "renamed", "??": "new", U: "conflict", C: "copied" };
const rows = (items: [string, string][]) => `<dl class="sr-rows">${items.map(([name, what]) => `<dt>${h(name)}</dt><dd>${h(what)}</dd>`).join("")}</dl>`;
function status(value: Json): string {
  const entries = records(value.entries);
  if (!entries.length) return nothing("Nothing changed.");
  return rows(entries.slice(0, MOST).map((one) => [words(one.path), STATUS[words(one.status).trim()] ?? STATUS[words(one.status).trim()[0] ?? ""] ?? words(one.status)])) + (entries.length > MOST ? more(`${entries.length - MOST} more`) : "");
}
function files(value: Json): string {
  const paths = list(value.files).filter((one): one is string => typeof one === "string"), folders = list(value.directories).filter((one): one is string => typeof one === "string");
  if (!paths.length && !folders.length) return nothing("No files there.");
  return `<pre class="out">${[...folders.map((one) => `${one}/`), ...paths].slice(0, MOST).map(h).join("\n")}</pre>${value.truncated === true ? more(`The first ${plural(paths.length, "file")}; there are more`) : more(plural(paths.length, "file"))}`;
}
function pages(value: Json): string {
  const results = records(value.results);
  if (!results.length) return nothing("Nothing found.");
  return results.map((one) => {
    const url = words(one.url), safe = /^https?:\/\//i.test(url);
    return `<div class="sr-page">${safe ? `<a href="${h(url)}">${h(words(one.title) || url)}</a>` : `<b>${h(words(one.title) || url)}</b>`}<small>${h(url.replace(/^https?:\/\/(www\.)?/, "").split("/")[0])}</small><p>${h(clip(words(one.snippet), 300))}</p></div>`;
  }).join("");
}
/// Rows from a database, as a table.
function table(value: Json): string {
  const columns = list(value.columns).map(String), lines = list(value.rows).filter(Array.isArray) as unknown[][];
  if (!lines.length) return nothing("No rows.");
  return `<div class="sr-table"><table><thead><tr>${columns.map((name) => `<th>${h(name)}</th>`).join("")}</tr></thead><tbody>${lines.slice(0, 200).map((line) => `<tr>${line.map((cell) => `<td>${cell === null ? '<i class="muted">null</i>' : h(clip(typeof cell === "object" ? JSON.stringify(cell) : String(cell), 200))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${words(value.more) || lines.length > 200 ? more(`The first ${plural(Math.min(200, lines.length), "row")}; there are more`) : more(plural(lines.length, "row"))}`;
}

/// Anything else: the one long text it holds, or its fields as written.
function other(value: unknown, text: string): string {
  const fields = record(value);
  if (!fields) return value === undefined ? plain(text) : plain(JSON.stringify(value, null, 2));
  // A background command's newest lines.
  if (typeof fields.stdout === "string" || typeof fields.stderr === "string") {
    const said = [fields.stdout, fields.stderr].map((one) => words(one).trim()).filter(Boolean).join("\n");
    return said ? plain(said) : nothing("Nothing new.");
  }
  const long = ["content", "output", "text", "steps", "logs", "body"].map((name) => fields[name]).find((one): one is string => typeof one === "string" && one.trim().length > 0);
  if (long) return plain(long);
  return plain(JSON.stringify(fields, null, 2));
}

/// The fold's inside for one step's recorded result; `root` is the project's
/// folder, for the places a test names in full.
export function resultHTML(name: string, input: Record<string, unknown>, text: string, root = ""): string {
  // Pictures that came with a result have a line each after it.
  const said = text.replace(/(?:\nImage artifact [^\n]*)+$/, "");
  if (!said.trim()) return nothing("It gave nothing back.");
  const value = parsed(said), fields = record(value);
  if (!fields) return other(value, said);
  if (name === "read_file") return read(fields, false);
  if (name === "read_files") return records(fields.results).map((one) => read(one, true)).join("") || nothing("No files read.");
  if (name === "search_files" && Array.isArray(fields.matches)) return found(fields, input);
  if (name === "list_files") return files(fields);
  if (name === "run_tests") return tests(fields, root);
  if (name === "git_status") return status(fields);
  if (name === "git_diff") return fields.unchanged === true ? nothing("The same changes it had looked at earlier in this answer.") : words(fields.diff) ? patch(words(fields.diff)) : nothing("No changes.");
  if (name === "git_history") return words(fields.output) ? (/^diff --git /m.test(words(fields.output)) ? patch : plain)(words(fields.output)) : nothing("Nothing there.");
  if (name === "web_search") return pages(fields);
  if (name === "database" && Array.isArray(fields.columns)) return table(fields);
  return other(fields, said);
}
