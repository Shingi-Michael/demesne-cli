import { ComparisonProof } from "./foundry-compare.ts";
import { loadProjectLook } from "./project-look.ts";
import { previewFile, PreviewError } from "./file-preview.ts";
import { collectDriveReview } from "./drive-review.ts";
import { listSourceDocuments, sourceDocumentResponse } from "./source-documents.ts";
import { collectDriveFacts, driveTrackedPaths } from "./drive-facts.ts";
import { CommandMonitor } from "./command-monitor.ts";
import { workspaceReview } from "./workspace-review.ts";
import { parseMailTurn } from "@demesne/protocol";
import type { AssistantResponse, QuestionState, ReviewScope, RoutinesResponse, TrustedResponse } from "@demesne/protocol";
import { readArtifact, ingestImage, imageSize, svgToPng, feedPicture } from "./artifacts.ts";
import { useSkillTool } from "./skills.ts";
import { assertPublic, webFetchTool, webSearchTool } from "./web.ts";
import { fileText, linkTitle, MAX_COPY_BYTES, SourceError, SourceStore } from "./sources.ts";
import { rememberTool } from "./remember.ts";
import { forgetMemory, memoryFile, scopeFor } from "./memory.ts";
import { routineTool } from "./routine-tool.ts";
import { runTestsTool } from "./test-run.ts";
import { updatePlanTool } from "./plan.ts";
import { githubTools } from "./github.ts";
import { shipTool } from "./ship.ts";
import { foundryEditTool, foundryReadTool, searchFoundry, foundrySaveTool, foundryTryTool } from "./foundry.ts";
import { foundryBuiltTool } from "./foundry-built.ts";
import { electronLook, electronTry, lookCommand, type FoundryLook, type FoundryTry } from "./foundry-look.ts";
import { electronPageLook, lookAtPageTool, type PageLook } from "./page-look.ts";
import { BrowserHistory } from "./browser-history.ts";
import { browserAddress, BrowserHandovers, browserProfile, BrowserReplays, browserTool, electronBrowser, type BrowserDriver, type WatchableBrowser } from "./browser.ts";
import { OutsideSignins } from "./outside-signin.ts";
import { isSigninSource, signinCookies, signinLabel, SigninRecord, signinSites, signinSources, type KeyReader, type SigninWhere } from "./browser-signins.ts";
import { openTool, showTool } from "./open-show.ts";
import { COMPUTER, computerTool, macComputer, type ComputerDriver } from "./computer.ts";
import { ComputerBridge } from "./computer-bridge.ts";
import { AskLimits, askOnce } from "./foundry-ask.ts";
import {
  encodeServerSentEvent,
  isRecord,
  browserSiteKey,
  parseCreateSessionRequest,
  parseCompactSessionRequest,
  parseAnswerQuestionsRequest,
  parseQuestionActionRequest,
  parseResolvePermissionRequest,
  parseSubmitTurnRequest,
  parseUndoSessionRequest,
  parseRewindSessionRequest,
  parseTurnVersionRequest,
  parseSteerTurnRequest,
  parseUpdateSessionRequest,
  ProtocolValidationError,
  parseDriveRequest, parseDriveNextRequest, parseDeleteSessionsRequest, parseDriveAlertsRequest, parseDriveFixRequest, parseDriveFixFinishRequest, parseDriveAwayRequest,
  type DeleteSessionsResponse,
  type SessionCleanupResponse,
  type DriveAlertsResponse,
  type DriveFixAction,
  type DriveFixesResponse, type SessionPullRequestsResponse, type DriveAwayResponse, type DriveAutoResponse, type PlanLimitsResponse, type ChatCacheResponse, planUsed,
  type ApiErrorBody,
  type ArchiveSessionResponse,
  type CancelTurnResponse,
  type CreateSessionResponse,
  type DaemonStatusResponse,
  type EventEnvelope,
  type SubmitTurnResponse,
  type SessionInputCapabilities,
  type Turn,
  type TurnAttachment,
  type TurnChangesResponse,
  type UndoSessionRequest,
  type RewindSessionRequest,
  type SteerTurnRequest,
  type PermissionAsksResponse,
  type RewindResponse,
  type UndoTurnResponse,
  type UpdateSessionResponse,
} from "@demesne/protocol";
import { DemesneStore, InvalidStateError, NotFoundError, QuestionStateError } from "@demesne/storage";
import { SocialFeed, writeOnce } from "./socials.ts";
import { clipMaker } from "./social-reel.ts";
import { pictureMaker } from "./social-pictures.ts";
import { PlaceholderTurnProcessor, snapshotTurnInference, type TurnInference, type TurnProcessor } from "./processor.ts";
import { AgentEngine } from "./engine.ts";
import { SessionCompactor } from "./session-compaction.ts";
import { AUTO_COMPACT_AT, KeepEdits, keepLines, NOTES_FROM } from "./turn-notes.ts";
import { CacheClock } from "./cache-clock.ts";
import { chatCache } from "./cache-line.ts";
import { CACHE_LIFE_MS } from "@demesne/providers";
import type { ContextPlanner } from "./context-planner.ts";
import { runtimeProfileRequiresSingleInferenceSlot } from "./ollama-runtime.ts";
import { PermissionBroker } from "./permissions.ts";
import { QuestionBroker } from "./questions.ts";
import { ThemeStore } from "./themes.ts";
import { ConfigAllowlist } from "./allowlist.ts";
import { trustsWithoutAsking, WorkspaceTrust } from "./workspace-trust.ts";
import { canonicalWorkspace, openHomeForChats, listWorkspaceFiles, readWorkspaceText, resolveWorkspacePath, ToolRegistry, viewImageTool } from "./tools.ts";
import { detectGitBranch, detectGitSync } from "./git-branch.ts";
import { formatSessionMarkdown } from "./session-export.ts";
import { SessionReplay } from "./session-replay.ts";
import { DRIVE_QUICK_TOKENS, DRIVE_THOUGHT_TOKENS, planDrive } from "./drive-planner.ts";
import { collectDriveSignals } from "./drive-signals.ts";
import { SessionPullRequests } from "./session-prs.ts";
import { SessionToolStore } from "./session-tools.ts";
import { DriveNextCache, proposeNext } from "./drive-next.ts";
import { STALE_DAYS, suggestCleanup } from "./session-cleanup.ts";
import { DriveFixes } from "./drive-fixes.ts";
import { DriveAutoRuns } from "./drive-auto.ts";
import { Routines } from "./routines.ts";
import { AssistantChat, assistantNeedsCompaction, assistantNotesTool } from "./assistant.ts";
import { personalFilesTool } from "./personal-files.ts";
import { PersonalIndex, searchPersonalFilesTool } from "./personal-index.ts";
import { notifyPhoneTool, routineMessage, type Phone } from "./notify-phone.ts";
import { driveContext, driveRunTool } from "./drive-in-chat.ts";
import { MESSAGE_THREAD_TOOL, START_THREADS_TOOL, messageThreadTool, startThreadsTool } from "./threads.ts";
/// What a thread never sees: Heartbeat, and starting threads of its own.
const THREAD_HIDDEN_TOOLS: ReadonlySet<string> = new Set(["heartbeat", START_THREADS_TOOL, MESSAGE_THREAD_TOOL]);
import { applyCalibration, CalibrationLog } from "./drive-calibration.ts";
import { modelScoreboard } from "./model-scoreboard.ts";
import { driveStream } from "./drive-stream.ts";
import { buildTurnChanges } from "./turn-changes.ts";
import { McpManager } from "./mcp.ts";
import { RouteBook } from "./subagent-route.ts";
import { AgentChoice, type AgentMode } from "./agent-choice.ts";
import { Handoffs } from "./handoff.ts";
import { AGENT_MODEL_PREFIX, AgentCli, agentIdOf, harnessOf, type AgentCliOptions, type AgentId } from "./agent-cli.ts";
import { HeartbeatBridge, HeartbeatClient, heartbeatEnabled, heartbeatSocketPath, heartbeatTool } from "./heartbeat.ts";
import { imageGenerationTool } from "./image-generation.ts";
import { CHANGING_STEPS, captureWindowTool, windowCaptureSupported, type WindowCaptureDependencies } from "./window-capture.ts";
import { workspaceFileChanges, workspaceFileInfo } from "./workspace-file-info.ts";
import { loadConfig, type LoadedConfig } from "@demesne/config";
import { SUBAGENT_OFTEN, type AgentConfig, type HeartbeatConfig, type ImageGenerationConfig, type SubagentOften } from "@demesne/config";
import type { McpServerConfig } from "@demesne/config";
import { backgroundProcesses } from "./background.ts";
import { InferenceScheduler, InferenceSchedulers } from "./inference-scheduler.ts";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, sep } from "node:path";

export { PlaceholderTurnProcessor, type TurnProcessor } from "./processor.ts";

export interface ReloadReport {
  providers: { switched: boolean; restored?: boolean; model: string; provider: string; previous: { model: string; provider: string } } | null;
  /// Whether the configured theme differed from the selected one and was re-selected.
  theme: { changed: boolean; selected: string };
  /// Whether the daemon binary on disk changed since the daemon started; an
  /// updater should restart the process to run the new code.
  binaryUpdated: boolean;
  reloadedAt: string;
}

type EventListener = (event: EventEnvelope) => void;

class EventHub {
  private readonly listeners = new Map<string, Set<EventListener>>();

  publish(event: EventEnvelope): void {
    this.listeners.get(event.sessionId)?.forEach((listener) => listener(event));
  }

  subscribe(sessionId: string, listener: EventListener): () => void {
    const listeners = this.listeners.get(sessionId) ?? new Set<EventListener>();
    listeners.add(listener);
    this.listeners.set(sessionId, listeners);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) this.listeners.delete(sessionId);
    };
  }
}

export interface DaemonApp {
  fetch(request: Request): Response | Promise<Response>;
  /// Resolves once configured MCP servers have started and registered tools.
  ready: Promise<void>;
  close(): Promise<void>;
  /// Re-reads the user config and re-applies whatever can change without a
  /// restart (providers and theme). Returns a report of what changed.
  reload(): Promise<ReloadReport>;
}

