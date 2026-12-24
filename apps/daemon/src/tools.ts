import { documentText, MAX_PDF_BYTES, readable } from "./documents.ts";
import { PdfPageError, renderPdfPage } from "./pdf-pages.ts";
import type { CommandReporter } from "./command-monitor.ts";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { open } from "node:fs/promises";
import { isAbsolute, join, dirname, extname, relative, resolve, sep } from "node:path";
import type { ProviderToolDefinition } from "@demesne/providers";
import { isRecord, MAX_QUESTION_SUGGESTIONS, MAX_USER_QUESTIONS, parseUserQuestions, parseAnswerQuestionsRequest, type UserAnswer, type UserQuestion, type QuestionMode } from "@demesne/protocol";
import { applyEdits, EditApplyError, type EditHunk } from "./edit-engine.ts";
import { backgroundProcesses, waitPattern } from "./background.ts";
import { checkTypes } from "./type-check.ts";
import { commandPath } from "./tool-dirs.ts";
import type { StructuredToolResult } from "./artifacts.ts";

const LIST_FILES_PATH_BUDGET_BYTES = 28 * 1024;

export interface ToolContext {
  commands?: CommandReporter;
  sessionId?: string;
  turnId?: string;
  /// The call being run, for a tool that keeps something per step (the browser's replay, pass 289).
  toolCallId?: string;
  workspaceRoot: string;
  signal: AbortSignal;
  /// Puts questions to the person at the terminal and waits for the answers.
  /// Absent when nobody can answer (non-interactive turns).
  ask?: (questions: UserQuestion[], mode?: QuestionMode) => Promise<UserAnswer[]>;
  /// Puts questions in the chat without waiting: the answer comes back as the
  /// person's next words. Absent where only a waiting question works.
  post?: (questions: UserQuestion[]) => void;
}

export interface ToolPermission {
  kind: "write" | "execute";
  summary: string;
}

export interface AgentTool {
  definition: ProviderToolDefinition;
  /// Changes something (a file, a thread, a process) though it needs no
  /// approval, so it never runs side by side with other calls of its round.
  writes?: boolean;
  permission(input: unknown): ToolPermission | null;
  execute(input: unknown, context: ToolContext): Promise<string>;
  executeWithArtifacts?(input: unknown, context: ToolContext): Promise<string | StructuredToolResult>;
}

/// Local-first error taxonomy: stable bracketed codes with a recovery hint,
/// so small models can parse failures and self-correct in one turn.
export function toolError(code: string, message: string, hint: string): Error {
  return new Error(`[${code}] ${message}. Hint: ${hint}`);
}

/// A call's arguments as sent. A tool that takes none (git_status) often
/// comes with an empty string rather than {}: that means no arguments.
export function toolArguments(text: string): unknown {
  return text.trim() === "" ? {} : JSON.parse(text);
}

export class ToolRegistry {
  private readonly tools = new Map<string, AgentTool>();

  constructor(tools: AgentTool[] = builtInTools()) {
    for (const tool of tools) this.tools.set(tool.definition.name, tool);
  }

  /// Adds or replaces a tool. Used for MCP servers that become ready after the
  /// daemon has started; definitions are read per turn, so late registration
  /// still reaches the next model request.
  register(tool: AgentTool): void {
    this.tools.set(tool.definition.name, tool);
  }

