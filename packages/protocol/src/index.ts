import type { FoundryStage } from "./foundry-stage.ts";
export const PROTOCOL_VERSION = 1 as const;
/// The provider and model the daemon names while nothing is connected to answer:
/// the window shows the first run on Home then.
export const NOTHING_CONNECTED = "none";
export * from "./breakage.ts";
export * from "./worktree-jobs.ts";
export * from "./panels.ts";
export * from "./plan-limits.ts";
export * from "./file-preview.ts";
import { isPullRequestUrl } from "./pull-requests.ts";

/// One message that holds the words you searched for (GET /v1/search): the
/// words around the match, the match between \u0002 and \u0003.
export interface MessageHit { sessionId: string; title: string; workspace: string | null; turnId: string; role: "user" | "assistant"; at: string; snippet: string }

export type EventType =
  | "command.changed"
  | "artifact.created"
  | "session.created"
  | "session.renamed"
  | "session.permissions_changed"
  | "session.archived"
  | "session.restored"
  | "session.compacted"
  | "turn.created"
  | "agent.started"
  | "model.request_started"
  | "model.usage"
  | "model.metrics"
  | "model.context_trimmed"
  | "model.provider_switched"
  | "model.request_completed"
  | "model.request_failed"
  | "model.request_cancelled"
  | "model.request_interrupted"
  | "tool.call_requested"
  | "tool.call_draft"
  | "permission.requested"
  | "permission.resolved"
  | "question.requested"
  | "question.resolved"
  | "question.updated"
  | "question.cancelled"
  | "tool.call_started"
  | "tool.call_progress"
  | "tool.call_completed"
  | "tool.call_failed"
  | "tool.call_denied"
  | "tool.call_cancelled"
  | "tool.call_interrupted"
  | "reasoning.delta"
  | "message.delta"
  | "message.completed"
  | "turn.completed"
  | "turn.reverted"
  | "turn.steered"
  | "session.rewound"
  | "session.rewind_redone"
  | "session.version_chosen"
  | "turn.cancelled"
  | "turn.interrupted"
  | "turn.failed";

export type TurnStatus = "queued" | "running" | "completed" | "cancelled" | "interrupted" | "failed";

/// Immutable per-operation file evidence. Omitted text is explicit (binary or
/// over the preview limit); null means the file did not exist on that side.
/// A commit on the tree a commit or merge step draws.
export interface RepoCommit { sha: string; subject: string; merge: boolean; parents?: string[] }
/// A branch that isn't in main yet: where it left main and its commits, oldest first.
export interface RepoLane { name: string; base: string | null; commits: RepoCommit[]; worktree: boolean }
/// A file waiting to be committed and its line counts.
export interface RepoFile { path: string; added: number; removed: number; binary?: boolean }
/// What git looked like around a step: main's last commits (oldest first),
/// up to three branches not in main (the rest counted in `older`), and the
/// files the step would commit.
export interface RepoSnapshot {
  main: string; head: string | null; tip: string | null;
  commits: RepoCommit[]; lanes: RepoLane[]; older: number;
  files: RepoFile[]; moreFiles: number;
  /// Totals across all files, including those omitted from the drawing.
  fileTotals?: { added: number; removed: number };
}
/// A `git commit` or `git merge` the chat ran: the tree before and after.
export interface RepoResult {
  repository?: string;
  commit: RepoCommit;
  files: RepoFile[];
  moreFiles: number;
  totals: { added: number; removed: number };
}
/// A lesson from an earlier failure that came back with a step (lessons.ts, pass 293 A).
export interface LessonBack { text: string; after: string; day: string }
export interface RepoFlow { command: "commit" | "merge"; before: RepoSnapshot; after: RepoSnapshot; result?: RepoResult }
/// A hand-off's change card (pass 165 A): what one of your agent tools
/// changed in its own worktree. `status` is as the turn left it; the card
/// asks /v1/handoffs/:id for where it is now.
/// A deep research run as it goes (research tool): each researcher's
/// question and who has it (agent null: a sub-agent on the chat's model),
/// then the judge's check. The window draws it as one quiet line.
export interface ResearchLane { question: string; agent: "claude" | "codex" | "gemini" | null; state: "running" | "done" | "failed"; pages: number }
export interface ResearchCheck { claim: string; agent: "claude" | "codex" | "gemini" | null; verdict: "running" | "confirmed" | "refuted" | "unclear" }
export interface ResearchState {
  topic: string; phase: "researching" | "judging" | "checking" | "done";
  pages: number; lanes: ResearchLane[]; checks: ResearchCheck[];
  agree?: number; disagree?: number; judge: "claude" | "codex" | "gemini" | null;
}

/// A race (race.ts, pass 290 A): the same change by every agent tool, each
/// a hand-off of its own, the tests run on each, and the one kept.
export interface RaceEntryCard {
  agent: string; status: "working" | "ready" | "failed"; handoffId?: string;
  /// What it's on right now, while it works.
  now?: string;
  tests?: { ran: boolean; ok: boolean; passed: number | null; failed: number | null; timedOut?: boolean };
  added: number; removed: number; files: { path: string; added: number; removed: number }[]; ms: number; error?: string;
}
export interface RaceCard { id: string; phase: "racing" | "checking" | "judging" | "done"; entries: RaceEntryCard[]; command?: string; kept?: string; why?: string }

export interface HandoffCard { id: string; agent: string; status: string; files: { path: string; added: number; removed: number }[]; checks: string[]; error?: string }

export interface ToolFileChange {
  path: string;
  before: string | null;
  after: string | null;
  beforeExists: boolean;
  afterExists: boolean;
  unavailable?: string;
}

export interface ImageArtifact {
  id: string;
  kind: "image";
  sessionId: string;
  turnId: string;
  toolCallId: string;
  createdAt: string;
  filename: string;
  mimeType: string;
  width: number;
  height: number;
  byteLength: number;
  sha256: string;
  source: { kind: "mcp" | "tool" | "upload"; name: string; modelId: string | null };
  revisionOf: string | null;
  viewport?: {width:number;height:number;deviceScaleFactor?:number};
}

export interface ArtifactPage {
  artifacts: ImageArtifact[];
  nextCursor: number | null;
  watermark: number;
}

export interface ModelDescriptor {
  displayName?: string;
  id: string;
  provider: string;
  ownedBy?: string;
  contextWindow?: number;
  maxOutputTokens?: number;
  /// Thinking levels the model offers, in order (e.g. off/on, or
  /// low/medium/high/xhigh), and the one it uses when none is chosen.
  reasoningLevels?: string[];
  defaultReasoningLevel?: string;
}

export type RuntimeProfileState = "unconfigured" | "pending" | "verified" | "mismatch" | "unavailable";

export interface RuntimeProfileSettings {
  contextWindow: number;
  batchSize: number;
  microBatchSize: number;
  parallelSequences: number;
  keyCacheType: string;
  valueCacheType: string;
  flashAttention: string;
  loadedModels: number;
  speculationType?: string;
  visionEnabled?: boolean;
  loadMode?: string;
}

export interface ObservedRuntimeSettings {
  model: string | null;
  contextWindow: number | null;
  batchSize: number | null;
  microBatchSize: number | null;
  parallelSequences: number | null;
  keyCacheType: string | null;
  valueCacheType: string | null;
  flashAttention: string | null;
  loadedModels: number;
  runnerProcesses: number;
  speculationType?: string;
  visionEnabled?: boolean;
  loadMode?: string;
}

export interface RuntimeProfileStatus {
  profile: string | null;
  state: RuntimeProfileState;
  expected: RuntimeProfileSettings | null;
  observed: ObservedRuntimeSettings | null;
  mismatches: string[];
  observedAt: string | null;
}

