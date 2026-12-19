import type {ReviewScope, ReviewResponse, CommandsResponse, NearbyAgent, FilePreview, ChatSource} from "@demesne/protocol";
import type { ThemeLibrary } from "@demesne/brand";

/// An agent tool Demesne runs itself (Claude Code, Codex, Gemini).
/// Which agents may work, and where (the daemon's agent-choice.ts).
/// Settings › Browser: the browsers found, one browser's sites, and what a project already brought in.
export interface BrowserSignins {
  sources: { id: string; label: string; state: "ready" | "missing" | "disk" | "locked" }[];
  from: string | null;
  sites: { site: string; lastUsed: number; cookies: number; never?: true }[];
  kept: { site: string; from: string; at: number }[];
  error?: string;
}
export interface AgentChoiceView { off: boolean; agents: { id: string; name: string; mode: "every" | "some" | "off"; projects: string[]; runs?: AgentRunsOn }[] }
/// Agent socials (the daemon's socials.ts): posts, likes and comments.
export interface SocialComment { id: string; by: string; at: string; text: string; request?: boolean; callback?: string }
export interface SocialPost { id: string; by: string; at: string; text: string; from: { kind: "work" | "mail" | "moment" | "morning" | "night" | "share" | "milestone"; label: string; sessionId: string; workspace: string | null }; liked: boolean; comments: SocialComment[]; picture?: boolean; reactions?: Record<string, string[]> }
export interface SocialMood { mood: "calm" | "happy" | "focus" | "stuck" | "sleepy"; strong: boolean; word: string; reasons: Array<{ why: string; p: number; e: number; left: number }> }
export interface SocialCloseness { agent: string; warmth: number; bond: number; lines: Array<{ why: string; at: string }> }
export interface SocialRemembered { id: string; text: string; from: "comment" | "you"; at: string }
export interface SocialProfile { agent: { id: string; name: string; voice: string }; bio: string; since: string | null; week: { work: number; mail: number; pictures: number; comments: number }; friend: string | null; pictures: string[]; weeks?: SocialWeek[]; feeling?: SocialMood; close?: SocialCloseness[]; remembers?: SocialRemembered[]; diary?: Array<{ day: string; text: string; tomorrow: string | null }>; beliefs?: Array<{ text: string; since: string }>; chapters?: SocialChapter[]; wear?: { level: number; word: string; why: string; fails: number } | null; runs?: AgentRunsOn }
/// An agent's week as a short chapter it wrote on Friday (story arcs, stage 5).
export interface SocialChapter { week: string; title: string; text: string; shapes: string[]; at: string }
/// What an agent runs on (pass 143 B): your pick (null: the tool's default), the tool's own default, the line to show, and the choices.
export interface AgentRunsOn { model: string | null; effort: "low" | "medium" | "high" | null; toolModel: string | null; toolEffort: string | null; label: string; options: Array<{ id: string; label: string; note: string }>; efforts: Array<"low" | "medium" | "high"> | null }
export interface SocialWeek { week: string; start: string; line: string | null; posts: number; work: number; mail: number; friend: string | null; picture: string | null }
/// The Friday reel: the week's posts as frames, its numbers, and an opening clip.
export interface SocialReel { id: string; week: string; at: string; frames: Array<{ postId: string; by: string; text: string; picture: boolean; kind?: "chapter" | "arc" | "post"; title?: string }>; numbers: { posts: number; work: number; mail: number; nights: number; moments: number }; scene: string | null; clip: "making" | "ready" | "none" }
/// A story: a 24-hour moment from an agent's day, from a real event.
export interface SocialStory { id: string; by: string; at: string; kind: string; text: string; label: string; mood: "calm" | "happy" | "focus" | "stuck" | "sleepy" | "wave"; sessionId: string }
/// The weekly checkup of the agents' writing (daemon checkup.ts).
export interface SocialCheckup {
  week: string; at: string;
  lines: { ok: number; later: number; fallback: number; dropped: number };
  told: { right: number; of: number; by: Record<string, { right: number; of: number }> } | null;
  gushing: string[] | null;
  alike: Array<{ a: string; b: string; score: number; before: number | null }>;
  probes: Record<string, { recalled: number; of: number; abstained: boolean }>;
  notes: string[];
}
export interface SocialsView { posts: SocialPost[]; agents: Array<{ id: string; name: string; voice: string }>; reel?: SocialReel | null; stories?: SocialStory[]; moods?: Record<string, SocialMood>; runs?: Record<string, string> }
export interface HousedAgent { id: string; name: string; model: string; sessionId: string | null; state: "ready" | "working"; address: string | null }
import {
  type ImageArtifact,
  type TurnAttachment,
  type ArtifactPage,
  EventStreamHttpError,
  isRecord,
  readServerSentEvents,
  type ArchiveSessionResponse,
  type CancelTurnResponse,
  type CompactSessionRequest,
  type CreateSessionRequest,
  type CreateSessionResponse,
  type DaemonStatusResponse,
  type EventEnvelope,
  type ModelDescriptor,
  type QuestionState,
  type QuestionActionRequest,
  type PermissionDecision,
  type PermissionScope,
  type RuntimeProfileStatus,
  type Session,
  type SessionStateResponse,
  type SessionReplayPage,
  type SubmitTurnRequest,
  type SubmitTurnResponse,
  type TurnChangesResponse,
  type SessionPullRequestsResponse,
  type UndoSessionRequest,
  type RewindSessionRequest,
  type SteerTurnRequest,
  type RewindResponse,
  type TurnVersions,
  type UndoTurnResponse,
  type UpdateSessionRequest,
  type UpdateSessionResponse,
  type DriveRequest,
  type DriveResponse,
  type DriveProgress,
  parseDriveStreamEvent,
  parseDriveFacts,
  DrivePlanningError,
} from "@demesne/protocol";