  definitions(): ProviderToolDefinition[] {
    return [...this.tools.values()]
      .map((tool) => tool.definition)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  get(name: string): AgentTool | undefined {
    return this.tools.get(name);
  }
}

/// Lets the agent ask for decisions that are the user's to make. A
/// clarification sits in the chat while the agent keeps working; an
/// interview waits for each typed answer.
function askUserTool(): AgentTool {
  return {
    definition: {
      name: "ask_user",
      description: `Ask the user for decisions or preferences. In clarification mode (up to ${MAX_USER_QUESTIONS} questions) the question appears in the chat and you do not wait: keep doing the work that doesn't depend on the answer, never guess the answer, and when only dependent work is left, say what waits on it and end your turn. The answer arrives as the user's next message. Use interview mode for guided conversations: it waits for each typed answer; ask one question, use its answer to choose the next, retain refinements, and do not repeat answered questions. Stop interviewing once you understand the request. Ask only for choices that belong to the user, not facts you can inspect (attached images included) or permission to proceed. Never guess a missing interview preference.`,
      inputSchema: {
        type: "object",
        properties: {
          mode: { type: "string", enum: ["clarification", "interview"], description: "Interview asks one adaptive question per tool call. Default: clarification." },
          questions: {
            type: "array", minItems: 1, maxItems: MAX_USER_QUESTIONS,
            items: {
              type: "object",
              properties: {
                question: { type: "string", description: "One question, one decision." },
                reason: { type: "string", description: "One short sentence on why it matters or what you would otherwise assume." },
                suggestions: { type: "array", items: { type: "string" }, maxItems: MAX_QUESTION_SUGGESTIONS, description: "2 to 4 short answers, the one you recommend first (shown as recommended)." },
                details: { type: "array", items: { type: "string" }, maxItems: MAX_QUESTION_SUGGESTIONS, description: "Always: one short line per suggestion, same order, on what choosing it means." },
                multiple: { type: "boolean", description: "The user may pick more than one suggestion." },
              },
              required: ["question"],
            },
          },
        },
        required: ["questions"],
      },
    },
    permission: () => null,
    async execute(input, context) {
      const questions = parseUserQuestions(isRecord(input) ? input.questions : undefined);
      const mode = isRecord(input) ? input.mode ?? "clarification" : "clarification";
      if (mode !== "clarification" && mode !== "interview") throw new Error("Question mode must be clarification or interview");
      if (mode === "interview" && questions.length !== 1) throw new Error("Interview mode asks one question at a time");
      if (mode === "clarification" && context.post) {
        context.post(questions);
        return `Asked in the chat; the answer will arrive as the user's next message. Keep doing the work that doesn't depend on it, and don't guess the answer. If everything left depends on it, say what waits and end your turn.`;
      }
      if (!context.ask) throw new Error("User input is unavailable. Pause this request; do not infer the user's preferences.");
      const answers = await context.ask(questions,mode);
      if (answers.length !== questions.length) throw new Error("User answers do not match the questions");
      parseAnswerQuestionsRequest({answers});
      if (mode === "interview" && answers.some(a=>a.source === "skipped")) throw new Error("Interview preferences need an explicit answer or cancellation");
      return questions.map((asked, index) => {
        const given = answers[index];
        const answer = !given || given.source === "skipped" || !given.answer
          ? "the user explicitly skipped this question; no preference was supplied"
          : given.source === "typed" ? `${given.answer} (the user's own words)` : given.answer;
        return `${index + 1}. ${asked.question}\n   Answer: ${answer}`;
      }).join("\n");
    },
  };
}

function builtInTools(): AgentTool[] {
  return [
    askUserTool(),
    listFilesTool(),
    readFileTool(),
    readFilesTool(),
    searchFilesTool(),
    editFileTool(),
    writeFileTool(),
    gitStatusTool(),
    gitDiffTool(),
    gitHistoryTool(),
    movePathTool(),
    deletePathTool(),
    runCommandTool(),
    commandLogsTool(),
    commandWaitTool(),
    commandStopTool(),
  ];
}

export function viewImageTool(): AgentTool {
  return {
    definition: { name: "view_image", description: "Import a screenshot or image file from the workspace into Preview. Use after a browser or command saves a screenshot to a file. Vision-enabled providers also receive the image for inspection on the next step. For a PDF, pass page (from 1) to see that page as a picture: a scan with no text, a chart, a diagram, a form's layout.",
      inputSchema: { type: "object", properties: { path: { type: "string" }, page: { type: "integer", minimum: 1, description: "A PDF's page, from 1." } }, required: ["path"], additionalProperties: false } },
    permission: () => null,
    execute: async () => { throw new Error("view_image requires artifact-aware execution"); },
    executeWithArtifacts: async (input, context) => {
      if (!isRecord(input) || typeof input.path !== "string" || !input.path.trim() || Object.keys(input).some((key) => key !== "path" && key !== "page")) throw new Error("view_image requires a workspace image path");
      context.signal.throwIfAborted();
      const path = resolveWorkspacePath(context.workspaceRoot, input.path, true, true);
      if (extname(path).toLowerCase() === ".pdf") {
        const page = typeof input.page === "number" && Number.isInteger(input.page) && input.page >= 1 ? input.page : 1;
        if (statSync(path).size > MAX_PDF_BYTES) throw toolError("TOO_LARGE", `${input.path} is over 30 MB`, "split the PDF, or read its text with read_file");
        let drawn: Awaited<ReturnType<typeof renderPdfPage>>;
        try { drawn = await renderPdfPage(path, page); }
        catch (error) { throw toolError("PDF_PAGE", error instanceof PdfPageError ? error.message : "the page couldn't be drawn", "read its text with read_file, or try another page"); }
        return { text: `Page ${page}${drawn.pages ? ` of ${drawn.pages}` : ""} of ${input.path}`, images: [{ data: drawn.png, mimeType: "image/png", filename: `${path.split(sep).at(-1)!.replace(/\.pdf$/i, "")}-page-${page}.png` }] };
      }
      const file = await open(path, "r");
      try {
        const stat = await file.stat();
        if (!stat.isFile() || stat.size > 20 * 1024 * 1024) throw new Error("Image must be a regular file of at most 20 MiB");
        const data = Buffer.alloc(Math.min(stat.size + 1, 20 * 1024 * 1024 + 1));
        let length = 0;
        while (length < data.length) {
          context.signal.throwIfAborted();
          const { bytesRead } = await file.read(data, length, data.length - length, null);
          if (!bytesRead) break;
          length += bytesRead;
        }
        if (length > stat.size) throw new Error("Image changed while reading; try again");
        const bytes = data.subarray(0, length);
        const mimeType = bytes[0] === 0xff && bytes[1] === 0xd8 ? "image/jpeg"
          : bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" ? "image/webp" : "image/png";
        return { text: `Image imported from ${input.path}`, images: [{ data: bytes, mimeType, filename: path.split(sep).at(-1) }] };
      } finally { await file.close(); }
    },
  };
}

function listFilesTool(): AgentTool {
  return {
    definition: {
      name: "list_files",
      description: "List workspace files recursively. Start with the default limit or a narrow glob; raise the limit only if truncated. Excludes .git, node_modules, and symlinks. Output is also byte-bounded.",
      inputSchema: {
        type: "object",
        properties: {
          path: { type: "string" },
          pattern: { type: "string" },
          limit: { type: "integer", minimum: 1, maximum: 1000 },
        },
        additionalProperties: false,
      },
    },
    permission: () => null,
    async execute(input, context) {
      const value = objectInput(input);
      const requestedPath = optionalString(value.path, "path") ?? ".";
      const path = requestedPath === "/" ? "." : requestedPath;
      const limit = boundedInteger(value.limit, "limit", 1, 1000, 200);
      let pattern: RegExp | undefined;
      if (value.pattern !== undefined) {
        const raw = optionalString(value.pattern, "pattern");
        if (!raw) throw toolError("BAD_PATTERN", "pattern must be a non-empty string", 'use globs like "src/**/*.ts"');
        try {
          pattern = globToRegExp(raw);
        } catch {
          throw toolError("BAD_PATTERN", `invalid glob ${JSON.stringify(raw)}`, 'use globs like "src/**/*.ts"');
        }
      }
      const start = resolveWorkspacePath(context.workspaceRoot, path, false);
      if (!statSync(start).isDirectory()) throw toolError("NOT_A_DIR", `${path} is not a directory`, "list_files requires a directory path");
      const directories = readdirSync(start, { withFileTypes: true }).flatMap((entry) => {
        if (!entry.isDirectory() || entry.isSymbolicLink() || entry.name === ".git" || entry.name === "node_modules") return [];
        const relativePath = relative(context.workspaceRoot, join(start, entry.name));
        return isSensitivePath(relativePath) ? [] : [relativePath];
      }).sort();
      const output: string[] = [];
      const ignoredDirectories = new Set<string>();
      let outputBytes = 0;
      let byteLimitReached = false;
      walkFiles(start, context.workspaceRoot, context.signal, (absolute, relativePath) => {
        if (output.length >= limit) return;
        if (pattern && !pattern.test(relativePath)) return;
        const pathBytes = Buffer.byteLength(JSON.stringify(relativePath), "utf8") + 1;
        if (outputBytes + pathBytes > LIST_FILES_PATH_BUDGET_BYTES) {
          byteLimitReached = true;
          return;
        }
        output.push(relativePath);
        outputBytes += pathBytes;
      }, limit * 4, () => output.length >= limit || byteLimitReached, (relativeDirectory) => {
        const parts = relativeDirectory.split(sep);
        const ignoredIndex = parts.indexOf("node_modules");
        if (ignoredIndex < 0) return true;
        ignoredDirectories.add(parts.slice(0, ignoredIndex + 1).join("/"));
        return false;
      });
      output.sort();
      return JSON.stringify({
        directories,
        files: output,
        ignoredDirectories: [...ignoredDirectories].sort(),
        returnedFiles: output.length,
        truncated: output.length >= limit || byteLimitReached,
      });
    },
  };
}

function readFileTool(): AgentTool {
  return {
    definition: {
      name: "read_file",
      description: "Read numbered UTF-8 lines. Files up to 600 lines come back whole; longer ones return at least 200 lines from offset (default limit 400, max 500). PDFs, spreadsheets (.xlsx, .ods), Word and text documents (.docx, .doc, .odt, .rtf) and decks (.pptx, .odp) come back as their text. Read once; do not page in small slices.",
      inputSchema: {
        type: "object",
        properties: {
          path: { type: "string" },
          offset: { type: "integer", minimum: 1 },
          limit: { type: "integer", minimum: 1, maximum: 500 },
        },
        required: ["path"],
        additionalProperties: false,
      },
    },
    permission: () => null,
    async execute(input, context) {
      const value = objectInput(input);
      const path = requiredString(value.path, "path");
      const offset = boundedInteger(value.offset, "offset", 1, Number.MAX_SAFE_INTEGER, 1);
      const limit = boundedInteger(value.limit, "limit", 1, 500, 400);
      const result = await readSingleFile(context.workspaceRoot, path, offset, limit) as Record<string, unknown>;
      return JSON.stringify(givenBefore(context, "read", result) ?? result);
    },
  };
}

function readFilesTool(): AgentTool {
  return {
    definition: {
      name: "read_files",
      description: "Read 1-8 files in one call. Each {path,offset?,limit?}; files up to 600 lines come back whole, longer ones at least 200 lines (default limit 200, max 500). Per-file errors.",
      inputSchema: {
        type: "object",
        properties: {
          files: {
            type: "array",
            minItems: 1,
            maxItems: 8,
            items: {
              type: "object",
              properties: {
                path: { type: "string" },
                offset: { type: "integer", minimum: 1 },
                limit: { type: "integer", minimum: 1, maximum: 500 },
              },
              required: ["path"],
              additionalProperties: false,
            },
          },
        },
        required: ["files"],
        additionalProperties: false,
      },
    },
    permission: () => null,
    async execute(input, context) {
      const value = objectInput(input);
      if (!Array.isArray(value.files) || value.files.length < 1 || value.files.length > 8) {
        throw toolError("BAD_FILES", "files must contain between 1 and 8 entries", "batch related reads into one call");
      }
      let remaining = READ_BATCH_LIMIT_BYTES;
      const results: unknown[] = [];
      for (const entry of value.files) {
        if (!isRecord(entry)) throw toolError("BAD_FILES", "each file entry must be an object", 'use {"path": "..."}');
        const path = requiredString(entry.path, "path");
        const offset = boundedInteger(entry.offset, "offset", 1, Number.MAX_SAFE_INTEGER, 1);
        const limit = boundedInteger(entry.limit, "limit", 1, 500, 200);
        try {
          const result = await readSingleFile(context.workspaceRoot, path, offset, limit);
          const record = result as Record<string, unknown>;
          const again = givenBefore(context, "read", record, false);
          if (again) { results.push(again); continue; }
          fitRead(record, Math.max(0, remaining), "this batch reached its size limit");
          remaining -= Buffer.byteLength(record.content as string);
          givenBefore(context, "read", record);
          results.push(record);
        } catch (error) {
          const message = error instanceof Error ? error.message : "read failed";
          results.push({ path, error: message });
        }
        if (remaining <= 0) break;
      }
      return JSON.stringify({ results });
    },
  };
}

/// One read_files call returns at most this much text, and one read_file
/// call too. It was 256 KB, then 64; every later round of the turn resends
/// what a read returned, so a big read is paid for again and again (reads
/// were over half of all tool output, median 26k characters).
const READ_BATCH_LIMIT_BYTES = 32 * 1024;
const READ_FILE_LIMIT_BYTES = 32 * 1024;
/// A command gives this much of each stream, its start and end kept.
const COMMAND_OUTPUT_BYTES = 6 * 1024;
/// A line longer than this (minified code, data) is clipped: one such line
/// could fill a read on its own.
const READ_LINE_CHARS = 2_000;

/// A read cut to fit: whole lines only, and where to go on from.
export function fitRead(record: Record<string, unknown>, bytes: number, why: string): Record<string, unknown> {
  const content = typeof record.content === "string" ? record.content : "";
  if (Buffer.byteLength(content) <= bytes) return record;
  let cut = Buffer.from(content).subarray(0, bytes).toString("utf8").replace(/\uFFFD$/, "");
  cut = cut.includes("\n") ? cut.slice(0, cut.lastIndexOf("\n")) : "";
  const last = /(?:^|\n)(\d+): [^\n]*$/.exec(cut);
  const range = isRecord(record.range) ? record.range : {};
  const from = typeof range.from === "number" ? range.from : 1;
  const to = last ? Number(last[1]) : from - 1;
  const total = typeof record.totalLines === "number" ? record.totalLines : to;
  record.content = cut;
  record.range = { from, to };
  record.truncated = true;
  record.remainingLines = Math.max(0, total - to);
  record.nextOffset = to + 1;
  record.note = `${why}: read on from line ${to + 1} with offset, or search_files for what you need`;
  return record;
}

/// What this turn has already been given, by turn: a read (path and lines)
/// or a diff, with a hash of its text. Asking again for the same unchanged
/// text answers with a short note instead: the text is still above in the
/// same turn (old reads only leave once a turn is over, forget-reads.ts),
/// and every later round would resend a second copy. Re-reading files was
/// 15% of reads on Mike's chats. Turns without an id (subagents, which have
/// their own context) always get the text.
const givenThisTurn = new Map<string, Map<string, string>>();
const GIVEN_TURNS_KEPT = 16, KEEP_SHORT = 1500;
export function givenBefore(context: ToolContext, kind: "read" | "diff", result: Record<string, unknown>, remember = true): Record<string, unknown> | null {
  if (!context.turnId || typeof result.content !== "string" && typeof result.diff !== "string") return null;
  const range = isRecord(result.range) ? `${result.range.from}-${result.range.to}` : "";
  const key = `${kind}\0${String(result.path ?? "")}\0${range}\0${String(result.staged ?? "")}`;
  const text = String(result.content ?? result.diff);
  const hash = createHash("sha256").update(text).digest("base64");
  let given = givenThisTurn.get(context.turnId);
  // Short text is cheaper to give again than to point back at.
  if (given?.get(key) === hash && text.length > KEEP_SHORT) {
    const note = kind === "read" ? "Unchanged since you read it earlier in this turn: the same text is above, use that." : "Same diff as earlier in this turn: nothing changed since, it is above.";
    return kind === "read" ? { path: result.path, totalLines: result.totalLines, range: result.range, unchanged: true, note } : { unchanged: true, note };
  }
  if (!remember) return null;
  if (!given) {
    given = new Map();
    givenThisTurn.set(context.turnId, given);
    for (const old of givenThisTurn.keys()) { if (givenThisTurn.size <= GIVEN_TURNS_KEPT) break; givenThisTurn.delete(old); }
  }
  given.set(key, hash);
  return null;
}

/// Files the viewer shows in full; larger ones are summarized instead.
export const VIEWER_BYTE_LIMIT = 2 * 1024 * 1024;

/// A workspace file's text for the file viewer, under read_file's rules:
/// inside the workspace, no symlinks, secrets stay protected, text only.
export function readWorkspaceText(workspaceRoot: string, path: string): import("@demesne/protocol").WorkspaceFileText {
  const refuse = (reason: string, byteLength: number | null = null) => ({ path, content: null, byteLength, reason });
  if (isSensitivePath(path)) return refuse("protected: secrets and key material are never shown");
  let absolute: string;
  try { absolute = resolveWorkspacePath(workspaceRoot, path, false); } catch (error) { return refuse(error instanceof Error ? error.message : "invalid path"); }
  let stat: ReturnType<typeof lstatSync>;
  try { stat = lstatSync(absolute); } catch { return refuse("file not found"); }
  if (!stat.isFile() || stat.nlink > 1) return refuse("not a regular file");
  if (stat.size > VIEWER_BYTE_LIMIT) return refuse("too large to show", stat.size);
  const bytes = readFileSync(absolute);
  if (bytes.includes(0)) return refuse("binary file", stat.size);
  try { return { path, content: new TextDecoder("utf-8", { fatal: true }).decode(bytes), byteLength: bytes.length,
    revision: createHash("sha256").update(bytes).digest("hex"), modifiedAt: stat.mtime.toISOString() }; }
  catch { return refuse("not valid UTF-8", stat.size); }
}

const WHOLE_FILE_LINES = 600;
const MIN_READ_WINDOW = 200;

async function readSingleFile(
  workspaceRoot: string,
  path: string,
  offset: number,
  limit: number,
): Promise<unknown> {
  if (isSensitivePath(path)) throw toolError("SENSITIVE_PATH", `${path} is protected`, "secrets and key material are never readable");
  let absolute: string;
  try {
    absolute = resolveWorkspacePath(workspaceRoot, path, false);
  } catch (error) {
    const message = error instanceof Error ? error.message : "invalid path";
    throw toolError("NOT_FOUND", `${path}: ${message}`, "run list_files to inspect the tree");
  }
  let stat: ReturnType<typeof lstatSync>;
  try {
    stat = lstatSync(absolute);
  } catch {
    throw toolError("NOT_FOUND", `no file at ${path}`, "run list_files to inspect the tree");
  }
  if (!stat.isFile() || stat.nlink > 1) throw toolError("NOT_A_FILE", `${path} is not a regular file`, "read_file requires a regular file");
  let text: string;
  // PDFs, spreadsheets, Word files and decks come back as their text.
  const kind = readable(absolute);
  if (kind === "pdf" || kind === "office") {
    try { text = await documentText(absolute, stat.size); }
    catch (error) { const message = error instanceof Error ? error.message : "unreadable"; throw toolError("UNREADABLE", `${path} is ${message}`, /scanned PDF/.test(message) ? "look at its pages as pictures with view_image (path, page)" : "use run_command for other ways to inspect it"); }
  } else {
    if (stat.size > 8 * 1024 * 1024) throw toolError("TOO_LARGE", `${path} exceeds the 8 MiB read limit`, "read a narrower file or use search_files");
    const bytes = readFileSync(absolute);
    if (bytes.includes(0)) throw toolError("BINARY_FILE", `${path} is binary`, "use run_command for binary inspection");
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw toolError("NOT_UTF8", `${path} is not valid UTF-8`, "use run_command with an appropriate decoder");
    }
  }
  const lines = text.split("\n");
  const totalLines = lines.length - (lines.at(-1) === "" ? 1 : 0);
  // Small windows cost a model round each: local models read 20-120 lines
  // after a search hit and come back for the next slice. A file that fits
  // comes back whole; otherwise every read is at least MIN_READ_WINDOW lines.
  if (totalLines <= WHOLE_FILE_LINES) { offset = 1; limit = Math.max(limit, totalLines); }
  else limit = Math.max(limit, MIN_READ_WINDOW);
  const endLine = Math.min(offset - 1 + limit, totalLines);
  const selected = lines.slice(offset - 1, endLine);
  let clipped = 0;
  const content = selected.map((line, index) => {
    if (line.length <= READ_LINE_CHARS) return `${offset + index}: ${line}`;
    clipped++;
    return `${offset + index}: ${line.slice(0, READ_LINE_CHARS)} … [${line.length.toLocaleString("en-US")} characters, clipped]`;
  }).join("\n");
  return fitRead({
    path,
    totalLines,
    range: { from: offset, to: endLine },
    content,
    truncated: offset - 1 + limit < totalLines,
    remainingLines: Math.max(0, totalLines - endLine),
    ...(endLine < totalLines ? { nextOffset: endLine + 1 } : {}),
    ...(clipped ? { clippedLines: clipped, note: "Very long lines are clipped; search_files finds text inside them." } : {}),
  }, READ_FILE_LIMIT_BYTES, "this read reached its size limit");
}