export interface TokenUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  cachedInputTokens?: number;
  /// Input the provider wrote to its prompt cache on this request, where it
  /// says so: a first write, not a miss.
  cacheWriteTokens?: number;
}

/// The cache meter's finding for one model request (daemon cache-prefix.ts):
/// how much of the chat's previous request this one repeats from its first
/// byte, which is all a provider's prompt cache can reuse.
export interface PrefixReport {
  /// Characters in this request: instructions, tool list and messages.
  sentChars: number;
  /// Characters in the chat's previous request. Null: nothing to compare
  /// with (the first request, or the first since Demesne started).
  previousChars: number | null;
  /// Leading characters identical to the previous request.
  keptChars: number | null;
  /// Where the first difference was. Null: the previous request is a whole
  /// prefix of this one, so nothing cached was thrown away.
  brokeAt: "instructions" | "tools" | "history" | null;
  /// With brokeAt "history": the first rewritten message, counted from 0.
  messageIndex?: number;
  /// What changed, in a sentence.
  cause?: string;
  /// Milliseconds since the previous request was sent.
  idleMs: number | null;
}

export interface ModelToolCall {
  id: string;
  name: string;
  arguments: string;
  /// Provider data that must go back with the call (Gemini's thought
  /// signature, sent as `extra_content`).
  extra?: unknown;
}

/// A file in the workspace. Status "D" is one that was there at the last
/// commit and has been deleted since: it counts as a change, not as a file.
export interface WorkspaceFileInfo { path: string; byteLength: number | null; status: string | null; additions?: number; deletions?: number }
/// Lines changed since the last commit, for the file viewer's margin.
/// Ranges are inclusive line numbers in the current text; `removed` are the
/// lines after which something was deleted (0: before the first line).
export interface WorkspaceFileChanges { added: [number, number][]; modified: [number, number][]; removed: number[]; additions: number; deletions: number; untracked?: boolean }
/// A workspace file's text for the file viewer; `content` is null with a
/// `reason` when it cannot be shown (protected, binary, too large, missing).
export interface WorkspaceFileStatus { path: string; byteLength: number | null; revision?: string; modifiedAt?: string; reason?: string }
export interface WorkspaceFileText extends WorkspaceFileStatus { content: string | null; changes?: WorkspaceFileChanges }

/// Opaque Responses items, retained for stateless tool and reasoning continuity.
export interface ResponsesState { accountId: string; model: string; output: Record<string, unknown>[] }

/// Something that changed in a chat (plan mode, who approves, whether anyone
/// is at the window), told to the model with the message it came with. It is kept with
/// that message and sent after its text every time, so the start of the chat
/// never has to change (apps/daemon/src/chat-notes.ts).
export interface ChatNote { kind: string; text: string }

export type ModelMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string; imageArtifactIds?: string[]; notes?: ChatNote[] }
  | { role: "assistant"; content: string | null; toolCalls?: ModelToolCall[]; responses?: ResponsesState }
  | { role: "tool"; toolCallId: string; content: string; imageArtifactIds?: string[] };

export interface StoredModelMessage {
  id: number;
  turnId: string;
  message: ModelMessage;
}

export interface ProviderMetrics {
  queueDurationMs: number | null;
  durationMs: number;
  timeToFirstTokenMs: number | null;
}

export type ContextBudgetStatus =
  | "capacity_unknown"
  | "within_soft_limit"
  | "over_soft_limit"
  | "over_hard_limit"
  | "over_capacity";

export interface HistoricalToolOutputTruncationAction {
  kind: "truncate_historical_tool_output";
  scope?: "historical" | "current_turn";
  messageIndex: number;
  originalCharacters: number;
  compactedCharacters: number;
  removedLines: number;
  estimatedTokensSaved: number;
}

export interface HistoricalFileContentDeduplicationAction {
  kind: "deduplicate_historical_file_content";
  messageIndex: number;
  retainedMessageIndex: number;
  toolCallId: string;
  retainedToolCallId: string;
  path: string;
  originalCharacters: number;
  compactedCharacters: number;
  estimatedTokensSaved: number;
}

export interface HistoricalTurnDropAction {
  kind: "drop_historical_turn";
  turnId: string;
  messageStartIndex: number;
  messageCount: number;
  estimatedTokensSaved: number;
}

export type ContextCompactionAction =
  | HistoricalToolOutputTruncationAction
  | HistoricalFileContentDeduplicationAction
  | HistoricalTurnDropAction;

export interface ContextPlan {
  schemaVersion: 1 | 2 | 3;
  estimator:
    | {
      method: "openai-json-utf8-bytes-divisor-3";
      version: 1;
    }
    | {
      method: "openai-json-utf8-bytes-divisor-3";
      version: 2;
      safetyFactor: 1.2;
    };
  capacityTokens: number | null;
  reserves: {
    outputTokens: number | null;
    toolResultTokens: number;
    safetyTokens: number;
    totalTokens: number | null;
  };
  maximumPlannedInputTokens: number | null;
  hardInputLimitTokens: number | null;
  originalEstimatedInputTokens: number;
  estimatedInputTokens: number;
  estimatedMessageTokens: number;
  estimatedToolDefinitionTokens: number;
  budgetStatus: ContextBudgetStatus;
  actions: ContextCompactionAction[];
  /// What the planned messages hold, for the context card: shares of
  /// estimatedMessageTokens, the biggest tool outputs, and how much the
  /// last few finished turns each added.
  parts?: ContextParts;
}

export interface ContextParts {
  instructionTokens: number;
  conversationTokens: number;
  toolOutputTokens: number;
  largest: { label: string; tokens: number }[];
  tokensPerTurn: number | null;
  /// Compaction from notes: the Keep list, the older turns already
  /// swapped for their notes, and the turns still whole.
  keep?: string[];
  notedTurns?: number;
  wholeTurns?: number;
}

/// One chat's prompt cache, for the context card (docs/caching.md, "The
/// number on screen"): how much of what the chat sent was read from the
/// provider's cache, how long the cache lasts, and the last time it was lost.
export interface ChatCache {
  /// Requests that came back with a cache count, and their tokens.
  requests: number;
  inputTokens: number;
  cachedTokens: number;
  /// The newest requests, oldest first: the chat's first, one that read its
  /// cache, one that was read again.
  ticks: ("first" | "hit" | "miss")[];
  /// How long the provider keeps the cache after a request. Null: not known.
  keepsMs: number | null;
  /// A model on your own machine: time alone never makes its cache cold.
  ownMachine: boolean;
  /// When the newest request finished.
  lastRequestAt: string | null;
  lastMiss: ChatCacheMiss | null;
}
/// Why a request was read again:
///  - away: the chat sat idle past the cache's lifetime (shortened: old
///    reads were cut then, which costs nothing once the cache is gone);
///  - model: another model, with a cache of its own;
///  - tools, instructions, history: the start of the request changed;
///  - taken: another chat took the local model's slot;
///  - dropped: the provider let it go early.
export interface ChatCacheMiss {
  at: string;
  why: "away" | "model" | "tools" | "instructions" | "history" | "taken" | "dropped";
  idleMs: number;
  shortened?: boolean;
}
export interface ChatCacheResponse { cache: ChatCache }

export interface ProviderCallSnapshot {
  provider: string;
  model: string;
  contextPlan: ContextPlan | null;
  usage: TokenUsage | null;
  metrics: ProviderMetrics | null;
  /// The cache meter's finding for this request, once it was measured.
  prefix?: PrefixReport;
}

export interface EventEnvelope {
  schemaVersion: typeof PROTOCOL_VERSION;
  eventId: number;
  type: EventType;
  occurredAt: string;
  workspaceId: string | null;
  sessionId: string;
  turnId: string | null;
  agentRunId: string | null;
  payload: Record<string, unknown>;
}