export function createDaemonApp(options: {
  databasePath: string;
  /// Where this daemon answers on this machine (http://127.0.0.1:port), for
  /// the computer bridge Claude Code chats call (computer-bridge.ts).
  selfUrl?: string;
  /// Tests: whose home to look for browsers in, and the key that unlocks Chromium cookies.
  signinWhere?: SigninWhere;
  signinKey?: KeyReader;
  /// Provider ids served from your own machines (loopback, private or
  /// Tailscale addresses), so the model scoreboard can mark local models.
  localProviders?: string[];
  /// Re-reads provider config and credentials after signing in or out.
  reloadProviders?: () => Promise<{ switched: boolean; restored?: boolean; model: string; provider: string; previous: { model: string; provider: string } }>;
  processor?: TurnProcessor;
  systemPrompt?: string;
  authToken?: string;
  version?: string;
  /// The build id (scripts/build-version.ts), so the app can tell a daemon from an older build.
  build?: string;
  inferenceSlots?: number;
  providerInferenceSlots?: Record<string, number>;
  allowlistPath?: string;
  mcpServers?: Record<string, McpServerConfig>;
  /// Join Heartbeat, the agent message bus, when its daemon runs here.
  heartbeat?: HeartbeatConfig;
  /// How agent tools are found and started (tests swap in fakes).
  agentCli?: AgentCliOptions;
  /// A stand-in for the system's window capture, so a check can run where windows can't be pictured.
  windowCapture?: WindowCaptureDependencies;
  /// Folders outside any project that the assistant may read, by name.
  assistantFolders?: Record<string, string>;
  /// The assistant's own folder, with its DEMESNE.md: its one chat lives there.
  assistantHome?: string;
  /// Your phone, through ntfy: routines push their answers to it, and chats
  /// get a notify_phone tool.
  phone?: Phone;
  /// false leaves out web_search and web_fetch.
  web?: boolean;
  /// false leaves out the GitHub tools (github.ts).
  github?: boolean;
  /// The model the assistant's chat always runs on. The picker switches the
  /// daemon's model for every other chat; your personal files never follow
  /// it to another provider.
  assistantModel?: string;
  images?: ImageGenerationConfig;
  contextPlanner?: ContextPlanner;
  providerFirstEventTimeoutMs?: number;
  providerRequestTimeoutMs?: number;
  providerEventLimit?: number;
  /// How long a chat sits idle before it compacts while you're away (tests shorten it).
  compactAwayMs?: number;
  questionTimeoutMs?: number;
  theme?: string;
  /// Allows fixture tests to keep repository signals real while isolating
  /// external GitHub queries from the caller's account and CI environment.
  driveSignals?: typeof collectDriveSignals;
  providerVision?: boolean;
  /// Tool search (tool-search.ts): tools that wait are called through use_tool.
  deferTools?: boolean;
  /// Renders a saved Foundry page for the model to look at (tests); by default the desktop app does it when present.
  foundryLook?: FoundryLook;
  /// Runs foundry_try's steps (tests pass a fake; otherwise the app that looks).
  foundryTry?: FoundryTry;
  /// Opens the app being built for look_at_page (tests pass a fake; the daemon uses the desktop app).
  pageLook?: PageLook;
  /// The model's own browser (tests pass a fake; the daemon uses the desktop app). False turns it off.
  browser?: (BrowserDriver & Partial<WatchableBrowser>) | false;
  /// The file where the open desktop app says its window can hold the browser (browser-inapp.ts); the split then shows the page itself.
  desktopBrowser?: string;
  /// How an address you type in the browser split is looked up, to keep it off the local network (tests pass their own).
  resolveHost?: (host: string) => Promise<string[]>;
  /// The engine's clock (evals step it to make the prompt cache go cold).
  now?: () => Date;
  /// The open and show tools (pass 210 A); on unless false.
  openShow?: boolean;
  /// Computer use (pass 283): the Mac's own hands by default there, a fake in tests, false for none.
  computer?: ComputerDriver | false;
  /// Name chats from their first answer (the daemon on; tests off).
  nameChats?: boolean;
  /// Where chats with no project work, changing files and running commands:
  /// your home folder in the daemon; unset in tests, so they only talk.
  plainChatsHome?: string;
  /// Agent socials: the agents post about the day (the daemon on; tests off).
  socials?: boolean;
  agent?: AgentConfig;
  /// Persists the sub-agent default chosen at runtime (null clears it).
  saveSubagentModel?: (model: string | null) => void;
  saveSubagentOften?: (often: SubagentOften) => void;
  /// Where breakage fixes get their git worktrees (default: beside the data directory).
  worktreeRoot?: string;
  /// The user config file to re-read on reload; null skips config re-loading.
  configFile?: string | null;
  /// The daemon binary's stat at startup, used to detect a binary update on reload.
  initialBinaryStat?: { mtimeMs: number; size: number } | null;
}): DaemonApp {
  if (options.images && Object.values(options.images).some((value) => value !== undefined)
    && (!options.images.url || !options.images.model)) throw new Error("Image generation requires both images.url and images.model");
  const hub = new EventHub();
  const store = new DemesneStore(options.databasePath, (event) => hub.publish(event));
  const themes = new ThemeStore(join(dirname(options.databasePath), "themes.json"), options.theme);
  const driveNextCache = new DriveNextCache(join(dirname(options.databasePath), "drive-next"));
  const collectSignals = options.driveSignals ?? collectDriveSignals;
  const workspaceTrust = new WorkspaceTrust(join(dirname(options.databasePath), "trusted-workspaces.json"));
  const driveNextRuns = new Map<string, Promise<unknown>>();
  // How Drive's proposals turned out here, which calibrates the Next ranking.
  const calibrationLog = new CalibrationLog(join(dirname(options.databasePath), "drive-calibration.jsonl"));
  // Breakage fixes: a coding turn in its own worktree, applied only on request.
  const driveFixes = new DriveFixes(join(dirname(options.databasePath), "drive-fixes.json"), options.worktreeRoot ?? join(dirname(dirname(options.databasePath)), ".demesne-worktrees"), {
    startSession: (title, workspace, like) => {
      const root = canonicalWorkspace(workspace);
      // A worktree of a trusted project is the same project's files.
      workspaceTrust.trust(root);
      const { session } = store.createSession(title, root);
      const model = like ? store.getSession(like) : null;
      if (model?.preferredModel || model?.preferredReasoning)
        store.setSessionInference(session.id, { preferredModel: model.preferredModel ?? null, preferredReasoning: model.preferredReasoning ?? null });
      return session.id;
    },
    startTurn: (sessionId, prompt) => {
      // A chat with a model of its own (a thread, on its orchestrator's) runs on it.
      const session = store.getSession(sessionId);
      const inference = session?.preferredModel || session?.preferredReasoning ? inferenceIn(sessionId, true) : snapshotTurnInference(processor, true);
      const { turn } = store.createTurn(sessionId, prompt, "allow", true, false);
      return { turnId: turn.id, done: queueTurn(turn, inference) };
    },
    archive: (sessionId) => {
      const session = store.getSession(sessionId);
      if (!session || session.archivedAt || session.turns.some((turn) => turn.status === "queued" || turn.status === "running")) return;
      store.archiveSession(sessionId);
      heartbeat?.detach(sessionId);
    },
    report: (sessionId, content) => {
      // A short turn in the person's own chat: no thinking, and no tool runs
      // without asking. It waits for a turn already running there.
      whenIdle(sessionId, () => {
        try {
          const { turn } = store.createTurn(sessionId, content, "deny", false, false);
          void queueTurn(turn, inferenceIn(sessionId, false));
        } catch (error) { console.warn(`Couldn't report the Drive mission: ${error instanceof Error ? error.message : error}`); }
      });
    },
    turn: (turnId) => store.getTurn(turnId),
    cancel: (turnId) => {
      const controller = activeControllers.get(turnId);
      if (!controller) return;
      store.cancelTurn(turnId);
      controller.abort(new DOMException("Turn cancelled", "AbortError"));
      permissions.cancelTurn(turnId, controller.signal.reason);
      questions.cancelTurn(turnId, controller.signal.reason);
    },
    commands: (sessionId) => store.commandsForSession(sessionId),
    waiting: (sessionId) => permissions.waitingIn(sessionId) || questions.waitingIn(store.activeTurnIds(sessionId)),
    activity: (turnId) => {
      const rows = store.database.query("SELECT payload FROM events WHERE turn_id = ? AND type = 'tool.call_requested' ORDER BY id DESC").all(turnId) as { payload: string }[];
      let last: string | null = null;
      try {
        const payload = JSON.parse(rows[0]?.payload ?? "null") as { name?: string; arguments?: string } | null;
        if (payload?.name) {
          const args = JSON.parse(payload.arguments || "{}") as Record<string, unknown>;
          const detail = Array.isArray(args.argv) ? args.argv.join(" ") : String(args.path ?? args.query ?? "");
          last = `${payload.name}${detail ? ` ${detail}` : ""}`.slice(0, 120);
        }
      } catch { /* a partial call */ }
      return { steps: rows.length, last };
    },
    settled: (fix, before) => calibrationLog.settle(fix, before, fix.turnId
      ? store.database.query("SELECT provider, model FROM provider_calls WHERE turn_id = ? ORDER BY rowid LIMIT 1").get(fix.turnId) as { provider: string; model: string } | null
      : null),
  });
  const replay = new SessionReplay(store);
  const pullRequests = new SessionPullRequests();
  const processor: TurnProcessor = options.processor ?? new PlaceholderTurnProcessor();
  const allowlist = new ConfigAllowlist(options.allowlistPath ?? null);
  const invalidRules = allowlist.invalidEntries();
  if (invalidRules.length > 0) {
    console.warn(`Ignoring ${invalidRules.length} invalid permissions.allow entr${invalidRules.length === 1 ? "y" : "ies"}: ${invalidRules.join(", ")}`);
  }
  const uploads = new Map<string, { sessionId: string; data: Buffer; mimeType: string; attachment: TurnAttachment }>();
  const permissions = new PermissionBroker(allowlist, (sessionId) => store.isSessionAutoApprove(sessionId), (sessionId) => store.isSessionAcceptEdits(sessionId));
  const questions = new QuestionBroker(options.questionTimeoutMs);
  const inferenceSlots = options.inferenceSlots ?? 1;
  const primarySlots = options.providerInferenceSlots?.[processor.providerId] ?? inferenceSlots;
  const runtimeProfile = processor.runtimeStatus?.().profile;
  if (runtimeProfileRequiresSingleInferenceSlot(runtimeProfile) && primarySlots !== 1) {
    store.close();
    throw new Error(`The ${runtimeProfile} runtime profile requires one inference slot`);
  }
  // Models a sub-agent can run on, and your agent tools (agent-cli.ts) as
  // `agent:<id>`, read-only.
  // Which agents you let work, and where (agent-choice.ts, pass 206 A).
  const agentChoice = new AgentChoice(join(dirname(options.databasePath), "agent-choice.json"));
  const subagentModels = () => [...processor.availableModels?.() ?? [{ id: processor.modelId, provider: processor.providerId }],
    ...(cliSubagentsOn ? agentCli.agents().filter((agent) => agentChoice.allows(agent.id)) : []).map((agent) => ({ id: agent.model, provider: `${agent.name} on this machine` }))];
  // Under `bun test`, only a test that brings its own agent tools gets them,
  // so a Claude Code installed on the machine never runs in a test.
  const cliSubagentsOn = Boolean(options.agentCli) || process.env.NODE_ENV !== "test";
  const scheduler = new InferenceSchedulers(new InferenceScheduler(primarySlots), processor.providerId, options.providerInferenceSlots, inferenceSlots);
  const tools = new ToolRegistry();
  const pendingCompactions = new Map<string, { instructions: string; inference: TurnInference }>();
  tools.register({
    definition: {
      name: "compact_session",
      description: "Request compaction of the current session after this turn completes successfully. Use when the user asks to compact the conversation. Summarizes older context, retains recent turns and preserves the full transcript in History. This schedules compaction; it does not mean compaction has finished. Finish this turn with a short acknowledgment. Optional instructions identify facts to preserve.",
      inputSchema: { type: "object", properties: { instructions: { type: "string", maxLength: 4000 } }, additionalProperties: false },
    },
    writes: true,
    permission: () => null,
    async execute(input, context) {
      const body = parseCompactSessionRequest(input);
      context.signal.throwIfAborted();
      const turn = context.turnId ? store.getTurn(context.turnId) : undefined;
      if (!turn || turn.sessionId !== context.sessionId || turn.status !== "running" || turn.kind === "compaction")
        throw new Error("Compaction requires the current running conversation turn");
      if (!pendingCompactions.has(turn.id)) pendingCompactions.set(turn.id, {
        instructions: body.instructions ?? "", inference: inferenceIn(context.sessionId, false),
      });
      return JSON.stringify({ status: "scheduled", message: "Compaction will run after this turn completes successfully. Full transcript remains in History." });
    },
  });
  if (options.providerVision || options.images?.model || Object.keys(options.mcpServers ?? {}).length) {
    tools.register(viewImageTool());
    if (options.windowCapture || windowCaptureSupported()) tools.register(captureWindowTool(options.windowCapture, (sessionId) => store.windowCaptures(sessionId, CHANGING_STEPS)));
  }
  if (options.images?.url && options.images.model) tools.register(imageGenerationTool(options.images, store));
  // Pages are looked at after each save when the desktop app is there to render them.
  const askLimits = new AskLimits();
  const lookWith = options.foundryLook === undefined ? lookCommand() : null;
  const look = options.foundryLook ?? (lookWith ? electronLook(lookWith) : undefined), looks = new Map<string, number>();
  tools.register(useSkillTool());
  // Search the web and read pages: in every chat, projectless ones too.
  if (options.web !== false) { tools.register(webSearchTool()); tools.register(webFetchTool()); }
  // "Always …": a standing rule, saved to the project's DEMESNE.md.
  tools.register(rememberTool((id) => { const found = store.getFoundryArtifact(id); return found ? { title: found.title, source: found.source } : null; }));
  // "Every morning, check my PRs": a routine made from the chat, in its project.
  let routinesRef: Routines | undefined;
  tools.register(routineTool(() => routinesRef, (context) => {
    const root = context.sessionId ? store.getSession(context.sessionId)?.workspace?.root : undefined;
    try { return root && workspaceTrust.isTrusted(canonicalWorkspace(root)) ? canonicalWorkspace(root) : null; } catch { return null; }
  }));
  // Run some tests, get back only the failures.
  tools.register(runTestsTool());
  // The plan checklist the chat shows as a ribbon on a turn of several steps.
  tools.register(updatePlanTool());
  // GitHub through your gh login: a PR with its checks and open review comments, a check's log, a reply.
  if (options.github !== false) {
    for (const tool of githubTools()) tools.register(tool);
    tools.register(shipTool());
  }
  tools.register(foundrySaveTool(store, look, looks));
  tools.register(foundryReadTool(store, look));
  tools.register(foundryEditTool(store, look, looks));
  // Trying a page needs the app that renders it, like the look.
  const tryer = options.foundryTry ?? (lookWith ? electronTry(lookWith) : undefined);
  if (tryer) tools.register(foundryTryTool(store, tryer));
  const comparisonProof = new ComparisonProof(store, look, tryer);
  tools.register(comparisonProof.tool());
  // Built like the mockup (pass 241 A): a build beside the option it follows.
  tools.register(foundryBuiltTool(store, look));
  // Seeing the app being built: the same hidden window, opened on a local address.
  const pageLook = options.pageLook ?? (lookWith ? electronPageLook(lookWith) : undefined);
  if (pageLook) tools.register(lookAtPageTool(pageLook));
  // Its sign-ins are kept per project, beside the database (pass 248 D).
  const ownBrowser = options.browser === undefined && lookWith ? electronBrowser(lookWith, join(dirname(options.databasePath), "browser-profile"), options.desktopBrowser) : null;
  const browser = options.browser === false ? null : options.browser ?? ownBrowser;
  const signinRecord = new SigninRecord(join(dirname(options.databasePath), "browser-signins.json"));
  const handovers = new BrowserHandovers();
  // How each browser step looked just after it, for the replay in the split (pass 289, 8).
  const browserReplays = new BrowserReplays();
  if (browser) tools.register(browserTool(browser, undefined, undefined, handovers, (chat) => permissions.anySite(chat), browserReplays));
  // You scrolled, clicked or typed on the chat's page: it is yours, and the model's next browser step waits for you.
  if (browser && browser.frame) browser.onTaken = (chat) => { handovers.take(chat); };
  // Google's sign-in opened in your own browser: the site comes back signed in once you finish there.
  const outsideSignins = browser ? new OutsideSignins({
    sources: () => signinSources(options.signinWhere),
    sites: (from) => signinSites(from, options.signinWhere),
    bring: async (from, site, profile) => {
      const cookies = await signinCookies(from, [site], { ...(options.signinWhere ? { where: options.signinWhere } : {}), ...(options.signinKey ? { key: options.signinKey } : {}) });
      if (!cookies.length) return 0;
      const reply = await browser("signins", { action: "cookies_set", profile, cookies }, AbortSignal.timeout(20_000));
      if (!reply || typeof reply.error === "string") throw new Error(String(reply?.error ?? "The browser did not answer"));
      signinRecord.add(profile, from, [site]);
      return Number(reply.set) || cookies.length;
    },
    reload: async (chat) => { await browser(chat, { action: "reload" }, AbortSignal.timeout(20_000)); },
  }) : null;
  // Where the chats' browsers have been, for the address bar (pass 289, 6).
  const browserHistory = new BrowserHistory(options.browser === undefined || options.browser ? join(dirname(options.databasePath), "browser-history.json") : null);
  if (browser && browser.frame) browser.onVisit = (chat, url, title, by) => browserHistory.add(chat, url, title, by);
  if (browser && browser.frame && outsideSignins) browser.onOutside = (chat, site) => outsideSignins.start(chat, site, browserProfile(store.getSession(chat)?.workspace?.root));
  // Open it behind Demesne, and show it on the right (pass 210 A).
  if (options.openShow !== false) { tools.register(openTool()); tools.register(showTool(pageLook)); }
  // Using an app on the Mac (pass 283): asked per app, Esc stops the turn.
  const computer = options.computer === false ? null : options.computer ?? (process.platform === "darwin" && options.openShow !== false ? macComputer() : null);
  if (computer) tools.register(computerTool(computer, {
    turnActive: (turnId) => activeControllers.has(turnId),
    stopTurn: (turnId) => {
      const controller = activeControllers.get(turnId);
      if (!controller) return;
      store.cancelTurn(turnId);
      controller.abort(new DOMException("Stopped with Esc", "AbortError"));
      permissions.cancelTurn(turnId, controller.signal.reason);
      questions.cancelTurn(turnId, controller.signal.reason);
    },
  }));
  // The assistant's shared folders: a tool to read them, and a search index
  // over them, brought up to date at start and every ten minutes.
  let personalIndex: PersonalIndex | undefined;
  let personalIndexTimer: ReturnType<typeof setInterval> | undefined;
  const personalIndexing = new AbortController();
  if (Object.keys(options.assistantFolders ?? {}).length) {
    tools.register(personalFilesTool(options.assistantFolders!));
    const index = personalIndex = new PersonalIndex(join(dirname(options.databasePath), "personal-index.sqlite"), options.assistantFolders!);
    let updating: Promise<unknown> | undefined;
    tools.register(searchPersonalFilesTool(index, () => updating));
    const update = () => {
      updating ??= index.update(personalIndexing.signal)
        .catch((error) => { if (!personalIndexing.signal.aborted) console.warn("Indexing the assistant's folders failed", error); })
        .finally(() => { updating = undefined; });
      return updating;
    };
    void update();
    personalIndexTimer = setInterval(update, 10 * 60_000);
    personalIndexTimer.unref?.();
  }
  if (options.phone) tools.register(notifyPhoneTool(options.phone));
  // Its own notes, in its own folder; offered only in its chat.
  if (options.assistantHome) tools.register(assistantNotesTool());
  const mcp = new McpManager({
    servers: options.mcpServers ?? {},
    log: (message) => console.warn(message),
  });
  const mcpReady = mcp.serverCount > 0
    ? mcp.start(tools).catch((error) => {
        console.warn("MCP startup failed", error);
      })
    : Promise.resolve();
  const commands=new CommandMonitor(store);
  // Claude Code chats reach the computer tool through a local MCP address
  // (computer-bridge.ts); each call is a step of that chat's turn.
  const bridge = computer && options.selfUrl ? new ComputerBridge({
    definition: () => tools.get(COMPUTER)?.definition ?? null,
    turnOf: (chatId) => [...activeControllers.keys()].find((turnId) => store.getTurn(turnId)?.sessionId === chatId) ?? null,
    run: (turnId, name, args, signal) => engine.runBridged(turnId, name, args, signal),
  }, options.selfUrl) : null;
  const agentCli = new AgentCli(dirname(options.databasePath), { ...options.agentCli, ...(bridge ? { bridge: (chatId: string) => bridge.forChat(chatId) } : {}) });
  // Hand-offs (handoff.ts): a change one of your agent tools makes in its
  // own worktree, beside Drive's, until you bring it in or discard it.
  const subagentBook = new RouteBook(join(dirname(options.databasePath), "subagent-route.json"));
  const handoffs = new Handoffs(join(dirname(options.databasePath), "handoffs.json"), options.worktreeRoot ?? join(dirname(dirname(options.databasePath)), ".demesne-worktrees"),
    (agent, prompt, cwd, resume, signal, step) => agentCli.edit(agent, prompt, cwd, resume, signal, step));
  /// Codex's models on Demesne's own Codex plan, for its model picker
  /// (best effort: none when the plan can't be listed in a few seconds).
  const codexPlan = async (agent: string): Promise<string[]> => {
    if (agent !== "codex") return [];
    try {
      const models = await Promise.race([processor.listModels(AbortSignal.timeout(3_000)), new Promise<never>((_, reject) => setTimeout(() => reject(new Error("slow")), 3_000))]);
      return models.filter((model) => model.id.startsWith("codex/")).map((model) => model.id.slice("codex/".length));
    } catch { return []; }
  };
  const isAgentChat = (sessionId: string) => agentIdOf(store.getSession(sessionId)?.preferredModel) !== null;
  /// Turns that answer Heartbeat mail, so the agent's post says so.
  const mailTurns = new Map<string, AgentId | null>();
  const heartbeatClient = new HeartbeatClient(options.heartbeat?.socket ?? heartbeatSocketPath());
  const heartbeat = heartbeatEnabled(options.heartbeat, heartbeatClient) ? new HeartbeatBridge({
    client: heartbeatClient,
    startTurn: (sessionId, content) => {
      // Mail runs on Auto, like a Drive mission: nobody is at the window to
      // approve, and a turn that waits never answers the sender.
      const { turn } = store.createTurn(sessionId, content, "allow");
      // Who sent it, when it came from another agent (for "a helping hand").
      const senders = (parseMailTurn(content)?.messages ?? []).map((message) => heartbeat?.sessionOf(message.from) ?? null);
      mailTurns.set(turn.id, senders.map((id) => id ? agentIdOf(store.getSession(id)?.preferredModel) : null).find(Boolean) ?? null);
      return { turnId: turn.id, done: queueTurn(turn, inferenceIn(sessionId, undefined)) };
    },
    // An agent tool's chat answers its mail by itself: the answer goes back.
    answersMail: isAgentChat,
    agentOf: (sessionId) => agentIdOf(store.getSession(sessionId)?.preferredModel),
    answerOf: (turnId) => {
      const turn = store.getTurn(turnId);
      if (turn?.status !== "completed") return null;
      const answer = store.getTurnModelMessages(turn.sessionId, turnId).filter((message) => message.role === "assistant")
        .map((message) => typeof message.content === "string" ? message.content : "").filter(Boolean).at(-1);
      return answer?.trim() || null;
    },
    waitForIdle: (sessionId) => new Promise((resolve) => {
      const active = () => store.getSession(sessionId)?.turns.some((turn) => turn.status === "queued" || turn.status === "running") ?? false;
      if (!active()) return resolve();
      const unsubscribe = hub.subscribe(sessionId, () => { if (!active()) { unsubscribe(); resolve(); } });
    }),
    log: (message) => console.warn(message),
  }) : null;
  if (heartbeat) {
    // Agent tools' chats hold their addresses from the start, so mail
    // reaches them (and wakes them) without anyone opening them first.
    for (const session of store.listSessions(500)) {
      if (session.workspace && isAgentChat(session.id)) void heartbeat.attach(session.id, session.workspace.root).catch(() => {});
    }
    const tool = heartbeatTool(heartbeat);
    tools.register({ ...tool, execute: (input, context) => {
      if (context.sessionId && driveFixes.isThread(context.sessionId)) throw new Error("Threads aren't on Heartbeat; report to the orchestrator instead.");
      return tool.execute(input, context);
    } });
  }
  const keepEdits = new KeepEdits(join(dirname(options.databasePath), "keep"));
  const sources = new SourceStore(join(dirname(options.databasePath), "sources"));
  // Demesne's own data and config stay out of a home-folder chat's file tools.
  const plainRoot = options.plainChatsHome;
  if (plainRoot) openHomeForChats(plainRoot, [realpathSync(dirname(options.databasePath)), join(plainRoot, ".demesne"), ...(options.allowlistPath ? [options.allowlistPath] : [])]);
  const engine = new AgentEngine(
    store,
    tools,
    permissions,
    scheduler,
    options.systemPrompt,
    options.contextPlanner,
    {
      comparisonProof,
      providerFirstEventTimeoutMs: options.providerFirstEventTimeoutMs,
      providerRequestTimeoutMs: options.providerRequestTimeoutMs,
      providerEventLimit: options.providerEventLimit,
      providerVision: options.providerVision,
      deferTools: options.deferTools,
      nameChats: options.nameChats,
      ...(plainRoot ? { plainRoot } : {}),
      ...(options.now ? { now: options.now } : {}),
      questions,
      themes,
      commands,
      inferenceFor: (model, thinkingEnabled, light) => snapshotTurnInference(processor, thinkingEnabled, { model, ...(light ? { light } : {}) }),
      fallbackInference: (current, tried) => processor.createFallbackInference?.(current.thinkingEnabled, tried) ?? null,
      subagentModels: () => subagentModels(),
      cliSubagents: cliSubagentsOn ? {
        available: (root) => agentChoice.filter(agentCli.agents().map((agent) => agent.id), root),
        run: (id, prompt, cwd, signal, step, web) => agentCli.subagent(id, prompt, cwd, signal, step, web),
        book: subagentBook,
      } : undefined,
      handoffs: cliSubagentsOn ? {
        available: (root) => agentChoice.filter(agentCli.agents().map((agent) => agent.id), root),
        offer: (root) => !root.split(/[\\/]/).includes(".demesne-worktrees") && !inDriveWorktree(root),
        book: subagentBook,
        store: handoffs,
      } : undefined,
      sessionTools: new SessionToolStore(join(dirname(options.databasePath), "session-tools")),
      keepEdits,
      sources,
      sessionContext: (sessionId: string) => [driveInChat(sessionId), heartbeat?.context(sessionId)].filter(Boolean).join("\n") || null,
      assistantChat: (sessionId: string) => sessionId === assistantChat.existing(),
      hiddenTools: (sessionId: string) => driveFixes.isThread(sessionId) ? THREAD_HIDDEN_TOOLS : null,
      mayAsk: (sessionId: string) => driveFixes.isThread(sessionId),
      lateAnswers: (sessionId: string, turnId: string, texts: string[]) => void answerTurn(sessionId, turnId, texts.join("\n"), undefined),
      ...(heartbeat ? { agentsIn: (workspaceRoot: string) => heartbeat.agentsIn(workspaceRoot) } : {}),
      ...options.agent,
    },
  );
  // Agent socials (socials.ts): the agents post about the day you have
  // together, written by the default model with thinking off.
  const socials = options.socials ? new SocialFeed(join(dirname(options.databasePath), "socials.json"), {
    agents: () => agentChoice.filter(agentCli.agents().map((agent) => agent.id)),
    // Pictures of their day (social-pictures.ts), from the [images] model.
    picture: options.images ? pictureMaker(options.images, { facePng: (svg) => svgToPng(svg, 512), shrink: (data) => feedPicture(data, 768) }) : null,
    // The Friday reel's opening clip (social-reel.ts), from the video model.
    clip: options.images ? clipMaker(options.images, { png: (svg, width, height) => svgToPng(svg, width, height) }) : null,
    // A screenshot you share keeps enough width to read.
    shrink: (data) => feedPicture(data, 1280),
    // Your chats for the good morning and good night posts: named ones you
    // were at, not the assistant, threads or Drive's worktrees.
    dayFacts: () => {
      const now = Date.now(), midnight = new Date(); midnight.setHours(0, 0, 0, 0);
      const chats = store.listSessions(200).filter((session) => session.title && session.title !== "New chat" && session.id !== assistantChat.existing()
        && !driveFixes.isThread(session.id) && !(session.workspace && inDriveWorktree(session.workspace.root)));
      const where = (session: { title: string; workspace: { root: string } | null }) => session.workspace ? `${session.title} (${session.workspace.root.split(/[\\/]/).at(-1)})` : session.title;
      return {
        recent: chats.filter((session) => now - Date.parse(session.updatedAt) < 36 * 3_600_000).slice(0, 12).map(where),
        today: chats.filter((session) => Date.parse(session.updatedAt) >= midnight.getTime()).slice(0, 12).map(where),
      };
    },
    write: async (messages) => {
      const inference = snapshotTurnInference(processor, false, { light: true });
      const leaseId = `socials:${randomUUID()}`;
      const lease = await scheduler.for(inference.providerId).acquire(leaseId, new AbortController().signal);
      try { return await writeOnce((items, signal) => inference.stream(items, [], signal), messages); } finally { lease.release(); }
    },
  }) : null;
  /// A finished turn the feed hears about: an agent's turn is its post, and
  /// a chat of yours (one you were at, not Drive, a routine or a thread) is a moment.
  function noteSocial(turnId: string) {
    const turn = store.getTurn(turnId);
    const session = turn && store.getSession(turn.sessionId);
    const mail = mailTurns.has(turnId), from = mailTurns.get(turnId) ?? null;
    mailTurns.delete(turnId);
    if (!socials || !turn || !session || turn.status !== "completed" || turn.kind || turn.fromDrive || turn.fromRoutine) return;
    if (session.id === assistantChat.existing() || driveFixes.isThread(session.id)) return;
    const workspace = session.workspace?.root ?? null;
    const agent = agentIdOf(session.preferredModel);
    if (agent) {
      const answered = store.getTurnModelMessages(session.id, turnId).filter((message) => message.role === "assistant")
        .map((message) => typeof message.content === "string" ? message.content : "").filter(Boolean).at(-1) ?? "";
      socials.noteStory(agent, mail ? "mail" : "done", { title: mail ? mailWords(turn.content) : askedOf(turn.content), sessionId: session.id, workspace, happy: /\bmerged\b/i.test(answered), from, files: editedFiles(store.turnReasoning(turnId)) });
      void socials.noteAgentTurn(agent, { kind: mail ? "mail" : "work", label: session.title, sessionId: session.id, workspace }, turn.content, answered).catch(() => {});
    } else if (turn.permissionMode === "ask" && workspace && !inDriveWorktree(workspace)) {
      // Named a beat later (chat-name.ts), so the moment reads the chat's name.
      setTimeout(() => { const title = store.getSession(session.id)?.title ?? session.title; void socials.noteMoment(session.id, title, workspace).catch(() => {}); }, 25_000).unref?.();
    }
  }
  /// What mail asked, in its own words.
  const mailWords = (content: string) => parseMailTurn(content)?.messages[0]?.text ?? askedOf(content);
  /// The files an agent tool changed in a turn: its "Edited <path>" steps (agent-cli.ts).
  const editedFiles = (steps: string) => [...new Set([...steps.matchAll(/^Edited (\S.*)$/gm)].map((match) => match[1]!.trim()).filter((path) => path !== "a file"))];
  /// What a turn asked, as a story's few words: its first line.
  const askedOf = (content: string) => content.split("\n").map((line) => line.trim()).find(Boolean)?.replace(/[.!?]+$/, "") ?? "";
  /// An agent's chat started or got stuck: a story (pass 141), no model call.
  function storyOf(turn: Turn, kind: "start" | "failed") {
    if (!socials || turn.kind || turn.fromDrive || turn.fromRoutine) return;
    const session = store.getSession(turn.sessionId);
    const agent = session && agentIdOf(session.preferredModel);
    if (agent) socials.noteStory(agent, kind, { title: askedOf(turn.content), sessionId: session.id, workspace: session.workspace?.root ?? null });
  }
  const activeTurns = new Set<Promise<void>>();
  const compactor = new SessionCompactor(store, scheduler, tools, options, (sessionId) => sessionId !== assistantChat.existing(), keepEdits);
  const activeControllers = new Map<string, AbortController>();
  const activeStreamClosers = new Set<() => void>();
  const driveLifecycle = new AbortController();
  // Drive on its own, once turned on: a quiet project's top idea runs in a worktree.
  const driveAuto = new DriveAutoRuns(join(dirname(options.databasePath), "drive-auto.json"), {
    workspaces: () => (store.database.query("SELECT root FROM workspaces").all() as { root: string }[]).map((row) => row.root),
    trusted: (workspace) => workspaceTrust.isTrusted(workspace),
    lastActivity: (workspace) => {
      const row = store.database.query(`SELECT SUM(t.status IN ('queued', 'running')) AS active, MAX(COALESCE(t.completed_at, t.created_at)) AS last
        FROM turns t JOIN sessions s ON s.id = t.session_id JOIN workspaces w ON w.id = s.workspace_id WHERE w.root = ?`).get(workspace) as { active: number | null; last: string | null } | null;
      return !row?.last || row.active ? null : Date.parse(row.last);
    },
    busy: (workspace) => driveFixes.working(workspace),
    ideas: (workspace) => {
      const cached = driveNextCache.read(workspace);
      return cached && { ...cached, proposals: applyCalibration(cached.proposals, calibrationLog.calibration(workspace)) };
    },
    start: (request) => { driveFixes.startAway(request); },
    planUsed: () => {
      const limits = processor.planLimits?.().find((item) => item.provider === processor.providerId);
      return limits ? planUsed(limits)?.window.usedPercent ?? null : null;
    },
  });
  const driveAutoTimer = setInterval(() => { try { driveAuto.tick(); } catch { /* the next minute tries again */ } }, 60_000);
  driveAutoTimer.unref?.();
  // The assistant's one chat, in its own folder once you trust that folder.
  const assistantChat = new AssistantChat(join(dirname(options.databasePath), "assistant.json"), store, () => {
    if (!options.assistantHome) return undefined;
    try { const home = canonicalWorkspace(options.assistantHome); return workspaceTrust.isTrusted(home) ? home : undefined; }
    catch { return undefined; }
  });
  // Routines: chats that start on their own at their time, with or without a window.
  const routines = new Routines(join(dirname(options.databasePath), "routines.json"), {
    trusted: (workspace) => workspaceTrust.isTrusted(workspace),
    start: (routine) => {
      const title = routine.prompt.length > 60 ? `${routine.prompt.slice(0, 57).trimEnd()}…` : routine.prompt;
      // The assistant's routines are one more turn in its chat, marked as
      // the routine's; while that chat is busy, the next minute tries again.
      const assistantId = routine.assistant ? assistantChat.id() : null;
      const workspace = assistantId ? store.getSession(assistantId)?.workspace?.root : routine.workspace ? canonicalWorkspace(routine.workspace) : undefined;
      const sessionId = assistantId ?? store.createSession(title, workspace).session.id;
      // Nobody is at the window to approve, so a project's routine runs on
      // Auto, like a Drive mission; a plain chat has no tools to approve.
      const { turn } = store.createTurn(sessionId, routine.prompt, workspace ? "allow" : "deny", false, false, "chat", [], false, assistantId ? title : undefined);
      const run = queueTurn(turn, inferenceIn(sessionId, false));
      // With a phone set up, the answer goes there: a routine runs because
      // you aren't looking at the window.
      const phone = options.phone;
      if (phone) void run.then(async () => {
        const done = store.getTurn(turn.id);
        const message = done && routineMessage(title, done.status, done.responseText, sessionId);
        if (message) await phone.send(message);
      }).catch((error) => console.warn("Couldn't send a routine's answer to the phone", error));
      return sessionId;
    },
  });
  routinesRef = routines;
  const routinesTimer = setInterval(() => { try { routines.tick(); } catch { /* the next minute tries again */ } }, 60_000);
  // The feed's good morning and good night posts, checked once a minute.
  // And from Friday 5 pm, the week's reel.
  const socialsTimer = socials ? setInterval(() => { socials.tellArc(); void socials.tick().catch(() => {}); void socials.weekReel().catch(() => {}); void socials.sleep().catch(() => {}); void socials.checkup().catch(() => {}); }, 60_000) : undefined;
  socialsTimer?.unref?.();
  routinesTimer.unref?.();
  // Every chat in a project is told what Drive has and is doing; Drive's
  // own sessions in its worktrees are not.
  const driveWorktrees = options.worktreeRoot ?? join(dirname(dirname(options.databasePath)), ".demesne-worktrees");
  // The folders you said you trust, as Settings lists them: real projects
  // only. Drive's worktrees (wherever they were made), folders that are gone,
  // and throwaway temp folders stay trusted but unlisted. A daemon whose own
  // data lives in temp (a test copy) lists its temp folders too.
  const trustedRoots = () => {
    const data = dirname(options.databasePath), temp = canonicalTemp();
    const listTemp = within(data, temp);
    return workspaceTrust.list().filter((root) => !inDriveWorktree(root) && !root.split(/[\\/]/).includes(".demesne-worktrees")
      && root !== data && !root.startsWith(`${data}/`) && (listTemp || !within(root, temp)) && existsSync(root));
  };
  const inDriveWorktree = (root: string) => root === driveWorktrees || root.startsWith(`${driveWorktrees}/`);
  // The ideas a chat sees and can run: the window's order, less ones Drive has in hand.
  function chatIdeas(root: string) {
    const cached = driveNextCache.read(root);
    if (!cached) return { proposals: [], signals: [] };
    const taken = new Set(driveFixes.list(root).flatMap((fix) => (fix.proposal && !["failed", "discarded"].includes(fix.status) ? [fix.proposal.id] : [])));
    for (const item of driveFixes.away(root)?.items ?? []) if (!["skipped", "failed"].includes(item.state)) taken.add(item.proposal.id);
    return { proposals: applyCalibration(cached.proposals, calibrationLog.calibration(root)).filter((proposal) => !taken.has(proposal.id)), signals: cached.signals };
  }
  function driveInChat(sessionId: string): string | null {
    const row = store.database.query("SELECT w.root FROM sessions s JOIN workspaces w ON w.id = s.workspace_id WHERE s.id = ?").get(sessionId) as { root: string } | null;
    // The assistant's chat is told nothing of Drive, even in its own folder.
    if (!row || inDriveWorktree(row.root) || sessionId === assistantChat.existing()) return null;
    return driveContext({ auto: driveAuto.state(row.root), ideas: chatIdeas(row.root).proposals, fixes: driveFixes.list(row.root).filter((fix) => !fix.thread), away: driveFixes.away(row.root) });
  }
  tools.register(driveRunTool({
    ideas: (root) => inDriveWorktree(root) || !workspaceTrust.isTrusted(root) ? null : chatIdeas(root),
    run: (root, proposal, signals) => driveFixes.start(root, signals, proposal),
  }));
  tools.register(messageThreadTool({
    message: (from, name, text) => {
      const list = driveFixes.threads(from).filter((fix) => fix.sessionId && fix.status !== "applied" && fix.status !== "discarded");
      const wanted = name.toLowerCase();
      const fix = list.find((item) => item.id === name) ?? list.find((item) => item.title.toLowerCase() === wanted) ?? list.find((item) => item.title.toLowerCase().includes(wanted));
      if (!fix) throw new Error(list.length ? `No open thread called "${name}". Open threads: ${list.map((item) => `"${item.title}"`).join(", ")}` : "This chat has no open threads.");
      const sessionId = fix.sessionId!;
      const running = store.getSession(sessionId)?.turns.find((item) => item.status === "running");
      if (running && engine.steer(running.id, { id: randomUUID(), text })) return { title: fix.title, how: "steered" };
      // A thread that's back goes back to work: it's checked and reports again.
      if (fix.status === "ready") { driveFixes.sendBack(fix.id, text, "orchestrator"); return { title: fix.title, how: "sent" }; }
      const { turn } = store.createTurn(sessionId, text, "allow", true, false);
      void queueTurn(turn, inferenceIn(sessionId, true));
      return { title: fix.title, how: "sent" };
    },
  }));
  tools.register(startThreadsTool({
    refuse: (root, sessionId) => inDriveWorktree(root) || root.split(/[\\/]/).includes(".demesne-worktrees") ? "A thread can't start threads of its own."
      : sessionId === assistantChat.existing() ? "Threads only work inside a project."
      : !workspaceTrust.isTrusted(root) ? "Threads only work inside a project you trust." : null,
    start: (root, from, job, propose) => driveFixes.startThread(root, from, job, propose),
    replaceProposed: (from, titles) => driveFixes.dropProposed(from, titles),
  }));
  const activeDriveDecisions = new Set<Promise<unknown>>();
  const requestDrainWaiters = new Set<() => void>();
  let activeRequests = 0;
  let closing = false;
  let closePromise: Promise<void> | undefined;

  /// Each turn captures its chat's model/effort, or the daemon selection for
  /// older chats without a preference. The assistant retains its pinned model,
  /// however the picker
  /// is set. A pinned model nobody serves fails the turn rather than
  /// sending the assistant's reading elsewhere.
  function inferenceIn(sessionId: string, thinkingEnabled: boolean | undefined): TurnInference {
    const session = store.getSession(sessionId);
    // An agent tool's chat runs that tool, never a model.
    const agent = agentIdOf(session?.preferredModel);
    if (agent) return agentCli.inference(agent, sessionId, session?.workspace?.root);
    // A Claude Code or Antigravity model from the picker (pass 281) runs that tool.
    const harness = agentCli.harnessInference(session?.preferredModel ?? "", session?.preferredReasoning, sessionId, session?.workspace?.root);
    if (harness) {
      if (!agentChoice.allows(harnessOf(session!.preferredModel)!.id, session?.workspace?.root)) throw new Error(`${harness.providerId} is off in this project. Turn it on in Settings › Agents, or pick another model.`);
      return harness;
    }
    if (!options.assistantModel || sessionId !== assistantChat.existing()) {
      const hasPreference = session?.preferredModel || session?.preferredReasoning;
      return snapshotTurnInference(processor, thinkingEnabled, hasPreference ? {
        ...(session?.preferredModel ? { model: session.preferredModel } : {}),
        reasoning: session?.preferredReasoning ?? null,
      } : undefined);
    }
    try {
      return snapshotTurnInference(processor, thinkingEnabled, { model: options.assistantModel, ...(session?.preferredModel === options.assistantModel ? { reasoning: session.preferredReasoning ?? null } : {}) });
    } catch (error) {
      throw new Error(`The assistant's chat runs only on ${options.assistantModel} ([assistant] model, or the [provider] model), which no configured provider serves: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  function acceptsImageInput(inference: TurnInference): boolean {
    // Native CLI agents currently receive a plain-text prompt. Hydrating the
    // engine's messages cannot make that separate transport pass image pixels.
    return inference.external !== true && (inference.vision === true || options.providerVision === true);
  }
  function queueTurn(turn: Turn, inference: TurnInference): Promise<void> {
    const controller = new AbortController();
    activeControllers.set(turn.id, controller);
    const task = runTurn(turn, inference, controller.signal).finally(() => {
      activeTurns.delete(task);
      activeControllers.delete(turn.id);
    });
    activeTurns.add(task);
    return task;
  }

  async function runTurn(turn: Turn, inference: TurnInference, signal: AbortSignal): Promise<void> {
    try {
      // The chat's Heartbeat address, claimed before its first model request
      // so the model is told it; a slow daemon never holds the turn.
      // Threads stay off Heartbeat: they answer only to their orchestrator and you.
      const workspace = heartbeat && turn.kind !== "compaction" && !driveFixes.isThread(turn.sessionId) ? store.getSession(turn.sessionId)?.workspace?.root : undefined;
      if (workspace) await Promise.race([heartbeat!.attach(turn.sessionId, workspace), new Promise((resolve) => setTimeout(resolve, 2_000))]);
      if (turn.kind !== "compaction") storyOf(turn, "start");
      if (turn.kind === "compaction") await compactor.run(turn.id, inference, signal);
      else await engine.run(turn.id, inference, signal);
      if (turn.kind !== "compaction" && store.getTurn(turn.id)?.status === "failed") storyOf(turn, "failed");
      if (socials && turn.kind !== "compaction") noteSocial(turn.id);
    } catch (error) {
      if (signal.aborted) return;
      if (turn.kind !== "compaction") storyOf(turn, "failed");
      const detail = error instanceof Error ? error.message : "Unknown turn failure";
      const message = turn.kind === "compaction" ? `Compaction failed: ${detail}. Previous context remains active.` : detail;
      try {
        store.failTurn(turn.id, message);
      } catch (persistenceError) {
        console.error(`Could not persist failure for turn ${turn.id}`, persistenceError);
      }
    } finally {
      const pending = pendingCompactions.get(turn.id);
      pendingCompactions.delete(turn.id);
      if (pending && !signal.aborted && !closing && store.getTurn(turn.id)?.status === "completed") {
        try {
          const submitted = store.createTurn(turn.sessionId, `/compact${pending.instructions ? ` ${pending.instructions}` : ""}`, "deny", false, false, "compaction");
          queueTurn(submitted.turn, pending.inference);
        } catch (error) {
          console.error(`Could not schedule compaction after turn ${turn.id}`, error);
        }
      } else if (turn.kind !== "compaction" && !signal.aborted && !closing && turn.sessionId === assistantChat.existing()
        && store.getTurn(turn.id)?.status === "completed") {
        // The assistant's chat never ends, so it summarizes itself before it
        // fills up, while every request still only adds to the last one.
        // Compaction keeps the last two turns whole; with no more than that
        // since the last one there is nothing older to summarize.
        const state = store.getSessionState(turn.sessionId);
        const turns = state?.session.turns ?? [];
        const since = turns.length - 1 - turns.findLastIndex((entry) => entry.kind === "compaction");
        const used = state?.latestProviderCall?.usage?.inputTokens ?? state?.latestProviderCall?.contextPlan?.estimatedInputTokens;
        if (since > 2 && assistantNeedsCompaction(used, inference.contextCapacity, inference.maxOutputTokens)) {
          try {
            queueTurn(store.createTurn(turn.sessionId, "/compact", "deny", false, false, "compaction").turn, inference);
          } catch (error) {
            console.error(`Could not schedule compaction of the assistant's chat after turn ${turn.id}`, error);
          }
        }
      } else if (!turn.kind && !signal.aborted && !closing && store.getTurn(turn.id)?.status === "completed") {
        // A chat compacts itself from its turns' notes (pass 114) once it
        // fills past AUTO_COMPACT_AT of the room for input, so it never fills.
        const state = store.getSessionState(turn.sessionId);
        const turns = state?.session.turns ?? [];
        const since = turns.length - 1 - turns.findLastIndex((entry) => entry.kind === "compaction");
        const busy = turns.some((entry) => entry.id !== turn.id && (entry.status === "queued" || entry.status === "running"));
        const used = state?.latestProviderCall?.usage?.inputTokens ?? state?.latestProviderCall?.contextPlan?.estimatedInputTokens;
        const room = inference.contextCapacity && inference.maxOutputTokens ? inference.contextCapacity - inference.maxOutputTokens : 0;
        if (since > 2 && !busy && used && room > 0 && used >= room * AUTO_COMPACT_AT) {
          try {
            queueTurn(store.createTurn(turn.sessionId, "/compact", "deny", false, false, "compaction").turn, inference);
          } catch (error) {
            console.error(`Could not schedule compaction after turn ${turn.id}`, error);
          }
        } else if (since > 2 && !busy) compactWhenAway(turn.sessionId, turn.id, inference);
      }
    }
  }

  /// Compacting while you're away (pass 114): once a chat has sat idle
  /// long enough that its provider's prompt cache is cold, a chat past
  /// NOTES_FROM swaps its older turns for their notes before you come back.
  /// How long that is comes from the cache clock (cache-clock.ts): 30
  /// minutes or 12 hours on a GPT-6 model, a few minutes on others, and on a
  /// model of your own machine time alone never does it.
  const awayTimers = new Map<string, ReturnType<typeof setTimeout>>(), cacheClock = new CacheClock(store, () => (options.now?.() ?? new Date()).getTime());
  function compactWhenAway(sessionId: string, turnId: string, inference: TurnInference) {
    clearTimeout(awayTimers.get(sessionId));
    const timer = setTimeout(() => {
      awayTimers.delete(sessionId);
      if (closing) return;
      const state = store.getSessionState(sessionId);
      if (state?.session.turns.at(-1)?.id !== turnId) return;
      const used = state.latestProviderCall?.usage?.inputTokens ?? state.latestProviderCall?.contextPlan?.estimatedInputTokens;
      if (!used || !inference.contextCapacity || used < inference.contextCapacity * NOTES_FROM) return;
      try {
        queueTurn(store.createTurn(sessionId, "/compact", "deny", false, false, "compaction").turn, inference);
      } catch (error) {
        console.error(`Could not compact ${sessionId} while you were away`, error);
      }
    }, options.compactAwayMs ?? cacheClock.coldAfterMs(inference));
    timer.unref?.();
    awayTimers.set(sessionId, timer);
  }

  async function undoSession(sessionId: string, request: UndoSessionRequest): Promise<Response> {
    const target = store.undoableTurn(sessionId, request.turnId);
    if (!target) return apiError("not_found", "No reversible turn with snapshots", 404);
    const workspaceRoot = store.getSession(sessionId)?.workspace?.root;
    if (!workspaceRoot) return apiError("invalid_state", "Session has no workspace", 409);

    // Work that can edit files must settle first; summarizing the conversation
    // edits nothing, and an undo during it invalidates the stale checkpoint.
    const editing = store.getSession(sessionId)?.turns.some((turn) => turn.kind !== "compaction" && (turn.status === "running" || turn.status === "queued"));
    if (editing || commands.runningInWorkspace(workspaceRoot)) return apiError("invalid_state", "Wait for running work before undoing changes", 409);
    const requested = request.paths ? new Set(request.paths) : null;
    if (requested) {
      const known = new Set(target.files.map((file) => file.path));
      for (const path of requested) {
        if (!known.has(path)) {
          return apiError("invalid_state", `Path is not part of turn ${target.turnId.slice(0, 8)}: ${path}`, 409);
        }
      }
    }
    const selected = requested ? target.files.filter((file) => requested.has(file.path)) : target.files;
    if (selected.length === 0) return apiError("invalid_state", "No matching files to revert", 409);

    const prepared: Array<{ file: (typeof selected)[number]; absolute: string; current: Uint8Array | null }> = [];
    try {
      for (const file of [...selected].reverse()) {
        if (file.postExisted === null || file.postExisted === undefined) {
          return apiError("invalid_state", "Snapshot predates conflict-safe undo", 409);
        }
        const absolute = resolveWorkspacePath(workspaceRoot, file.path, true, true);
        const exists = existsSync(absolute);
        if (exists !== file.postExisted) return apiError("conflict", `Workspace changed at ${file.path}; undo refused`, 409);
        let current: Uint8Array | null = null;
        if (exists) {
          const stat = lstatSync(absolute);
          if (!stat.isFile() || stat.nlink > 1) return apiError("conflict", `Workspace changed at ${file.path}; undo refused`, 409);
          current = new Uint8Array(readFileSync(absolute));
          if (!file.postHash || hashBytes(current) !== file.postHash) {
            return apiError("conflict", `Workspace changed at ${file.path}; undo refused`, 409);
          }
        }
        prepared.push({ file, absolute, current });
      }
    } catch {
      return apiError("conflict", "Workspace boundary changed; undo refused", 409);
    }

    const applied: typeof prepared = [];
    try {
      for (const entry of prepared) {
        restoreFile(entry.absolute, entry.file.existed ? entry.file.data : null);
        applied.push(entry);
      }
    } catch (error) {
      console.error("Undo failed; restoring post-turn state", error);
      for (const entry of [...applied].reverse()) {
        try { restoreFile(entry.absolute, entry.current); } catch (rollbackError) {
          console.error("Undo rollback failed for", entry.absolute, rollbackError);
        }
      }
      return apiError("invalid_state", "Undo could not be completed", 409);
    }
    const reverted = prepared.map((entry) => entry.file.path);
    commands.invalidate(workspaceRoot);
    const { event, complete } = store.markTurnReverted(sessionId, target.turnId, reverted);
    const response: UndoTurnResponse = { turnId: target.turnId, files: reverted, complete };
    return json({ ...response, eventId: event.eventId });
  }

  /// Rewind: every file edited after the cut goes back to how it was there,
  /// but only if nobody changed it since; then the model forgets the rest.
  async function rewindSession(sessionId: string, request: RewindSessionRequest): Promise<Response> {
    const session = store.getSession(sessionId);
    const workspaceRoot = session?.workspace?.root;
    if (!session || !workspaceRoot) return apiError("invalid_state", "Session has no workspace", 409);
    if (session.turns.some((turn) => turn.status === "running" || turn.status === "queued") || commands.runningInWorkspace(workspaceRoot))
      return apiError("invalid_state", "Wait for running work before rewinding", 409);
    let cut;
    try { cut = store.rewindCut(sessionId, request.turnId, request.toolCallId); } catch (error) {
      if (error instanceof InvalidStateError) return apiError("invalid_state", error.message, 409);
      if (error instanceof NotFoundError) return apiError("not_found", error.message, 404);
      throw error;
    }
    if (store.contextStartMessageId(sessionId) > cut.cutMessageId + 1)
      return apiError("invalid_state", "Rewind can't reach back past the conversation's summary", 409);
    const later = store.rewindableChanges(sessionId, cut.cutEventId);
    const files = new Map<string, { before: string | null; after: string | null }>();
    for (const change of later.flatMap((tool) => tool.changes)) {
      if (change.unavailable) return apiError("invalid_state", `Rewind can't put back ${change.path}: ${change.unavailable}`, 409);
      const before = change.beforeExists ? change.before : null, after = change.afterExists ? change.after : null;
      const prior = files.get(change.path);
      files.set(change.path, { before: prior ? prior.before : before, after });
    }
    const plan = [...files].filter(([, file]) => file.before !== file.after).map(([path, file]) => ({ path, before: file.before, after: file.after }));
    const failed = swapFiles(workspaceRoot, plan.map((file) => ({ path: file.path, expect: file.after, put: file.before })));
    if (failed) return apiError("conflict", failed, 409);
    commands.invalidate(workspaceRoot);
    const ran = later.filter((tool) => tool.name === "run_command").length;
    const { rewind, event } = store.recordRewind(sessionId, cut, plan, ran);
    const response: RewindResponse = { rewindId: rewind.id, files: plan.map((file) => file.path), commands: ran };
    return json({ ...response, eventId: event.eventId });
  }

  /// Runs `start` once the chat has no turn queued or running.
  function whenIdle(sessionId: string, start: () => void): void {
    const busy = () => store.getSession(sessionId)?.turns.some((turn) => turn.status === "queued" || turn.status === "running") ?? false;
    if (closing || !store.getSession(sessionId)) return;
    if (!busy()) return start();
    const unsubscribe = hub.subscribe(sessionId, () => {
      if (busy()) return;
      unsubscribe(); whenIdle(sessionId, start);
    });
  }

  /// An open question's answer: the chat's running turn reads it after its
  /// current step; with nothing running, it starts the next turn.
  function deliverAnswer(state: QuestionState, inference: TurnInference | undefined): { turnId?: string; eventId?: number } {
    const text = state.questions.map((q, index) => `Answer to your question "${q.question}": ${state.answers[index]?.answer ?? "skipped, no preference given"}`).join("\n");
    const running = store.getSession(state.sessionId)?.turns.find((item) => item.status === "running");
    if (running && running.kind !== "themefy" && running.kind !== "compaction" && engine.steer(running.id, { id: `answer:${state.id}`, text })) return { turnId: running.id };
    return answerTurn(state.sessionId, state.turnId, text, inference);
  }
  function answerTurn(sessionId: string, askedIn: string, text: string, inference: TurnInference | undefined): { turnId?: string; eventId?: number } {
    const asked = store.getTurn(askedIn);
    let started: { turnId?: string; eventId?: number } = {};
    whenIdle(sessionId, () => {
      try {
        const next = store.createTurn(sessionId, text, asked?.permissionMode ?? "ask", asked?.thinkingEnabled ?? undefined, asked?.planOnly ?? false);
        void queueTurn(next.turn, inference ?? inferenceIn(sessionId, asked?.thinkingEnabled ?? undefined));
        started = { turnId: next.turn.id, eventId: next.event.eventId };
      } catch (error) { console.warn(`Couldn't hand the answer to the agent: ${error instanceof Error ? error.message : error}`); }
    });
    return started;
  }

  /// Steer: the running turn reads these words after its current step.
  function steerSession(sessionId: string, request: SteerTurnRequest): Response {
    const session = store.getSession(sessionId);
    if (!session) return apiError("not_found", `Session not found: ${sessionId}`, 404);
    const turn = session.turns.find((item) => item.status === "running");
    if (!turn || turn.kind === "themefy" || turn.kind === "compaction" || !engine.steer(turn.id, request))
      return apiError("invalid_state", "Nothing is running to steer; send it as a message", 409);
    return json({ steerId: request.id, turnId: turn.id });
  }

  /// Ask again (pass 115): the chat's last message answered once more, by the
  /// model in use now. The answers share one spot and the model reads only the
  /// one left showing. Only an answer that changed no files (Rewind handles
  /// those), with no images, and nothing working.
  function askAgain(sessionId: string, turnId: string): Response {
    const session = store.getSession(sessionId);
    if (!session) return apiError("not_found", `Session not found: ${sessionId}`, 404);
    if (session.turns.some((turn) => turn.status === "running" || turn.status === "queued")) return apiError("invalid_state", "Wait for the running turn before asking again", 409);
    const turn = session.turns.find((item) => item.id === turnId);
    if (!turn) return apiError("not_found", `Turn not found: ${turnId}`, 404);
    const group = store.turnVersionGroup(sessionId, turnId);
    const last = session.turns.filter((item) => !item.kind).at(-1);
    if (turn.kind || !last || !group.turnIds.includes(last.id)) return apiError("invalid_state", "Only the chat's last message can be asked again", 409);
    if (turn.attachments?.length) return apiError("invalid_state", "A message with images can't be asked again yet", 409);
    if (group.turnIds.some((id) => store.turnChangedFiles(id))) return apiError("invalid_state", "This answer changed files; rewind to ask again", 409);
    let inference: TurnInference;
    try { inference = inferenceIn(sessionId, turn.thinkingEnabled ?? undefined); }
    catch (error) { return apiError("not_supported", error instanceof Error ? error.message : String(error), 400); }
    const { turn: next, event } = store.createTurn(sessionId, turn.content, turn.permissionMode, turn.thinkingEnabled ?? undefined, turn.planOnly ?? false);
    store.recordTurnVersion(sessionId, turnId, next.id);
    queueTurn(next, inference);
    const response: SubmitTurnResponse = { turn: next, eventId: event.eventId };
    return json(response, 202);
  }

  /// Leave another answer showing: the chat goes on from it.
  function chooseVersion(sessionId: string, turnId: string): Response {
    const session = store.getSession(sessionId);
    if (!session) return apiError("not_found", `Session not found: ${sessionId}`, 404);
    if (session.turns.some((turn) => turn.status === "running" || turn.status === "queued")) return apiError("invalid_state", "Wait for the running turn before switching answers", 409);
    const group = store.turnVersionGroup(sessionId, turnId);
    const last = session.turns.filter((item) => !item.kind).at(-1);
    if (!last || !group.turnIds.includes(last.id)) return apiError("invalid_state", "The chat has gone on from this answer", 409);
    try { return json({ ...store.turnVersionGroup(sessionId, turnId), eventId: store.chooseTurnVersion(sessionId, turnId).eventId }); }
    catch (error) { if (error instanceof InvalidStateError) return apiError("invalid_state", error.message, 409); throw error; }
  }

  async function redoRewind(sessionId: string): Promise<Response> {
    const workspaceRoot = store.getSession(sessionId)?.workspace?.root;
    if (!workspaceRoot) return apiError("invalid_state", "Session has no workspace", 409);
    const rewind = store.redoableRewind(sessionId);
    if (!rewind) return apiError("invalid_state", "Nothing to redo", 409);
    if (commands.runningInWorkspace(workspaceRoot)) return apiError("invalid_state", "Wait for running work before redoing", 409);
    const failed = swapFiles(workspaceRoot, rewind.files.map((file) => ({ path: file.path, expect: file.before, put: file.after })));
    if (failed) return apiError("conflict", failed.replace("Rewind", "Redo"), 409);
    commands.invalidate(workspaceRoot);
    const event = store.markRewindRedone(sessionId, rewind.id);
    return json({ rewindId: rewind.id, files: rewind.files.map((file) => file.path), eventId: event.eventId });
  }

  /// Re-reads the user config and re-applies whatever can change without a
  /// restart: providers and theme. The configured system prompt, provider
  /// timeouts and inference slots are captured when the daemon starts and
  /// require a restart to change, so reload() only reports what it applies.
  async function reload(): Promise<ReloadReport> {
    let fresh: LoadedConfig;
    try {
      fresh = loadConfig({ includeProject: false, userConfigPath: options.configFile });
    } catch (error) {
      throw new Error(`Cannot reload configuration: ${error instanceof Error ? error.message : String(error)}`);
    }
    let providers: ReloadReport["providers"] = null;
    if (options.reloadProviders) {
      providers = await options.reloadProviders();
    }
    const current = themes.snapshot();
    /// `auto` is a policy resolved at startup, not a stored theme selection;
    /// only a concrete theme name that differs from the current one is re-applied.
    const configuredTheme = fresh.config.theme;
    let theme = { changed: false, selected: current.selected.name };
    if (configuredTheme && configuredTheme !== "auto" && configuredTheme !== current.selected.name) {
      themes.select(configuredTheme);
      theme = { changed: true, selected: configuredTheme };
    }
    let binaryUpdated = false;
    if (options.initialBinaryStat) {
      try {
        const currentStat = statSync(process.execPath);
        if (currentStat.mtimeMs !== options.initialBinaryStat.mtimeMs || currentStat.size !== options.initialBinaryStat.size) {
          binaryUpdated = true;
        }
      } catch { /* stat failed; treat as no change */ }
    }
    return { providers, theme, binaryUpdated, reloadedAt: new Date().toISOString() };
  }

  async function fetch(request: Request): Promise<Response> {
    if (closing) return apiError("shutting_down", "Daemon is shutting down", 503);
    activeRequests += 1;
    try {
      const url = new URL(request.url);
      const path = url.pathname.split("/").filter(Boolean);

      const authorization = request.headers.get("authorization");
      const authorized = !options.authToken || bearerMatches(authorization, options.authToken);
      if (request.method === "GET" && url.pathname === "/healthz") {
        // Without the token, only whether a daemon is up: install.sh and the
        // app's start/stop probe need no more. The model and build go to the
        // app, which sends its token; a wrong token is refused as anywhere.
        if (!authorized && authorization === null) return json({ status: "ok" });
        if (!authorized) return apiError("unauthorized", "Daemon authentication required", 401);
        return json({
          status: "ok",
          provider: processor.providerId,
          model: processor.modelId,
          ...(processor.reasoning ? { reasoning: processor.reasoning } : {}),
          // Reported so a client can show the configured window even when the
          // model server is down and /v1/models cannot be served.
          ...(processor.contextCapacity !== undefined ? { contextCapacity: processor.contextCapacity } : {}),
          ...(options.version ? { version: options.version } : {}),
          ...(options.build ? { build: options.build } : {}),
        });
      }

      // The computer bridge: its unguessable address is its key.
      if (bridge && path[0] === "v1" && path[1] === "mcp" && path.length === 3 && bridge.owns(path[2]!)) {
        return await bridge.handle(path[2]!, request, (turnId) => activeControllers.get(turnId)?.signal);
      }
      if (!authorized) {
        return apiError("unauthorized", "Daemon authentication required", 401);
      }

      if (request.method === "GET" && url.pathname === "/v1/models") {
        try {
          // Claude Code's and Antigravity's models (pass 281) list after the providers'.
          const harness = await agentCli.harnessModelsSoon((id) => agentChoice.allows(id));
          return json({ models: [...await processor.listModels(request.signal), ...harness] });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Model discovery failed";
          return apiError("provider_error", message, 502);
        }
      }

      // The model scoreboard: how each model has done on real work here.
      if (request.method === "GET" && url.pathname === "/v1/models/scoreboard") {
        const days = Number(url.searchParams.get("days") ?? 30);
        if (!Number.isInteger(days) || days < 1 || days > 365) return apiError("invalid_request", "days must be 1-365", 400);
        const workspace = url.searchParams.get("workspace") || null;
        return json({ days, workspace, models: modelScoreboard(store.database, { days, workspace, drive: calibrationLog.records(workspace), localProviders: options.localProviders }) });
      }

      if (request.method === "POST" && path.length === 5 && path[0] === "v1" && path[1] === "sessions" && path[3] === "drive" && path[4] === "facts") {
        const input = await readJson(request);
        if (!isRecord(input) || input.turnId !== undefined && typeof input.turnId !== "string" || !Array.isArray(input.paths) || input.paths.length > 128 || input.paths.some(p => typeof p !== "string" || p.length > 4096)) return apiError("invalid_request", "Expected a turn ID and up to 128 workspace paths", 400);
        return json(collectDriveFacts(store,commands,path[2]!,input.turnId as string | undefined,input.paths as string[]));
      }

      if (request.method === "POST" && url.pathname === "/v1/drive/check-in/cancel") {
        const body=await readJson(request);
        if(!isRecord(body)||typeof body.sessionId!=="string"||typeof body.turnId!=="string"||typeof body.revision!=="string"||!/^[a-f0-9]{64}$/.test(body.revision)) return apiError("invalid_request","Expected session, worker turn, and review revision",400);
        const current=store.getTurn(body.turnId);
        if(!current||current.sessionId!==body.sessionId)return apiError("not_found","Drive worker not found in session",404);
        const controller=activeControllers.get(current.id);
        if(!controller||current.status!=="running")return json({cancelled:false,reason:"Worker has already settled."});
        const {review}=collectDriveReview(store,commands,body.sessionId,body.turnId);
        if(review.waitingForHuman||review.revision!==body.revision)return json({cancelled:false,reason:"Recorded evidence changed or the worker is waiting for human input."});
        // No await between this comparison and cancellation: tools cannot
        // publish a new outcome in between the guard and the stop.
        store.cancelTurn(current.id); controller.abort(new DOMException("Drive checkpoint correction","AbortError"));
        permissions.cancelTurn(current.id,controller.signal.reason); questions.cancelTurn(current.id,controller.signal.reason);
        return json({cancelled:true});
      }

      // Drive's Next queue: ranked proposals from the workspace's signals,
      // answered from cache unless the signals changed (or force).
      if (request.method === "POST" && url.pathname === "/v1/drive/next") {
        const body = parseDriveNextRequest(await readJson(request));
        // git and gh run only in a workspace this daemon already knows.
        const known = store.database.query("SELECT 1 FROM workspaces WHERE root = ?").get(body.workspace);
        if (!known) return apiError("not_found", "Unknown workspace", 404);
        const inference = snapshotTurnInference(processor, true, { maxOutputTokens: DRIVE_THOUGHT_TOKENS, light: true });
        const contextKey = JSON.stringify([body.workspace, body.memory ?? [], inference.providerId, inference.modelId]);
        const pendingKey = `${contextKey}:${Boolean(body.force)}`;
        const pending = driveNextRuns.get(pendingKey);
        if (pending) return json(await pending);
        const run = (async () => {
          const collected = await collectSignals(store.database, body.workspace);
          const signals = collected.signals;
          const fingerprint = createHash("sha256").update(collected.fingerprint + contextKey).digest("hex").slice(0, 16);
          const cached = driveNextCache.read(body.workspace);
          const fresh = cached && cached.fingerprint === fingerprint && Date.now() - Date.parse(cached.generatedAt) < 12 * 3_600_000;
          const calibration = calibrationLog.calibration(body.workspace);
          if (cached && fresh && !body.force) return { workspace: body.workspace, ...cached, proposals: applyCalibration(cached.proposals, calibration), signals, cached: true, calibration };
          const vetoes = (body.memory ?? []).filter((item) => item.kind === "veto").map((item) => item.text.toLowerCase());
          const leaseId = `drive-next:${randomUUID()}`, slots = scheduler.for(inference.providerId);
          const lease = await slots.acquire(leaseId, AbortSignal.any([request.signal, driveLifecycle.signal]), {});
          try {
            const proposals = (await proposeNext(signals, body.memory ?? [], inference, AbortSignal.any([request.signal, driveLifecycle.signal])))
              // A vetoed proposal never returns, whatever the model says.
              .filter((item) => !vetoes.some((veto) => veto.includes(item.title.toLowerCase())));
            const value = { fingerprint, generatedAt: new Date().toISOString(), model: `${inference.providerId} / ${inference.modelId}`, proposals, signals };
            driveNextCache.write(body.workspace, value);
            return { workspace: body.workspace, ...value, proposals: applyCalibration(proposals, calibration), cached: false, calibration };
          } finally { lease.release(); }
        })();
        driveNextRuns.set(pendingKey, run);
        try { return json(await run); }
        catch (error) { return apiError("provider_error", error instanceof Error ? error.message : "Could not propose next work", 502); }
        finally { driveNextRuns.delete(pendingKey); }
      }

      // Breakage alerts: urgent signals only, no model call, cheap to poll.
      if (request.method === "POST" && url.pathname === "/v1/drive/alerts") {
        const body = parseDriveAlertsRequest(await readJson(request));
        if (!store.database.query("SELECT 1 FROM workspaces WHERE root = ?").get(body.workspace)) return apiError("not_found", "Unknown workspace", 404);
        const { signals } = await collectSignals(store.database, body.workspace, { gh: body.gh === true, urgentOnly: true });
        const response: DriveAlertsResponse = { workspace: body.workspace, signals: signals.filter((signal) => signal.urgent), checkedAt: new Date().toISOString() };
        return json(response);
      }

      // Worktree work (breakage fixes and Next proposals): list, start, and apply / open a PR / discard.
      if (request.method === "GET" && url.pathname === "/v1/drive/fixes") {
        // Threads belong to their orchestrator chat, not to Drive.
        const response: DriveFixesResponse = { fixes: driveFixes.list(url.searchParams.get("workspace") ?? "").filter((fix) => !fix.thread) };
        return json(response);
      }
      // An orchestrator chat's threads; each merges (applies) or discards like any worktree job.
      if (request.method === "GET" && url.pathname === "/v1/threads") {
        const response: DriveFixesResponse = { fixes: driveFixes.threads(url.searchParams.get("from") ?? "") };
        return json(response);
      }
      if (request.method === "POST" && url.pathname === "/v1/drive/fixes") {
        const body = parseDriveFixRequest(await readJson(request));
        if (!store.database.query("SELECT 1 FROM workspaces WHERE root = ?").get(body.workspace)) return apiError("not_found", "Unknown workspace", 404);
        if (!workspaceTrust.isTrusted(body.workspace)) return apiError("workspace_untrusted", `Do you trust the files in ${body.workspace}?`, 403);
        try { return json({ fix: await driveFixes.start(body.workspace, body.signals, body.proposal, body.mission, body.from) }, 201); }
        catch (error) { return apiError("invalid_state", error instanceof Error ? error.message : "Could not start the fix", 409); }
      }
      // Away mode: Next proposals run one after another while you're away.
      if (request.method === "GET" && url.pathname === "/v1/drive/away") {
        const response: DriveAwayResponse = { away: driveFixes.away(url.searchParams.get("workspace") ?? "") };
        return json(response);
      }
      if (request.method === "POST" && url.pathname === "/v1/drive/away") {
        const body = parseDriveAwayRequest(await readJson(request));
        if (!store.database.query("SELECT 1 FROM workspaces WHERE root = ?").get(body.workspace)) return apiError("not_found", "Unknown workspace", 404);
        if (!workspaceTrust.isTrusted(body.workspace)) return apiError("workspace_untrusted", `Do you trust the files in ${body.workspace}?`, 403);
        try { return json({ away: driveFixes.startAway(body) } satisfies DriveAwayResponse, 201); }
        catch (error) { return apiError("invalid_state", error instanceof Error ? error.message : "Could not start", 409); }
      }
      // The folders you trust, for Settings; Drive's own worktrees stay out of it.
      // Sign-ins from your other browsers, for one project's browser (pass 261 A).
      if (url.pathname === "/v1/browser/signins" || url.pathname === "/v1/browser/signins/remove") {
        const body = request.method === "POST" ? await readJson(request) : null;
        const root = request.method === "GET" ? url.searchParams.get("root") : isRecord(body) && typeof body.root === "string" ? body.root : null;
        const profile = root && isAbsolute(root) ? browserProfile(root) : undefined;
        if (!profile) return apiError("invalid_request", "Open a project to bring sign-ins into it", 400);
        const where = options.signinWhere, sources = signinSources(where);
        if (request.method === "GET") {
          const asked = url.searchParams.get("from"), from = sources.find((one) => one.id === asked && one.state === "ready") ?? sources.find((one) => one.state === "ready");
          let sites: ReturnType<typeof signinSites> = [], error = "";
          if (from) { try { sites = signinSites(from.id, where); } catch (failure) { error = failure instanceof Error ? failure.message : String(failure); } }
          return json({ sources, from: from?.id ?? null, sites, kept: signinRecord.list(profile), ...(error ? { error } : {}) });
        }
        if (!browser) return apiError("invalid_state", "There is no browser on this computer", 409);
        if (url.pathname.endsWith("/remove")) {
          const site = isRecord(body) && typeof body.site === "string" ? body.site.trim().toLowerCase() : "";
          if (!site) return apiError("invalid_request", "Say which site", 400);
          const reply = await browser("signins", { action: "cookies_remove", profile, sites: [site] }, request.signal);
          if (!reply || typeof reply.error === "string") return apiError("invalid_state", String(reply?.error ?? "The browser did not answer"), 409);
          signinRecord.remove(profile, site);
          return json({ removed: Number(reply.removed) || 0, kept: signinRecord.list(profile) });
        }
        const from = isRecord(body) ? body.from : undefined;
        const sites = isRecord(body) && Array.isArray(body.sites) ? body.sites.filter((one): one is string => typeof one === "string").slice(0, 60) : [];
        if (!isSigninSource(from) || !sources.some((one) => one.id === from && one.state === "ready")) return apiError("invalid_request", "That browser's sign-ins can't be read here", 400);
        if (!sites.length) return apiError("invalid_request", "Pick at least one site", 400);
        let cookies: Awaited<ReturnType<typeof signinCookies>>;
        try { cookies = await signinCookies(from, sites, { ...(where ? { where } : {}), ...(options.signinKey ? { key: options.signinKey } : {}) }); }
        catch (failure) { return apiError("invalid_state", failure instanceof Error ? failure.message : String(failure), 409); }
        const brought = [...new Set(cookies.map((cookie) => sites.find((site) => { const host = (cookie.domain ?? new URL(cookie.url).hostname).replace(/^\./, ""); return host === site || host.endsWith(`.${site}`); })).filter((one): one is string => Boolean(one)))];
        if (!cookies.length) return apiError("invalid_state", `No sign-ins to bring in from ${sources.find((one) => one.id === from)?.label ?? signinLabel(from)} for those sites`, 409);
        const reply = await browser("signins", { action: "cookies_set", profile, cookies }, request.signal);
        if (!reply || typeof reply.error === "string") return apiError("invalid_state", String(reply?.error ?? "The browser did not answer"), 409);
        signinRecord.add(profile, from, brought);
        return json({ set: Number(reply.set) || 0, sites: brought, kept: signinRecord.list(profile) });
      }
      if (request.method === "GET" && url.pathname === "/v1/trusted") {
        return json({ trusted: trustedRoots() } satisfies TrustedResponse);
      }
      if (request.method === "POST" && url.pathname === "/v1/trusted/forget") {
        const body = await readJson(request) as { root?: unknown };
        if (typeof body?.root !== "string" || !isAbsolute(body.root)) return apiError("invalid_request", "Expected a folder", 400);
        workspaceTrust.forget(body.root);
        return json({ trusted: trustedRoots() } satisfies TrustedResponse);
      }
      if (request.method === "GET" && url.pathname === "/v1/permissions/asks") {
        return json(store.permissionAsks(url.searchParams.get("workspace") ?? "") satisfies PermissionAsksResponse);
      }
      // Your plan's usage windows (ChatGPT), for the word under the composer.
      if (request.method === "GET" && url.pathname === "/v1/limits") {
        return json({ limits: processor.planLimits?.() ?? [] } satisfies PlanLimitsResponse);
      }
      // Drive on its own, and the one switch per project that turns it on.
      if (request.method === "GET" && url.pathname === "/v1/drive/auto") {
        return json({ auto: driveAuto.state(url.searchParams.get("workspace") ?? "") } satisfies DriveAutoResponse);
      }
      if (request.method === "POST" && url.pathname === "/v1/drive/auto") {
        const body = await readJson(request) as { workspace?: unknown; on?: unknown };
        if (typeof body?.workspace !== "string" || typeof body.on !== "boolean") return apiError("invalid_request", "Expected a workspace and on", 400);
        // Turning it off also stops a run it started on its own, after the current one.
        if (!body.on && driveFixes.away(body.workspace)?.auto) driveFixes.stopAway(body.workspace);
        return json({ auto: driveAuto.set(body.workspace, body.on) } satisfies DriveAutoResponse);
      }
      // Reading it changes nothing; opening it (POST) makes its chat once.
      if ((request.method === "GET" || request.method === "POST") && url.pathname === "/v1/assistant") {
        const sessionId = request.method === "POST" ? assistantChat.id() : assistantChat.existing();
        return json({ sessionId, folders: Object.keys(options.assistantFolders ?? {}), phone: Boolean(options.phone) } satisfies AssistantResponse);
      }
      if (request.method === "GET" && url.pathname === "/v1/routines") {
        return json({ routines: routines.list() } satisfies RoutinesResponse);
      }
      if (request.method === "POST" && url.pathname === "/v1/routines") {
        const body = await readJson(request) as { text?: unknown; workspace?: unknown; assistant?: unknown };
        if (typeof body?.text !== "string" || !body.text.trim() || body.text.length > 2000) return apiError("invalid_request", "Expected the routine as a sentence", 400);
        if (body.workspace !== undefined && body.workspace !== null && typeof body.workspace !== "string") return apiError("invalid_request", "workspace must be a path", 400);
        const added = routines.add(body.text, typeof body.workspace === "string" ? canonicalWorkspace(body.workspace) : null, body.assistant === true);
        if ("error" in added) return apiError("invalid_routine", added.error, 400);
        return json({ routines: routines.list() } satisfies RoutinesResponse);
      }
      if ((request.method === "PATCH" || request.method === "DELETE") && path.length === 3 && path[0] === "v1" && path[1] === "routines") {
        if (request.method === "DELETE") {
          if (!routines.remove(path[2]!)) return apiError("not_found", "Routine not found", 404);
        } else {
          const body = await readJson(request) as { on?: unknown };
          if (typeof body?.on !== "boolean") return apiError("invalid_request", "Expected on", 400);
          if (!routines.set(path[2]!, body.on)) return apiError("not_found", "Routine not found", 404);
        }
        return json({ routines: routines.list() } satisfies RoutinesResponse);
      }
      if (request.method === "POST" && url.pathname === "/v1/drive/away/stop") {
        const body = await readJson(request) as { workspace?: unknown };
        if (typeof body?.workspace !== "string") return apiError("invalid_request", "Expected a workspace", 400);
        return json({ away: driveFixes.stopAway(body.workspace) } satisfies DriveAwayResponse);
      }
      if (request.method === "POST" && path.length === 5 && path[0] === "v1" && path[1] === "drive" && path[2] === "fixes" && path[4] === "finish") {
        const body = parseDriveFixFinishRequest(await readJson(request));
        try { return json({ fix: await driveFixes.finishMission(path[3]!, body.summary, body.receipt, body.headline) }); }
        catch (error) { return apiError("invalid_state", error instanceof Error ? error.message : "Could not finish the mission", 409); }
      }
      if (request.method === "GET" && path.length === 5 && path[0] === "v1" && path[1] === "drive" && path[2] === "fixes" && path[4] === "changes") {
        try { return json(await driveFixes.changes(path[3]!)); }
        catch (error) { return apiError("not_found", error instanceof Error ? error.message : "Unknown job", 404); }
      }
      if (request.method === "POST" && path.length === 5 && path[0] === "v1" && path[1] === "drive" && path[2] === "fixes" && ["apply", "pr", "discard", "start", "retry"].includes(path[4]!)) {
        try { return json({ fix: await driveFixes.act(path[3]!, path[4] as DriveFixAction) }); }
        catch (error) { return apiError("invalid_state", error instanceof Error ? error.message : "Could not finish the fix", 409); }
      }

      if (request.method === "POST" && url.pathname === "/v1/drive/decide") {
        const body = parseDriveRequest(await readJson(request));
        delete body.review; // Only the daemon may author handoff evidence.
        const home = store.getSession(body.homeSessionId), viewed = store.getSession(body.observation.sessionId);
        if (!home || !viewed) return apiError("not_found", "Drive session not found", 404);
        if (!home.workspace || home.workspace.root !== viewed.workspace?.root || home.workspace.root !== body.observation.workspace)
          return apiError("invalid_state", "Drive observations must belong to the mission's workspace", 409);
        if (body.checkIn) {
          const worker=store.getTurn(body.checkIn.turnId);
          if(!worker || worker.sessionId!==body.homeSessionId) return apiError("invalid_request","Drive check-in must reference a worker in the home session",400);
        }
        const signal = AbortSignal.any([request.signal, driveLifecycle.signal]);
        // Each attempt's model call: thinking on or off, under Drive's cap.
        const inferenceFor = (thinking: boolean | undefined) => snapshotTurnInference(processor, thinking,
          { maxOutputTokens: thinking === false ? DRIVE_QUICK_TOKENS : DRIVE_THOUGHT_TOKENS });
        const decide = (signal: AbortSignal, progress?: Parameters<typeof planDrive>[5]) => {
          const planned = (async () => {
            const leaseId = `drive:${randomUUID()}`;
            const slots = scheduler.for(processor.providerId);
            const lease = await slots.acquire(leaseId, signal, body.checkIn ? {reviewFor:body.checkIn.turnId} : {});
            try {
              if(body.checkIn?.freshEvidence) {
                const packet=collectDriveReview(store,commands,body.homeSessionId,body.checkIn.turnId,body.checkIn.reason,lease.queueDurationMs);
                body.review=packet.review; body.facts=packet.facts;
                const skipped=packet.review.status!=="running" ? "Worker settled before the review acquired a model slot." : packet.review.waitingForHuman ? "Worker is waiting for human input; check-in skipped." : !packet.review.rows.length ? "No recorded tool activity is available for this check-in." : undefined;
                if(skipped){const inference=inferenceFor(false);return {review:packet.review,skipped,provider:inference.providerId,model:inference.modelId,imageInspected:false,decision:{action:{kind:"keep_working" as const},note:skipped,notes:body.memory.notes,completed:body.memory.completed,remaining:body.memory.remaining,evidence:[]}};}
                await progress?.({type:"review.ready",review:packet.review});
              }
              let image: { id: string; url: string } | undefined;
              if (!body.checkIn && options.providerVision && body.observation.surface === "preview" && body.observation.artifactId) {
                const artifact = store.getImageArtifact(viewed.id, body.observation.artifactId);
                if (artifact) { const bytes = await readArtifact(store, artifact, true); image = { id: artifact.id, url: `data:image/png;base64,${bytes.toString("base64")}` }; }
              }
              // Refresh after acquiring the model slot; never trust caller-supplied results.
              if (!body.checkIn && body.ledger && body.facts) body.facts = collectDriveFacts(store,commands,body.homeSessionId,(body.observation.sessionId !== body.homeSessionId || ["0","start"].includes(body.observation.navigation?.turn ?? "") ? undefined : body.observation.navigation?.turn) || undefined,driveTrackedPaths(body.ledger));
              const reviewStarted=performance.now();
              const result=await planDrive(body, inferenceFor, signal, options, image, progress);
              if(body.review)body.review.modelMs=Math.round(performance.now()-reviewStarted);
              return {...result,...(body.review?{review:body.review}:{})};
            } finally { lease.release(); }
          })();
          activeDriveDecisions.add(planned);
          void planned.then(() => activeDriveDecisions.delete(planned), () => activeDriveDecisions.delete(planned));
          return planned;
        };
        if (request.headers.get("accept")?.includes("text/event-stream")) return driveStream(signal, decide);
        try {
          return json(await decide(signal));
        } catch (error) {
          return apiError("provider_error", error instanceof Error ? error.message : "Drive planning failed", 502);
        }
      }

      // Agent socials: the day's posts, likes and comments (socials.ts).
      if (url.pathname === "/v1/socials" && request.method === "GET") {
        // What each agent runs on, for Today's "Agents now" card (pass 144 A).
        const runs = Object.fromEntries(agentCli.agents().map((agent) => [agent.id, agentCli.runsLabel(agent.id)]));
        return json(socials ? { ...socials.view(), runs } : { posts: [], agents: [], runs });
      }
      // The weekly checkup of the agents' writing (checkup.ts).
      if (url.pathname === "/v1/socials/checkups" && request.method === "GET") return json({ checkups: socials ? socials.checkups() : [] });
      const pictureMatch = url.pathname.match(/^\/v1\/socials\/([^/]+)\/picture$/);
      if (pictureMatch && request.method === "GET") {
        const path = socials?.picturePath(decodeURIComponent(pictureMatch[1]!));
        if (!path || !existsSync(path)) return apiError("picture_not_found", "This post has no picture", 404);
        return json({ mimeType: "image/webp", data: readFileSync(path).toString("base64") });
      }
      const clipMatch = url.pathname.match(/^\/v1\/socials\/reels\/([^/]+)\/clip$/);
      if (clipMatch && request.method === "GET") {
        const path = socials?.clipPath(decodeURIComponent(clipMatch[1]!));
        if (!path || !existsSync(path)) return apiError("clip_not_found", "This reel has no clip", 404);
        return json({ mimeType: "video/mp4", data: readFileSync(path).toString("base64") });
      }
      const profileMatch = url.pathname.match(/^\/v1\/socials\/agents\/([^/]+)$/);
      if (profileMatch && request.method === "GET") {
        const agent = decodeURIComponent(profileMatch[1]!);
        if (!socials || !agentCli.agents().some((item) => item.id === agent)) return apiError("agent_not_found", "That agent doesn't live here", 404);
        return json({ profile: { ...await socials.profile(agent as Parameters<typeof socials.profile>[0]), runs: agentCli.runsOn(agent as AgentId, await codexPlan(agent)) } });
      }
      // The model an agent runs on (pass 143 B): your pick, saved per agent.
      const modelMatch = url.pathname.match(/^\/v1\/socials\/agents\/([^/]+)\/model$/);
      if (modelMatch && request.method === "POST") {
        const agent = decodeURIComponent(modelMatch[1]!) as AgentId;
        if (!agentCli.agents().some((item) => item.id === agent)) return apiError("agent_not_found", "That agent doesn't live here", 404);
        const body = await readJson(request) as { model?: unknown; effort?: unknown };
        const model = typeof body.model === "string" && body.model ? body.model : null;
        const effort = body.effort === "low" || body.effort === "medium" || body.effort === "high" ? body.effort : null;
        try { agentCli.choose(agent, model, effort); }
        catch (error) { return apiError("bad_request", error instanceof Error ? error.message : "Can't pick that model", 400); }
        return json({ runs: agentCli.runsOn(agent, await codexPlan(agent)) });
      }
      // Undo on the memory pill (pass 254): drop a line the model just kept.
      if (url.pathname === "/v1/memory/forget" && request.method === "POST") {
        const body = await readJson(request) as { session?: unknown; scope?: unknown; text?: unknown };
        if ((body.scope !== "you" && body.scope !== "project") || typeof body.text !== "string" || !body.text.trim()) return apiError("bad_request", "Say which line to forget", 400);
        const root = typeof body.session === "string" ? store.getSession(body.session)?.workspace?.root : undefined;
        const scope = scopeFor(body.scope, root);
        return json(forgetMemory(memoryFile(scope, root), scope, body.text));
      }
      // What an agent remembers about you: add a line, or forget one (pass 142 B).
      const rememberMatch = url.pathname.match(/^\/v1\/socials\/agents\/([^/]+)\/remember(?:\/([^/]+))?$/);
      if (rememberMatch && (request.method === "POST" || request.method === "DELETE")) {
        const agent = decodeURIComponent(rememberMatch[1]!) as AgentId;
        if (!socials || !agentCli.agents().some((item) => item.id === agent)) return apiError("agent_not_found", "That agent doesn't live here", 404);
        if (request.method === "DELETE") return json({ remembers: socials.forget(agent, decodeURIComponent(rememberMatch[2] ?? "")) });
        const body = await readJson(request) as { text?: unknown };
        try { return json({ remembers: socials.remember(agent, typeof body.text === "string" ? body.text : "") }); }
        catch (error) { return apiError("bad_request", error instanceof Error ? error.message : "Can't remember that", 400); }
      }
      // You post too: words and maybe a screenshot.
      if (url.pathname === "/v1/socials/posts" && request.method === "POST") {
        if (!socials) return apiError("socials_off", "Agent socials are off", 404);
        // A shared picture rides in the body as base64, so it gets more room.
        const body = await readJson(request, 24 * 1024 * 1024) as { text?: unknown; image?: unknown };
        try {
          const image = typeof body.image === "string" && body.image ? new Uint8Array(Buffer.from(body.image.replace(/^data:[^,]*,/, ""), "base64")) : null;
          if (image && image.byteLength > 12 * 1024 * 1024) return apiError("image_too_large", "That picture is too big to share", 413);
          return json({ post: await socials.share(typeof body.text === "string" ? body.text : "", image) });
        } catch (error) {
          return apiError("invalid_post", error instanceof Error ? error.message : String(error), 400);
        }
      }
      const socialMatch = url.pathname.match(/^\/v1\/socials\/([^/]+)\/(like|comments|react)$/);
      if (socialMatch && request.method === "POST") {
        if (!socials) return apiError("socials_off", "Agent socials are off", 404);
        const body = await readJson(request) as { liked?: unknown; text?: unknown; reaction?: unknown };
        try {
          const id = decodeURIComponent(socialMatch[1]!);
          const post = socialMatch[2] === "like" ? socials.like(id, body.liked !== false)
            : socialMatch[2] === "react" ? socials.react(id, typeof body.reaction === "string" && body.reaction ? body.reaction : null)
            : await socials.comment(id, typeof body.text === "string" ? body.text : "");
          return json({ post });
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          return apiError(message.startsWith("Post not found") ? "post_not_found" : "invalid_comment", message, message.startsWith("Post not found") ? 404 : 400);
        }
      }

      // Which agents may work, and where (pass 206 A): the agent tools on
      // this machine with your choice for each, and changing one.
      if (url.pathname === "/v1/agent-choice" && (request.method === "GET" || request.method === "POST")) {
        if (request.method === "POST") {
          const body = await readJson(request) as { off?: unknown; agent?: unknown; mode?: unknown; projects?: unknown };
          if (typeof body.off === "boolean") agentChoice.setOff(body.off);
          if (body.agent !== undefined) {
            const agent = agentCli.agents().find((item) => item.id === body.agent);
            if (!agent) return apiError("agent_not_found", `${String(body.agent)} isn't installed on this machine`, 404);
            if (body.mode !== "every" && body.mode !== "some" && body.mode !== "off") return apiError("invalid_request", "mode is every, some or off", 400);
            if (body.projects !== undefined && !(Array.isArray(body.projects) && body.projects.every((root) => typeof root === "string"))) return apiError("invalid_request", "projects is a list of folders", 400);
            agentChoice.set(agent.id, body.mode as AgentMode, body.projects as string[] | undefined);
          }
        }
        const record = agentChoice.read();
        // runs: the model each one works on, so Settings can change it.
        return json({ off: record.off, agents: await Promise.all(agentCli.agents().map(async (agent) => ({ id: agent.id, name: agent.name, mode: record.agents[agent.id]?.mode ?? "every", projects: record.agents[agent.id]?.projects ?? [], runs: agentCli.runsOn(agent.id, await codexPlan(agent.id)) }))) });
      }

      // Other agents Heartbeat sees, for the sidebar's project lines.
      // Agents that live in Demesne (agent-cli.ts): the agent tools on this
      // machine, each with its chat in the project asked about.
      if (request.method === "GET" && url.pathname === "/v1/agents") {
        const root = url.searchParams.get("workspace");
        const chats = root ? store.listSessions(500).filter((session) => session.workspace?.root === root) : [];
        const agents = agentCli.agents().filter((agent) => agentChoice.allows(agent.id, root)).map((agent) => {
          const chat = chats.find((session) => session.preferredModel === agent.model);
          const busy = chat?.turns.some((turn) => turn.status === "queued" || turn.status === "running") ?? false;
          return { ...agent, sessionId: chat?.id ?? null, state: busy ? "working" : "ready", address: chat ? heartbeat?.address(chat.id) ?? null : null };
        });
        return json({ agents });
      }
      if (request.method === "POST" && url.pathname === "/v1/agents/open") {
        const body = await readJson(request) as { agent?: unknown; workspacePath?: unknown };
        const agent = agentCli.agents().find((item) => item.id === body.agent);
        if (!agent) return apiError("agent_not_found", `${String(body.agent)} isn't installed on this machine`, 404);
        if (typeof body.workspacePath !== "string" || !body.workspacePath) return apiError("invalid_workspace", "An agent works in a project", 400);
        let root: string;
        try { root = canonicalWorkspace(body.workspacePath); } catch (error) { return apiError("invalid_workspace", error instanceof Error ? error.message : "Invalid workspace", 400); }
        if (!workspaceTrust.isTrusted(root)) return apiError("workspace_untrusted", `Do you trust the files in ${root}?`, 403);
        if (!agentChoice.allows(agent.id, root)) return apiError("agent_off", `${agent.name} is off in this project. Turn it on in Settings › Agents`, 403);
        let session = store.listSessions(500).find((item) => item.workspace?.root === root && item.preferredModel === agent.model) ?? null;
        if (!session) {
          session = store.createSession(agent.name, root).session;
          session = store.setSessionInference(session.id, { preferredModel: agent.model, preferredReasoning: null });
        }
        // Reachable over Heartbeat from now on, before its first turn.
        if (heartbeat) await Promise.race([heartbeat.attach(session.id, root), new Promise((resolve) => setTimeout(resolve, 2_000))]);
        return json({ session, address: heartbeat?.address(session.id) ?? null });
      }
      if (request.method === "GET" && url.pathname === "/v1/heartbeat/agents") {
        return json(heartbeat ? await heartbeat.nearby() : { node: null, agents: [] });
      }

      // MCP servers and Heartbeat, for the desktop's Connectors card.
      if (request.method === "GET" && url.pathname === "/v1/connectors") {
        return json({ servers: mcp.status(), heartbeat: Boolean(heartbeat) });
      }

      if (request.method === "GET" && url.pathname === "/v1/runtime") {
        return json(processor.runtimeStatus?.() ?? {
          profile: null,
          state: "unconfigured",
          expected: null,
          observed: null,
          mismatches: [],
          observedAt: null,
        });
      }

      if (request.method === "GET" && url.pathname === "/v1/status") {
        const response: DaemonStatusResponse = {
          ...(options.version ? { version: options.version } : {}),
          provider: processor.providerId,
          model: processor.modelId,
          inferenceSlots: scheduler.capacityFor(processor.providerId),
          providerInferenceSlots: scheduler.capacities,
          activeInferences: scheduler.activeCount,
          queuedInferences: scheduler.queuedCount,
          active: store.listActiveTurns().map((entry) => ({
            id: entry.sessionId,
            title: entry.title,
            workspace: entry.workspaceRoot,
            turnId: entry.turnId,
            turnStatus: entry.status,
            createdAt: entry.createdAt,
            updatedAt: entry.updatedAt,
          })),
        };
        return json(response);
      }

      // A hand-off's card: where it is now, its diff, and Bring it in /
      // Undo / Discard (Ask for changes goes through the chat).
      if (path[0] === "v1" && path[1] === "handoffs" && path.length === 3) {
        const item = handoffs.get(path[2]!);
        if (!item) return apiError("not_found", "No such hand-off", 404);
        if (request.method === "GET") return json({ handoff: item, patch: handoffs.patch(item.id).slice(0, 200_000) });
        if (request.method === "POST") {
          const body = await readJson(request);
          const action = isRecord(body) ? body.action : undefined;
          if (action !== "apply" && action !== "undo" && action !== "discard") return apiError("invalid_request", "action must be apply, undo or discard", 400);
          if (action !== "discard" && commands.runningInWorkspace(item.root)) return apiError("invalid_state", "Wait for running commands in the project first", 409);
          try {
            const done = action === "apply" ? await handoffs.apply(item.id) : action === "undo" ? await handoffs.undo(item.id) : await handoffs.discard(item.id);
            return json({ handoff: done });
          } catch (error) {
            return apiError("conflict", error instanceof Error ? error.message : String(error), 409);
          }
        }
      }

      // The model sub-agents run on when the agent doesn't name one: null or
      // "auto" means one of your agent tools picked per job (subagent-route.ts),
      // "same" the conversation's own model. Applies to the next sub-agent and is saved.
      if (url.pathname === "/v1/subagent-model" && (request.method === "GET" || request.method === "POST")) {
        if (request.method === "POST") {
          const body = await readJson(request);
          // How often: a separate field, sent on its own.
          if (isRecord(body) && body.often !== undefined && body.model === undefined) {
            if (typeof body.often !== "string" || !(SUBAGENT_OFTEN as readonly string[]).includes(body.often))
              return apiError("invalid_request", `often must be one of ${SUBAGENT_OFTEN.join(", ")}`, 400);
            engine.setSubagentOften(body.often as SubagentOften);
            let saved = true;
            try { options.saveSubagentOften?.(body.often as SubagentOften); } catch { saved = false; }
            return json({ model: engine.subagentModel ?? null, often: engine.subagentOften, models: subagentModels(), saved });
          }
          if (!isRecord(body) || !(body.model === null || typeof body.model === "string" && body.model.trim()))
            return apiError("invalid_request", "model must be a model id or null", 400);
          const model = typeof body.model === "string" ? body.model.trim() : null;
          if (model && model !== "auto" && model !== "same" && !subagentModels().some((available) => available.id === model))
            return apiError("invalid_request", `Unknown model: ${model}. Available: ${subagentModels().map((available) => available.id).join(", ")}`, 400);
          engine.setSubagentModel(model ?? undefined);
          let saved = true;
          try { options.saveSubagentModel?.(model); } catch { saved = false; }
          return json({ model, often: engine.subagentOften, models: subagentModels(), saved });
        }
        return json({ model: engine.subagentModel ?? null, often: engine.subagentOften, models: subagentModels() });
      }

      // Providers changed (signed in or out): rebuild them without a restart.
      if (request.method === "POST" && url.pathname === "/v1/providers/reload") {
        if (!options.reloadProviders) return apiError("not_supported", "This daemon can't reload providers", 400);
        try { return json(await options.reloadProviders()); }
        catch (error) { return apiError("invalid_state", error instanceof Error ? error.message : "Could not reload providers", 409); }
      }

      // Reload the daemon configuration on an update: providers and theme take
      // effect without restarting the process.
      if (request.method === "POST" && url.pathname === "/v1/daemon/reload") {
        try { return json(await reload()); }
        catch (error) { return apiError("invalid_state", error instanceof Error ? error.message : "Could not reload daemon", 409); }
      }

      if (request.method === "POST" && url.pathname === "/v1/model") {
        const body = await readJson(request);
        if (!isRecord(body) || typeof body.model !== "string" || !body.model.trim()) {
          return apiError("invalid_request", "model must be a non-empty string", 400);
        }
        const modelName = body.model.trim();
        const reasoning = body.reasoning;
        if (reasoning !== undefined && (typeof reasoning !== "string" || !/^[a-z]{1,16}$/.test(reasoning))) {
          return apiError("invalid_request", "reasoning must be a thinking level such as off, low or high", 400);
        }
        // An agent's chat runs the agent's own tool (agent-cli.ts), so there
        // is no model to switch to.
        if (modelName.startsWith(AGENT_MODEL_PREFIX)) {
          return apiError("invalid_request", `${modelName} is an agent, not a model: its chats run the agent's own tool`, 400);
        }
        // A Claude Code or Antigravity model runs in its chat (inferenceIn): the
        // providers' own selection stays as it is.
        if (harnessOf(modelName)) {
          if (!(await agentCli.harnessModelsSoon()).some((model) => model.id === modelName)) return apiError("invalid_request", `Unknown model: ${modelName}. Its tool isn't installed here.`, 400);
          return json({ status: "ok", model: modelName, ...(reasoning ? { reasoning } : {}) });
        }
        if (processor && typeof processor.setModel === "function") {
          // The model already running needs no catalog check: it is served by
          // definition, and checking can re-list a provider that takes
          // seconds to answer -- or is asleep -- and then reject the very
          // model that is up. Answering is switching: at once.
          if (modelName === processor.modelId) {
            processor.setModel(modelName, reasoning);
            return json({ status: "ok", model: modelName, ...(processor.reasoning ? { reasoning: processor.reasoning } : {}) });
          }
          // Opening a chat doesn't wait for model discovery, so a model a
          // provider does serve may not be routed yet: look once, then say
          // plainly what is available instead of failing the request.
          const known = () => !processor.availableModels || processor.availableModels().some((model) => model.id === modelName);
          if (!known()) await processor.listModels().catch(() => []);
          if (!known()) {
            const available = processor.availableModels!().map((model) => model.id);
            return apiError("invalid_request", `Unknown model: ${modelName}.${available.length ? ` Available: ${available.join(", ")}` : " No configured provider lists it."}`, 400);
          }
          processor.setModel(modelName, reasoning);
          return json({ status: "ok", model: modelName, ...(processor.reasoning ? { reasoning: processor.reasoning } : {}) });
        }
        return apiError("not_supported", "Model switching is not supported by this processor", 400);
      }

      if (request.method === "POST" && url.pathname === "/v1/sessions") {
        const body = parseCreateSessionRequest(await readJson(request));
        let workspaceRoot: string | undefined;
        if (body.workspacePath) {
          try {
            workspaceRoot = canonicalWorkspace(body.workspacePath);
            const dataRoot = realpathSync(dirname(options.databasePath));
            if (pathsOverlap(workspaceRoot, dataRoot)) {
              return apiError("invalid_workspace", "Workspace cannot overlap the Demesne data directory", 400);
            }
          } catch (error) {
            const message = error instanceof Error ? error.message : "Invalid workspace";
            return apiError("invalid_workspace", message, 400);
          }
          if (body.trustWorkspace || (body.autoTrust && !workspaceTrust.isTrusted(workspaceRoot) && trustsWithoutAsking(workspaceRoot))) workspaceTrust.trust(workspaceRoot);
          else if (!workspaceTrust.isTrusted(workspaceRoot)) {
            return apiError("workspace_untrusted", `Do you trust the files in ${workspaceRoot}?`, 403);
          }
        }
        const { session, event } = store.createSession(body.title, workspaceRoot);
        const response: CreateSessionResponse = { session: body.autoApprove ? store.setSessionAutoApprove(session.id, true).session : session, eventId: event.eventId };
        return json(response, 201);
      }

      // Cleanup: sessions worth deleting and why, then deleting them for good.
      if (request.method === "GET" && url.pathname === "/v1/sessions/cleanup") {
        const keep = url.searchParams.getAll("keep");
        const response: SessionCleanupResponse = { candidates: suggestCleanup(store.sessionActivity(), { keep, exists: existsSync }), staleDays: STALE_DAYS };
        return json(response);
      }
      if (request.method === "POST" && url.pathname === "/v1/sessions/delete") {
        const { ids } = parseDeleteSessionsRequest(await readJson(request));
        const response: DeleteSessionsResponse = { deleted: [], skipped: [] };
        for (const id of ids) {
          const session = store.getSession(id);
          if (!session) { response.skipped.push({ id, reason: "not found" }); continue; }
          if (session.turns.some((turn) => turn.status === "queued" || turn.status === "running")) { response.skipped.push({ id, reason: "a turn is running" }); continue; }
          heartbeat?.detach(id);
          // Its tab in the model's browser goes with it.
          if (browser) void browser(id, { action: "close" }, AbortSignal.timeout(5000)).catch(() => {});
          browserHistory.forgetChat(id);
          browserReplays.forgetChat(id);
          store.deleteSession(id);
          rmSync(join(dirname(options.databasePath), "session-tools", `${id}.json`), { force: true });
          response.deleted.push(id);
        }
        return json(response);
      }

      if (request.method === "GET" && url.pathname === "/v1/sessions") {
        const query = url.searchParams.get("query")?.trim();
        if (url.searchParams.get("archived") === "1") return json({ sessions: store.listSessions(100, { archivedOnly: true }) });
        return json({ sessions: query ? store.searchSessions(query) : store.listSessions() });
      }

      if (request.method === "GET" && (path.length === 6 || path.length === 8) && path[0] === "v1" && path[1] === "sessions" && path[3] === "turns" && path[5] === "sources") {
        const turn = store.getTurn(path[4]!);
        if (!turn || turn.sessionId !== path[2]) return apiError("not_found", "Turn not found in session", 404);
        const context = { store, folders: options.assistantFolders ?? {}, trusted: (root: string) => workspaceTrust.isTrusted(root) };
        if (path.length === 6) return json({ documents: listSourceDocuments(context, path[2]!, turn.id) });
        if (path[7] === "content") return sourceDocumentResponse(context, path[2]!, turn.id, path[6]!, url.searchParams.get("revision"));
      }

      // The chat's browser, beside it (pass 248 D): its newest picture, your input while it is yours, and handing it back.
      if (path.length === 5 && path[0] === "v1" && path[1] === "sessions" && path[3] === "browser") {
        const chat = path[2]!;
        if (!store.getSession(chat)) return apiError("not_found", "Session not found", 404);
        // The pictures of an answer's browser steps, for the replay in the split (pass 289, 8).
        if (request.method === "GET" && path[4] === "replay") {
          const turn = url.searchParams.get("turn") ?? "";
          return json({ steps: browserReplays.list(chat, turn).map((one) => ({ toolCallId: one.toolCallId, src: `data:image/jpeg;base64,${one.jpeg}`, width: one.width, height: one.height, url: one.url, ...(one.pointer ? { pointer: one.pointer } : {}) })) });
        }
        // The bar's shield: blocking ads and trackers off, or on again, for the site on show (pass 289, 7).
        if (request.method === "POST" && path[4] === "shield") {
          if (!browser) return apiError("invalid_state", "There is no browser", 409);
          const body = await readJson(request);
          const reply = await browser(chat, { action: "shield", on: isRecord(body) && body.on === true }, request.signal);
          return reply && typeof reply.error !== "string" ? json({ site: reply.site, on: reply.on }) : apiError("invalid_state", String(reply?.error ?? "The browser did not answer"), 409);
        }
        // What the address bar offers for what you typed (pass 289, 6).
        if (request.method === "GET" && path[4] === "history") {
          return json(browserHistory.suggest(chat, (url.searchParams.get("q") ?? "").slice(0, 200), (other) => store.getSession(other)?.title ?? undefined));
        }
        if (request.method === "GET" && path[4] === "frame") {
          const after = Number(url.searchParams.get("after") ?? 0) || 0;
          const aspect = Number(url.searchParams.get("aspect"));
          const frame = browser?.frame ? await browser.frame(chat, after, request.signal, Number.isFinite(aspect) && aspect > 0.2 && aspect < 4 ? aspect : undefined, url.searchParams.has("dark") ? url.searchParams.get("dark") === "1" : undefined,
            Number(url.searchParams.get("w")) > 100 ? { width: Math.min(4000, Number(url.searchParams.get("w"))), dpr: Math.max(1, Math.min(3, Number(url.searchParams.get("dpr")) || 1)) } : undefined) : null;
          const held = handovers.held(chat);
          const outside = outsideSignins?.get(chat);
          const extra = { ...(held?.by === "model" ? { asked: held.reason } : {}), ...(held ? { held: held.by } : {}), ...(outside ? { outside: { site: outside.site, state: outside.state, ...(outside.from ? { from: outside.from } : {}), ...(outside.said ? { said: outside.said } : {}) } } : {}) };
          return json(frame ? { ...frame, ...extra } : { seq: 0, ...extra });
        }
        // You take the page without being asked: the model's browser steps wait until you give it back.
        if (request.method === "POST" && path[4] === "take") {
          if (!browser) return apiError("invalid_state", "There is no browser", 409);
          if (handovers.held(chat)) return json({ taken: true });
          if (!handovers.take(chat)) return json({ taken: true });
          // Opened yourself (⌘T, pass 289): the chat's browser starts here, in the project's own profile and downloads.
          const body = await readJson(request).catch(() => null), root = store.getSession(chat)?.workspace?.root ?? null, profile = browserProfile(root);
          const fresh = isRecord(body) && body.fresh === true ? { fresh: true, ...(profile ? { profile } : {}), ...(root ? { downloads: join(root, ".demesne", "downloads") } : {}) } : {};
          const reply = await browser(chat, { action: "handover", on: true, ...fresh }, request.signal);
          if (!reply || typeof reply.error === "string") { handovers.handBack(chat); return apiError("invalid_state", typeof reply?.error === "string" ? reply.error : "The browser did not answer", 409); }
          return json({ taken: true });
        }
        // Your own address, back, forward and reload, while the page is yours.
        if (request.method === "POST" && path[4] === "go") {
          if (!browser || !handovers.held(chat)) return apiError("invalid_state", "The page is not yours right now", 409);
          const body = await readJson(request);
          const to = isRecord(body) ? body.to : undefined;
          if (to === "back" || to === "forward" || to === "reload") { const reply = await browser(chat, { action: "go", to }, request.signal); return reply && typeof reply.error !== "string" ? json({ ok: true }) : apiError("invalid_state", String(reply?.error ?? "The browser did not answer"), 409); }
          const tab = typeof to === "string" ? /^tab:(\d{1,3})$/.exec(to) : null;
          const shut = typeof to === "string" ? /^close:(\d{1,3})$/.exec(to) : null;
          if (shut) { const reply = await browser(chat, { action: "close_tab", tab: Number(shut[1]) }, request.signal); return reply && typeof reply.error !== "string" ? json({ ok: true }) : apiError("invalid_state", String(reply?.error ?? "The browser did not answer"), 409); }
          if (tab) { const reply = await browser(chat, { action: "switch", tab: Number(tab[1]) }, request.signal); return reply && typeof reply.error !== "string" ? json({ ok: true }) : apiError("invalid_state", String(reply?.error ?? "The browser did not answer"), 409); }
          if (typeof to !== "string" || !to.trim()) return apiError("invalid_request", "Say where to go", 400);
          let address: string;
          try { address = browserAddress(to.trim(), store.getSession(chat)?.workspace?.root ?? null); }
          catch (error) { return apiError("invalid_request", error instanceof Error ? error.message.replace(/^\[[A-Z_]+\]\s*/, "") : String(error), 400); }
          const site = browserSiteKey({ action: "open", url: address });
          if (site) { try { await assertPublic(new URL(address), options.resolveHost ?? (async (host) => (await import("node:dns/promises").then((dns) => dns.lookup(host, { all: true }))).map((entry) => entry.address))); } catch { return apiError("invalid_request", "That address is on your local network; the browser opens this computer and public sites", 400); } }
          // A new tab you opened goes there in a tab of its own; the page it was opened over stays.
          const reply = await browser(chat, { action: "go", url: address, ...(site ? { site } : {}), ...(isRecord(body) && body.newTab === true ? { new_tab: true } : {}) }, request.signal);
          return reply && typeof reply.error !== "string" ? json({ ok: true, url: reply.url }) : apiError("invalid_state", String(reply?.error ?? "The browser did not answer"), 409);
        }
        if (request.method === "POST" && path[4] === "input") {
          if (!browser || !handovers.held(chat)) return apiError("invalid_state", "The page is not yours right now", 409);
          const body = await readJson(request);
          const events = isRecord(body) && Array.isArray(body.events) ? body.events.slice(0, 40) : [];
          const reply = await browser(chat, { action: "input", events }, request.signal);
          return reply && typeof reply.error !== "string" ? json({ ok: true }) : apiError("invalid_state", typeof reply?.error === "string" ? reply.error : "The browser did not answer", 409);
        }
        if (request.method === "POST" && path[4] === "hand-back") {
          const held = handovers.held(chat);
          // A page you took goes back to the model here; one it asked for, the model takes back itself.
          if (held?.by === "person" && browser) await browser(chat, { action: "handover", on: false }, request.signal);
          return json({ handedBack: handovers.handBack(chat) });
        }
      }

      if (request.method === "PATCH" && path.length === 3 && path[0] === "v1" && path[1] === "sessions") {
        const body = parseUpdateSessionRequest(await readJson(request));
        let session = store.getSession(path[2]!);
        if (!session) return apiError("not_found", "Session not found", 404);
        let eventId: number | null = null;
        if (body.workspacePath !== undefined) {
          if (session.workspace) return apiError("invalid_state", "This chat already belongs to a project", 409);
          if (session.turns.some((turn) => turn.status === "queued" || turn.status === "running")) return apiError("invalid_state", "Wait for the reply to finish before moving this chat", 409);
          let workspaceRoot: string;
          try {
            workspaceRoot = canonicalWorkspace(body.workspacePath);
            if (pathsOverlap(workspaceRoot, realpathSync(dirname(options.databasePath)))) return apiError("invalid_workspace", "Workspace cannot overlap the Demesne data directory", 400);
          } catch (error) {
            return apiError("invalid_workspace", error instanceof Error ? error.message : "Invalid workspace", 400);
          }
          if (body.trustWorkspace || (body.autoTrust && !workspaceTrust.isTrusted(workspaceRoot) && trustsWithoutAsking(workspaceRoot))) workspaceTrust.trust(workspaceRoot);
          else if (!workspaceTrust.isTrusted(workspaceRoot)) return apiError("workspace_untrusted", `Do you trust the files in ${workspaceRoot}?`, 403);
          session = store.setSessionWorkspace(path[2]!, workspaceRoot);
        }
        if (body.title !== undefined) {
          const renamed = store.renameSession(path[2]!, body.title);
          session = renamed.session;
          eventId = renamed.event.eventId;
        }
        if (body.preferredModel !== undefined || body.preferredReasoning !== undefined) {
          session = store.setSessionInference(path[2]!, body);
        }
        if (body.pinned !== undefined) session = store.setSessionPinned(path[2]!, body.pinned);
        if (body.backAt !== undefined) session = store.setSessionBackAt(path[2]!, body.backAt);
        if (body.prUrl !== undefined) session = store.setSessionPrUrl(path[2]!, body.prUrl);
        if (body.autoApprove !== undefined) {
          const updated = store.setSessionAutoApprove(path[2]!, body.autoApprove);
          session = updated.session;
          eventId = updated.event?.eventId ?? eventId;
          if (body.autoApprove) permissions.approvePendingSession(path[2]!);
        }
        if (body.acceptEdits !== undefined) {
          const updated = store.setSessionAcceptEdits(path[2]!, body.acceptEdits);
          session = updated.session;
          eventId = updated.event?.eventId ?? eventId;
          if (body.acceptEdits) permissions.approvePendingSession(path[2]!);
        }
        if (body.orchestrate !== undefined) session = store.setSessionOrchestrate(path[2]!, body.orchestrate);
        const response: UpdateSessionResponse = { session, eventId };
        return json(response);
      }

      if (request.method === "DELETE" && path.length === 3 && path[0] === "v1" && path[1] === "sessions") {
        const { session, event } = store.archiveSession(path[2]!);
        heartbeat?.detach(session.id);
        const response: ArchiveSessionResponse = { session, eventId: event.eventId };
        return json(response);
      }

      if (request.method === "POST" && path.length === 4 && path[0] === "v1" && path[1] === "sessions" && path[3] === "restore") {
        const { session, event } = store.restoreSession(path[2]!);
        const response: ArchiveSessionResponse = { session, eventId: event.eventId };
        return json(response);
      }

      if (request.method === "GET" && path.length === 4 && path[0] === "v1" && path[1] === "sessions" && path[3] === "export") {
        const format = url.searchParams.get("format") ?? "md";
        if (format !== "md" && format !== "json") {
          return apiError("invalid_request", "format must be md or json", 400);
        }
        const exported = store.getSessionExport(path[2]!);
        if (format === "json") return json(exported);
        return new Response(formatSessionMarkdown(exported), {
          headers: { "Content-Type": "text/markdown; charset=utf-8" },
        });
      }

      // Notes pinned on Foundry and not sent yet, for every mockup.
      if (path[0] === "v1" && path[1] === "foundry-notes" && path.length === 2 && request.method === "GET") return json({ waiting: store.waitingFoundryNotes() });
      // Piece 1 of pass 274: a project's own look, read from its code, for Foundry's front page.
      if (path[0] === "v1" && path[1] === "project-look" && path.length === 2 && request.method === "GET") return json({ look: loadProjectLook(url.searchParams.get("workspace")) });
      // Pass 273 A: Foundry's front page searches names, descriptions, asks and the words on each page.
      if (path[0] === "v1" && path[1] === "foundry-search" && path.length === 2 && request.method === "GET") {
        const query = (url.searchParams.get("q") ?? "").slice(0, 200).trim();
        return json({ ids: query ? searchFoundry(store, query).map((item) => item.id) : [] });
      }
      // Foundry: artifacts the agent made, with every version kept.
      if (path[0] === "v1" && path[1] === "foundry") {
        if (request.method === "GET" && path.length === 2) return json({ artifacts: store.listFoundryArtifacts(), versions: store.listFoundryVersions() });
        const id = path[2];
        if (request.method === "POST" && path.length === 2) {
          const body = await readJson(request);
          if (!isRecord(body) || typeof body.source !== "string") return apiError("invalid_request", "Foundry needs a source", 400);
          try {
            return json(store.saveFoundryArtifact({ id: typeof body.id === "string" ? body.id : undefined, title: typeof body.title === "string" ? body.title : undefined,
              kind: typeof body.kind === "string" ? body.kind as never : undefined, workspace: typeof body.workspace === "string" ? body.workspace : null,
              note: typeof body.note === "string" ? body.note.slice(0, 300) : "Edited by you", source: body.source,
              ...(typeof body.description === "string" ? { description: body.description.slice(0, 600) } : {}),
              // Edit in place (Foundry step 3): the version the changes were made on, so a newer one isn't overwritten.
              ...(typeof body.baseVersion === "number" && Number.isSafeInteger(body.baseVersion) ? { baseVersion: body.baseVersion } : {}) }), 201);
          } catch (error) { return apiError(error instanceof NotFoundError ? "not_found" : "invalid_request", error instanceof Error ? error.message : String(error), error instanceof NotFoundError ? 404 : 400); }
        }
        if (id && path.length === 3 && request.method === "GET") {
          const version = url.searchParams.get("version");
          const found = store.getFoundryArtifact(id, version ? Number(version) : undefined);
          return found ? json(found) : apiError("not_found", "Foundry artifact not found", 404);
        }
        if (id && path.length === 3 && request.method === "PATCH") {
          const body = await readJson(request);
          if (!isRecord(body) || typeof body.title !== "string") return apiError("invalid_request", "Enter a title", 400);
          try { return json(store.renameFoundryArtifact(id, body.title)); }
          catch (error) { return apiError("invalid_request", error instanceof Error ? error.message : String(error), 400); }
        }
        if (id && path.length === 3 && request.method === "DELETE") return store.deleteFoundryArtifact(id) ? json({ deleted: true }) : apiError("not_found", "Foundry artifact not found", 404);
        // Step 7: a new mockup that starts from one version of this one.
        if (id && path.length === 4 && path[3] === "copy" && request.method === "POST") {
          const body = await readJson(request).catch(() => ({}));
          const version = isRecord(body) && typeof body.version === "number" && Number.isSafeInteger(body.version) && body.version > 0 ? body.version : undefined;
          try { return json(store.copyFoundryArtifact(id, version), 201); }
          catch (error) { return apiError(error instanceof NotFoundError ? "not_found" : "invalid_request", error instanceof Error ? error.message : String(error), error instanceof NotFoundError ? 404 : 400); }
        }
        // Pages that remember: what a page saved, one named value at a time,
        // and a question the page asks the chat's model (thinking off, no tools).
        if (id && path.length === 4 && path[3] === "data") {
          try {
            if (request.method === "GET") return json({ data: store.getFoundryData(id) });
            if (request.method === "POST") {
              const body = await readJson(request);
              if (!isRecord(body) || typeof body.name !== "string") return apiError("invalid_request", "A saved value needs a name", 400);
              return json({ data: store.setFoundryData(id, body.name, body.value ?? null) });
            }
          } catch (error) { return apiError(error instanceof NotFoundError ? "not_found" : "invalid_request", error instanceof Error ? error.message : String(error), error instanceof NotFoundError ? 404 : 400); }
        }
        // Notes pinned on this mockup and not sent yet (an empty list forgets them).
        if (id && path.length === 4 && path[3] === "notes" && request.method === "PUT") {
          const body = await readJson(request);
          if (!isRecord(body) || typeof body.version !== "number" || !Array.isArray(body.notes) || !body.notes.every(isRecord)) return apiError("invalid_request", "Notes need a version and a list", 400);
          try { store.setWaitingFoundryNotes(id, body.version, body.notes as Record<string, unknown>[]); return json({ ok: true }); }
          catch (error) { return apiError(error instanceof NotFoundError ? "not_found" : "invalid_request", error instanceof Error ? error.message : String(error), error instanceof NotFoundError ? 404 : 400); }
        }
        // Pass 240 A: a real picture a mockup shows, kept with it (the bytes by hash, in the artifact folder).
        if (id && path.length === 5 && path[3] === "shots" && request.method === "GET") {
          const shot = store.getFoundryShot(id, path[4]!);
          if (!shot) return apiError("not_found", "Picture not found", 404);
          try { return new Response(new Uint8Array(await readArtifact(store, shot, false)), { headers: { "Content-Type": shot.mimeType, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } }); }
          catch { return apiError("not_found", "Picture not found", 404); }
        }
        if (id && path.length === 4 && path[3] === "ask" && request.method === "POST") {
          const body = await readJson(request);
          const question = isRecord(body) && typeof body.question === "string" ? body.question.trim() : "";
          if (!question) return apiError("invalid_request", "Ask a question", 400);
          const artifact = store.getFoundryArtifact(id);
          if (!artifact) return apiError("not_found", "Foundry artifact not found", 404);
          const wait = askLimits.take(id);
          if (wait) return apiError("rate_limited", wait, 429);
          const inference = snapshotTurnInference(processor, false, { light: true });
          const lease = await scheduler.for(inference.providerId).acquire(`foundry-ask:${randomUUID()}`, request.signal);
          try { return json({ answer: await askOnce((messages, signal) => inference.stream(messages, [], signal), artifact.title, question) }); }
          catch (error) { return apiError("ask_failed", error instanceof Error ? error.message : String(error), 502); }
          finally { lease.release(); }
        }
        return apiError("not_found", "Unknown Foundry request", 404);
      }

      if(request.method==="POST"&&path.length===5&&path[0]==="v1"&&path[1]==="sessions"&&path[3]==="artifacts"&&path[4]==="import"){
        const session=store.getSession(path[2]!);if(!session?.workspace)return apiError("not_found","Workspace session not found",404);
        const turn=session.turns.at(-1);if(!turn)return apiError("invalid_state","Start a conversation before importing a reference",409);
        const body=await readJson(request);if(!isRecord(body)||typeof body.path!=="string"||body.path.length>4096)return apiError("invalid_request","A workspace image path is required",400);
        try{const output=await viewImageTool().executeWithArtifacts!({path:body.path},{workspaceRoot:session.workspace.root,sessionId:session.id,signal:request.signal});
          if(typeof output==="string"||!output.images.length)return apiError("invalid_request","Image unavailable",400);
          if(body.viewport!==undefined){const viewport=body.viewport;if(!isRecord(viewport)||![viewport.width,viewport.height].every(value=>Number.isSafeInteger(value)&&Number(value)>0&&Number(value)<=32768)||(viewport.deviceScaleFactor!==undefined&&(!(typeof viewport.deviceScaleFactor==="number")||viewport.deviceScaleFactor<=0||viewport.deviceScaleFactor>8)))return apiError("invalid_request","Invalid viewport dimensions",400);output.images[0]!.viewport={width:Number(viewport.width),height:Number(viewport.height),...(typeof viewport.deviceScaleFactor==="number"?{deviceScaleFactor:viewport.deviceScaleFactor}:{})};}
          const artifact=await ingestImage(store,output.images[0]!,{sessionId:session.id,turnId:turn.id,toolCallId:randomUUID(),name:body.reference===true?"reference_import":"image_import"},0);return json(artifact,201);
        }catch(error){return apiError("invalid_request",error instanceof Error?error.message:String(error),400);}
      }

      // Read-only capability of the chat's actual inference route, including
      // the Assistant's pinned model and native-agent transport limitations.
      if (request.method === "GET" && path.length === 4 && path[0] === "v1" && path[1] === "sessions" && path[3] === "input-capabilities") {
        if (!store.getSession(path[2]!)) return apiError("not_found", "Session not found", 404);
        try {
          const inference = inferenceIn(path[2]!, undefined);
          return json({
            sessionId: path[2]!, provider: inference.providerId, model: inference.modelId,
            images: { enabled: acceptsImageInput(inference), mimeTypes: ["image/png", "image/jpeg", "image/webp"],
              maxBytes: 20 * 1024 * 1024, maxCount: 6 },
          } satisfies SessionInputCapabilities);
        } catch (error) {
          return apiError("not_supported", error instanceof Error ? error.message : "Image input capability is unavailable", 400);
        }
      }

      // An image the person attaches to their next message: checked and held
      // here until the message names it in attachmentIds, then saved as an
      // image artifact of that turn.
      if (request.method === "POST" && path.length === 4 && path[0] === "v1" && path[1] === "sessions" && path[3] === "attachments") {
        const session = store.getSession(path[2]!);
        if (!session) return apiError("not_found", "Session not found", 404);
        const mimeType = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
        // Any other file (pass 205 A): kept if its text can be read, so the
        // message can carry it; refused with why when it can't.
        if (mimeType.startsWith("image/") && !["image/png", "image/jpeg", "image/webp", "image/svg+xml"].includes(mimeType)) return apiError("invalid_request", "Attach a PNG, JPEG or WebP image", 400);
        if (!["image/png", "image/jpeg", "image/webp"].includes(mimeType)) {
          if (Number(request.headers.get("content-length") ?? 0) > MAX_COPY_BYTES) return apiError("invalid_request", "Files can be at most 30 MB", 400);
          const data = Buffer.from(await request.arrayBuffer());
          if (!data.byteLength) return apiError("invalid_request", "That file is empty", 400);
          if (data.byteLength > MAX_COPY_BYTES) return apiError("invalid_request", "Files can be at most 30 MB", 400);
          let filename = "file";
          try { filename = decodeURIComponent(request.headers.get("x-demesne-filename") ?? "file"); } catch { /* keep the default */ }
          filename = filename.replace(/[\u0000-\u001f/\\]/g, "").slice(0, 200) || "file";
          // A name with no ending takes one from its type, so it's read as what it is.
          const ending = ({ "application/pdf": ".pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx", "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx" } as Record<string, string>)[mimeType];
          if (ending && !/\.[a-z0-9]{1,5}$/i.test(filename)) filename += ending;
          const scratch = mkdtempSync(join(tmpdir(), "demesne-file-"));
          try {
            const at = join(scratch, filename);
            writeFileSync(at, data, { mode: 0o600 });
            await fileText(at);
          } catch (error) {
            return apiError("invalid_request", `${filename} can't be read: ${error instanceof Error ? error.message : String(error)}`, 400);
          } finally { rmSync(scratch, { recursive: true, force: true }); }
          const attachment: TurnAttachment = { id: randomUUID(), filename, width: 0, height: 0, kind: "file", size: data.byteLength };
          uploads.set(attachment.id, { sessionId: session.id, data, mimeType, attachment });
          for (const id of uploads.keys()) { if (uploads.size <= 24) break; uploads.delete(id); }
          return json(attachment, 201);
        }
        if (Number(request.headers.get("content-length") ?? 0) > 20 * 1024 * 1024) return apiError("invalid_request", "Images can be at most 20 MB", 400);
        const data = Buffer.from(await request.arrayBuffer());
        if (!data.byteLength || data.byteLength > 20 * 1024 * 1024) return apiError("invalid_request", "Images can be at most 20 MB", 400);
        let filename = "image";
        try { filename = decodeURIComponent(request.headers.get("x-demesne-filename") ?? "image"); } catch { /* keep the default */ }
        filename = filename.replace(/[\u0000-\u001f/\\]/g, "").slice(0, 200) || "image";
        try {
          const size = await imageSize(data, mimeType);
          const attachment: TurnAttachment = { id: randomUUID(), filename, ...size };
          uploads.set(attachment.id, { sessionId: session.id, data, mimeType, attachment });
          // Uploads nobody sent are dropped oldest first.
          for (const id of uploads.keys()) { if (uploads.size <= 24) break; uploads.delete(id); }
          return json(attachment, 201);
        } catch (error) { return apiError("invalid_request", error instanceof Error ? error.message : String(error), 400); }
      }

      // Sources kept with a chat (pass 204): a file or folder by its path, a
      // link, or a picture from the composer by its upload id.
      if (path.length >= 4 && path[0] === "v1" && path[1] === "sessions" && path[3] === "sources") {
        const session = store.getSession(path[2]!);
        if (!session) return apiError("not_found", "Session not found", 404);
        try {
          if (request.method === "GET" && path.length === 4) return json({ sources: sources.list(session.id) });
          if (request.method === "DELETE" && path.length === 5) return json({ sources: sources.remove(session.id, path[4]!) });
          if (request.method === "POST" && path.length === 4) {
            const body = await readJson(request);
            const field = (key: string) => isRecord(body) && typeof body[key] === "string" && (body[key] as string).trim() ? (body[key] as string).trim() : undefined;
            const url = field("url"), file = field("path"), attachmentId = field("attachmentId");
            let source;
            if (url) source = await sources.addLink(session.id, url, (link) => linkTitle(tools.get("web_fetch"), link));
            else if (file) source = sources.addPath(session.id, file, session.workspace?.root);
            else if (attachmentId) {
              const upload = uploads.get(attachmentId);
              if (!upload || upload.sessionId !== session.id) return apiError("not_found", "That picture isn't waiting to be sent any more", 404);
              const name = upload.attachment.filename, ending = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp" }[upload.mimeType] ?? "";
              source = sources.addData(session.id, /\.[a-z0-9]{2,5}$/i.test(name) ? name : `${name}${ending}`, upload.data);
            } else return apiError("invalid_request", "Pass url, path or attachmentId", 400);
            return json({ source, sources: sources.list(session.id) }, 201);
          }
        } catch (error) {
          if (error instanceof SourceError) return apiError("invalid_request", error.message, 400);
          throw error;
        }
        return apiError("not_found", "Not found", 404);
      }

      // Stop on a background sub-agent's line (pass 190 A).
      if (request.method === "POST" && path.length === 5 && path[0] === "v1" && path[1] === "sessions" && path[3] === "agents" && path[4] === "stop") {
        if (!store.getSession(path[2]!)) return apiError("not_found", "Session not found", 404);
        const body = await request.json().catch(() => null) as { toolCallId?: unknown } | null;
        if (typeof body?.toolCallId !== "string") return apiError("invalid_request", "toolCallId is required", 400);
        return json({ stopped: engine.stopAgent(body.toolCallId) });
      }

      // A file shown in its preview card (pass 188 A).
      if (request.method === "GET" && path.length === 4 && path[0] === "v1" && path[1] === "sessions" && path[3] === "preview") {
        const session = store.getSession(path[2]!);
        if (!session) return apiError("not_found", "Session not found", 404);
        try { return json(previewFile(session.workspace?.root ?? null, url.searchParams.get("path") ?? "")); }
        catch (error) { return apiError("preview_unavailable", error instanceof Error ? error.message : String(error), error instanceof PreviewError ? error.status : 400); }
      }

      if (request.method === "GET" && path[0] === "v1" && path[1] === "sessions" && path[3] === "artifacts") {
        const sessionId = path[2]!;
        if (!store.getSession(sessionId)) return apiError("not_found", "Session not found", 404);
        if (path.length === 4) {
          const after = Number(url.searchParams.get("after") ?? 0);
          const limit = Number(url.searchParams.get("limit") ?? 50);
          if (!Number.isSafeInteger(after) || after < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) return apiError("invalid_request", "Invalid artifact cursor or limit", 400);
          return json(store.listImageArtifacts(sessionId, after, limit));
        }
        const artifact = store.getImageArtifact(sessionId, path[4]!);
        if (!artifact) return apiError("not_found", "Artifact not found", 404);
        if (path.length === 5) return json(artifact);
        if (path.length === 6 && path[5] === "content") {
          const variant = url.searchParams.get("variant") ?? "preview";
          if (variant !== "preview" && variant !== "original") return apiError("invalid_request", "Invalid image variant", 400);
          try {
            const bytes = await readArtifact(store, artifact, variant === "preview");
            return new Response(new Uint8Array(bytes), { headers: { "Content-Type": variant === "preview" ? "image/png" : artifact.mimeType,
              "Content-Length": String(bytes.byteLength), "ETag": `"${artifact.sha256}-${variant}"` } });
          } catch { return apiError("not_found", "Image content unavailable", 404); }
        }
      }

      if (request.method === "GET" && path.length === 4 && path[0] === "v1" && path[1] === "sessions" && path[3] === "file") {
        // One file's text for the viewer: GET /v1/sessions/:id/file?path=src/a.ts
        const session = store.getSession(path[2]!);
        if (!session) return apiError("not_found", "Session not found", 404);
        if (!session.workspace) return apiError("invalid_state", "Session has no workspace", 409);
        const target = url.searchParams.get("path");
        if (!target) return apiError("invalid_request", "path is required", 400);
        const file = readWorkspaceText(session.workspace.root, target);
        if (url.searchParams.get("status") === "1") {
          const { content, ...status } = file;
          return json(status);
        }
        const changes = file.content === null ? undefined : workspaceFileChanges(session.workspace.root, target);
        return json(changes ? { ...file, changes } : file);
      }

      if (request.method === "GET" && path.length === 4 && path[0] === "v1" && path[1] === "sessions" && path[3] === "files") {
        const session = store.getSession(path[2]!);
        if (!session) return apiError("not_found", "Session not found", 404);
        if (!session.workspace) return apiError("invalid_state", "Session has no workspace", 409);
        // A chat whose folder was removed (a deleted worktree) says so instead of throwing ENOENT.
        if (!existsSync(session.workspace.root)) return apiError("workspace_missing", "The project folder is gone", 410);
        if (url.searchParams.get("details") === "1") return json({ entries: workspaceFileInfo(session.workspace.root) });
        return json({ files: listWorkspaceFiles(session.workspace.root) });
      }

      // Its pull request on the row: what gh says about the chats' pull requests.
      if (request.method === "GET" && path.length === 3 && path[0] === "v1" && path[1] === "sessions" && path[2] === "prs") {
        const ids = (url.searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 100);
        const fresh = url.searchParams.get("fresh") === "1";
        const found = await Promise.all(ids.map(async (id) => {
          const session = store.getSession(id);
          if (!session?.prUrl) return null;
          const pr = await pullRequests.get(session.prUrl, session.workspace?.root ?? null, fresh);
          return pr ? [id, pr] as const : null;
        }));
        const response: SessionPullRequestsResponse = { pullRequests: Object.fromEntries(found.filter((entry) => entry !== null)) };
        return json(response);
      }

      // The chat's cache line, for the context card (cache-line.ts).
      if (request.method === "GET" && path.length === 4 && path[0] === "v1" && path[1] === "sessions" && path[3] === "cache") {
        if (!store.getSession(path[2]!)) return apiError("not_found", "Session not found", 404);
        const calls = store.chatCacheCalls(path[2]!), last = calls.at(-1);
        // How long the newest request's model keeps its cache, if it is still configured.
        let life = { keepsMs: null as number | null, ownMachine: false };
        if (last) for (const model of [last.model, undefined]) {
          try {
            const inference = snapshotTurnInference(processor, undefined, model ? { model } : undefined);
            if (inference.providerId !== last.provider || inference.modelId !== last.model) continue;
            life = { keepsMs: cacheClock.coldAfterMs(inference), ownMachine: (inference.cacheLifeMs ?? 0) >= CACHE_LIFE_MS.ownMachine };
            break;
          } catch { /* a model that is no longer offered: its lifetime is not known */ }
        }
        return json({ cache: chatCache(calls, life) } satisfies ChatCacheResponse);
      }

      if (request.method === "GET" && path.length === 3 && path[0] === "v1" && path[1] === "sessions") {
        const state = store.getSessionState(path[2]!);
        if (!state) return apiError("not_found", "Session not found", 404);
        const root = state.session.workspace?.root;
        const [branch, sync] = root ? await Promise.all([detectGitBranch(root), detectGitSync(root)]) : [null, null];
        const session = state.session.workspace && branch
          ? { ...state.session, workspace: { ...state.session.workspace, gitBranch: branch, ...(sync ? { gitAhead: sync.ahead, gitBehind: sync.behind } : {}) } }
          : state.session;
        return json({ ...state, session, sessionGrants: permissions.listGrants(path[2]!), sources: sources.list(path[2]!) });
      }

      // The chat's Keep list: add a line, or take one off (pass 114).
      if (request.method === "POST" && path.length === 4 && path[0] === "v1" && path[1] === "sessions" && path[3] === "keep") {
        const body = await readJson(request);
        const text = (key: string) => isRecord(body) && typeof body[key] === "string" && (body[key] as string).trim() ? (body[key] as string).slice(0, 300) : undefined;
        const add = text("add"), remove = text("remove");
        if (!add && !remove) return apiError("invalid_request", "Pass add or remove", 400);
        if (!store.getSession(path[2]!)) return apiError("not_found", "Session not found", 404);
        const edits = keepEdits.update(path[2]!, { add, remove });
        const messages = store.getModelContextTranscript(path[2]!).map((entry) => entry.message);
        return json({ keep: keepLines(messages, store.getSessionCheckpoint(path[2]!)?.keep, edits) });
      }
      if (request.method === "POST" && path.length === 4 && path[0] === "v1" && path[1] === "sessions" && path[3] === "compact") {
        const body = parseCompactSessionRequest(await readJson(request));
        const inference = inferenceIn(path[2]!, false);
        const { turn, event } = store.createTurn(path[2]!, `/compact${body.instructions ? ` ${body.instructions}` : ""}`, "deny", false, false, "compaction");
        queueTurn(turn, inference);
        return json({ turn, eventId: event.eventId } satisfies SubmitTurnResponse, 202);
      }

      if (
        request.method === "POST" &&
        path.length === 4 &&
        path[0] === "v1" &&
        path[1] === "sessions" &&
        path[3] === "turns"
      ) {
        const body = parseSubmitTurnRequest(await readJson(request));
        let inference: TurnInference;
        try {
          inference = inferenceIn(path[2]!, body.thinkingEnabled);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Turn processor cannot snapshot inference configuration";
          return apiError("not_supported", message, 400);
        }
        if (body.requireImageInput === true && (body.attachmentIds ?? []).some((id) => uploads.get(id)?.attachment.kind !== "file") && !acceptsImageInput(inference)) {
          return apiError("image_input_unavailable", "This chat's current model isn't set up to read images. Choose an image-capable setup on your PC and try again.", 400);
        }
        const held = (body.attachmentIds ?? []).map((id) => {
          const upload = uploads.get(id);
          if (!upload || upload.sessionId !== path[2]) throw new ProtocolValidationError("An attached image is missing; attach it again");
          return upload;
        });
        // A file goes with its message and stays with the chat as a source.
        const attachments = held.map((upload) => upload.attachment.kind === "file"
          ? { ...upload.attachment, sourceId: sources.addData(path[2]!, upload.attachment.filename, upload.data).id }
          : upload.attachment);
        const { turn, event } = store.createTurn(
          path[2]!,
          body.content,
          body.permissionMode ?? "deny",
          body.thinkingEnabled,
          body.planOnly ?? false,
          "chat",
          attachments,
          body.fromDrive ?? false,
        );
        for (const upload of held) {
          uploads.delete(upload.attachment.id);
          if (upload.attachment.kind === "file") continue;
          // A failed save leaves the message's text naming the image; the
          // model just doesn't receive its pixels.
          await ingestImage(store, { data: upload.data, mimeType: upload.mimeType, filename: upload.attachment.filename },
            { sessionId: turn.sessionId, turnId: turn.id, toolCallId: randomUUID(), name: "upload", id: upload.attachment.id }, 0).catch(() => undefined);
        }
        queueTurn(turn, inference);
        const response: SubmitTurnResponse = { turn, eventId: event.eventId };
        return json(response, 202);
      }

      if (path[0] === "v1" && path[1] === "themes" && path.length === 2) {
        if (request.method === "GET") return json(themes.snapshot());
        if (request.method === "POST") {
          const body=await readJson(request);
          if(!isRecord(body))throw new ProtocolValidationError("Expected a theme selection");
          if(body.action === "undo")return json(themes.undo());
          if(body.action === "select" && typeof body.name === "string")return json(themes.select(body.name));
          if(body.action === "system-source") {
            if(typeof body.enabled!=="boolean" || typeof body.path!=="string")throw new ProtocolValidationError("Expected system palette enabled and path");
            try { return json(themes.configureSystem(body.enabled,body.path)); }
            catch(error) { return apiError("invalid_request",error instanceof Error?error.message:String(error),400); }
          }
          throw new ProtocolValidationError("Expected select, undo or system-source theme action");
        }
      }
      if (request.method === "POST" && path.length === 4 && path[0] === "v1" && path[1] === "sessions" && path[3] === "themefy") {
        const body=await readJson(request);
        if(!isRecord(body) || (body.preferences !== undefined && (typeof body.preferences !== "string" || body.preferences.length>2000)))throw new ProtocolValidationError("Theme preferences must be at most 2000 characters");
        const inference=inferenceIn(path[2]!,true);
        const content=`/themefy${body.preferences ? ` ${body.preferences}`:""}`;
        const {turn,event}=store.createTurn(path[2]!,content,"ask",true,false,"themefy");
        queueTurn(turn,inference);
        return json({turn,eventId:event.eventId} satisfies SubmitTurnResponse,202);
      }
      if (request.method === "POST" && path.length === 3 && path[0] === "v1" && path[1] === "questions") {
        const id=path[2]!, input=await readJson(request), pending=store.userQuestions.get(id);
        if (!pending) return apiError("not_found","Question not found",404);
        if (!["waiting","paused"].includes(pending.status)) return apiError("invalid_state","This question is already closed",409);
        const original=store.getTurn(pending.turnId)!;
        const live=questions.has(id), open=pending.open === true;
        if (!live && !open && ["queued","running"].includes(original.status)) return apiError("invalid_state","The question is not ready to receive an answer",409);
        const action=isRecord(input) && input.answers === undefined ? parseQuestionActionRequest(input) : undefined;
        const legacy=action ? undefined : parseAnswerQuestionsRequest(input);
        const finishing=legacy !== undefined || action?.action === "answer" && pending.answers.length+1 === pending.questions.length
          || action?.action === "resume" && pending.answers.length === pending.questions.length;
        const otherPending=store.userQuestions.list(pending.sessionId).some(q=>q.turnId===pending.turnId && q.id!==id);
        let resumeInference:TurnInference | undefined;
        if(!live && finishing && (open || !otherPending)) {
          try {resumeInference=inferenceIn(original.sessionId,original.thinkingEnabled ?? undefined);}
          catch(error){return apiError("not_supported",`Select an available model before resuming: ${error instanceof Error?error.message:"model unavailable"}`,400);}
        }
        let state=pending;
        if (legacy) {
          const { answers }=legacy;
          if (answers.length !== pending.questions.length) return apiError("invalid_state","Answers must match every question",409);
          store.resolveQuestions(id,pending.toolCallId,answers);
          state=store.userQuestions.get(id)!;
        } else {
          state=store.updateQuestion(id,action!);
          if (action!.action === "answer") questions.resume(id);
          if (action!.action === "draft" && state.status === "waiting") questions.resume(id);
          if (!action) throw new InvalidStateError("Question action missing");
          if (action.action === "pause") { questions.pause(id,false); return json({question:state},202); }
          if (action.action === "resume") {
            questions.resume(id);
            if(state.answers.length < state.questions.length)return json({question:state},202);
          }
          // Dismissing an open question leaves the agent's work running.
          if (action.action === "cancel" && open) return json({question:state},202);
          if (action.action === "cancel") {
            store.cancelQuestions(pending.turnId);
            const controller=activeControllers.get(pending.turnId);
            if (controller) {
              store.cancelTurn(pending.turnId);
              controller.abort(new DOMException("Question cancelled by user","AbortError"));
              questions.cancelTurn(pending.turnId,controller.signal.reason);
              permissions.cancelTurn(pending.turnId,controller.signal.reason);
            }
            return json({question:state},202);
          }
          if (action.action === "draft" || state.answers.length < state.questions.length) return json({question:state},202);
          store.resolveQuestions(id,pending.toolCallId,state.answers);
          state=store.userQuestions.get(id)!;
        }
        if (live) {
          if (!questions.resolve(id,state.answers)) throw new InvalidStateError("Question waiter could not consume the answers");
          return json({question:state},202);
        }
        if (open) return json({question:state,...deliverAnswer(state,resumeInference)},202);
        if(otherPending)return json({question:state},202);
        // The old model turn was interrupted on daemon shutdown. Resume from
        // saved history only after the person explicitly finishes answering.
        const answers=store.userQuestions.forTurn(state.turnId).filter(q=>q.status==="answered")
          .flatMap(request=>request.questions.map((q,index)=>`${q.question}\nUser answer: ${request.answers[index]?.answer ?? "explicitly skipped"}`)).join("\n");
        const previous=original.kind === "themefy" ? `Previous interview turn: ${original.id}\n` : "";
        const content=`Continue this interrupted request using the user's recorded answers. Preserve their latest refinements and ask one follow-up at a time if necessary.\n${previous}Original request: ${original.content}\n${answers}`;
        const resumed=store.createTurn(state.sessionId,content,original.permissionMode,original.thinkingEnabled ?? undefined,original.planOnly ?? false,original.kind ?? "chat");
        queueTurn(resumed.turn,resumeInference!);
        return json({question:state,turnId:resumed.turn.id,eventId:resumed.event.eventId},202);
      }

      if (
        request.method === "POST" &&
        path.length === 3 &&
        path[0] === "v1" &&
        path[1] === "permissions"
      ) {
        const body = parseResolvePermissionRequest(await readJson(request));
        if (!permissions.resolve(path[2]!, body.decision, body.scope)) {
          return apiError("invalid_state", "Permission is no longer pending", 409);
        }
        return json({ permissionId: path[2], decision: body.decision }, 202);
      }

      if (
        request.method === "POST" &&
        path.length === 4 &&
        path[0] === "v1" &&
        path[1] === "turns" &&
        path[3] === "cancel"
      ) {
        const turnId = path[2]!;
        const controller = activeControllers.get(turnId);
        if (!controller) {
          const turn = store.getTurn(turnId);
          if (!turn) return apiError("not_found", "Turn not found", 404);
          return apiError("invalid_state", `Turn cannot be cancelled from ${turn.status}`, 409);
        }
        const { turn, event } = store.cancelTurn(turnId);
        store.cancelQuestions(turnId);
        controller.abort(new DOMException("Turn cancelled", "AbortError"));
        permissions.cancelTurn(turnId, controller.signal.reason);
        questions.cancelTurn(turnId, controller.signal.reason);
        const response: CancelTurnResponse = { turn, eventId: event.eventId };
        return json(response);
      }

      if (
        request.method === "POST" &&
        path.length === 4 &&
        path[0] === "v1" &&
        path[1] === "sessions" &&
        path[3] === "undo"
      ) {
        return undoSession(path[2]!, parseUndoSessionRequest(await readOptionalJson(request)));
      }
      if (request.method === "POST" && path[0] === "v1" && path[1] === "sessions" && path[3] === "steer" && path.length === 4) {
        return steerSession(path[2]!, parseSteerTurnRequest(await readOptionalJson(request)));
      }
      if (request.method === "POST" && path[0] === "v1" && path[1] === "sessions" && path[3] === "again" && path.length === 4) {
        return askAgain(path[2]!, parseTurnVersionRequest(await readJson(request)).turnId);
      }
      if (request.method === "POST" && path[0] === "v1" && path[1] === "sessions" && path[3] === "versions" && path.length === 4) {
        return chooseVersion(path[2]!, parseTurnVersionRequest(await readJson(request)).turnId);
      }
      if (request.method === "POST" && path[0] === "v1" && path[1] === "sessions" && path[3] === "rewind" && path.length === 4) {
        return rewindSession(path[2]!, parseRewindSessionRequest(await readOptionalJson(request)));
      }
      if (request.method === "POST" && path[0] === "v1" && path[1] === "sessions" && path[3] === "rewind" && path[4] === "redo" && path.length === 5) {
        return redoRewind(path[2]!);
      }

      if(path[0]==="v1"&&path[1]==="sessions"&&path[2]&&["review","commands"].includes(path[3]??"")){
        const session=store.getSession(path[2]);if(!session?.workspace)return apiError("not_found","Workspace session not found",404);
        if(request.method==="GET"&&path[3]==="review"&&path.length===4){
          const scope=url.searchParams.get("scope")??"turn";if(!["turn","session","workspace"].includes(scope))return apiError("invalid_request","Invalid review scope",400);
          try{return json(workspaceReview(store,session.id,scope as ReviewScope,url.searchParams.get("turn")??session.turns.at(-1)?.id));}catch(error){return apiError("review_unavailable",error instanceof Error?error.message:String(error),400);}
        }
        if(request.method==="GET"&&path[3]==="commands"&&path.length===4){const active=session.turns.findLast(turn=>turn.status==="running"||turn.status==="queued");return json({...commands.list(session.id,session.workspace.root,url.searchParams.get("output")??"all"),queuePosition:active?scheduler.queuePosition(active.id):null});}
        if(request.method==="POST"&&path[3]==="commands"&&path.length===6){
          if(path[5]==="stop")return commands.stop(session.id,path[4]!)?json({stopping:true},202):apiError("not_found","No running command with this id in this session",404);
          if(path[5]==="rerun"){try{return json({id:await commands.rerun(session.id,path[4]!,tools.get("run_command")!)},202);}catch(error){return apiError("invalid_state",error instanceof Error?error.message:String(error),409);}}
        }
      }

      if (request.method === "GET" && path.length === 4 && path[0] === "v1" && path[1] === "sessions" && path[3] === "changes") {
        const sessionId = path[2]!;
        const session = store.getSession(sessionId);
        if (!session) return apiError("not_found", "Session not found", 404);
        if (!session.workspace) return apiError("invalid_state", "Session has no workspace", 409);
        const requestedTurn = url.searchParams.get("turn")?.trim();
        const target = requestedTurn ? store.undoableTurn(sessionId, requestedTurn) ?? { turnId: requestedTurn } : store.undoableTurn(sessionId);
        if (!target) return apiError("not_found", "No turn with snapshots to review", 404);
        const snapshots = store.snapshotsForTurn(sessionId, target.turnId);
        if (!snapshots) return apiError("not_found", "Turn not found", 404);
        const workspaceRoot = session.workspace.root;
        const changes = buildTurnChanges(snapshots, {
          readCurrent: (relativePath) => {
            try {
              const absolute = resolveWorkspacePath(workspaceRoot, relativePath, true, true);
              if (!existsSync(absolute) || !lstatSync(absolute).isFile()) return null;
              return readFileSync(absolute).toString("utf8");
            } catch {
              return null;
            }
          },
        });
        const response: TurnChangesResponse = { turnId: target.turnId, changes };
        return json(response);
      }

      if (request.method === "GET" && path.length === 4 && path[0] === "v1" && path[1] === "sessions" && path[3] === "replay") {
        const after = Number(url.searchParams.get("after") ?? 0);
        const through = Number(url.searchParams.get("through"));
        if (!url.searchParams.has("through") || !Number.isSafeInteger(after) || after < 0 || !Number.isSafeInteger(through) || through < after) {
          return apiError("invalid_request", "Valid after and through history cursors are required", 400);
        }
        return new Response(replay.page(path[2]!, after, through), {
          headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
        });
      }

      if (request.method === "GET" && url.pathname === "/v1/events") {
        const sessionId = url.searchParams.get("session_id")?.trim();
        if (!sessionId) return apiError("invalid_request", "session_id is required", 400);
        if (!store.getSession(sessionId)) return apiError("not_found", "Session not found", 404);
        const after = parseEventCursor(url.searchParams.get("after"), request.headers.get("last-event-id"));
        return eventStream(store, hub, sessionId, after, (close) => {
          activeStreamClosers.add(close);
          return () => activeStreamClosers.delete(close);
        });
      }

      return apiError("not_found", "Route not found", 404);
    } catch (error) {
      if (error instanceof NotFoundError) return apiError("not_found", error.message, 404);
      if (error instanceof InvalidStateError) return apiError("invalid_state", error.message, 409);
      if (error instanceof QuestionStateError) return apiError("invalid_state",error.message,409);
      if (error instanceof SyntaxError) return apiError("invalid_json", "Request body is not valid JSON", 400);
      if (error instanceof ProtocolValidationError) return apiError("invalid_request", error.message, 400);
      if (request.signal.aborted || error instanceof DOMException && error.name === "AbortError") return apiError("cancelled","Request connection closed",499);
      console.error("Unhandled daemon request error", error);
      return apiError("internal_error", "Unexpected server error", 500);
    } finally {
      activeRequests -= 1;
      if (activeRequests === 0) {
        for (const resolve of requestDrainWaiters) resolve();
        requestDrainWaiters.clear();
      }
    }
  }

  return {
    fetch,
    reload,
    ready: mcpReady,
    close() {
      closePromise ??= closeApplication();
      return closePromise;
    },
  };

  async function closeApplication(): Promise<void> {
      closing = true;
      ownBrowser?.close();
      outsideSignins?.close();
      browserHistory.flush();
      for (const timer of awayTimers.values()) clearTimeout(timer);
      driveLifecycle.abort(new DOMException("Daemon shutting down", "AbortError"));
      clearInterval(driveAutoTimer);
      clearInterval(routinesTimer);
      clearInterval(socialsTimer);
      clearInterval(personalIndexTimer);
      personalIndexing.abort();
      for (const close of [...activeStreamClosers]) close();
      if (activeRequests > 0) {
        await new Promise<void>((resolve) => requestDrainWaiters.add(resolve));
      }
      for (const [turnId, controller] of activeControllers) {
        const turn = store.getTurn(turnId);
        if (turn?.status === "queued" || turn?.status === "running") {
          const waiting=store.userQuestions.list(turn.sessionId).some(q=>q.turnId===turnId && !q.open);
          if (waiting) { store.pauseQuestions(turnId); store.interruptTurn(turnId,"Question interview paused for daemon shutdown"); }
          else store.cancelTurn(turnId);
        }
        controller.abort(new DOMException("Daemon shutting down", "AbortError"));
        permissions.cancelTurn(turnId, controller.signal.reason);
        questions.cancelTurn(turnId, controller.signal.reason);
      }
      await scheduler.close(new DOMException("Daemon shutting down", "AbortError"));
      await Promise.allSettled(activeTurns);
      await Promise.allSettled(activeDriveDecisions);
      await mcpReady.catch(() => undefined);
      mcp.stop();
      heartbeat?.stop();
      await commands.close();
      backgroundProcesses.shutdownAll();
      store.close();
      personalIndex?.close();
  }
}