function searchFilesTool(): AgentTool {
  return {
    definition: {
      name: "search_files",
      description: "Search file contents. Literal and case-insensitive by default; regex:true takes a regular expression, caseSensitive:true matches case. context:N adds N lines before and after each match, often enough to skip reading the file. include globs are relative to path (*.ts matches any depth). Default 50; max 500 matching lines. Returns workspace-relative path:line:text; with context, one block per stretch, context lines as path-line-text.",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string" },
          regex: { type: "boolean" },
          caseSensitive: { type: "boolean" },
          context: { type: "integer", minimum: 0, maximum: 10 },
          path: { type: "string" },
          include: { type: "string" },
          limit: { type: "integer", minimum: 1, maximum: 500 },
        },
        required: ["query"],
        additionalProperties: false,
      },
    },
    permission: () => null,
    async execute(input, context) {
      const value = objectInput(input);
      const query = requiredString(value.query, "query");
      if (query.length > 4096) throw toolError("QUERY_TOO_LARGE", "query exceeds 4096 characters", "search a narrower literal");
      const path = optionalString(value.path, "path") ?? ".";
      const include = optionalString(value.include, "include");
      const regex = value.regex === true, caseSensitive = value.caseSensitive === true;
      const contextLines = boundedInteger(value.context, "context", 0, 10, 0);
      let matcher: (line: string) => boolean;
      if (regex) {
        let compiled: RegExp;
        try { compiled = new RegExp(query, caseSensitive ? "u" : "iu"); } catch (error) {
          throw toolError("BAD_REGEX", `invalid regular expression: ${error instanceof Error ? error.message : String(error)}`, "fix the pattern, or search a literal without regex");
        }
        matcher = (line) => compiled.test(line);
      } else if (caseSensitive) matcher = (line) => line.includes(query);
      else { const lower = query.toLocaleLowerCase("en-US"); matcher = (line) => line.toLocaleLowerCase("en-US").includes(lower); }
      // Each match with the lines around it, overlapping blocks joined.
      const withContext = (matches: string[]): string[] => {
        if (!contextLines) return matches;
        const byFile = new Map<string, number[]>();
        for (const match of matches) {
          const at = /^(.*?):(\d+):/.exec(match);
          if (at) byFile.set(at[1]!, [...byFile.get(at[1]!) ?? [], Number(at[2])]);
        }
        const blocks: string[] = [];
        for (const [file, lines] of byFile) {
          let text: string[];
          try { text = readFileSync(resolveWorkspacePath(context.workspaceRoot, file, false), "utf8").split("\n"); } catch { continue; }
          const hits = new Set(lines);
          let block: string[] = [], last = -Infinity;
          for (const line of [...hits].sort((a, b) => a - b)) {
            const from = Math.max(1, line - contextLines), to = Math.min(text.length, line + contextLines);
            if (from > last + 1 && block.length) { blocks.push(block.join("\n")); block = []; }
            for (let n = Math.max(from, last + 1); n <= to; n++) block.push(`${file}${hits.has(n) ? ":" : "-"}${n}${hits.has(n) ? ":" : "-"}${(text[n - 1] ?? "").slice(0, 2000)}`);
            last = Math.max(last, to);
          }
          if (block.length) blocks.push(block.join("\n"));
        }
        return blocks;
      };
      let pattern: RegExp | undefined;
      if (include) {
        try {
          pattern = globToRegExp(include.includes("/") ? include : `**/${include}`);
        } catch {
          throw toolError("BAD_PATTERN", `invalid glob ${JSON.stringify(include)}`, 'use globs like "src/**/*.ts"');
        }
      }
      const limit = boundedInteger(value.limit, "limit", 1, 500, 50);
      const start = resolveWorkspacePath(context.workspaceRoot, path, false);
      const relativeStart = relative(context.workspaceRoot, start);
      const searchRoot = statSync(start).isDirectory() ? start : dirname(start);
      const accepts = (path: string) => !isSensitivePath(relative(context.workspaceRoot, join(searchRoot, path)))
        && (!pattern || pattern.test(path.split(sep).join("/")));

      const prefixLines = (rawPath: string): string => {
        const posixPath = rawPath.replace(/^\.\//, "").split(sep).join("/");
        return relativeStart === "" ? posixPath : `${relativeStart.split(sep).join("/")}/${posixPath}`;
      };

      const ripgrepPaths = Bun.which("rg");
      if (ripgrepPaths && searchRoot === start) {
        try {
          const result = await ripgrepSearch({
            rgPath: ripgrepPaths,
            cwd: start,
            query,
            regex,
            caseSensitive,
            accepts,
            limit,
            signal: context.signal,
          });
          if (!result.failed) {
            const matches = result.lines
              .map((line) => formatRipgrepLine(line))
              .filter((entry): entry is { path: string; line: number; text: string } => entry !== null)
              .map((entry) => ({ ...entry, path: entry.path.replace(/^\.\//, "") }))
              .sort((left, right) => left.path.localeCompare(right.path) || left.line - right.line)
              .slice(0, limit)
              .map((entry) => `${prefixLines(entry.path)}:${entry.line}:${entry.text}`);
            return JSON.stringify({ matches: withContext(matches), truncated: result.hadMore });
          }
        } catch (error) {
          if (context.signal.aborted) throw error;
        }
      }

      const matches: string[] = [];
      let truncated = false;
      walkFiles(start, context.workspaceRoot, context.signal, (absolute, relativePath) => {
        if (!accepts(relative(searchRoot, absolute))) return;
        const stat = statSync(absolute);
        if (stat.size > 8 * 1024 * 1024) return;
        const bytes = readFileSync(absolute);
        if (bytes.includes(0)) return;
        let text: string;
        try {
          text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        } catch {
          return;
        }
        for (const [index, line] of text.split("\n").entries()) {
          if (matcher(line)) {
            if (matches.length === limit) { truncated = true; return; }
            matches.push(`${relativePath}:${index + 1}:${line.slice(0, 2000)}`);
          }
        }
      }, limit * 4, () => truncated);
      return JSON.stringify({ matches: withContext(matches), truncated });
    },
  };
}

async function ripgrepSearch(options: {
  rgPath: string;
  cwd: string;
  query: string;
  regex?: boolean;
  caseSensitive?: boolean;
  accepts: (path: string) => boolean;
  limit: number;
  signal: AbortSignal;
}): Promise<{ failed: boolean; hadMore: boolean; lines: string[] }> {
  const args = [
    "--no-heading",
    "--color",
    "never",
    ...(options.regex ? [] : ["--fixed-strings"]),
    ...(options.caseSensitive ? ["--case-sensitive"] : ["--ignore-case"]),
    "--line-number",
    "--with-filename",
    "--sort", "path",
    "--max-columns",
    "2000",
    "-e",
    options.query,
  ];
  args.push(".");

  options.signal.throwIfAborted();
  const child = Bun.spawn([options.rgPath, ...args], {
    cwd: options.cwd,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "ignore",
  });
  const abort = () => child.kill("SIGKILL");
  options.signal.addEventListener("abort", abort, { once: true });
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;

  try {
    reader = child.stdout.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const lines: string[] = [];
    let stoppedEarly = false;
    const collect = (line: string) => {
      const entry = formatRipgrepLine(line);
      if (entry && options.accepts(entry.path.replace(/^\.\//, ""))) lines.push(line);
      return lines.length > options.limit;
    };
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let newline = buffer.indexOf("\n");
      while (newline !== -1) {
        if (collect(buffer.slice(0, newline))) { stoppedEarly = true; break; }
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
      }
      if (stoppedEarly) {
        child.kill("SIGKILL");
        break;
      }
      if (done) { if (buffer) stoppedEarly = collect(buffer); break; }
    }
    const exitCode = await child.exited;
    options.signal.throwIfAborted();
    return { failed: exitCode > 1 && !stoppedEarly, hadMore: stoppedEarly || lines.length > options.limit, lines: lines.slice(0, options.limit) };
  } finally {
    options.signal.removeEventListener("abort", abort);
    void reader?.cancel().catch(() => undefined);
  }
}

function formatRipgrepLine(line: string): { path: string; line: number; text: string } | null {
  const firstColon = line.indexOf(":");
  if (firstColon <= 0) return null;
  const secondColon = line.indexOf(":", firstColon + 1);
  if (secondColon === -1) return null;
  const lineNumber = Number(line.slice(firstColon + 1, secondColon));
  if (!Number.isSafeInteger(lineNumber) || lineNumber < 1) return null;
  return {
    path: line.slice(0, firstColon),
    line: lineNumber,
    text: line.slice(secondColon + 1).slice(0, 2000),
  };
}

function editFileTool(): AgentTool {
  return {
    definition: {
      name: "edit_file",
      description: [
        "Create, append to, or edit a UTF-8 workspace file.",
        "Replace mode applies ordered hunks; each hunk needs oldText with enough surrounding context to be unique unless all:true replaces every match.",
        "Matching falls back from exact text to trimmed-line windows to whitespace-tolerant comparison, so indentation drift is tolerated.",
        "Append mode adds newText after a trailing newline. Creating a new file requires empty oldText (or append mode) and no edits array.",
        "For a TypeScript file in a project with TypeScript installed, the result carries the file's type errors (types) and any new errors the edit caused in other files (typesElsewhere); fix them before moving on.",
      ].join(" "),
      inputSchema: {
        type: "object",
        properties: {
          path: { type: "string" },
          mode: { type: "string", enum: ["replace", "append"] },
          oldText: { type: "string" },
          newText: { type: "string" },
          edits: {
            type: "array",
            minItems: 1,
            maxItems: 16,
            items: {
              type: "object",
              properties: {
                oldText: { type: "string", minLength: 1 },
                newText: { type: "string" },
                all: { type: "boolean" },
              },
              required: ["oldText", "newText"],
              additionalProperties: false,
            },
          },
        },
        required: ["path"],
        additionalProperties: false,
      },
    },
    permission(input) {
      const value = objectInput(input);
      const mode = parseMode(value.mode);
      const summary = mode === "append" ? `append to ${requiredString(value.path, "path")}` : `edit ${requiredString(value.path, "path")}`;
      return { kind: "write", summary };
    },
    async execute(input, context) {
      const value = objectInput(input);
      const path = requiredString(value.path, "path");
      const mode = parseMode(value.mode);
      const absoluteProbe = resolveWorkspacePath(context.workspaceRoot, path, true, true);
      const fileExists = existsSync(absoluteProbe);
      let hunks = normalizeHunks(value, mode);
      if (!fileExists && hunks.some((hunk) => hunk.oldText === "")) {
        // Creation-via-batch: tolerate models that use the edits array with an
        // empty oldText by collapsing to the legacy single-hunk create shape.
        const content = hunks.map((hunk) => hunk.newText).join(mode === "append" ? "" : "\n");
        hunks = [{ oldText: "", newText: content }];
      }
      const absolute = absoluteProbe;

      if (!existsSync(absolute)) {
        mkdirSync(dirname(absolute), { recursive: true, mode: 0o755 });
        if (mode === "append") {
          const content = hunks.map((hunk) => hunk.newText).join(mode === "append" ? "" : "\n");
          if (Buffer.byteLength(content) > FILE_LIMIT_BYTES) throw new Error("result exceeds 1 MiB");
          writeFileSync(absolute, content, { encoding: "utf8", flag: "wx", mode: 0o644 });
          return JSON.stringify({ path, created: true, bytes: Buffer.byteLength(content), strategy: "append", replacements: 0 });
        }
        if (hunks.length !== 1 || hunks[0]!.oldText !== "") throw new Error("new files require empty oldText");
        const content = hunks[0]!.newText;
        if (Buffer.byteLength(content) > FILE_LIMIT_BYTES) throw new Error("result exceeds 1 MiB");
        writeFileSync(absolute, content, { encoding: "utf8", flag: "wx", mode: 0o644 });
        return JSON.stringify({ path, created: true, bytes: Buffer.byteLength(content), strategy: "create", replacements: 0, ...await checkTypes(context.workspaceRoot, path, context.signal) });
      }

      const stat = lstatSync(absolute);
      if (!stat.isFile() || stat.nlink > 1) throw new Error("path must be a regular, non-hard-linked file");
      if (stat.size > FILE_LIMIT_BYTES) throw new Error("file exceeds the 1 MiB edit limit");
      let current: string;
      try {
        current = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(absolute));
      } catch {
        throw new Error("file is not valid UTF-8");
      }

      let updated: string;
      let strategy: string;
      let replacements: number;
      if (mode === "append") {
        const addition = hunks.map((hunk) => hunk.newText).join("");
        const separator = current.length > 0 && !current.endsWith("\n") && !addition.startsWith("\n") ? "\n" : "";
        updated = current + separator + addition;
        strategy = "append";
        replacements = 0;
      } else {
        if (!value.edits && hunks[0]!.oldText === "") throw toolError("EMPTY_OLD_TEXT", "empty oldText is only valid when creating a new file", "use mode:\"append\" or provide oldText");
        let applied;
        try {
          applied = applyEdits({ current, hunks });
        } catch (error) {
          if (error instanceof EditApplyError) {
            const ambiguous = error.message.includes("locations");
            throw toolError(
              ambiguous ? "AMBIGUOUS_MATCH" : "EDIT_NOT_FOUND",
              error.message,
              ambiguous
                ? 'add surrounding lines to oldText or pass "all": true'
                : "read_file around the target first; matching tolerates whitespace differences",
            );
          }
          throw error;
        }
        updated = applied.content;
        strategy = applied.strategy;
        replacements = applied.replacements;
      }
      if (Buffer.byteLength(updated) > FILE_LIMIT_BYTES) throw new Error("result exceeds 1 MiB");

      const temporary = `${absolute}.demesne-${crypto.randomUUID()}.tmp`;
      try {
        writeFileSync(temporary, updated, { encoding: "utf8", flag: "wx", mode: stat.mode & 0o777 });
        if (readFileSync(absolute, "utf8") !== current) throw new Error("file changed while the edit was prepared");
        renameSync(temporary, absolute);
      } finally {
        if (existsSync(temporary)) unlinkSync(temporary);
      }
      return JSON.stringify({ path, created: false, bytes: Buffer.byteLength(updated), strategy, replacements, ...await checkTypes(context.workspaceRoot, path, context.signal) });
    },
  };
}

const FILE_LIMIT_BYTES = 1024 * 1024;

function parseMode(value: unknown): "replace" | "append" {
  if (value === undefined) return "replace";
  if (value === "replace" || value === "append") return value;
  throw new Error("mode must be replace or append");
}

function normalizeHunks(value: Record<string, unknown>, mode: "replace" | "append"): EditHunk[] {
  if (value.edits !== undefined) {
    if (!Array.isArray(value.edits) || value.edits.length < 1 || value.edits.length > 16) {
      throw new Error("edits must contain between 1 and 16 hunks");
    }
    return value.edits.map((entry) => {
      if (!isRecord(entry)) throw new Error("each edit must be an object");
      const oldText = entry.oldText;
      const newText = entry.newText;
      if (typeof oldText !== "string") throw new Error("edit oldText must be a string");
      if (typeof newText !== "string") throw new Error("edit newText must be a string");
      return { oldText, newText, ...(entry.all === true ? { all: true } : {}) };
    });
  }
  const oldText = requiredString(value.oldText ?? (mode === "append" ? "" : undefined), "oldText", true);
  const newText = requiredString(value.newText, "newText", true);
  return [{ oldText, newText }];
}

function writeFileTool(): AgentTool {
  return {
    definition: {
      name: "write_file",
      description: "Create or fully overwrite a UTF-8 workspace file with complete content. Parents are created. Prefer edit_file for partial changes.",
      inputSchema: {
        type: "object",
        properties: {
          path: { type: "string" },
          content: { type: "string", maxLength: 98_304 },
        },
        required: ["path", "content"],
        additionalProperties: false,
      },
    },
    permission(input) {
      const value = objectInput(input);
      return { kind: "write", summary: `write ${requiredString(value.path, "path")}` };
    },
    async execute(input, context) {
      const value = objectInput(input);
      const path = requiredString(value.path, "path");
      const content = requiredString(value.content, "content", true);
      if (Buffer.byteLength(content) > WRITE_LIMIT_BYTES) throw toolError("TOO_LARGE", "content exceeds the 96 KiB write limit", "split into write_file plus edit_file appends");
      const absolute = resolveWorkspacePath(context.workspaceRoot, path, true, true);
      const exists = existsSync(absolute);
      let mode = 0o644;
      let previous: string | null = null;
      if (exists) {
        const stat = lstatSync(absolute);
        if (!stat.isFile() || stat.nlink > 1) throw toolError("NOT_A_FILE", `${path} is not a regular file`, "write_file requires a regular file");
        if (stat.size > WRITE_LIMIT_BYTES * 4) throw toolError("TOO_LARGE", "existing file exceeds overwrite guard", "use edit_file for large files");
        mode = stat.mode & 0o777;
        try {
          previous = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(absolute));
        } catch {
          throw toolError("NOT_UTF8", `${path} is not valid UTF-8`, "overwrite refused; use run_command for binary files");
        }
      } else {
        mkdirSync(dirname(absolute), { recursive: true, mode: 0o755 });
      }

      const temporary = `${absolute}.demesne-${crypto.randomUUID()}.tmp`;
      try {
        writeFileSync(temporary, content, { encoding: "utf8", flag: "wx", mode });
        if (previous !== null && readFileSync(absolute, "utf8") !== previous) {
          throw toolError("CONCURRENT_MODIFY", `${path} changed during preparation`, "retry the write");
        }
        renameSync(temporary, absolute);
      } finally {
        if (existsSync(temporary)) unlinkSync(temporary);
      }
      return JSON.stringify({ path, created: !exists, bytes: Buffer.byteLength(content), ...await checkTypes(context.workspaceRoot, path, context.signal) });
    },
  };
}

const WRITE_LIMIT_BYTES = 96 * 1024;

interface GitRunResult { code: number; stdout: string; stderr: string }

async function runGit(workspaceRoot: string, args: string[], signal: AbortSignal): Promise<GitRunResult> {
  assertWorkspaceRoot(workspaceRoot);
  const gitPath = ["/usr/bin/git", "/opt/homebrew/bin/git", "/usr/local/bin/git"]
    .find((candidate) => existsSync(candidate) && lstatSync(candidate).isFile());
  if (!gitPath) throw toolError("GIT_MISSING", "git is not installed", "install git to use repository tools");
  const child = Bun.spawn([
    gitPath,
    "--no-optional-locks",
    "-c", "core.fsmonitor=false",
    "-c", "core.hooksPath=/dev/null",
    "-c", "diff.external=",
    ...args,
  ], {
    cwd: workspaceRoot,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    env: {
      PATH: commandPath(),
      HOME: join(tmpdir(), `demesne-tool-${process.pid}`),
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_TERMINAL_PROMPT: "0",
      NO_COLOR: "1",
      LC_ALL: "C",
    },
  });
  const abort = () => child.kill("SIGKILL");
  signal.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(() => child.kill("SIGKILL"), 10_000);
  try {
    const [stdout, stderr, code] = await Promise.all([
      readProcessOutput(child.stdout, GIT_OUTPUT_LIMIT_BYTES),
      readProcessOutput(child.stderr, 4_096),
      child.exited,
    ]);
    if (signal.aborted) throw signal.reason;
    return { code, stdout, stderr };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}

const GIT_OUTPUT_LIMIT_BYTES = 64 * 1024;
/// What a diff gives the model: whole files up to this much, then the names
/// of the rest, so it asks for the one it needs instead of carrying them all.
const DIFF_SHOWN_BYTES = 24 * 1024;

export function fitDiff(text: string, cutByGit = false, limit = DIFF_SHOWN_BYTES): { text: string; truncated: boolean; leftOut: string[] } {
  if (Buffer.byteLength(text) <= limit) return { text, truncated: cutByGit, leftOut: [] };
  // Split before each file's header; the part before the first is a log or stat.
  const parts = text.split(/(?=^diff --git )/m);
  let shown = "", used = 0;
  const leftOut: string[] = [];
  for (const part of parts) {
    const size = Buffer.byteLength(part);
    if (!leftOut.length && used + size <= limit) { shown += part; used += size; continue; }
    const name = /^diff --git a\/(.+?) b\//.exec(part)?.[1];
    if (name) leftOut.push(name);
    else if (!shown) { shown = Buffer.from(part).subarray(0, limit).toString("utf8").replace(/\n[^\n]*$/, ""); used = limit; }
  }
  // One file bigger than the whole budget: show its start.
  if (!shown.trim() && parts.length) {
    shown = Buffer.from(parts[0]!).subarray(0, limit).toString("utf8").replace(/\n[^\n]*$/, "");
    leftOut.shift();
  }
  return { text: shown, truncated: true, leftOut: leftOut.slice(0, 200) };
}

function gitStatusTool(): AgentTool {
  return {
    definition: {
      name: "git_status",
      description: "Show branch and working-tree status of the workspace repository. Read-only, no approval needed.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
    },
    permission: () => null,
    async execute(_input, context) {
      ensureRepository(await runGit(context.workspaceRoot, ["rev-parse", "--is-inside-work-tree"], context.signal));
      const status = await runGit(context.workspaceRoot, ["status", "--porcelain=v1", "-b"], context.signal);
      const lines = status.stdout.split("\n").filter((line) => line.length > 0);
      const branch = lines.shift()?.replace(/^##\s*/, "") ?? "(unknown)";
      const entries = lines.map((line) => {
        const status2 = line.slice(0, 2);
        const rest = line.slice(3);
        const arrow = rest.indexOf(" -> ");
        return arrow === -1
          ? { status: status2.trim(), path: rest }
          : { status: status2.trim(), path: rest.slice(arrow + 4), origPath: rest.slice(0, arrow) };
      });
      return JSON.stringify({ branch, clean: entries.length === 0, entries });
    },
  };
}

function gitDiffTool(): AgentTool {
  return {
    definition: {
      name: "git_diff",
      description: "Unified diff of unstaged (default) or staged changes. Read-only, no approval needed.",
      inputSchema: {
        type: "object",
        properties: {
          staged: { type: "boolean" },
          path: { type: "string" },
          context: { type: "integer", minimum: 0, maximum: 10 },
        },
        additionalProperties: false,
      },
    },
    permission: () => null,
    async execute(input, context) {
      const value = objectInput(input);
      ensureRepository(await runGit(context.workspaceRoot, ["rev-parse", "--is-inside-work-tree"], context.signal));
      const args = ["diff", "--no-color", "--no-ext-diff", "--no-textconv"];
      if (value.staged === true) args.push("--cached");
      const contextLines = boundedInteger(value.context, "context", 0, 10, 3);
      args.push(`--unified=${contextLines}`);
      const path = optionalString(value.path, "path");
      if (path) args.push("--", path);
      const diff = await runGit(context.workspaceRoot, args, context.signal);
      const fitted = fitDiff(diff.stdout, Buffer.byteLength(diff.stdout) >= GIT_OUTPUT_LIMIT_BYTES);
      const result = { empty: diff.stdout.length === 0, truncated: fitted.truncated, diff: fitted.text, ...(fitted.leftOut.length ? { filesLeftOut: fitted.leftOut, note: "Diff too long to show whole: pass path for one of filesLeftOut." } : {}) };
      return JSON.stringify(givenBefore(context, "diff", { ...result, path: path ?? "", staged: value.staged === true, range: { from: contextLines, to: contextLines } }) ?? result);
    },
  };
}

/// Read-only git history: commit logs, a commit or a file at any revision,
/// line blame, and diffs between revisions, without run_command.
function gitHistoryTool(): AgentTool {
  const revisionOf = (value: unknown, name: string) => {
    const revision = optionalString(value, name);
    if (revision !== undefined && (!/^[A-Za-z0-9._/~^@{}+-]{1,200}$/.test(revision) || revision.startsWith("-")))
      throw toolError("BAD_REVISION", `${name} ${JSON.stringify(revision)} is not a revision`, "use a branch, tag, commit hash, HEAD~N or main..HEAD");
    return revision;
  };
  const pathOf = (value: unknown) => {
    const path = optionalString(value, "path");
    if (path !== undefined && (path.startsWith("-") || path.includes("\0"))) throw toolError("BAD_PATH", "invalid path", "use a workspace-relative path");
    // Protected files (keys, .env…) stay out of history reads, as for read_file.
    if (path !== undefined && isSensitivePath(path)) throw toolError("PROTECTED_PATH", `${path} is protected`, "choose a non-secret file");
    return path;
  };
  return {
    definition: {
      name: "git_history",
      description: "Read-only git history, no approval needed. action log: commits newest first (optional path, revision or range like main..HEAD, limit). show: a commit's message and patch, or with path a file's content at that revision. blame: who last changed each line of path (optional start/end lines). diff: changes between base and revision (default HEAD), optionally for one path.",
      inputSchema: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["log", "show", "blame", "diff"] },
          revision: { type: "string" },
          base: { type: "string" },
          path: { type: "string" },
          limit: { type: "integer", minimum: 1, maximum: 100 },
          start: { type: "integer", minimum: 1 },
          end: { type: "integer", minimum: 1 },
        },
        required: ["action"],
        additionalProperties: false,
      },
    },
    permission: () => null,
    async execute(input, context) {
      const value = objectInput(input);
      ensureRepository(await runGit(context.workspaceRoot, ["rev-parse", "--is-inside-work-tree"], context.signal));
      const action = requiredString(value.action, "action");
      const revision = revisionOf(value.revision, "revision"), base = revisionOf(value.base, "base"), path = pathOf(value.path);
      let args: string[];
      if (action === "log") {
        args = ["log", "--no-color", `--max-count=${boundedInteger(value.limit, "limit", 1, 100, 20)}`, "--date=short", "--format=%h %ad %an%n    %s", ...(revision ? [revision] : []), "--", ...(path ? [path] : [])];
      } else if (action === "show") {
        args = path ? ["show", "--no-color", `${revision ?? "HEAD"}:./${path.replace(/^\.\//, "")}`]
          : ["show", "--no-color", "--no-ext-diff", "--no-textconv", "--stat", "--patch", revision ?? "HEAD"];
      } else if (action === "blame") {
        if (!path) throw toolError("MISSING_PATH", "blame needs a path", "pass the file to blame");
        const start = value.start === undefined ? undefined : boundedInteger(value.start, "start", 1, 10_000_000, 1);
        const end = value.end === undefined ? (start ? start + 80 : undefined) : boundedInteger(value.end, "end", 1, 10_000_000, 1);
        args = ["blame", "--date=short", ...(start ? ["-L", `${start},${Math.max(start, end ?? start)}`] : []), ...(revision ? [revision] : []), "--", path];
      } else if (action === "diff") {
        if (!base) throw toolError("MISSING_BASE", "diff needs a base revision", "pass base (and optionally revision, default HEAD); git_diff covers uncommitted changes");
        args = ["diff", "--no-color", "--no-ext-diff", "--no-textconv", "--stat", "--patch", base, revision ?? "HEAD", "--", ...(path ? [path] : [])];
      } else throw toolError("BAD_ACTION", `unknown action ${JSON.stringify(action)}`, "use log, show, blame or diff");
      const result = await runGit(context.workspaceRoot, args, context.signal);
      if (result.code !== 0) throw toolError("GIT_FAILED", (result.stderr.trim().split("\n")[0] || `git ${action} failed`).slice(0, 300), "check the revision and path");
      const fitted = fitDiff(result.stdout, Buffer.byteLength(result.stdout) >= GIT_OUTPUT_LIMIT_BYTES);
      return JSON.stringify({ truncated: fitted.truncated, output: fitted.text, ...(fitted.leftOut.length ? { filesLeftOut: fitted.leftOut, note: "Too long to show whole: pass path for one of filesLeftOut." } : {}) });
    },
  };
}

function ensureRepository(result: GitRunResult): void {
  if (result.code !== 0 || result.stdout.trim() !== "true") {
    throw toolError("NOT_A_REPO", "the workspace is not a git repository", "run git init or scope sessions to a repository");
  }
}

function movePathTool(): AgentTool {
  return {
    definition: {
      name: "move_path",
      description: "Rename or move a workspace file or directory. Creates destination parents. Fails if the target exists unless overwrite:true.",
      inputSchema: {
        type: "object",
        properties: {
          from: { type: "string" },
          to: { type: "string" },
          overwrite: { type: "boolean" },
        },
        required: ["from", "to"],
        additionalProperties: false,
      },
    },
    permission(input) {
      const value = objectInput(input);
      const from = requiredString(value.from, "from");
      const to = requiredString(value.to, "to");
      return { kind: "write", summary: `move ${displayArgument(from)} to ${displayArgument(to)}` };
    },
    async execute(input, context) {
      const value = objectInput(input);
      const fromRel = requiredString(value.from, "from");
      const toRel = requiredString(value.to, "to");
      const overwrite = value.overwrite === true;
      let fromAbs: string;
      let toAbs: string;
      try {
        fromAbs = resolveWorkspacePath(context.workspaceRoot, fromRel, false);
      } catch (error) {
        throw toolError("NOT_FOUND", `${fromRel}: ${error instanceof Error ? error.message : "invalid path"}`, "run list_files to confirm the source");
      }
      try {
        toAbs = resolveWorkspacePath(context.workspaceRoot, toRel, true, true);
      } catch (error) {
        throw toolError("INVALID_TARGET", `${toRel}: ${error instanceof Error ? error.message : "invalid path"}`, "choose a valid workspace-relative destination");
      }

      let sourceStat;
      try {
        sourceStat = lstatSync(fromAbs);
      } catch {
        throw toolError("NOT_FOUND", `nothing at ${fromRel}`, "run list_files to confirm the path");
      }

      if (existsSync(toAbs)) {
        if (!overwrite) throw toolError("TARGET_EXISTS", `${toRel} already exists`, "pass overwrite:true or choose another name");
        const targetStat = lstatSync(toAbs);
        if (sourceStat.isDirectory() !== targetStat.isDirectory()) {
          throw toolError("TYPE_MISMATCH", "cannot overwrite across file and directory types", "match the source kind");
        }
      }

      const inward = relative(fromAbs, toAbs);
      if (inward === "" || (!inward.startsWith(`..${sep}`) && inward !== ".." && !isAbsolute(inward))) {
        throw toolError("INVALID_TARGET", "destination is inside the source directory", "move to a sibling location");
      }

      mkdirSync(dirname(toAbs), { recursive: true });
      renameSync(fromAbs, toAbs);
      return JSON.stringify({ from: fromRel, to: toRel, moved: true, overwrite, kind: sourceStat.isDirectory() ? "directory" : "file" });
    },
  };
}

function deletePathTool(): AgentTool {
  return {
    definition: {
      name: "delete_path",
      description: "Delete a workspace file, or a directory with recursive:true. Protected files (.env, keys) are refused.",
      inputSchema: {
        type: "object",
        properties: {
          path: { type: "string" },
          recursive: { type: "boolean" },
        },
        required: ["path"],
        additionalProperties: false,
      },
    },
    permission(input) {
      const value = objectInput(input);
      return { kind: "write", summary: `delete ${displayArgument(requiredString(value.path, "path"))}` };
    },
    async execute(input, context) {
      const value = objectInput(input);
      const path = requiredString(value.path, "path");
      if (isSensitivePath(path)) throw toolError("SENSITIVE_PATH", `${path} is protected`, "secrets are never deleted through tools");
      const recursive = value.recursive === true;
      let absolute: string;
      try {
        absolute = resolveWorkspacePath(context.workspaceRoot, path, false);
      } catch (error) {
        throw toolError("NOT_FOUND", `${path}: ${error instanceof Error ? error.message : "invalid path"}`, "run list_files to confirm the path");
      }

      let stat;
      try {
        stat = lstatSync(absolute);
      } catch {
        throw toolError("NOT_FOUND", `nothing at ${path}`, "run list_files to confirm the path");
      }
      if (stat.isDirectory() && !recursive) {
        throw toolError("DIR_NEEDS_RECURSIVE", `${path} is a directory`, 'pass "recursive": true to delete directories');
      }

      rmSync(absolute, { recursive, force: false });
      return JSON.stringify({
        path,
        deleted: true,
        recursive,
        kind: stat.isDirectory() ? "directory" : "file",
        ...(stat.isFile() ? { bytes: stat.size } : {}),
      });
    },
  };
}

/// Your own sign-ins, for commands only: the command's HOME stays a scratch
/// folder, but gh and git read your real gh config and global git config, so
/// a push uses the GitHub sign-in and commit identity your terminal has
/// instead of asking for a new device code each session. Nothing is copied.
export function signinEnv(home = homedir(), env: NodeJS.ProcessEnv = process.env, os: NodeJS.Platform = process.platform): Record<string, string> {
  const out: Record<string, string> = {};
  const gh = env.GH_CONFIG_DIR || join(env.XDG_CONFIG_HOME || join(home, ".config"), "gh");
  if (env.GH_CONFIG_DIR || existsSync(gh)) out.GH_CONFIG_DIR = gh;
  const git = env.GIT_CONFIG_GLOBAL || [join(home, ".gitconfig"), join(env.XDG_CONFIG_HOME || join(home, ".config"), "git", "config")].find((path) => existsSync(path));
  if (git) out.GIT_CONFIG_GLOBAL = git;
  if (env.SSH_AUTH_SOCK) out.SSH_AUTH_SOCK = env.SSH_AUTH_SOCK;
  // Off a Mac, gh and git's libsecret helper keep the token in the Secret
  // Service, reached over the session bus these name.
  if (os !== "darwin" && os !== "win32") {
    for (const name of ["DBUS_SESSION_BUS_ADDRESS", "XDG_RUNTIME_DIR"] as const) if (env[name]) out[name] = env[name];
  }
  return out;
}

/// macOS finds your login keychain under HOME/Library/Keychains, where gh and
/// git's osxkeychain helper keep the GitHub token. The scratch home links to
/// the real folder so they find it; nothing is copied or written there.
export function linkKeychain(toolHome: string, home = homedir(), os: NodeJS.Platform = process.platform): void {
  if (os !== "darwin") return;
  const real = join(home, "Library", "Keychains"), link = join(toolHome, "Library", "Keychains");
  if (!existsSync(real) || resolve(real) === resolve(link)) return;
  try {
    if (lstatSync(link, { throwIfNoEntry: false })) return;
    mkdirSync(join(toolHome, "Library"), { recursive: true, mode: 0o700 });
    symlinkSync(real, link);
  } catch { /* no keychain: gh and git ask as before */ }
}

function runCommandTool(): AgentTool {
  const backgroundEnv = () => {
    const toolHome = join(tmpdir(), `demesne-tool-${process.pid}`);
    mkdirSync(toolHome, { recursive: true, mode: 0o700 });
    linkKeychain(toolHome);
    return {
      ...signinEnv(),
      PATH: commandPath(),
      HOME: toolHome,
      TMPDIR: toolHome,
      LANG: "C.UTF-8",
      TERM: "dumb",
      NO_COLOR: "1",
      CI: "1",
      PAGER: "cat",
      GIT_PAGER: "cat",
      GIT_TERMINAL_PROMPT: "0",
    };
  };
  return {
    definition: {
      name: "run_command",
      description: "Run argv on the host, not a shell/sandbox; for a sequence, pass one shell argv (sh -c \"a && b\", or powershell -Command on Windows) rather than one call per command. Use for tests, builds, or inspection unavailable through purpose-built tools; do not use for file listing, reading, searching, or unsolicited counts. Keeps 8 KiB head and tail per stream; use background for paged logs.",
      inputSchema: {
        type: "object",
        properties: {
          argv: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 64 },
          cwd: { type: "string" },
          timeoutMs: { type: "integer", minimum: 100, maximum: 120000 },
          background: { type: "boolean" },
        },
        required: ["argv"],
        additionalProperties: false,
      },
    },
    permission(input) {
      const value = objectInput(input);
      const argv = stringArray(value.argv, "argv");
      return { kind: "execute", summary: `host command: ${argv.map(displayArgument).join(" ")}` };
    },
    async execute(input, context) {
      const value = objectInput(input);
      const argv = stringArray(value.argv, "argv");
      const cwd = resolveWorkspacePath(context.workspaceRoot, optionalString(value.cwd, "cwd") ?? ".", false);
      if (!statSync(cwd).isDirectory()) throw new Error("cwd is not a directory");

      if (value.background === true) {
        const observer=context.commands?.begin(argv,cwd,true);
        try {
          const spawned = backgroundProcesses.spawn(argv, cwd, backgroundEnv(),observer);
          return JSON.stringify({ handle: spawned.handle, pid: spawned.pid, running: true });
        } catch (error) {
          observer?.finished(null,false,String(error));
          throw error instanceof Error ? error : new Error("background launch failed");
        }
      }

      const timeoutMs = boundedInteger(value.timeoutMs, "timeoutMs", 100, 120_000, 30_000);
      const observer=context.commands?.begin(argv,cwd,false);
      let child: ReturnType<typeof Bun.spawn<"ignore","pipe","pipe">>;
      try { child = Bun.spawn(argv, {
        cwd,
        detached: true,
        stdin: "ignore",
        stdout: "pipe",
        stderr: "pipe",
        env: backgroundEnv(),
      }); }catch(error){observer?.finished(null,false,String(error));throw error;}
      let timedOut = false;
      let killTimer: ReturnType<typeof setTimeout> | undefined;
      const terminate = () => {
        try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill("SIGTERM"); }
        killTimer ??= setTimeout(() => {
          try { process.kill(-child.pid, "SIGKILL"); } catch { child.kill("SIGKILL"); }
        }, 2_000);
      };
      observer?.started(child.pid,terminate);
      const abort = () => terminate();
      context.signal.addEventListener("abort", abort, { once: true });
      const timer = setTimeout(() => {
        timedOut = true;
        terminate();
      }, timeoutMs);
      try {
        const [stdout, stderr, exitCode] = await Promise.all([
          readCommandOutput(child.stdout, COMMAND_OUTPUT_BYTES,text=>observer?.output("stdout",text)),
          readCommandOutput(child.stderr, COMMAND_OUTPUT_BYTES,text=>observer?.output("stderr",text)),
          child.exited,
        ]);
        observer?.finished(exitCode,timedOut,context.signal.aborted?"Turn cancelled":undefined);
        if (context.signal.aborted) throw context.signal.reason;
        return JSON.stringify({
          exitCode,
          stdout: stdout.content,
          stderr: stderr.content,
          timedOut,
          ...(stdout.truncated ? { stdoutTruncated: true, stdoutBytes: stdout.totalBytes } : {}),
          ...(stderr.truncated ? { stderrTruncated: true, stderrBytes: stderr.totalBytes } : {}),
          ...(stdout.truncated || stderr.truncated ? { note: "Long output keeps its start and end. For the middle, run it again through grep, head or tail, or with quieter flags." } : {}),
        });
      } catch(error){observer?.finished(null,timedOut,String(error));throw error;} finally {
        clearTimeout(timer);
        if (killTimer) clearTimeout(killTimer);
        context.signal.removeEventListener("abort", abort);
      }
    },
  };
}