/// Historical transport can combine consecutive, nonempty text deltas. The
/// envelope retains the first event's ID/time; these fields describe its range.
/// Live SSE and the durable event journal always retain the original events.
export interface ReplayEvent extends EventEnvelope {
  throughEventId?: number;
  deltaCount?: number;
}

export interface SessionReplayPage {
  events: ReplayEvent[];
  throughEventId: number;
  nextCursor: number | null;
}

/// A session suggested for deletion, and why.
export interface SessionCleanupCandidate {
  id: string; title: string; workspace: string | null; updatedAt: string; idleDays: number;
  turns: number; files: number; commands: number;
  reason: "empty" | "missing" | "archived" | "unfinished" | "quick" | "stale";
  detail: string;
  /// Selected for deletion by default (no real work in it).
  suggested: boolean;
}
export interface SessionCleanupResponse { candidates: SessionCleanupCandidate[]; staleDays: number }
export interface DeleteSessionsResponse { deleted: string[]; skipped: { id: string; reason: string }[] }
export function parseDeleteSessionsRequest(value: unknown): { ids: string[] } {
  if (!isRecord(value) || !Array.isArray(value.ids) || value.ids.length > 500 || value.ids.some((id) => typeof id !== "string" || !id || id.length > 100))
    throw new ProtocolValidationError("ids: expected 1-500 session ids");
  return { ids: [...new Set(value.ids as string[])] };
}

export interface Turn {
  id: string;
  sessionId: string;
  content: string;
  responseText: string;
  status: TurnStatus;
  createdAt: string;
  completedAt: string | null;
  permissionMode: PermissionMode;
  thinkingEnabled: boolean | null;
  /// Read-only planning turn: write and execution tools are not offered.
  planOnly?: boolean;
  kind?: "compaction" | "themefy";
  /// Written by an old Drive mission; kept for stored turns.
  fromDrive?: boolean;
  /// A routine asked this in the assistant's chat: the routine's name.
  fromRoutine?: string;
  /// Images the person attached to this message.
  attachments?: TurnAttachment[];
}

export interface TurnAttachment {
  id: string; filename: string; width: number; height: number;
  /// A file that isn't a picture (pass 205 A): its text goes with the message
  /// and it is kept with the chat as a source. Width and height are 0.
  kind?: "file";
  size?: number;
  /// Its source once sent.
  sourceId?: string;
}

/// A current file that a completed read in this turn actually returned.
/// IDs are scoped to the session/turn; the content route never accepts paths.
export interface SourceDocument {
  id: string;
  filename: string;
  path: string;
  mimeType: "application/pdf" | "text/plain";
  byteLength: number | null;
  revision: string | null;
  issue: "missing" | "unavailable" | "unsupported" | "too_large" | null;
}

export interface SourceDocumentList { documents: SourceDocument[] }

export interface SessionCheckpoint {
  id: string;
  sessionId: string;
  turnId: string;
  createdAt: string;
  summary: string;
  instructions: string;
  firstRetainedMessageId: number;
  firstRetainedTurnId?: string;
  summarizedTurns: number;
  retainedTurns: number;
  beforeTokens: number;
  afterTokens: number;
  contextPlan: ContextPlan;
  /// Set when the checkpoint was stitched from turn notes, not summarized.
  keep?: string[];
  notes?: string[];
  /// The turn each note stands for ("" for an earlier summary), for recall_turn.
  noteTurnIds?: string[];
}

export interface CompactSessionRequest {
  instructions?: string;
}

/// ask: you approve each edit or command; deny: anything needing approval is
/// refused; allow: approved without asking (auto and routine turns), except
/// commands that publish beyond this machine, which still ask.
export type PermissionMode = "ask" | "deny" | "allow";
export type PermissionDecision = "allow_once" | "allow_session" | "allow_always" | "deny";

export interface Workspace {
  id: string;
  root: string;
  /// Current branch of the workspace repository, when it is a clean git
  /// checkout. Populated by the daemon when session state is read; absent for
  /// non-repositories and detached HEADs.
  gitBranch?: string;
  /// Commits the branch is ahead of and behind its upstream; absent without one.
  gitAhead?: number;
  gitBehind?: number;
}

export interface PendingPermissionSnapshot {
  id: string;
  turnId: string;
  toolCallId: string;
  summary: string;
  /// The rule Always would save, and how many times in a row it was allowed
  /// once in this project (a deny or an Always resets it).
  rule?: string | null;
  allowedBefore?: number;
}

/// How often this project asked, this week against the week before.
/// The folders you trust (GET /v1/trusted), without thread worktrees.
export interface TrustedResponse {
  trusted: string[];
}
export interface PermissionAsksResponse {
  thisWeek: number;
  lastWeek: number;
}

export interface Session {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  workspace: Workspace | null;
  turns: Turn[];
  /// Set when the session has been archived; archived sessions are excluded
  /// from the default listing but remain readable and exportable.
  archivedAt?: string | null;
  /// Set while the chat is pinned to the top of the sidebar.
  pinnedAt?: string | null;
  /// Bring it back later: off the list until then, at the top once it's due,
  /// until you open it.
  backAt?: string | null;
  /// The pull request this chat opened, kept for its row.
  prUrl?: string | null;
  /// Model and effort selected for this chat, restored by clients and turns.
  preferredModel?: string | null;
  preferredReasoning?: string | null;
  /// Session-wide approval policy; older clients and fixtures may omit it.
  /// Stored sessions always return a boolean and default to false.
  autoApprove?: boolean;
  /// File edits run without asking; commands and deletes still ask.
  acceptEdits?: boolean;
  /// Orchestrate mode: this chat plans and runs threads and never changes
  /// files or runs commands itself.
  orchestrate?: boolean;
}

/// When a routine runs, in this computer's local time.
export interface RoutineWhen {
  /// Days of the week, 0 is Sunday; empty for a date or a day of the month.
  days: number[];
  /// The time of day "HH:MM": the only one, or the day's first.
  at: string;
  /// The day's other times ("at 9 and 17:00").
  more?: string[];
  /// Minutes between runs, from `at` until `until` ("every 2 hours from 9 to 5").
  every?: number;
  until?: string;
  /// Once a month: the day's number, or -1 for the last day.
  monthly?: number;
  /// Once a month: which `days[0]` of the month, 1 to 4, or -1 for the last.
  nth?: number;
  /// Runs once, on this date ("YYYY-MM-DD").
  date?: string;
}
/// How a run went: `needs` waits for you, `failed` stopped with a reason,
/// `stopped` was cancelled, `gone` has no chat any more.
export type RoutineRunState = "working" | "done" | "needs" | "failed" | "stopped" | "gone";
export interface RoutineRun {
  at: string;
  sessionId: string;
  turnId?: string;
  state?: RoutineRunState;
  /// The answer in a line, what it waits for, or why it stopped.
  said?: string;
}

/// A chat that starts on its own: one sentence, when and then what.
export interface Routine extends RoutineWhen {
  id: string;
  /// The sentence as written.
  text: string;
  /// What the chat is asked, its first message.
  prompt: string;
  /// The project the chat opens in; null for Just a chat.
  workspace: string | null;
  /// Runs in the assistant's one chat instead of opening a chat of its own.
  assistant?: boolean;
  on: boolean;
  createdAt: string;
  resumedAt?: string;
  runs: RoutineRun[];
  /// It was to run once, and this computer was asleep or off at that time.
  missed?: boolean;
  /// "Weekdays · 8:30", and the next time it runs.
  when?: string;
  next?: string | null;
}
export interface RoutinesResponse { routines: Routine[] }
/// How a sentence would be read, before it is kept: its when in words, what
/// it asks and when it first runs, or why it can't be read.
export type RoutineReading = { when: string; prompt: string; next: string | null; once?: boolean } | { error: string };