function restoreFile(absolute: string, data: Uint8Array | null): void {
  if (data === null) {
    if (existsSync(absolute)) {
      if (!lstatSync(absolute).isFile()) throw new Error("Undo target is not a regular file");
      unlinkSync(absolute);
    }
    return;
  }
  mkdirSync(dirname(absolute), { recursive: true, mode: 0o755 });
  const temporary = join(dirname(absolute), `.demesne-undo-${randomUUID()}.tmp`);
  try {
    writeFileSync(temporary, data, { flag: "wx", mode: 0o600 });
    renameSync(temporary, absolute);
  } finally {
    if (existsSync(temporary)) unlinkSync(temporary);
  }
}

/// Puts each file to `put`, but only if every one still reads `expect` (null:
/// absent); otherwise nothing is touched and the answer names the file.
function swapFiles(root: string, files: Array<{ path: string; expect: string | null; put: string | null }>): string | null {
  const prepared: Array<{ absolute: string; current: Uint8Array | null; put: string | null; mode: number | null }> = [];
  try {
    for (const file of files) {
      const absolute = resolveWorkspacePath(root, file.path, true, true);
      const exists = existsSync(absolute);
      const current = exists ? new Uint8Array(readFileSync(absolute)) : null;
      if (exists && (!lstatSync(absolute).isFile() || lstatSync(absolute).nlink > 1)) return `Rewind left everything as it was: ${file.path} isn't a plain file`;
      const text = current === null ? null : new TextDecoder().decode(current);
      if (text !== file.expect) return `Rewind left everything as it was: ${file.path} changed since`;
      prepared.push({ absolute, current, put: file.put, mode: exists ? lstatSync(absolute).mode & 0o7777 : null });
    }
  } catch {
    return "Rewind left everything as it was: a path is outside the workspace";
  }
  const applied: typeof prepared = [];
  try {
    for (const entry of prepared) {
      restoreFile(entry.absolute, entry.put === null ? null : new TextEncoder().encode(entry.put));
      // A script keeps its execute bit.
      if (entry.put !== null && entry.mode !== null) chmodSync(entry.absolute, entry.mode);
      applied.push(entry);
    }
  } catch (error) {
    console.error("Rewind failed; putting files back", error);
    for (const entry of applied.reverse()) {
      try { restoreFile(entry.absolute, entry.current); } catch (rollbackError) { console.error("Rewind rollback failed for", entry.absolute, rollbackError); }
    }
    return "Rewind couldn't write the files, so it left everything as it was";
  }
  return null;
}