function commandLogsTool(): AgentTool {
  return {
    definition: {
      name: "command_logs",
      description: "Read new output from a backgrounded command. Pass back the returned offsets next call.",
      inputSchema: {
        type: "object",
        properties: {
          handle: { type: "string" },
          outOffset: { type: "integer", minimum: 0 },
          errOffset: { type: "integer", minimum: 0 },
          maxBytes: { type: "integer", minimum: 128, maximum: 32_768 },
        },
        required: ["handle"],
        additionalProperties: false,
      },
    },
    permission: () => null,
    async execute(input) {
      const value = objectInput(input);
      const handle = requiredString(value.handle, "handle");
      const fromOut = boundedInteger(value.outOffset, "outOffset", 0, Number.MAX_SAFE_INTEGER, 0);
      const fromErr = boundedInteger(value.errOffset, "errOffset", 0, Number.MAX_SAFE_INTEGER, 0);
      const maxBytes = boundedInteger(value.maxBytes, "maxBytes", 128, 32_768, 8_192);
      const entry = backgroundProcesses.logs(handle, fromOut, fromErr);
      if (!entry) throw toolError("NOT_FOUND", `no background process ${handle}`, "use the handle run_command returned");
      const stdout = entry.stdout.slice(0, maxBytes);
      const stderr = entry.stderr.slice(0, Math.max(0, maxBytes - stdout.length));
      return JSON.stringify({
        running: entry.running,
        exitCode: entry.exitCode,
        timedOut: entry.timedOut,
        stdout,
        stderr,
        outOffset: Math.min(entry.outOffset, fromOut + stdout.length),
        errOffset: Math.min(entry.errOffset, fromErr + stderr.length),
      });
    },
  };
}