/// The always-on assistant's one chat: which session it is (null until it is
/// first opened), the names of the folders it may read, and whether
/// routines reach your phone.
export interface AssistantResponse { sessionId: string | null; folders: string[]; phone: boolean }

export interface UpdateSessionRequest {
  pinned?: boolean;
  /// When the chat comes back to the top of the sidebar, or "merge" for
  /// when its pull request merges; null clears it.
  backAt?: string | null;
  /// The chat's pull request; null forgets it.
  prUrl?: string | null;
  /// Moves a chat that has no project into this folder.
  workspacePath?: string;
  trustWorkspace?: boolean;
  /// The person picked this folder: trust it unless it can steer the agent
  /// and isn't theirs (the daemon's trustsWithoutAsking).
  autoTrust?: boolean;
  autoApprove?: boolean;
  acceptEdits?: boolean;
  orchestrate?: boolean;
  title?: string;
  preferredModel?: string | null;
  preferredReasoning?: string | null;
}

export interface UpdateSessionResponse {
  session: Session;
  eventId: number | null;
}

export interface ArchiveSessionResponse {
  session: Session;
  eventId: number;
}

export interface SessionExportTurn {
  id: string;
  content: string;
  status: TurnStatus;
  createdAt: string;
  responses: string[];
}

export interface SessionExport {
  session: Session;
  turns: SessionExportTurn[];
}

export interface SessionStateResponse {
  session: Session;
  lastEventId: number;
  pendingPermissions: PendingPermissionSnapshot[];
  pendingQuestions?: QuestionState[];
  /// Questions already answered here, for the folded "Asked" steps.
  answeredQuestions?: QuestionState[];
  latestProviderCall: ProviderCallSnapshot | null;
  /// `argv`/`cwd` are set for command grants: that exact command, there.
  sessionGrants?: Array<{ tool: string; pathPrefix: string; argv?: string[]; cwd?: string }>;
  checkpoint?: SessionCheckpoint | null;
  /// Rewinds in force, oldest first.
  rewinds?: SessionRewindState[];
  /// Asked again: the answers that share one spot, and the one in force.
  versions?: TurnVersions[];
  /// Sources the person keeps with this chat, newest first (pass 204).
  sources?: ChatSource[];
}

/// A source kept with a chat (pass 204): a file, a folder or a link. A file
/// in the project stays where it is; one from elsewhere is copied in.
export interface ChatSource {
  id: string;
  kind: "file" | "folder" | "link";
  /// An absolute path, or the link.
  target: string;
  name: string;
  /// One dim line: where it is ("in this project · db/"), or the page's title.
  detail: string;
  /// Its path in the project, when it is in the project.
  inProject?: string;
  /// Copied into the chat from elsewhere.
  copied?: boolean;
  addedAt: string;
}

/// Ask again (pass 115): one message answered more than once, oldest first.
/// The model reads only the chosen one; the others stay to compare.
export interface TurnVersions {
  groupId: string;
  turnIds: string[];
  chosen: string;
}

/// A rewind as the window draws it: the turns it folds away, where it cut
/// the turn it stopped in, and whether Redo still applies.
export interface SessionRewindState {
  id: string;
  turnId: string;
  toolCallId: string | null;
  hiddenTurnIds: string[];
  files: string[];
  commands: number;
  redoable: boolean;
}

export interface WorkspaceFilesResponse {
  files: string[];
}

export interface ActiveSessionStatus {
  id: string;
  title: string;
  workspace: string | null;
  turnId: string;
  turnStatus: TurnStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DaemonStatusResponse {
  version?: string;
  provider: string;
  model: string;
  inferenceSlots: number;
  providerInferenceSlots?: Record<string, number>;
  activeInferences: number;
  queuedInferences: number;
  active: ActiveSessionStatus[];
}

export interface CreateSessionRequest {
  title?: string;
  workspacePath?: string;
  /// Records the workspace as trusted before creating the session.
  trustWorkspace?: boolean;
  /// The person opened this folder themselves: trust it unless it can steer
  /// the agent and isn't theirs (the daemon's trustsWithoutAsking).
  autoTrust?: boolean;
  /// Starts the chat on Auto: edits and commands run without asking.
  autoApprove?: boolean;
}

export interface CreateSessionResponse {
  session: Session;
  eventId: number;
}

export interface SubmitTurnRequest {
  content: string;
  /// Images uploaded to this session's artifacts first (at most 6).
  attachmentIds?: string[];
  /// Opt in to requiring actual pixel input, rather than attachment names.
  /// The daemon rechecks the turn's effective provider before consuming uploads.
  requireImageInput?: boolean;
  permissionMode?: PermissionMode;
  thinkingEnabled?: boolean;
  planOnly?: boolean;
  /// An old Drive mission is sending this request; kept for clients.
  fromDrive?: boolean;
}

export interface SubmitTurnResponse {
  turn: Turn;
  eventId: number;
}

export interface SessionInputCapabilities {
  sessionId: string;
  provider: string;
  model: string;
  images: {
    enabled: boolean;
    mimeTypes: string[];
    maxBytes: number;
    maxCount: number;
  };
}

export interface CancelTurnResponse {
  turn: Turn;
  eventId: number;
}

export interface UndoSessionRequest {
  turnId?: string;
  paths?: string[];
}

/// Rewind to just after a step (toolCallId) or to just before a message
/// (turnId alone): later file edits go back and the model forgets the rest.
export interface RewindSessionRequest {
  turnId: string;
  toolCallId?: string;
}

/// Steer: words for the running turn, read by the model before its next
/// step without stopping it. The window picks the id so it can match the
/// `turn.steered` event that says the words were delivered.
export interface SteerTurnRequest {
  id: string;
  text: string;
}

export interface RewindResponse {
  rewindId: string;
  files: string[];
  commands: number;
}

export interface UndoTurnResponse {
  turnId: string;
  files: string[];
  complete: boolean;
}

export interface TurnChange {
  path: string;
  operation: "A" | "M" | "D";
  reverted: boolean;
  binary?: boolean;
  diff: string[];
}

export interface TurnChangesResponse {
  turnId: string;
  changes: TurnChange[];
}

export interface ResolvePermissionRequest {
  decision: PermissionDecision;
  /// The browser's "Browse any site in this chat" (pass 289): an allow_session that covers every public site, not just this one.
  scope?: PermissionScope;
}
export type PermissionScope = "any_site";

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
  };
}

export class ProtocolValidationError extends Error {}