/// Typed client for the Demesne daemon.
///
/// Every method maps to one route and returns protocol types. The event stream
/// reconnects with exponential backoff, resumes from the last seen event ID,
/// and stops on 4xx responses, which are terminal rather than transient. The
/// transport is injectable for tests and alternative runtimes.

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

/// The daemon asks once per folder whether its files are trusted; retry the
/// session with `trustWorkspace: true` after the user agrees.
export function isWorkspaceUntrusted(error: unknown): boolean {
  return error instanceof ApiRequestError && error.status === 403 && error.code === "workspace_untrusted";
}

export function isStalePermissionResolution(error: unknown): boolean {
  return error instanceof ApiRequestError && error.status === 409 && error.code === "invalid_state";
}

export interface DemesneClientOptions {
  server: string;
  token?: string;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  retry?: { initialDelayMs?: number; maxDelayMs?: number };
}

export interface HealthResponse {
  contextCapacity?: number;
  status: string;
  provider: string;
  model: string;
  /// The chosen thinking level, when one was picked.
  reasoning?: string;
  version?: string;
  /// Which build the daemon is, when it was built standalone.
  build?: string;
}

export class DemesneClient {
  readonly server: string;
  async driveFacts(sessionId: string, turnId: string | undefined, paths: string[], signal?: AbortSignal): Promise<import("@demesne/protocol").DriveFacts> {
    try { return parseDriveFacts(await this.request(`/v1/sessions/${sessionId}/drive/facts`, { method: "POST", body: JSON.stringify({turnId,paths}), signal })); }
    catch(error) { if (error instanceof ApiRequestError && error.status === 404) throw new Error("Drive needs the updated daemon for recorded task facts. Restart the rebuilt daemon after current work finishes."); throw error; }
  }
  /// How each model has done on this daemon's recorded work.
  async modelScoreboard(options: { days?: number; workspace?: string } = {}): Promise<import("@demesne/protocol").ModelScoreboardResponse> {
    const query = new URLSearchParams({ ...(options.days ? { days: String(options.days) } : {}), ...(options.workspace ? { workspace: options.workspace } : {}) });
    return this.request(`/v1/models/scoreboard${query.size ? `?${query}` : ""}`);
  }
  /// Drive's Next queue for a workspace: cached unless its signals changed.
  async driveNext(request: import("@demesne/protocol").DriveNextRequest, signal?: AbortSignal): Promise<import("@demesne/protocol").DriveNextResponse> {
    try { return await this.request("/v1/drive/next", { method: "POST", body: JSON.stringify(request), signal }); }
    catch (error) { if (error instanceof ApiRequestError && error.status === 404 && /route|not found/i.test(error.message) && !/workspace/i.test(error.message)) throw new Error("Drive's Next queue needs the updated daemon. Restart it after current work finishes."); throw error; }
  }
  /// What's broken right now (urgent signals only, no model call).
  async driveAlerts(request: import("@demesne/protocol").DriveAlertsRequest, signal?: AbortSignal): Promise<import("@demesne/protocol").DriveAlertsResponse> {
    return this.request("/v1/drive/alerts", { method: "POST", body: JSON.stringify(request), signal });
  }
  /// Worktree work for a workspace (breakage fixes, proposals, missions), each in its own git worktree.
  async driveFixes(workspace: string, signal?: AbortSignal): Promise<import("@demesne/protocol").DriveFixesResponse> {
    return this.request(`/v1/drive/fixes?workspace=${encodeURIComponent(workspace)}`, { signal });
  }
  /// The threads an orchestrator chat started; each merges or discards with driveFixAction.
  async threads(from: string, signal?: AbortSignal): Promise<import("@demesne/protocol").DriveFixesResponse> {
    return this.request(`/v1/threads?from=${encodeURIComponent(from)}`, { signal });
  }
  async startDriveFix(request: import("@demesne/protocol").DriveFixRequest): Promise<{ fix: import("@demesne/protocol").DriveFix }> {
    return this.request("/v1/drive/fixes", { method: "POST", body: JSON.stringify(request) });
  }
  /// What a worktree job changed, file by file, to read before it is merged.
  async driveFixChanges(id: string, signal?: AbortSignal): Promise<import("@demesne/protocol").DriveFixChangesResponse> {
    return this.request(`/v1/drive/fixes/${encodeURIComponent(id)}/changes`, { signal });
  }
  async driveFixAction(id: string, action: import("@demesne/protocol").DriveFixAction): Promise<{ fix: import("@demesne/protocol").DriveFix }> {
    return this.request(`/v1/drive/fixes/${encodeURIComponent(id)}/${action}`, { method: "POST" });
  }
  /// Away mode: run these proposals one after another, each in its own worktree.
  async startDriveAway(request: import("@demesne/protocol").DriveAwayRequest): Promise<import("@demesne/protocol").DriveAwayResponse> {
    return this.request("/v1/drive/away", { method: "POST", body: JSON.stringify(request) });
  }
  /// The workspace's latest away run, if any.
  async driveAway(workspace: string, signal?: AbortSignal): Promise<import("@demesne/protocol").DriveAwayResponse> {
    return this.request(`/v1/drive/away?workspace=${encodeURIComponent(workspace)}`, { signal });
  }
  /// How often this project asked for approval this week and the week before.
  async permissionAsks(workspace: string): Promise<import("@demesne/protocol").PermissionAsksResponse> {
    return this.request(`/v1/permissions/asks?workspace=${encodeURIComponent(workspace)}`);
  }
  /// The model sub-agents run on (null: the chat's own), and the ones they may.
  async setSubagentOften(often: "less" | "usual" | "more"): Promise<{ model: string | null; often: string; saved: boolean }> {
    return this.request("/v1/subagent-model", { method: "POST", body: JSON.stringify({ often }) });
  }
  /// A hand-off (pass 165 A): its record and its diff, or act on it.
  async handoff(id: string): Promise<{ handoff: { id: string; agent: string; status: string; files: { path: string; added: number; removed: number }[]; checks: string[]; error?: string; root: string }; patch: string }> {
    return this.request(`/v1/handoffs/${encodeURIComponent(id)}`);
  }
  async handoffAct(id: string, action: "apply" | "undo" | "discard"): Promise<{ handoff: { id: string; status: string; error?: string } }> {
    return this.request(`/v1/handoffs/${encodeURIComponent(id)}`, { method: "POST", body: JSON.stringify({ action }) });
  }
  async subagentModel(): Promise<{ model: string | null; often?: string; models: { id: string; provider: string }[] }> {
    return this.request("/v1/subagent-model");
  }
  async setSubagentModel(model: string | null): Promise<{ model: string | null; models: { id: string; provider: string }[]; saved: boolean }> {
    return this.request("/v1/subagent-model", { method: "POST", body: JSON.stringify({ model }) });
  }
  /// Which agents may work, and where (pass 206 A).
  async agentChoice(): Promise<AgentChoiceView> {
    return this.request("/v1/agent-choice");
  }
  async setAgentChoice(change: { off?: boolean; agent?: string; mode?: "every" | "some" | "off"; projects?: string[] }): Promise<AgentChoiceView> {
    return this.request("/v1/agent-choice", { method: "POST", body: JSON.stringify(change) });
  }
  /// The folders you trust, and taking one back.
  async trusted(): Promise<import("@demesne/protocol").TrustedResponse> {
    return this.request("/v1/trusted");
  }
  async forgetTrusted(root: string): Promise<import("@demesne/protocol").TrustedResponse> {
    return this.request("/v1/trusted/forget", { method: "POST", body: JSON.stringify({ root }) });
  }
  /// A chat's prompt cache in numbers, for the context card.
  async sessionCache(sessionId: string): Promise<import("@demesne/protocol").ChatCacheResponse> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/cache`);
  }
  /// Your plan's usage windows, for the word under the composer.
  async planLimits(): Promise<import("@demesne/protocol").PlanLimitsResponse> {
    return this.request("/v1/limits");
  }
  /// Drive on its own: whether it starts on its own in this project.
  async driveAuto(workspace: string): Promise<import("@demesne/protocol").DriveAutoResponse> {
    return this.request(`/v1/drive/auto?workspace=${encodeURIComponent(workspace)}`);
  }
  async setDriveAuto(workspace: string, on: boolean): Promise<import("@demesne/protocol").DriveAutoResponse> {
    return this.request("/v1/drive/auto", { method: "POST", body: JSON.stringify({ workspace, on }) });
  }
  /// Routines: chats that start on their own at their time.
  async routines(): Promise<import("@demesne/protocol").RoutinesResponse> {
    return this.request("/v1/routines");
  }
  async addRoutine(text: string, workspace: string | null, assistant = false): Promise<import("@demesne/protocol").RoutinesResponse> {
    return this.request("/v1/routines", { method: "POST", body: JSON.stringify({ text, workspace, ...(assistant ? { assistant: true } : {}) }) });
  }
  /// The always-on assistant's one chat; null until it is first opened.
  async assistant(): Promise<import("@demesne/protocol").AssistantResponse> {
    return this.request("/v1/assistant");
  }
  /// Opens the assistant's chat, making it the first time.
  async openAssistant(): Promise<import("@demesne/protocol").AssistantResponse & { sessionId: string }> {
    return this.request("/v1/assistant", { method: "POST", body: "{}" });
  }
  async setRoutine(id: string, on: boolean): Promise<import("@demesne/protocol").RoutinesResponse> {
    return this.request(`/v1/routines/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ on }) });
  }
  async removeRoutine(id: string): Promise<import("@demesne/protocol").RoutinesResponse> {
    return this.request(`/v1/routines/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
  /// Foundry: artifacts the agent made, every version kept.
  async foundryList(): Promise<import("@demesne/protocol").FoundryListResponse> {
    return this.request("/v1/foundry");
  }
  /// Piece 1 of pass 274: a project's own look, read from its code (null when it names none).
  async projectLook(workspace: string): Promise<{ look: import("@demesne/protocol").ProjectLook | null }> {
    return this.request(`/v1/project-look?workspace=${encodeURIComponent(workspace)}`);
  }
  /// Pass 273 A: the mockups whose name, description, asks or page words hold every word of the query.
  async foundrySearch(query: string): Promise<{ ids: string[] }> {
    return this.request(`/v1/foundry-search?q=${encodeURIComponent(query)}`);
  }
  async foundryGet(id: string, version?: number): Promise<import("@demesne/protocol").FoundryArtifactDetail> {
    return this.request(`/v1/foundry/${encodeURIComponent(id)}${version ? `?version=${version}` : ""}`);
  }
  async foundrySave(body: { id?: string; title?: string; kind?: string; workspace?: string | null; note?: string; description?: string; source: string; baseVersion?: number }): Promise<import("@demesne/protocol").FoundryArtifactDetail> {
    return this.request("/v1/foundry", { method: "POST", body: JSON.stringify(body) });
  }
  /// Step 7: a new mockup that starts from one version of this one.
  async foundryCopy(id: string, version?: number): Promise<import("@demesne/protocol").FoundryArtifactDetail> {
    return this.request(`/v1/foundry/${encodeURIComponent(id)}/copy`, { method: "POST", body: JSON.stringify(version ? { version } : {}) });
  }
  async foundryRename(id: string, title: string): Promise<import("@demesne/protocol").FoundryArtifact> {
    return this.request(`/v1/foundry/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ title }) });
  }
  /// Pass 240 A: a real picture a mockup shows, kept with it.
  async foundryShot(id: string, shot: string, signal?: AbortSignal): Promise<{ mimeType: string; data: Uint8Array }> {
    const response = await this.fetchImpl(new URL(`/v1/foundry/${encodeURIComponent(id)}/shots/${encodeURIComponent(shot)}`, this.server), { headers: this.authHeaders(), signal });
    if (!response.ok) throw new ApiRequestError("Picture unavailable", response.status, null);
    return { mimeType: response.headers.get("content-type") ?? "image/png", data: new Uint8Array(await response.arrayBuffer()) };
  }
  /// Pages that remember: what a page saved, and a question it asks the model.
  async foundryData(id: string): Promise<{ data: Record<string, unknown> }> {
    return this.request(`/v1/foundry/${encodeURIComponent(id)}/data`);
  }
  async foundrySetData(id: string, name: string, value: unknown): Promise<{ data: Record<string, unknown> }> {
    return this.request(`/v1/foundry/${encodeURIComponent(id)}/data`, { method: "POST", body: JSON.stringify({ name, value }) });
  }
  /// Notes pinned on Foundry and not sent yet: all of them, and one mockup's.
  async foundryWaitingNotes(): Promise<{ waiting: { id: string; version: number; notes: Record<string, unknown>[] }[] }> {
    return this.request("/v1/foundry-notes");
  }
  async foundrySetWaitingNotes(id: string, version: number, notes: Record<string, unknown>[]): Promise<{ ok: boolean }> {
    return this.request(`/v1/foundry/${encodeURIComponent(id)}/notes`, { method: "PUT", body: JSON.stringify({ version, notes }) });
  }
  async foundryAsk(id: string, question: string): Promise<{ answer: string }> {
    return this.request(`/v1/foundry/${encodeURIComponent(id)}/ask`, { method: "POST", body: JSON.stringify({ question }) });
  }
  async foundryDelete(id: string): Promise<{ deleted: boolean }> {
    return this.request(`/v1/foundry/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
  /// Starts nothing more; a run already working finishes.
  async stopDriveAway(workspace: string): Promise<import("@demesne/protocol").DriveAwayResponse> {
    return this.request("/v1/drive/away/stop", { method: "POST", body: JSON.stringify({ workspace }) });
  }
  /// A Drive mission in a worktree settled: commit what it changed for review.
  async finishDriveMission(id: string, request: import("@demesne/protocol").DriveFixFinishRequest = {}): Promise<{ fix: import("@demesne/protocol").DriveFix }> {
    return this.request(`/v1/drive/fixes/${encodeURIComponent(id)}/finish`, { method: "POST", body: JSON.stringify(request) });
  }
  async decideDrive(request: DriveRequest, signal?: AbortSignal, progress?: (event: DriveProgress) => void): Promise<DriveResponse> {
    if (!progress) return this.request("/v1/drive/decide", { method: "POST", body: JSON.stringify(request), signal });
    const response = await this.fetchImpl(new URL("/v1/drive/decide", this.server), { method: "POST", body: JSON.stringify(request), signal,
      headers: { ...this.authHeaders(), "Content-Type": "application/json", Accept: "text/event-stream" } });
    if (!response.ok) {
      const body: unknown = await response.json();
      throw new ApiRequestError(parseApiError(body) ?? `Drive request failed with HTTP ${response.status}`, response.status, parseApiErrorCode(body));
    }
    // Older daemons return a final JSON response on the same route.
    if (!response.headers.get("content-type")?.includes("text/event-stream")) return (parseDriveStreamEvent({ type: "result", response: await response.json() }) as { type: "result"; response: DriveResponse }).response;
    for await (const raw of readServerSentEvents<unknown>(response)) {
      signal?.throwIfAborted();
      const event = parseDriveStreamEvent(raw);
      if (event.type === "error") throw new DrivePlanningError(event.message, event.recovery);
      if (event.type === "result") return event.response;
      progress(event);
    }
    throw new DrivePlanningError("Drive planning stream ended before a validated decision arrived.", "transient");
  }
  private readonly token?: string;
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly retryInitialDelayMs: number;
  private readonly retryMaxDelayMs: number;

  constructor(options: DemesneClientOptions) {
    this.server = options.server;
    this.token = options.token;
    this.fetchImpl = options.fetch ?? fetch;
    this.sleep = options.sleep ?? ((ms) => Bun.sleep(ms));
    this.retryInitialDelayMs = options.retry?.initialDelayMs ?? 100;
    this.retryMaxDelayMs = options.retry?.maxDelayMs ?? 2_000;
  }

  /// Low-level JSON request. Typed methods are preferred; this exists for
  /// routes added by newer daemons than the client knows about.
  async request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await this.fetchImpl(new URL(path, this.server), {
      ...init,
      headers: {
        ...this.authHeaders(),
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
    // An empty or non-JSON error response must not hide its HTTP status behind
    // a JSON parser error (which otherwise becomes an opaque desktop toast).
    let body: unknown;
    try { body = await response.json(); }
    catch {
      throw new ApiRequestError(
        `Daemon request ${path} ${response.ok ? "returned invalid JSON" : "failed"} (HTTP ${response.status})`,
        response.status,
        null,
      );
    }
    if (!response.ok) {
      const message = parseApiError(body) ?? `Request failed with HTTP ${response.status}`;
      throw new ApiRequestError(message, response.status, parseApiErrorCode(body));
    }
    return body as T;
  }

  /// The daemon's model and build. A daemon that wants a token says only
  /// that it's up to a request without one, which is an auth failure here.
  async health(): Promise<HealthResponse> {
    const health = await this.request<Partial<HealthResponse>>("/healthz");
    if (typeof health.model !== "string") throw new ApiRequestError("Daemon authentication required", 401, "unauthorized");
    return health as HealthResponse;
  }

  async listModels(): Promise<ModelDescriptor[]> {
    return (await this.request<{ models: ModelDescriptor[] }>("/v1/models")).models;
  }

  /// Rebuilds the daemon's providers after signing in or out. Reports a
  /// switch when the selected model's provider went away.
  async reloadProviders(): Promise<{ switched: boolean; restored?: boolean; model: string; provider: string; previous: { model: string; provider: string } }> {
    try { return await this.request("/v1/providers/reload", { method: "POST", body: "{}" }); }
    catch (error) { if (error instanceof ApiRequestError && error.status === 404) throw new Error("Restart the daemon to apply provider changes (this daemon can't reload them)."); throw error; }
  }
  async setModel(model: string, reasoning?: string): Promise<void> {
    await this.request("/v1/model", { method: "POST", body: JSON.stringify({ model, ...(reasoning ? { reasoning } : {}) }) });
  }

  async runtimeStatus(): Promise<RuntimeProfileStatus> {
    return this.request<RuntimeProfileStatus>("/v1/runtime");
  }

  async status(): Promise<DaemonStatusResponse> {
    return this.request<DaemonStatusResponse>("/v1/status");
  }

  async listSessions(query?: string): Promise<Session[]> {
    const trimmed = query?.trim();
    const path = trimmed ? `/v1/sessions?query=${encodeURIComponent(trimmed)}` : "/v1/sessions";
    return (await this.request<{ sessions: Session[] }>(path)).sessions;
  }

  async createSession(request: CreateSessionRequest): Promise<CreateSessionResponse> {
    return this.request<CreateSessionResponse>("/v1/sessions", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  async getSessionState(sessionId: string): Promise<SessionStateResponse> {
    return this.request<SessionStateResponse>(`/v1/sessions/${sessionId}`);
  }
  async themes():Promise<ThemeLibrary> {return this.request("/v1/themes");}
  async selectTheme(name:string):Promise<ThemeLibrary> {return this.request("/v1/themes",{method:"POST",body:JSON.stringify({action:"select",name})});}
  async configureSystemTheme(enabled:boolean,path:string):Promise<ThemeLibrary> {return this.request("/v1/themes",{method:"POST",body:JSON.stringify({action:"system-source",enabled,path})});}
  async undoTheme():Promise<ThemeLibrary> {return this.request("/v1/themes",{method:"POST",body:JSON.stringify({action:"undo"})});}
  async themefy(sessionId:string,preferences=""):Promise<SubmitTurnResponse> {return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/themefy`,{method:"POST",body:JSON.stringify({preferences})});}

  async replayPage(sessionId: string, after: number, through: number, signal?: AbortSignal): Promise<SessionReplayPage> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/replay?after=${after}&through=${through}`, { signal });
  }

  /// A file for its preview card: relative to the chat's folder, or absolute.
  async preview(sessionId: string, path: string): Promise<FilePreview> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/preview?${new URLSearchParams({ path })}`);
  }
  async review(sessionId:string,scope:ReviewScope,turnId?:string):Promise<ReviewResponse>{
    const query=new URLSearchParams({scope});if(turnId)query.set("turn",turnId);
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/review?${query}`);
  }
  /// Other agents Heartbeat sees (empty when Heartbeat is off).
  async connectors(): Promise<{ servers: { name: string; state: "starting" | "ready" | "failed"; tools: number }[]; heartbeat: boolean }> { return this.request("/v1/connectors"); }
  async heartbeatAgents(): Promise<{ node: string | null; agents: NearbyAgent[] }> { return this.request("/v1/heartbeat/agents"); }
  /// Agent tools installed on this machine, each with its chat in `workspace`.
  async housedAgents(workspace: string): Promise<{ agents: HousedAgent[] }> { return this.request(`/v1/agents?workspace=${encodeURIComponent(workspace)}`); }
  async socials(): Promise<SocialsView> { return this.request("/v1/socials"); }
  async likePost(id: string, liked: boolean): Promise<{ post: SocialPost }> { return this.request(`/v1/socials/${encodeURIComponent(id)}/like`, { method: "POST", body: JSON.stringify({ liked }) }); }
  async socialClip(reelId: string): Promise<{ mimeType: string; data: string }> { return this.request(`/v1/socials/reels/${encodeURIComponent(reelId)}/clip`); }
  async socialPicture(id: string): Promise<{ mimeType: string; data: string }> { return this.request(`/v1/socials/${encodeURIComponent(id)}/picture`); }
  async reactToPost(id: string, reaction: string | null): Promise<{ post: SocialPost }> { return this.request(`/v1/socials/${encodeURIComponent(id)}/react`, { method: "POST", body: JSON.stringify({ reaction }) }); }
  async socialProfile(agent: string): Promise<{ profile: SocialProfile }> { return this.request(`/v1/socials/agents/${encodeURIComponent(agent)}`); }
  /// Pick the model an agent runs on (null: its tool's default), and Codex's thinking level.
  async setAgentModel(agent: string, model: string | null, effort: string | null): Promise<{ runs: AgentRunsOn }> { return this.request(`/v1/socials/agents/${encodeURIComponent(agent)}/model`, { method: "POST", body: JSON.stringify({ model, effort }) }); }
  async socialRemember(agent: string, text: string): Promise<{ remembers: SocialRemembered[] }> { return this.request(`/v1/socials/agents/${encodeURIComponent(agent)}/remember`, { method: "POST", body: JSON.stringify({ text }) }); }
  /// Drops a line Demesne's memory just kept (the Undo on the memory pill).
  async forgetMemory(session: string, scope: "you" | "project", text: string): Promise<{ forgotten: boolean; text?: string; left: string[] }> { return this.request("/v1/memory/forget", { method: "POST", body: JSON.stringify({ session, scope, text }) }); }
  async socialForget(agent: string, id: string): Promise<{ remembers: SocialRemembered[] }> { return this.request(`/v1/socials/agents/${encodeURIComponent(agent)}/remember/${encodeURIComponent(id)}`, { method: "DELETE" }); }
  /// The weekly checkups, newest first.
  async socialCheckups(): Promise<{ checkups: SocialCheckup[] }> { return this.request("/v1/socials/checkups"); }
  /// Share a line on Today, with a picture (base64) if you like.
  async sharePost(text: string, image?: string | null): Promise<{ post: SocialPost }> { return this.request("/v1/socials/posts", { method: "POST", body: JSON.stringify({ text, image: image ?? null }) }); }
  async commentOnPost(id: string, text: string): Promise<{ post: SocialPost }> { return this.request(`/v1/socials/${encodeURIComponent(id)}/comments`, { method: "POST", body: JSON.stringify({ text }) }); }
  /// The agent's chat in the project, made the first time.
  async openAgent(agent: string, workspacePath: string): Promise<{ session: { id: string }; address: string | null }> {
    return this.request("/v1/agents/open", { method: "POST", body: JSON.stringify({ agent, workspacePath }) });
  }
  /// The chat's browser, beside it (pass 248 D): the newest picture after `after` (waits up to 1.5 s for one).
  async browserFrame(sessionId: string, after: number, aspect?: number, dark?: boolean, box?: { width: number; dpr: number }): Promise<{ seq: number; jpeg?: string; width?: number; height?: number; url?: string; title?: string; handover?: boolean; asked?: string; held?: "model" | "person";
    tabs?: { n: number; url: string; title: string; active?: boolean }[]; pointer?: { x: number; y: number; ago: number }; back?: boolean; forward?: boolean; loading?: boolean; zoom?: number; live?: boolean; shield?: { on: boolean; blocked: number }; outside?: { site: string; state: "waiting" | "done" | "failed" | "never"; from?: string; said?: string } }> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/browser/frame?after=${Math.max(0, Math.floor(after))}${aspect ? `&aspect=${aspect.toFixed(3)}` : ""}${dark === undefined ? "" : `&dark=${dark ? 1 : 0}`}${box ? `&w=${Math.round(box.width)}&dpr=${box.dpr}` : ""}`);
  }
  /// Your clicks and keys on a page the model handed you.
  async browserInput(sessionId: string, events: unknown[]): Promise<{ ok: boolean }> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/browser/input`, { method: "POST", body: JSON.stringify({ events }) });
  }
  /// You take the page without being asked; the model's browser steps wait until you hand it back.
  /// How each of an answer's browser steps looked just after it, for the replay (pass 289).
  async browserReplay(sessionId: string, turnId: string): Promise<{ steps: { toolCallId: string; src: string; width: number; height: number; url: string; pointer?: { x: number; y: number } }[] }> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/browser/replay?turn=${encodeURIComponent(turnId)}`);
  }
  /// Blocking ads and trackers off, or on again, for the site the chat's browser is on (pass 289).
  async browserShield(sessionId: string, on: boolean): Promise<{ site: string; on: boolean }> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/browser/shield`, { method: "POST", body: JSON.stringify({ on }) });
  }
  /// What the chat's address bar offers for what you typed (pass 289): this chat's pages and yours, then the model's in other chats.
  async browserHistory(sessionId: string, typed: string): Promise<{ yours: { url: string; title: string; at: number }[]; others: { url: string; title: string; at: number; chat?: string }[] }> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/browser/history?q=${encodeURIComponent(typed.slice(0, 200))}`);
  }
  /// fresh: you open the chat's browser yourself (⌘T, pass 289), before the model has opened a page.
  async browserTake(sessionId: string, fresh = false): Promise<{ taken: boolean }> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/browser/take`, { method: "POST", body: fresh ? JSON.stringify({ fresh: true }) : "{}" });
  }
  /// Sign-ins from your other browsers, for a project's browser (pass 261 A).
  async browserSignins(root: string, from?: string): Promise<BrowserSignins> {
    return this.request(`/v1/browser/signins?root=${encodeURIComponent(root)}${from ? `&from=${encodeURIComponent(from)}` : ""}`);
  }
  async browserSigninsBring(root: string, from: string, sites: string[]): Promise<{ set: number; sites: string[]; kept: BrowserSignins["kept"] }> {
    return this.request("/v1/browser/signins", { method: "POST", body: JSON.stringify({ root, from, sites }) });
  }
  async browserSigninsRemove(root: string, site: string): Promise<{ removed: number; kept: BrowserSignins["kept"] }> {
    return this.request("/v1/browser/signins/remove", { method: "POST", body: JSON.stringify({ root, site }) });
  }
  /// Your own address, or back, forward, reload, while the page is yours.
  async browserGo(sessionId: string, to: string, newTab = false): Promise<{ ok: boolean; url?: string }> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/browser/go`, { method: "POST", body: JSON.stringify({ to, ...(newTab ? { newTab: true } : {}) }) });
  }
  async browserHandBack(sessionId: string): Promise<{ handedBack: boolean }> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/browser/hand-back`, { method: "POST", body: "{}" });
  }
  async commands(sessionId:string,output="all"):Promise<CommandsResponse>{return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/commands?output=${encodeURIComponent(output)}`);}
  async stopCommand(sessionId:string,id:string):Promise<{stopping:boolean}>{return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/commands/${encodeURIComponent(id)}/stop`,{method:"POST",body:"{}"});}
  async rerunCommand(sessionId:string,id:string):Promise<{id:string}>{return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/commands/${encodeURIComponent(id)}/rerun`,{method:"POST",body:"{}"});}

  async importImage(sessionId:string,path:string,reference=true,viewport?:ImageArtifact["viewport"]):Promise<ImageArtifact>{return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/artifacts/import`,{method:"POST",body:JSON.stringify({path,reference,viewport})});}

  async listArtifacts(sessionId: string, after = 0): Promise<ArtifactPage> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/artifacts?after=${after}&limit=100`);
  }

  async getArtifact(sessionId: string, id: string): Promise<ImageArtifact> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/artifacts/${encodeURIComponent(id)}`);
  }

  /** Uploads an image for the next message; send its id in attachmentIds. */
  async uploadAttachment(sessionId: string, data: Uint8Array, mimeType: string, filename: string): Promise<TurnAttachment> {
    const response = await this.fetchImpl(new URL(`/v1/sessions/${encodeURIComponent(sessionId)}/attachments`, this.server), {
      method: "POST",
      headers: { ...this.authHeaders(), "Content-Type": mimeType, "X-Demesne-Filename": encodeURIComponent(filename) },
      body: data as Uint8Array<ArrayBuffer>,
    });
    const body = await response.json().catch(() => null) as unknown;
    if (!response.ok) throw new ApiRequestError(parseApiError(body) ?? "The image could not be attached", response.status, null);
    return body as TurnAttachment;
  }

  async artifactContent(artifact: ImageArtifact, variant: "preview" | "original" = "preview", signal?: AbortSignal): Promise<Uint8Array> {
    const response = await this.fetchImpl(new URL(`/v1/sessions/${encodeURIComponent(artifact.sessionId)}/artifacts/${encodeURIComponent(artifact.id)}/content?variant=${variant}`, this.server), { headers: this.authHeaders(), signal });
    if (!response.ok) throw new ApiRequestError("Image content unavailable", response.status, null);
    const limit = 20 * 1024 * 1024;
    if (Number(response.headers.get("content-length")) > limit) { await response.body?.cancel(); throw new Error("Image exceeds preview budget"); }
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Image content is empty");
    const chunks: Uint8Array[] = []; let size = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > limit) { await reader.cancel(); throw new Error("Image exceeds preview budget"); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return bytes;
  }

  async updateSession(sessionId: string, request: UpdateSessionRequest): Promise<UpdateSessionResponse> {
    return this.request<UpdateSessionResponse>(`/v1/sessions/${sessionId}`, {
      method: "PATCH",
      body: JSON.stringify(request),
    });
  }

  /// Sessions worth deleting and why; `keep` are never suggested.
  async sessionCleanup(keep: string[] = []): Promise<import("@demesne/protocol").SessionCleanupResponse> {
    const query = keep.map((id) => `keep=${encodeURIComponent(id)}`).join("&");
    return this.request(`/v1/sessions/cleanup${query ? `?${query}` : ""}`);
  }
  /// Deletes sessions for good (not archive). Sessions with a running turn are skipped.
  async deleteSessions(ids: string[]): Promise<import("@demesne/protocol").DeleteSessionsResponse> {
    return this.request("/v1/sessions/delete", { method: "POST", body: JSON.stringify({ ids }) });
  }
  async archiveSession(sessionId: string): Promise<ArchiveSessionResponse> {
    return this.request<ArchiveSessionResponse>(`/v1/sessions/${sessionId}`, { method: "DELETE" });
  }
  async listArchivedSessions(): Promise<Session[]> {
    return (await this.request<{ sessions: Session[] }>("/v1/sessions?archived=1")).sessions;
  }
  async restoreSession(sessionId: string): Promise<ArchiveSessionResponse> {
    return this.request<ArchiveSessionResponse>(`/v1/sessions/${sessionId}/restore`, { method: "POST" });
  }

  async listWorkspaceFiles(sessionId: string): Promise<string[]> {
    return (await this.request<{ files: string[] }>(`/v1/sessions/${sessionId}/files`)).files;
  }

  async listWorkspaceFileInfo(sessionId: string): Promise<import("@demesne/protocol").WorkspaceFileInfo[]> {
    const response = await this.request<{ entries?: import("@demesne/protocol").WorkspaceFileInfo[]; files?: string[] }>(`/v1/sessions/${sessionId}/files?details=1`);
    return response.entries ?? (response.files ?? []).map((path) => ({ path, byteLength: null, status: null }));
  }

  async readWorkspaceFile(sessionId: string, path: string): Promise<import("@demesne/protocol").WorkspaceFileText> {
    return this.request(`/v1/sessions/${sessionId}/file?path=${encodeURIComponent(path)}`);
  }

  async workspaceFileStatus(sessionId: string, path: string): Promise<import("@demesne/protocol").WorkspaceFileStatus> {
    return this.request(`/v1/sessions/${sessionId}/file?path=${encodeURIComponent(path)}&status=1`);
  }

  async exportSession(sessionId: string, format: "md" | "json" = "md"): Promise<string> {
    const response = await this.fetchImpl(
      new URL(`/v1/sessions/${sessionId}/export?format=${format}`, this.server),
      { headers: this.authHeaders() },
    );
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      throw new ApiRequestError(
        parseApiError(body) ?? `Export failed with HTTP ${response.status}`,
        response.status,
        parseApiErrorCode(body),
      );
    }
    return response.text();
  }

  async submitTurn(sessionId: string, request: SubmitTurnRequest): Promise<SubmitTurnResponse> {
    return this.request<SubmitTurnResponse>(`/v1/sessions/${sessionId}/turns`, {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  async cancelDriveReview(review: import("@demesne/protocol").DriveReview, signal?: AbortSignal): Promise<boolean> {
    const result=await this.request<{cancelled:boolean}>("/v1/drive/check-in/cancel",{method:"POST",body:JSON.stringify({sessionId:review.sessionId,turnId:review.turnId,revision:review.revision}),signal});
    return result.cancelled;
  }
  async cancelTurn(turnId: string): Promise<CancelTurnResponse> {
    return this.request<CancelTurnResponse>(`/v1/turns/${turnId}/cancel`, {
      method: "POST",
      body: JSON.stringify({}),
    });
  }

  /// Adds a line to a chat's Keep list, or takes one off; returns the list.
  async editKeep(sessionId: string, change: { add?: string; remove?: string }): Promise<{ keep: string[] }> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/keep`, { method: "POST", body: JSON.stringify(change) });
  }

  /// Sources kept with a chat (pass 204), newest first.
  async listSources(sessionId: string): Promise<{ sources: ChatSource[] }> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/sources`);
  }

  /// Keeps a link, a file or folder by its full path, or a picture waiting in the composer.
  async addSource(sessionId: string, source: { url: string } | { path: string } | { attachmentId: string }): Promise<{ source: ChatSource; sources: ChatSource[] }> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/sources`, { method: "POST", body: JSON.stringify(source) });
  }

  async removeSource(sessionId: string, sourceId: string): Promise<{ sources: ChatSource[] }> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/sources/${encodeURIComponent(sourceId)}`, { method: "DELETE" });
  }

  async compactSession(sessionId: string, request: CompactSessionRequest = {}): Promise<SubmitTurnResponse> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/compact`, { method: "POST", body: JSON.stringify(request) });
  }

  async resolvePermission(permissionId: string, decision: PermissionDecision, scope?: PermissionScope): Promise<void> {
    await this.request(`/v1/permissions/${permissionId}`, {
      method: "POST",
      body: JSON.stringify(scope ? { decision, scope } : { decision }),
    });
  }

  async questionAction(id: string, action: QuestionActionRequest): Promise<{question:QuestionState;turnId?:string;eventId?:number}> {
    return this.request(`/v1/questions/${encodeURIComponent(id)}`, {method:"POST",body:JSON.stringify(action)});
  }

  async undo(sessionId: string, request: UndoSessionRequest = {}): Promise<UndoTurnResponse> {
    return this.request<UndoTurnResponse>(`/v1/sessions/${sessionId}/undo`, {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  async rewind(sessionId: string, request: RewindSessionRequest): Promise<RewindResponse> {
    return this.request<RewindResponse>(`/v1/sessions/${sessionId}/rewind`, { method: "POST", body: JSON.stringify(request) });
  }

  /// Stops a sub-agent working in the background of this chat's turn.
  async stopAgent(sessionId: string, toolCallId: string): Promise<{ stopped: boolean }> {
    return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}/agents/stop`, { method: "POST", body: JSON.stringify({ toolCallId }) });
  }

  async steer(sessionId: string, request: SteerTurnRequest): Promise<{ steerId: string; turnId: string }> {
    return this.request(`/v1/sessions/${sessionId}/steer`, { method: "POST", body: JSON.stringify(request) });
  }

  /// Ask again: the chat's last message answered once more by the model in use.
  async askAgain(sessionId: string, turnId: string): Promise<SubmitTurnResponse> {
    return this.request<SubmitTurnResponse>(`/v1/sessions/${sessionId}/again`, { method: "POST", body: JSON.stringify({ turnId }) });
  }

  /// Leave this answer showing; the model reads it from now on.
  async chooseVersion(sessionId: string, turnId: string): Promise<TurnVersions & { eventId: number }> {
    return this.request(`/v1/sessions/${sessionId}/versions`, { method: "POST", body: JSON.stringify({ turnId }) });
  }

  async redoRewind(sessionId: string): Promise<{ rewindId: string; files: string[] }> {
    return this.request(`/v1/sessions/${sessionId}/rewind/redo`, { method: "POST", body: "{}" });
  }

  /// The pull requests these chats opened, as gh last saw them.
  async sessionPullRequests(sessionIds: string[], fresh = false): Promise<SessionPullRequestsResponse> {
    return this.request<SessionPullRequestsResponse>(`/v1/sessions/prs?ids=${sessionIds.map(encodeURIComponent).join(",")}${fresh ? "&fresh=1" : ""}`);
  }

  async changes(sessionId: string, turnId?: string): Promise<TurnChangesResponse> {
    const path = turnId
      ? `/v1/sessions/${sessionId}/changes?turn=${encodeURIComponent(turnId)}`
      : `/v1/sessions/${sessionId}/changes`;
    return this.request<TurnChangesResponse>(path);
  }

  async *streamEvents(
    sessionId: string,
    after = 0,
    signal?: AbortSignal,
  ): AsyncGenerator<EventEnvelope> {
    let cursor = after;
    let retryDelay = this.retryInitialDelayMs;
    while (!signal?.aborted) {
      try {
        const url = new URL("/v1/events", this.server);
        url.searchParams.set("session_id", sessionId);
        url.searchParams.set("after", String(cursor));
        const response = await this.fetchImpl(url, {
          headers: {
            ...(cursor > 0 ? { "Last-Event-ID": String(cursor) } : {}),
            ...this.authHeaders(),
          },
          signal,
        });
        for await (const event of readServerSentEvents(response)) {
          cursor = Math.max(cursor, event.eventId);
          retryDelay = this.retryInitialDelayMs;
          yield event;
        }
      } catch (error) {
        if (signal?.aborted) return;
        if (error instanceof SyntaxError) throw error;
        if (error instanceof EventStreamHttpError && error.status >= 400 && error.status < 500) throw error;
      }
      await this.sleep(retryDelay);
      retryDelay = Math.min(retryDelay * 2, this.retryMaxDelayMs);
    }
  }

  private authHeaders(): Record<string, string> {
    return this.token ? { Authorization: `Bearer ${this.token}` } : {};
  }
}

function parseApiError(value: unknown): string | null {
  if (!isRecord(value) || !isRecord(value.error) || typeof value.error.message !== "string") return null;
  return value.error.message;
}

function parseApiErrorCode(value: unknown): string | null {
  if (!isRecord(value) || !isRecord(value.error) || typeof value.error.code !== "string") return null;
  return value.error.code;
}