/// Wait and watch (pass 174): sleep until a background command prints what
/// you're waiting for ("ready", "Local:", a test summary), exits, or the time
/// runs out, instead of reading its logs over and over.
function commandWaitTool(): AgentTool {
  return {
    definition: {
      name: "wait_for",
      description: "Wait for a backgrounded command (run_command with background: true) to print a line matching `pattern` (a case-insensitive regex or plain words, e.g. \"ready|Local:\" for a dev server, \"\\d+ (pass|fail)\" for tests), or to exit when no pattern is given. Output it already printed counts. Returns status matched, exited or timeout, the matching line, the exit code and the last lines. Use instead of polling command_logs.",
      inputSchema: {
        type: "object",
        properties: {
          handle: { type: "string" },
          pattern: { type: "string", minLength: 1, maxLength: 200 },
          timeoutSeconds: { type: "integer", minimum: 1, maximum: 600 },
        },
        required: ["handle"],
        additionalProperties: false,
      },
    },
    permission: () => null,
    async execute(input, context) {
      const value = objectInput(input);
      const handle = requiredString(value.handle, "handle");
      const pattern = optionalString(value.pattern, "pattern");
      const timeoutMs = boundedInteger(value.timeoutSeconds, "timeoutSeconds", 1, 600, 60) * 1000;
      const result = await backgroundProcesses.waitFor(handle, pattern ? waitPattern(pattern) : null, timeoutMs, context.signal);
      if (!result) throw toolError("NOT_FOUND", `no background process ${handle}`, "use the handle run_command returned");
      return JSON.stringify({ ...result, ...(pattern ? { pattern } : {}) });
    },
  };
}

