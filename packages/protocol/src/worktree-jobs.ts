import { isRecord, ProtocolValidationError } from "./index.ts";
import type { BreakageSignal } from "./breakage.ts";

/// Work made in its own git worktree and branch so the user's checkout is
/// untouched until they apply it: a fix for a breakage, or a thread a chat
/// started.
export type WorktreeJobStatus = "starting" | "running" | "ready" | "failed" | "applied" | "pr" | "discarded";
export interface WorktreeJob {
  id: string; workspace: string; title: string; signals: BreakageSignal[];
  /// A thread's: the chat that started it.
  from?: string;
  /// Ignored paths linked into the worktree (shared node_modules), never committed.
  linked?: string[];
  branch: string; path: string; base: string;
  sessionId: string | null; turnId: string | null;
  status: WorktreeJobStatus; startedAt: string; finishedAt: string | null;
  /// While running: tool calls so far and the latest one.
  activity?: { steps: number; last: string | null };
  /// When finished: what the agent says it changed.
  summary?: string;
  diff?: { files: number; additions: number; deletions: number; paths: string[] };
  checks?: { command: string; passed: boolean }[];
  prUrl?: string; error?: string;
  /// A thread whose work was merged outside Demesne: onto your branch by
  /// hand, or through a pull request on GitHub.
  mergedElsewhere?: "branch" | "github";
  /// The turn finished but changed nothing (sometimes the right answer).
  unchanged?: boolean;
  /// Set for a thread an orchestrator chat started (its chat is `from`): the
  /// job it was given and the files it claims, so two threads never overlap.
  thread?: ThreadSpec;
  /// While running: the thread's chat waits on the person (an approval or a question).
  waiting?: boolean;
  /// A thread's check when it comes back: its files, its checks.
  /// `sentBack` counts the times it was sent back to fix something, `note`
  /// says what, and `checked` is set once it came back with nothing off.
  review?: { sentBack: number; note?: string; checked?: boolean };
}
/// `after`: the id of the thread this one waits for. It starts on that
/// thread's branch once that one is back and checked, and merges after it.
/// `proposed`: shown to the person first; nothing runs (no worktree, no chat)
/// until they start it.
export interface ThreadSpec { brief: string; files: string[]; after?: string; proposed?: boolean }
/// A breakage fix sends 1-5 signals.
export interface WorktreeJobRequest { workspace: string; signals: BreakageSignal[] }
export interface WorktreeJobFinishRequest { summary?: string }
export interface WorktreeJobsResponse { jobs: WorktreeJob[] }
/// What a job changed on its branch, file by file, for looking it over
/// before it is merged. `patch` is the file's hunks; `cut` says it was
/// longer than what is sent.
export interface WorktreeJobChange { path: string; additions: number; deletions: number; patch: string; cut?: boolean }
export interface WorktreeJobChangesResponse { files: WorktreeJobChange[]; more: number }
/// `start` runs a proposed thread; `retry` sends a stopped thread back to work.
export type WorktreeJobAction = "apply" | "pr" | "discard" | "start" | "retry";

function invalid(path: string, requirement: string): never { throw new ProtocolValidationError(`Worktree job ${path}: ${requirement}`); }
function text(value: unknown, limit: number, path: string, empty = false): string {
  if (typeof value !== "string" || value.length > limit || !empty && !value.trim()) invalid(path, `expected ${empty ? "a" : "a non-empty"} string of at most ${limit} characters`);
  return value;
}
const SIGNAL_SOURCES = ["checks", "git", "github", "sessions", "telemetry", "code"];
export function parseWorktreeJobRequest(value: unknown): WorktreeJobRequest {
  if (!isRecord(value)) invalid("request", "expected an object");
  if (!Array.isArray(value.signals) || !value.signals.length || value.signals.length > 5) invalid("signals", "expected 1-5 signals");
  const signals = value.signals.map((item, index) => {
    const path = `signals[${index}]`;
    if (!isRecord(item) || !SIGNAL_SOURCES.includes(String(item.source))) invalid(path, "expected a signal");
    return { id: text(item.id, 200, `${path}.id`), source: item.source as BreakageSignal["source"], title: text(item.title, 300, `${path}.title`), detail: text(item.detail, 1000, `${path}.detail`, true), urgent: item.urgent === true };
  });
  return { workspace: text(value.workspace, 4096, "workspace"), signals };
}
export function parseWorktreeJobFinishRequest(value: unknown): WorktreeJobFinishRequest {
  if (value === null || value === undefined) return {};
  if (!isRecord(value)) invalid("request", "expected an object");
  return { ...(value.summary === undefined ? {} : { summary: text(value.summary, 4000, "summary", true) }) };
}