export class EventStreamHttpError extends Error {
  constructor(readonly status: number) {
    super(`Event stream failed with HTTP ${status}`);
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseCreateSessionRequest(value: unknown): CreateSessionRequest {
  if (!isRecord(value)) throw new ProtocolValidationError("Request body must be a JSON object");
  if (value.title !== undefined && typeof value.title !== "string") {
    throw new ProtocolValidationError("title must be a string");
  }
  const title = typeof value.title === "string" ? value.title.trim() : undefined;
  if (title && title.length > 200) throw new ProtocolValidationError("title must be at most 200 characters");
  if (value.workspacePath !== undefined && typeof value.workspacePath !== "string") {
    throw new ProtocolValidationError("workspacePath must be a string");
  }
  const workspacePath = typeof value.workspacePath === "string" ? value.workspacePath.trim() : undefined;
  if (workspacePath && workspacePath.length > 4_096) {
    throw new ProtocolValidationError("workspacePath must be at most 4096 characters");
  }
  if (value.trustWorkspace !== undefined && typeof value.trustWorkspace !== "boolean") {
    throw new ProtocolValidationError("trustWorkspace must be a boolean");
  }
  if (value.autoApprove !== undefined && typeof value.autoApprove !== "boolean") {
    throw new ProtocolValidationError("autoApprove must be a boolean");
  }
  if (value.autoTrust !== undefined && typeof value.autoTrust !== "boolean") {
    throw new ProtocolValidationError("autoTrust must be a boolean");
  }
  return {
    ...(title ? { title } : {}),
    ...(workspacePath ? { workspacePath } : {}),
    ...(value.trustWorkspace === true ? { trustWorkspace: true } : {}),
    ...(value.autoTrust === true ? { autoTrust: true } : {}),
    ...(value.autoApprove === true ? { autoApprove: true } : {}),
  };
}

export function parseRewindSessionRequest(value: unknown): RewindSessionRequest {
  if (!isRecord(value)) throw new ProtocolValidationError("Request body must be a JSON object");
  if (typeof value.turnId !== "string" || !value.turnId.trim()) throw new ProtocolValidationError("turnId must be a non-empty string");
  if (value.toolCallId !== undefined && (typeof value.toolCallId !== "string" || !value.toolCallId.trim())) {
    throw new ProtocolValidationError("toolCallId must be a non-empty string");
  }
  return { turnId: value.turnId.trim(), ...(typeof value.toolCallId === "string" ? { toolCallId: value.toolCallId.trim() } : {}) };
}

/// Ask again, or choose a version: the turn it's about.
export interface TurnVersionRequest { turnId: string }
export function parseTurnVersionRequest(value: unknown): TurnVersionRequest {
  if (!isRecord(value)) throw new ProtocolValidationError("Request body must be a JSON object");
  if (typeof value.turnId !== "string" || !value.turnId.trim() || value.turnId.length > 200) throw new ProtocolValidationError("turnId must be a non-empty string");
  return { turnId: value.turnId.trim() };
}

export function parseSteerTurnRequest(value: unknown): SteerTurnRequest {
  if (!isRecord(value)) throw new ProtocolValidationError("Request body must be a JSON object");
  if (typeof value.id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(value.id)) throw new ProtocolValidationError("id must be 1-64 letters, digits, - or _");
  if (typeof value.text !== "string" || !value.text.trim()) throw new ProtocolValidationError("text must be a non-empty string");
  if (value.text.length > 20_000) throw new ProtocolValidationError("text must be at most 20000 characters");
  return { id: value.id, text: value.text.trim() };
}

export function parseUndoSessionRequest(value: unknown): UndoSessionRequest {
  if (!isRecord(value)) throw new ProtocolValidationError("Request body must be a JSON object");
  const request: UndoSessionRequest = {};
  if (value.turnId !== undefined) {
    if (typeof value.turnId !== "string" || !value.turnId.trim()) {
      throw new ProtocolValidationError("turnId must be a non-empty string");
    }
    request.turnId = value.turnId.trim();
  }
  if (value.paths !== undefined) {
    if (!Array.isArray(value.paths) || value.paths.some((path) => typeof path !== "string" || !path.trim())) {
      throw new ProtocolValidationError("paths must be a list of non-empty strings");
    }
    if (value.paths.length > 100) throw new ProtocolValidationError("paths must contain at most 100 entries");
    request.paths = value.paths.map((path) => (path as string).trim());
  }
  return request;
}

export function parseUpdateSessionRequest(value: unknown): UpdateSessionRequest {
  if (!isRecord(value)) throw new ProtocolValidationError("Request body must be a JSON object");
  const update: UpdateSessionRequest = {};
  if (value.title !== undefined) {
    if (typeof value.title !== "string") throw new ProtocolValidationError("title must be a string");
    const title = value.title.trim();
    if (!title) throw new ProtocolValidationError("title cannot be empty");
    if (title.length > 200) throw new ProtocolValidationError("title must be at most 200 characters");
    update.title = title;
  }
  if (value.preferredModel !== undefined) {
    if (value.preferredModel !== null && typeof value.preferredModel !== "string") {
      throw new ProtocolValidationError("preferredModel must be a string or null");
    }
    if (typeof value.preferredModel === "string") {
      const preferredModel = value.preferredModel.trim();
      if (!preferredModel) throw new ProtocolValidationError("preferredModel cannot be empty");
      if (preferredModel.length > 200) throw new ProtocolValidationError("preferredModel must be at most 200 characters");
      update.preferredModel = preferredModel;
    } else {
      update.preferredModel = null;
    }
  }
  if (value.preferredReasoning !== undefined) {
    if (value.preferredReasoning !== null && (typeof value.preferredReasoning !== "string" || !/^[a-z]{1,16}$/.test(value.preferredReasoning)))
      throw new ProtocolValidationError("preferredReasoning must be a thinking level or null");
    update.preferredReasoning = value.preferredReasoning;
  }
  if (value.autoApprove !== undefined) {
    if (typeof value.autoApprove !== "boolean") throw new ProtocolValidationError("autoApprove must be a boolean");
    update.autoApprove = value.autoApprove;
  }
  if (value.acceptEdits !== undefined) {
    if (typeof value.acceptEdits !== "boolean") throw new ProtocolValidationError("acceptEdits must be a boolean");
    update.acceptEdits = value.acceptEdits;
  }
  if (value.orchestrate !== undefined) {
    if (typeof value.orchestrate !== "boolean") throw new ProtocolValidationError("orchestrate must be a boolean");
    update.orchestrate = value.orchestrate;
  }
  if (value.workspacePath !== undefined) {
    if (typeof value.workspacePath !== "string" || !value.workspacePath || value.workspacePath.length > 4096 || value.workspacePath.includes("\0"))
      throw new ProtocolValidationError("workspacePath must be a path");
    update.workspacePath = value.workspacePath;
  }
  if (value.trustWorkspace !== undefined) {
    if (typeof value.trustWorkspace !== "boolean") throw new ProtocolValidationError("trustWorkspace must be a boolean");
    update.trustWorkspace = value.trustWorkspace;
  }
  if (value.autoTrust !== undefined) {
    if (typeof value.autoTrust !== "boolean") throw new ProtocolValidationError("autoTrust must be a boolean");
    update.autoTrust = value.autoTrust;
  }
  if (value.pinned !== undefined) {
    if (typeof value.pinned !== "boolean") throw new ProtocolValidationError("pinned must be a boolean");
    update.pinned = value.pinned;
  }
  if (value.backAt !== undefined) {
    if (value.backAt !== null && value.backAt !== "merge" && (typeof value.backAt !== "string" || value.backAt.length > 40 || !Number.isFinite(Date.parse(value.backAt))))
      throw new ProtocolValidationError("backAt must be a time, \"merge\" or null");
    update.backAt = value.backAt === null || value.backAt === "merge" ? value.backAt : new Date(value.backAt).toISOString();
  }
  if (value.prUrl !== undefined) {
    if (value.prUrl !== null && (typeof value.prUrl !== "string" || value.prUrl.length > 300 || !isPullRequestUrl(value.prUrl)))
      throw new ProtocolValidationError("prUrl must be a GitHub pull request link or null");
    update.prUrl = value.prUrl;
  }
  if (update.title === undefined && update.preferredModel === undefined && update.preferredReasoning === undefined && update.autoApprove === undefined && update.acceptEdits === undefined && update.orchestrate === undefined && update.workspacePath === undefined && update.pinned === undefined && update.backAt === undefined && update.prUrl === undefined) {
    throw new ProtocolValidationError("title, preferredModel, preferredReasoning, autoApprove, acceptEdits, pinned, backAt, prUrl or workspacePath is required");
  }
  return update;
}

export function parseCompactSessionRequest(value: unknown): CompactSessionRequest {
  if (!isRecord(value)) throw new ProtocolValidationError("Request body must be a JSON object");
  if (Object.keys(value).some((key) => key !== "instructions")) throw new ProtocolValidationError("Only compaction instructions may be provided");
  if (value.instructions !== undefined && typeof value.instructions !== "string") throw new ProtocolValidationError("instructions must be a string");
  const instructions = typeof value.instructions === "string" ? value.instructions.trim() : "";
  if (instructions.length > 4000) throw new ProtocolValidationError("instructions must be at most 4000 characters");
  return instructions ? { instructions } : {};
}

export function parseSubmitTurnRequest(value: unknown): SubmitTurnRequest {
  if (!isRecord(value)) throw new ProtocolValidationError("Request body must be a JSON object");
  if (typeof value.content !== "string") throw new ProtocolValidationError("content must be a string");
  const content = value.content.trim();
  if (!content) throw new ProtocolValidationError("content cannot be empty");
  if (content.length > 100_000) {
    throw new ProtocolValidationError("content must be at most 100000 characters");
  }
  if (value.permissionMode !== undefined && value.permissionMode !== "ask" && value.permissionMode !== "deny" && value.permissionMode !== "allow") {
    throw new ProtocolValidationError("permissionMode must be ask, deny or allow");
  }
  if (value.thinkingEnabled !== undefined && typeof value.thinkingEnabled !== "boolean") {
    throw new ProtocolValidationError("thinkingEnabled must be a boolean");
  }
  if (value.planOnly !== undefined && typeof value.planOnly !== "boolean") {
    throw new ProtocolValidationError("planOnly must be a boolean");
  }
  if (value.fromDrive !== undefined && typeof value.fromDrive !== "boolean") {
    throw new ProtocolValidationError("fromDrive must be a boolean");
  }
  const attachmentIds = value.attachmentIds === undefined ? [] : value.attachmentIds;
  if (!Array.isArray(attachmentIds) || attachmentIds.length > 6 || attachmentIds.some((id) => typeof id !== "string" || !id || id.length > 64)) {
    throw new ProtocolValidationError("attachmentIds must be at most 6 artifact ids");
  }
  if (value.requireImageInput !== undefined && typeof value.requireImageInput !== "boolean") {
    throw new ProtocolValidationError("requireImageInput must be a boolean");
  }
  return {
    content,
    ...(value.permissionMode ? { permissionMode: value.permissionMode } : {}),
    ...(value.thinkingEnabled !== undefined ? { thinkingEnabled: value.thinkingEnabled } : {}),
    ...(value.planOnly !== undefined ? { planOnly: value.planOnly } : {}),
    ...(value.fromDrive ? { fromDrive: true } : {}),
    ...(attachmentIds.length ? { attachmentIds } : {}),
    ...(value.requireImageInput !== undefined ? { requireImageInput: value.requireImageInput } : {}),
  };
}

/// A question the agent puts to the user mid-turn (`ask_user`). The first
/// suggestion is the agent's recommended answer; `details[i]` says what
/// suggestion i means, and `multiple` lets the person take several.
export interface UserQuestion {
  question: string;
  reason?: string;
  suggestions: string[];
  details?: string[];
  multiple?: boolean;
}

/// How one question was answered: a suggestion taken as offered, the user's
/// own words, or explicitly skipped. Inactivity never supplies an answer.
export interface UserAnswer {
  answer: string | null;
  source: "suggestion" | "typed" | "skipped";
}

export interface AnswerQuestionsRequest {
  answers: UserAnswer[];
}

export type QuestionMode = "clarification" | "interview";
export interface QuestionState {
  id: string;
  sessionId: string;
  turnId: string;
  toolCallId: string;
  questions: UserQuestion[];
  answers: UserAnswer[];
  mode: QuestionMode;
  status: "waiting" | "paused" | "answered" | "cancelled";
  draft: string;
  draftVersion: number;
  revision: number;
  interrupted: boolean;
  /// Asked without waiting: the agent keeps working, and the answer reaches
  /// it as the person's next words.
  open?: boolean;
}
export type QuestionActionRequest =
  | { action: "answer"; index: number; revision: number; answer: UserAnswer }
  | { action: "draft"; index: number; revision: number; text: string; draftVersion: number }
  | { action: "pause" | "resume" | "cancel"; revision: number }
  /// Takes back the last answer of a set not yet sent, to change it.
  | { action: "back"; revision: number };

export function parseQuestionActionRequest(value: unknown): QuestionActionRequest {
  if (!isRecord(value) || !["answer", "draft", "pause", "resume", "cancel", "back"].includes(String(value.action)))
    throw new ProtocolValidationError("Expected a question answer, draft, pause, resume, cancel or back action");
  const revision = value.revision;
  if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0)
    throw new ProtocolValidationError("revision must be a non-negative integer");
  if (value.action === "pause" || value.action === "resume" || value.action === "cancel" || value.action === "back") return { action: value.action, revision };
  const index = value.index;
  if (typeof index !== "number" || !Number.isSafeInteger(index) || index < 0 || index >= MAX_USER_QUESTIONS)
    throw new ProtocolValidationError("index must identify the current question");
  if (value.action === "answer") {
    const { answers } = parseAnswerQuestionsRequest({ answers: [value.answer] });
    return { action: "answer", index, revision, answer: answers[0]! };
  }
  if (typeof value.text !== "string" || value.text.length > 2000 || typeof value.draftVersion !== "number" || !Number.isSafeInteger(value.draftVersion) || value.draftVersion < 0)
    throw new ProtocolValidationError("Question drafts must be at most 2000 characters and include a non-negative draftVersion");
  return { action: "draft", index, revision, text: value.text, draftVersion: value.draftVersion };
}

export const MAX_USER_QUESTIONS = 4;
export const MAX_QUESTION_SUGGESTIONS = 4;

export function parseUserQuestions(value: unknown): UserQuestion[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_USER_QUESTIONS) {
    throw new ProtocolValidationError(`questions must be an array of 1 to ${MAX_USER_QUESTIONS} questions`);
  }
  return value.map((entry, index) => {
    if (!isRecord(entry) || typeof entry.question !== "string" || !entry.question.trim() || entry.question.length > 500) {
      throw new ProtocolValidationError(`questions[${index}].question must be 1 to 500 characters`);
    }
    if (entry.reason !== undefined && (typeof entry.reason !== "string" || entry.reason.length > 500)) {
      throw new ProtocolValidationError(`questions[${index}].reason must be at most 500 characters`);
    }
    // A suggestion is its words, or { label, detail } for what it means.
    const suggestions = entry.suggestions ?? [];
    const label = (item: unknown) => isRecord(item) ? item.label : item;
    if (!Array.isArray(suggestions) || suggestions.length > MAX_QUESTION_SUGGESTIONS
      || !suggestions.every((item) => { const text = label(item); return typeof text === "string" && text.trim() && text.length <= 200; })) {
      throw new ProtocolValidationError(`questions[${index}].suggestions must be up to ${MAX_QUESTION_SUGGESTIONS} strings of 1 to 200 characters`);
    }
    const detail = (item: unknown) => isRecord(item) && typeof item.detail === "string" ? item.detail.trim().slice(0, 300) : "";
    const given = Array.isArray(entry.details) ? entry.details as unknown[] : null;
    const details = given
      ? suggestions.map((_, n) => typeof given[n] === "string" ? (given[n] as string).trim().slice(0, 300) : "")
      : suggestions.map(detail);
    const reason = typeof entry.reason === "string" ? entry.reason.trim() : "";
    return { question: entry.question.trim(), ...(reason ? { reason } : {}), suggestions: suggestions.map((item) => (label(item) as string).trim()),
      ...(details.some(Boolean) ? { details } : {}), ...(entry.multiple === true && suggestions.length > 1 ? { multiple: true } : {}) };
  });
}