function commandStopTool(): AgentTool {
  return {
    definition: {
      name: "command_stop",
      description: "Stop a backgrounded command (SIGTERM, then SIGKILL after 2s).",
      inputSchema: {
        type: "object",
        properties: { handle: { type: "string" } },
        required: ["handle"],
        additionalProperties: false,
      },
    },
    writes: true,
    permission: () => null,
    async execute(input) {
      const value = objectInput(input);
      const handle = requiredString(value.handle, "handle");
      if (!backgroundProcesses.get(handle)) {
        throw toolError("NOT_FOUND", `no background process ${handle}`, "use the handle run_command returned");
      }
      const result = backgroundProcesses.stop(handle);
      await Bun.sleep(50);
      const state = backgroundProcesses.get(handle);
      return JSON.stringify({ stopped: result.stopped, stillRunning: state?.running ?? false });
    },
  };
}

export function canonicalWorkspace(path: string): string {
  if (!isAbsolute(path)) throw new Error("workspace path must be absolute");
  const root = realpathSync(path);
  assertWorkspaceRoot(root);
  return root;
}

/// Chats with no project work in your home folder (engine plainRoot). The
/// home folder is still too broad for a project, and these folders inside
/// it stay out of reach: Demesne's own data and your keys.
let homeForChats: { home: string; guarded: string[] } | null = null;
export function openHomeForChats(home: string | null, guarded: string[] = []): void {
  homeForChats = home ? { home: resolve(home), guarded: guarded.map((path) => resolve(path)) } : null;
}

