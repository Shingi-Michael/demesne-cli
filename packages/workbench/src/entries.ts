import type { ToolPhaseName } from "@demesne/brand";

import { subagentStatus } from "./subagent-status.ts";

export interface TraceSegment { kind: "step"; text: string }
const TRACE_LIMIT = 64 * 1024;

/// Folds one `tool.call_progress` payload into a sub-agent's steps: a step
/// line as the sub-agent starts it, and at the end what it found. Status
/// lines (starting, writing report) and any thinking an old event carries
/// are dropped. Live updates and history replay share this, so a reopened
/// session shows the same steps.
export function applyToolProgress(tool: { trace?: TraceSegment[]; report?: string; asked?: string[]; crew?: "working" | "reported" | "stopped"; subagentModel?: string; subagentWhy?: string; repo?: import("@demesne/protocol").RepoFlow; lessons?: import("@demesne/protocol").LessonBack[]; handoff?: import("@demesne/protocol").HandoffCard; race?: import("@demesne/protocol").RaceCard; research?: import("@demesne/protocol").ResearchState }, payload: Record<string, unknown>): void {
  if (isResearch(payload.research)) { tool.research = payload.research; return; }
  if (typeof payload.report === "string" && payload.report) tool.report = payload.report;
  // A sub-agent in the background (crew.ts): how it stands, and follow-ups from the chat.
  if (payload.crew === "working" || payload.crew === "reported" || payload.crew === "stopped") tool.crew = payload.crew;
  if (typeof payload.asked === "string" && payload.asked) (tool.asked ??= []).push(payload.asked);
  if (isHandoffCard(payload.handoff)) tool.handoff = payload.handoff;
  // A race's card replaces the last one; its agents' steps still come as text.
  if (isRaceCard(payload.race)) tool.race = payload.race;
  if (typeof payload.why === "string" && payload.why) tool.subagentWhy = payload.why;
  if (isRepoFlow(payload.repo)) tool.repo = payload.repo;
  // Lessons from earlier failures that came back with this step (pass 293 A).
  if (Array.isArray(payload.lessons)) {
    const lessons = payload.lessons.filter((one): one is import("@demesne/protocol").LessonBack => !!one && typeof one === "object"
      && typeof (one as Record<string, unknown>).text === "string" && typeof (one as Record<string, unknown>).after === "string" && typeof (one as Record<string, unknown>).day === "string");
    if (lessons.length) tool.lessons = lessons;
  }
  if (typeof payload.text !== "string" || !payload.text) return;
  const status = subagentStatus(payload.text);
  if (status) { if (status.model) tool.subagentModel = status.model; return; }
  const trace = tool.trace ??= [];
  const size = trace.reduce((sum, segment) => sum + segment.text.length, 0);
  if (size >= TRACE_LIMIT) return;
  trace.push({ kind: "step", text: payload.text.slice(0, TRACE_LIMIT - size) });
}

/// A research run's state, as the daemon sent it (the newest one wins).
function isResearch(value: unknown): value is import("@demesne/protocol").ResearchState {
  if (!value || typeof value !== "object") return false;
  const state = value as Record<string, unknown>;
  return typeof state.topic === "string" && typeof state.phase === "string" && typeof state.pages === "number" && Array.isArray(state.lanes) && Array.isArray(state.checks);
}

function isHandoffCard(value: unknown): value is import("@demesne/protocol").HandoffCard {
  if (!value || typeof value !== "object") return false;
  const card = value as Record<string, unknown>;
  return typeof card.id === "string" && typeof card.agent === "string" && typeof card.status === "string" && Array.isArray(card.files) && Array.isArray(card.checks);
}

function isRaceCard(value: unknown): value is import("@demesne/protocol").RaceCard {
  if (!value || typeof value !== "object") return false;
  const card = value as Record<string, unknown>;
  return typeof card.id === "string" && typeof card.phase === "string" && Array.isArray(card.entries);
}