export function parseAnswerQuestionsRequest(value: unknown): AnswerQuestionsRequest {
  if (!isRecord(value) || !Array.isArray(value.answers) || value.answers.length === 0 || value.answers.length > MAX_USER_QUESTIONS) {
    throw new ProtocolValidationError(`answers must be an array of 1 to ${MAX_USER_QUESTIONS} answers`);
  }
  const answers = value.answers.map((entry, index): UserAnswer => {
    if (!isRecord(entry) || (entry.source !== "suggestion" && entry.source !== "typed" && entry.source !== "skipped")) {
      throw new ProtocolValidationError(`answers[${index}].source must be suggestion, typed, or skipped`);
    }
    if (entry.source === "skipped") return { answer: null, source: "skipped" };
    if (typeof entry.answer !== "string" || !entry.answer.trim() || entry.answer.length > 2000) {
      throw new ProtocolValidationError(`answers[${index}].answer must be 1 to 2000 characters`);
    }
    return { answer: entry.answer.trim(), source: entry.source };
  });
  return { answers };
}

export function parseResolvePermissionRequest(value: unknown): ResolvePermissionRequest {
  if (!isRecord(value)) throw new ProtocolValidationError("Request body must be a JSON object");
  if (value.decision !== "allow_once" && value.decision !== "allow_session" && value.decision !== "allow_always" && value.decision !== "deny") {
    throw new ProtocolValidationError("decision must be allow_once, allow_session, allow_always, or deny");
  }
  if (value.scope !== undefined && value.scope !== "any_site") throw new ProtocolValidationError("scope must be any_site");
  return { decision: value.decision, ...(value.scope === "any_site" ? { scope: "any_site" as const } : {}) };
}