function assertWorkspaceRoot(root: string): void {
  const linkStat = lstatSync(root);
  if (linkStat.isSymbolicLink()) throw new Error("workspace root changed");
  const stat = statSync(root);
  if (!stat.isDirectory()) throw new Error("workspace path must be a directory");
  if (root === sep || (root === homedir() && root !== homeForChats?.home)) throw new Error("workspace root is too broad");
}

export function resolveWorkspacePath(root: string, input: string, allowMissingFinal: boolean, allowMissingParents = false): string {
  assertWorkspaceRoot(root);
  if (!input || input.includes("\0") || isAbsolute(input)) throw new Error("path must be workspace-relative");
  const components = input.split(/[\\/]/);
  if (components.some((part) => part === ".." || part === "")) throw new Error("path traversal is not allowed");
  const absolute = resolve(root, input);
  const relation = relative(root, absolute);
  if (relation.startsWith(`..${sep}`) || relation === ".." || isAbsolute(relation)) throw new Error("path escapes workspace");
  if (root === homeForChats?.home && homeForChats.guarded.some((guarded) => absolute === guarded || absolute.startsWith(guarded + sep)))
    throw new Error("that folder is off limits to chats");
  let current = root;
  for (const [index, component] of components.entries()) {
    if (component === ".") continue;
    current = join(current, component);
    if (!existsSync(current)) {
      const isFinal = index === components.length - 1;
      if (allowMissingParents || (allowMissingFinal && isFinal)) return absolute;
      throw new Error("path does not exist");
    }
    if (lstatSync(current).isSymbolicLink()) throw new Error("symlinks are not allowed");
  }
  return absolute;
}