/// A commit or merge step's tree, as the daemon recorded it.
function isRepoFlow(value: unknown): value is import("@demesne/protocol").RepoFlow {
  if (!value || typeof value !== "object") return false;
  const flow = value as Record<string, unknown>;
  const snapshot = (side: unknown) => Boolean(side) && typeof side === "object" && Array.isArray((side as Record<string, unknown>).commits) && Array.isArray((side as Record<string, unknown>).lanes) && Array.isArray((side as Record<string, unknown>).files);
  return (flow.command === "commit" || flow.command === "merge") && snapshot(flow.before) && snapshot(flow.after);
}

export type ToolState = "running" | "done" | "failed" | "denied" | "stopped";
export interface UserEntry { turnId?: string; id: number; type: "user"; text: string; at: string; startedAt?: number; model?: string; planOnly?: boolean; compaction?: boolean }
export interface ContextReceipt { used: number | null; capacity: number | null; estimated: boolean }
export interface ResponseReceipt { mode: "Build" | "Plan" | "Compact" | "Themefy"; model: string; durationMs: number | null; tokensPerSecond: number | null; context?: ContextReceipt }
export interface AssistantEntry { id: number; type: "assistant"; raw: string; streaming: boolean; revision: number; at?: string; receipt?: ResponseReceipt }
export interface ReasoningEntry { id: number; type: "reasoning"; raw: string; streaming: boolean; startedAt: number; durationMs: number | null }
export interface ToolEntry {
  id: number; type: "tool"; toolCallId: string; name: string; input: Record<string, unknown>;
  detail?: string; state: ToolState; durationMs?: number; message?: string; exitCode?: number;
  created?: boolean; diff?: { oldText: string; newText: string }; startedAt: number;
  waiting?: boolean; phase: ToolPhaseName;
  draftId?: string; draftArguments?: string; drafting?: boolean;
  changes?: import("@demesne/protocol").ToolFileChange[];
  /// A research run's newest state, for its one quiet line.
  research?: import("@demesne/protocol").ResearchState;
  /// A sub-agent's steps, in order, for the guide that unfolds under its row.
  trace?: TraceSegment[];
  /// What a sub-agent found: its report, for the end of that guide.
  report?: string;
  /// A background sub-agent: working, reported (and still there), or stopped.
  crew?: "working" | "reported" | "stopped";
  /// Follow-ups the chat sent a background sub-agent, in order.
  asked?: string[];
  /// The model a sub-agent reported running on, when not the chat's own.
  subagentModel?: string;
  /// Why Auto gave this sub-agent to the agent tool it runs on.
  subagentWhy?: string;
  /// A hand-off's change card: what the agent changed in its own copy.
  handoff?: import("@demesne/protocol").HandoffCard;
  race?: import("@demesne/protocol").RaceCard;
  /// A `git commit` or `git merge` step's tree, drawn under its row.
  repo?: import("@demesne/protocol").RepoFlow;
  /// Lessons from earlier failures that came back with this step, a quiet line under its row (pass 293 A).
  lessons?: import("@demesne/protocol").LessonBack[];
}
/// `quiet`: a line on the step guide (a provider switch), not a band.
/// `steer`: words you sent mid-turn, on the guide where the model read them.
export interface NoticeEntry { id: number; type: "notice"; text: string; tone: "info" | "success" | "error"; closesTurn?: boolean; quiet?: boolean; steer?: boolean; receipt?: ResponseReceipt }
export interface BlockEntry { id: number; type: "block"; lines: string[] }
export interface PanelEntry { id: number; type: "panel"; lines: string[]; title?: string; files?: import("@demesne/protocol").WorkspaceFileInfo[] }
export type WorkbenchEntry = UserEntry | AssistantEntry | ReasoningEntry | ToolEntry | NoticeEntry | BlockEntry | PanelEntry;