function hashBytes(data: Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

function eventStream(
  store: DemesneStore,
  hub: EventHub,
  sessionId: string,
  afterEventId: number,
  registerCloser: (close: () => void) => () => void,
): Response {
  const encoder = new TextEncoder();
  let unsubscribe = () => {};
  let deregisterCloser = () => {};
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let streamController: ReadableStreamDefaultController<Uint8Array> | undefined;
  let closed = false;
  let cursor = afterEventId;
  let replayComplete = false;
  let replayBuffer: EventEnvelope[] = [];

  const cleanup = () => {
    unsubscribe();
    deregisterCloser();
    if (heartbeat) clearInterval(heartbeat);
  };

  const close = () => {
    if (closed) return;
    closed = true;
    cleanup();
    try {
      streamController?.close();
    } catch {
      // The client may already have cancelled the stream.
    }
  };

  const enqueue = (controller: ReadableStreamDefaultController<Uint8Array>, event: EventEnvelope) => {
    if (closed || event.eventId <= cursor) return;
    cursor = event.eventId;
    controller.enqueue(encoder.encode(encodeServerSentEvent(event)));
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      streamController = controller;
      controller.enqueue(encoder.encode(": connected\n\n"));
      unsubscribe = hub.subscribe(sessionId, (event) => {
        if (closed || event.eventId <= cursor) return;
        if (!replayComplete || (controller.desiredSize ?? 0) <= 0) {
          replayComplete = false;
          return;
        }
        try {
          enqueue(controller, event);
        } catch {
          close();
        }
      });
      deregisterCloser = registerCloser(close);
      heartbeat = setInterval(() => {
        if (closed || (controller.desiredSize ?? 0) <= 0) return;
        try {
          controller.enqueue(encoder.encode(": heartbeat\n\n"));
        } catch {
          close();
        }
      }, 15_000);
    },
    pull(controller) {
      try {
        while (!closed && (controller.desiredSize ?? 0) > 0) {
          if (replayBuffer.length === 0 && !replayComplete) {
            replayBuffer = store.eventsAfter(sessionId, cursor, 100);
            if (replayBuffer.length === 0) replayComplete = true;
          }
          const event = replayBuffer.shift();
          if (!event) break;
          enqueue(controller, event);
        }
      } catch (error) {
        closed = true;
        cleanup();
        controller.error(error);
      }
    },
    cancel() {
      closed = true;
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Content-Type": "text/event-stream",
      "X-Accel-Buffering": "no",
    },
  });
}