function walkFiles(
  start: string,
  root: string,
  signal: AbortSignal,
  visit: (absolute: string, relativePath: string) => void,
  limit: number,
  shouldStop: () => boolean = () => false,
  shouldEnterDirectory: (relativeDirectory: string) => boolean = () => true,
): void {
  const stack = [start];
  let visited = 0;
  while (stack.length && visited < 50_000 && !shouldStop()) {
    if (signal.aborted) throw signal.reason;
    const current = stack.pop()!;
    visited += 1;
    const stat = lstatSync(current);
    if (stat.isSymbolicLink()) continue;
    if (stat.isFile()) {
      const relativePath = relative(root, current);
      if (!isSensitivePath(relativePath)) visit(current, relativePath);
      if (visited >= 50_000 || shouldStop()) return;
      continue;
    }
    if (!stat.isDirectory()) continue;
    const relativeDirectory = relative(root, current);
    if (!shouldEnterDirectory(relativeDirectory)) continue;
    if (root === homeForChats?.home && homeForChats.guarded.includes(current)) continue;
    if (relativeDirectory === ".git" || relativeDirectory.startsWith(`.git${sep}`)) continue;
    const entries = readdirSync(current).sort().reverse();
    for (const entry of entries) stack.push(join(current, entry));
  }
}

export function isSensitivePath(path: string): boolean {
  const parts = path.split(/[\\/]/).map((part) => part.toLowerCase());
  const name = parts.at(-1) ?? "";
  const protectedDirectories = new Set([".git", ".ssh", ".aws", ".gnupg", ".docker"]);
  const protectedNames = new Set([
    ".git-credentials", ".netrc", ".npmrc", ".pypirc", "credentials", "id_dsa", "id_ecdsa",
    "id_ed25519", "id_rsa", "service-account.json",
  ]);
  return parts.some((part) => protectedDirectories.has(part)) || name === ".env" || name.startsWith(".env.") ||
    protectedNames.has(name) || /\.(?:pem|key|p12|mobileprovision)$/i.test(name);
}

/// Heavy build and dependency directories that are never useful as prompt
/// mentions and can dominate a workspace listing.
const MENTION_SKIPPED_DIRECTORIES = new Set([
  "node_modules", ".venv", "venv", "__pycache__", ".next", "target", "Pods", "DerivedData",
]);

/// Lists workspace files for `@` prompt mentions.
///
/// Paths are relative, lexically sorted, filtered by the same sensitive-path
/// policy as automatic reads, and capped. Symlinks are skipped by the shared
/// walker.
export function listWorkspaceFiles(workspaceRoot: string, limit = 2_000): string[] {
  const controller = new AbortController();
  const files: string[] = [];
  // A thread worktree that was discarded leaves its chat behind; it has no files.
  if (!existsSync(workspaceRoot)) return files;
  walkFiles(
    workspaceRoot,
    workspaceRoot,
    controller.signal,
    (_absolute, relativePath) => {
      files.push(relativePath);
    },
    limit,
    () => files.length >= limit,
    (relativeDirectory) => !relativeDirectory.split(sep).some((part) => MENTION_SKIPPED_DIRECTORIES.has(part)),
  );
  return files.sort();
}

/// Translates a user/model glob (supports **, *, ?) into a path-matching RegExp.
function globToRegExp(pattern: string): RegExp {
  if (!pattern || pattern.length > 512) throw new Error("invalid glob");
  let source = "^";
  for (let index = 0; index < pattern.length; index += 1) {
    const character = pattern[index]!;
    if (character === "*") {
      if (pattern[index + 1] === "*") {
        index += 1;
        if (pattern[index + 1] === "/") {
          index += 1;
          source += "(?:.*/)?";
        } else {
          source += ".*";
        }
      } else {
        source += "[^/]*";
      }
      continue;
    }
    if (character === "?") {
      source += "[^/]";
      continue;
    }
    source += character.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`${source}$`);
}

function objectInput(input: unknown): Record<string, unknown> {
  if (!isRecord(input)) throw new Error("tool input must be an object");
  return input;
}

function requiredString(value: unknown, name: string, allowEmpty = false): string {
  if (typeof value !== "string" || (!allowEmpty && !value)) throw new Error(`${name} must be a string`);
  return value;
}

function optionalString(value: unknown, name: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  return requiredString(value, name);
}

function boundedInteger(value: unknown, name: string, minimum: number, maximum: number, fallback: number): number {
  if (value === undefined) return fallback;
  if (!Number.isSafeInteger(value) || (value as number) < minimum || (value as number) > maximum) {
    throw new Error(`${name} must be an integer between ${minimum} and ${maximum}`);
  }
  return value as number;
}

function stringArray(value: unknown, name: string): string[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 64 || value.some((item) => typeof item !== "string" || !item)) {
    throw new Error(`${name} must be a non-empty string array`);
  }
  return value as string[];
}

function displayArgument(value: string): string {
  return JSON.stringify(value).replace(/[\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, (character) =>
    `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`
  );
}

async function readProcessOutput(stream: ReadableStream<Uint8Array>, limit: number): Promise<string> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let stored = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (stored < limit) {
      const chunk = value.slice(0, limit - stored);
      chunks.push(chunk);
      stored += chunk.byteLength;
    }
  }
  const output = new Uint8Array(stored);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(output);
}

async function readCommandOutput(
  stream: ReadableStream<Uint8Array>,
  limit: number,
  onText?: (text:string)=>void,
): Promise<{ content: string; totalBytes: number; truncated: boolean }> {
  const decoder=new TextDecoder();
  const reader = stream.getReader();
  const headLimit = Math.ceil(limit / 2);
  const tailLimit = limit - headLimit;
  const head: Uint8Array[] = [];
  let headBytes = 0;
  let tail = Buffer.alloc(0);
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    onText?.(decoder.decode(value,{stream:true}));
    let remainder = value;
    if (headBytes < headLimit) {
      const retained = remainder.slice(0, headLimit - headBytes);
      head.push(retained);
      headBytes += retained.byteLength;
      remainder = remainder.slice(retained.byteLength);
    }
    if (remainder.byteLength > 0 && tailLimit > 0) {
      tail = Buffer.concat([tail, remainder]);
      if (tail.byteLength > tailLimit) tail = tail.subarray(tail.byteLength - tailLimit);
    }
  }

  onText?.(decoder.decode());
  const headBuffer = Buffer.concat(head.map((chunk) => Buffer.from(chunk)), headBytes);
  if (totalBytes <= limit) {
    return { content: Buffer.concat([headBuffer, tail]).toString("utf8"), totalBytes, truncated: false };
  }
  const marker = `\n... ${totalBytes - limit} bytes omitted ...\n`;
  return { content: `${headBuffer.toString("utf8")}${marker}${tail.toString("utf8")}`, totalBytes, truncated: true };
}