export function encodeServerSentEvent(event: EventEnvelope): string {
  return `id: ${event.eventId}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

export async function* readServerSentEvents<T = EventEnvelope>(response: Response): AsyncGenerator<T> {
  if (!response.ok) throw new EventStreamHttpError(response.status);
  if (!response.body) throw new Error("Event stream has no response body");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let boundary = findServerSentEventBoundary(buffer, done);
      while (boundary) {
        const block = buffer.slice(0, boundary.index);
        buffer = buffer.slice(boundary.index + boundary.length);
        const data = block
          .split(/\r\n|\r|\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart())
          .join("\n");
        if (data) yield JSON.parse(data) as T;
        boundary = findServerSentEventBoundary(buffer, done);
      }
      if (done) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

function findServerSentEventBoundary(
  value: string,
  final: boolean,
): { index: number; length: number } | null {
  for (let index = 0; index < value.length; index += 1) {
    const first = lineEndingLength(value, index, final);
    if (first === 0) continue;
    const second = lineEndingLength(value, index + first, final);
    if (second > 0) return { index, length: first + second };
    index += first - 1;
  }
  return null;
}

function lineEndingLength(value: string, index: number, final: boolean): number {
  if (value[index] === "\n") return 1;
  if (value[index] !== "\r") return 0;
  if (value[index + 1] === "\n") return 2;
  if (index + 1 < value.length || final) return 1;
  return 0;
}

export * from "./next-prompt.ts";
export * from "./heartbeat-mail.ts";
export * from "./thread-report.ts";
export * from "./thread-note.ts";
export * from "./foundry-try.ts";
export * from "./foundry-stage.ts";
export * from "./foundry-built.ts";
export * from "./foundry-styles.ts";
export * from "./foundry-walk.ts";
export * from "./foundry-sheet.ts";
export * from "./foundry-board.ts";
export * from "./foundry-knobs.ts";
export * from "./foundry-files.ts";
export * from "./agents-nearby.ts";
export * from "./pull-requests.ts";
export * from "./first-sentence.ts";
export * from "./waiting-ask.ts";

/// Builds the persisted `[permissions] allow` entry for a pending approval.
///
/// Host commands persist the exact argv, and every argument must be a single
/// whitespace-free word so the rule can be expressed as a TOML string. Path
/// tools persist the containing directory, matching the "always this session"
/// scope; a root-level file persists as its own exact path.
export function derivePersistedRule(toolName: string | undefined, rawArguments: unknown): string | null {
  if (!toolName) return null;
  if (toolName.startsWith("mcp__")) return toolName;
  const input = parseRuleArguments(rawArguments);
  if (toolName === "run_command") {
    const argv = input.argv;
    if (!Array.isArray(argv) || argv.length === 0) return null;
    if (!argv.every((entry) => typeof entry === "string" && entry.length > 0 && !/\s/.test(entry))) return null;
    return `run_command:${argv.join(" ")}`;
  }
  if (toolName === "open") { const key = openAppKey(input); return key ? `open:${key}` : null; }
  if (toolName === "computer") { const key = computerAppKey(input); return key ? `computer:${key}` : null; }
  if (toolName === "browser") { const site = browserSiteKey(input); return site ? `browser:${site}` : null; }
  const target = pathFrom(input, toolName === "move_path" ? "from" : "path");
  if (!target) return null;
  const normalized = target.split("\\").join("/").replace(/^\.\//, "").replace(/\/+$/, "");
  if (!normalized) return null;
  const segments = normalized.split("/").filter(Boolean);
  segments.pop();
  return `${toolName}:${segments.join("/") || normalized}`;
}

/// The site a `browser` call leaves this computer for, which is what the
/// person approves: "github.com" for https://www.github.com/login. Null for
/// this computer's own pages (localhost, a project file) and for every action
/// but open, which need no approval.
export function browserSiteKey(input: unknown): string | null {
  const args = parseRuleArguments(input);
  if (args.action !== "open" || typeof args.url !== "string") return null;
  return siteOf(args.url.trim());
}

/// The site of a public http(s) address, without a leading www; null for a local one.
export function siteOf(address: string): string | null {
  if (!/^https?:\/\//i.test(address)) return null;
  let host: string;
  try { host = new URL(address).hostname.toLowerCase(); } catch { return null; }
  if (!host || host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "[::1]" || host.endsWith(".localhost")) return null;
  return host.replace(/^www\./, "");
}

/// An approved site covers itself and the sites under it (docs.github.com under github.com).
export function siteCovers(approved: string, site: string | null): boolean {
  const rule = approved.trim().toLowerCase().replace(/^www\./, "");
  return site !== null && rule !== "" && (site === rule || site.endsWith(`.${rule}`));
}

/// What an `open` is approved by (pass 210 A): the app it opens, so
/// "Always" covers that app. A link with no app is "web links" (or
/// "<scheme> links"); a file with no app is its default app, by its ending
/// (".pdf files"); a folder "folders".
export function openAppKey(input: unknown): string | null {
  const args = parseRuleArguments(input);
  const app = typeof args.app === "string" ? args.app.trim().toLowerCase() : "";
  if (app) return app;
  const target = typeof args.target === "string" ? args.target.trim() : "";
  if (!target) return null;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(target);
  if (scheme && !/^[a-z]:[\\/]/i.test(target)) return /^https?$/i.test(scheme[1]!) ? "web links" : `${scheme[1]!.toLowerCase()} links`;
  const name = target.split(/[\\/]/).filter(Boolean).at(-1) ?? "";
  const ending = /\.([a-z0-9]{1,12})$/i.exec(name);
  return ending ? `.${ending[1]!.toLowerCase()} files` : "folders";
}

/// What a `computer` call is approved by (pass 283): the app it acts in, so
/// "Always" covers that app and nothing else.
export function computerAppKey(input: unknown): string | null {
  const args = parseRuleArguments(input);
  // The whole-screen look sees every app, so it is asked for on its own.
  if (args.action === "screen") return "screen";
  const app = typeof args.app === "string" ? args.app.trim().toLowerCase() : "";
  return app || null;
}

function pathFrom(input: Record<string, unknown>, key: string): string | null {
  const candidate = input[key];
  return typeof candidate === "string" && candidate.trim() ? candidate.trim() : null;
}

function parseRuleArguments(value: unknown): Record<string, unknown> {
  if (isRecord(value)) return value;
  if (typeof value !== "string") return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/// Foundry: things the agent makes for the person (prototypes, graphics,
/// documents). Each save is a new version; the source is text the person can
/// read, revise and export. A deck, doc or dashboard is content (Markdown
/// with chart and stats blocks) that Demesne draws with a fixed renderer.
/// A react artifact is one component (JSX + Tailwind), a mermaid one a
/// diagram, a code one a file of code, a sheet a CSV table you sort, type
/// into and add up, a board a whiteboard of notes and arrows you move
/// (apps/desktop/electron/foundry-more-kinds.ts).
export type FoundryKind = "html" | "svg" | "markdown" | "deck" | "doc" | "dashboard" | "react" | "mermaid" | "code" | "sheet" | "board";
export const FOUNDRY_KINDS: readonly FoundryKind[] = ["html", "svg", "markdown", "deck", "doc", "dashboard", "react", "mermaid", "code", "sheet", "board"];
/// What a react artifact may import (the kit brings each one, so it works offline).
export const FOUNDRY_REACT_IMPORTS = ["react", "react-dom", "react-dom/client", "lucide-react", "recharts"] as const;
/// The first word of a Mermaid diagram, which names its type.
export const MERMAID_TYPES = ["flowchart", "graph", "sequenceDiagram", "classDiagram", "stateDiagram", "stateDiagram-v2", "erDiagram", "journey", "gantt", "pie", "quadrantChart", "requirementDiagram", "gitGraph", "mindmap", "timeline", "sankey-beta", "xychart-beta", "block-beta", "packet-beta", "kanban", "architecture-beta", "C4Context", "C4Container", "C4Component", "C4Dynamic", "C4Deployment", "zenuml", "radar-beta", "treemap-beta"];
/// A Mermaid diagram's type: its first word after any front matter, %% comments and %%{init}%% lines; null when it has none.
export function mermaidType(source: string): string | null {
  const body = source.replace(/^\uFEFF/, "").replace(/^\s*---\n[\s\S]*?\n---[ \t]*\n/, "");
  for (const line of body.split("\n")) {
    const text = line.trim();
    if (!text || text.startsWith("%%")) continue;
    return /^[A-Za-z][\w-]*/.exec(text)?.[0] ?? null;
  }
  return null;
}
export const FOUNDRY_MAX_SOURCE_BYTES = 512 * 1024;
/// What one page may keep with demesne.save, all names together.
export const FOUNDRY_MAX_DATA_BYTES = 256 * 1024;

/// Why a version looks the way it does (pass 218 A), written when it is
/// saved: the direction, what to look at first, and what was tried and
/// dropped. Shown as three quiet lines under the description.
export interface FoundryWhy {
  direction: string;
  look: string;
  /// Empty when nothing was dropped.
  dropped: string;
  /// What a new mockup started from: the real thing the chat looked at, or "new".
  from?: string;
  /// Which of the person's learned likes this version follows (pass 245 A), in a few words each.
  followed?: string;
  /// Piece 1 of pass 274: how this version sits with the project's own look ("2 things fixed before you saw it").
  onLook?: string;
  /// Pass 263 A: the walkthrough of each variant, shown under the mockup.
  walk?: import("./foundry-walk.ts").FoundryWalk[];
}

/// Piece 1 of pass 274: a project's own look, read from its code.
export interface ProjectLookColor { name: string; value: string }
export interface ProjectLook {
  /// The files it was read from, relative to the project.
  from: string[];
  colors: ProjectLookColor[];
  fonts: string[];
  corners: string[];
  /// Component names found in the project (the first of them), and how many there are in all.
  components: string[];
  componentCount: number;
  /// The UI kit the project is built on, when one is known ("shadcn/ui", "MUI").
  kit?: string;
}

export interface FoundryVersion {
  version: number;
  createdAt: string;
  /// The chat and turn that saved it; null when saved by the person.
  sessionId: string | null;
  turnId: string | null;
  /// The version's short name (pass 208 A), "vN · <note>".
  note: string;
  /// The one the model would use, among what one ask made.
  recommended: boolean;
  /// Why it looks this way; null on versions saved before pass 218 or by the person.
  why: FoundryWhy | null;
  /// The person's message that made it (pass 219 A), cut to 600 characters; "" when none.
  ask?: string;
  /// Where it sits and how its demo goes (pass 221 A); null when the model gave neither.
  stage?: FoundryStage | null;
  byteLength: number;
}

export interface FoundryArtifact {
  id: string;
  title: string;
  kind: FoundryKind;
  /// The project it belongs to, or null for "Just a chat".
  workspace: string | null;
  sessionId: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  /// What it is and what to look at, in a sentence or two (pass 208 A).
  description: string;
  /// The mockup it was made from, when it was.
  basedOn: { id: string; version: number } | null;
  /// Pass 241 A: the record of a build, beside the mockup it was built from
  /// (basedOn), written by Demesne from foundry_built and never edited.
  built?: true;
}

export interface FoundryArtifactDetail extends FoundryArtifact {
  source: string;
  versions: FoundryVersion[];
  /// Pass 240 A: the real pictures this mockup shows (<d-shot src>), kept with it.
  shots?: FoundryShot[];
  /// Step 6: a page's other files (styles.css, app.js, data.json…), by name, with this version.
  files?: Record<string, string>;
}

/// Step 6: the files a page (kind html) may keep beside it, named as the page links them.
export const FOUNDRY_FILE_NAME = /^[A-Za-z0-9][\w.-]{0,79}\.(css|js|mjs|json|svg|csv|txt|md)$/;
export const FOUNDRY_MAX_FILES = 20;

/// A picture a mockup shows, at its own pixels; scale is pixels per point (2 on a Retina capture).
export interface FoundryShot { id: string; width: number; height: number; scale: number; mimeType: string }

/// One saved version, for Foundry's long page (pass 196 A): every version
/// of every mockup, newest first.
export interface FoundryShelfVersion {
  artifactId: string;
  version: number;
  createdAt: string;
  sessionId: string | null;
  /// The ask that made it: what one ask made is shown together.
  turnId?: string | null;
  note: string;
  recommended?: boolean;
  why?: FoundryWhy | null;
  ask?: string;
  /// Its surface and demo (pass 221 A).
  stage?: FoundryStage | null;
}

export interface FoundryListResponse {
  artifacts: FoundryArtifact[];
  versions?: FoundryShelfVersion[];
}

/// Medium wherever supported; never invent an effort for a model without one.
export function defaultThinkingLevel(levels: readonly string[] | undefined, fallback?: string): string | undefined {
  if (!levels?.length) return undefined;
  return levels.includes("medium") ? "medium"
    : fallback && levels.includes(fallback) ? fallback
    : ["off", "none", "minimal"].find(level => levels.includes(level)) ?? levels[0];
}
export function resolveReasoningLevel(model: Pick<ModelDescriptor, "reasoningLevels" | "defaultReasoningLevel"> | undefined, preferred?: string | null): string | undefined {
  const levels = model?.reasoningLevels;
  // Undiscovered capabilities cannot disprove an explicit saved choice.
  if (preferred && (!levels || levels.includes(preferred))) return preferred;
  return defaultThinkingLevel(levels, model?.defaultReasoningLevel);
}
export * from "./day-record.ts";