async function readOptionalJson(request: Request): Promise<unknown> {
  const declaredLength = request.headers.get("content-length");
  if (!request.body || (declaredLength !== null && Number(declaredLength) === 0)) return {};
  return readJson(request);
}

async function readJson(request: Request, maximumBytes = 512 * 1024): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    throw new ProtocolValidationError("Content-Type must be application/json");
  }
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > maximumBytes) {
    throw new ProtocolValidationError("Request body is too large");
  }
  if (!request.body) throw new ProtocolValidationError("Request body is required");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximumBytes) throw new ProtocolValidationError("Request body is too large");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(body);
  } catch {
    throw new ProtocolValidationError("Request body must be valid UTF-8");
  }
  return JSON.parse(text) as unknown;
}

function parseEventCursor(queryValue: string | null, headerValue: string | null): number {
  const values = [queryValue, headerValue].filter((value): value is string => value !== null);
  const cursors = values.length > 0 ? values.map(Number) : [0];
  if (cursors.some((value) => !Number.isSafeInteger(value) || value < 0)) {
    throw new ProtocolValidationError("Event cursor must be a non-negative integer");
  }
  return Math.max(...cursors);
}

function pathsOverlap(left: string, right: string): boolean {
  const leftToRight = relative(left, right);
  const rightToLeft = relative(right, left);
  const contains = (value: string) => value === "" || (!value.startsWith(`..${sep}`) && value !== ".." && !value.startsWith(sep));
  return contains(leftToRight) || contains(rightToLeft);
}

/// Compared in constant time, so response timing doesn't give the token away
/// a byte at a time.
export function bearerMatches(header: string | null, token: string): boolean {
  if (!header) return false;
  const given = Buffer.from(header), expected = Buffer.from(`Bearer ${token}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function json(value: unknown, status = 200): Response {
  return Response.json(value, { status });
}

function apiError(code: string, message: string, status: number): Response {
  const body: ApiErrorBody = { error: { code, message } };
  return json(body, status);
}

/// The system's temp folder, through any symlink (/var → /private/var on the Mac).
function canonicalTemp(): string {
  try { return realpathSync(tmpdir()); } catch { return tmpdir(); }
}
function within(path: string, folder: string): boolean {
  let real = path;
  try { real = realpathSync(path); } catch { /* gone: compare as written */ }
  return [path, real].some((item) => item === folder || item.startsWith(`${folder}/`) || item.startsWith("/private/tmp/") || (folder.startsWith("/private/var/folders/") && item.startsWith(folder.slice("/private".length))));
}
