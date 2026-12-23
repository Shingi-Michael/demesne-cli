import { resolveReasoningLevel } from "@demesne/protocol";
import { quietDom } from "./quiet-dom.ts";
import { THEMES } from "../../../packages/brand/src/theme.ts";
import { matchedRanges, matchesWords } from "./model-search.ts";
import { modelCardHTML } from "./model-card.ts";
import { commandIcon, groupWords, plainName, sectionRank, sectionTitle } from "./command-menu.ts";
import { compactedConversation } from "./compacted-conversation.ts";
import { SidebarProjectOrder } from "./sidebar-project-order.ts";
import { projectTone } from "./project-tone.ts";
import { markdown, MarkdownView } from "./markdown.ts";
import { ChatDOM, ComposerHeight, isWindowsDesktopChat } from "./windows-chat-redraw.ts";
import { splitNextPrompt } from "../../../packages/protocol/src/next-prompt.ts";
import { parseMailTurn } from "../../../packages/protocol/src/heartbeat-mail.ts";
import { parseThreadReport } from "../../../packages/protocol/src/thread-report.ts";
import { browserTarget } from "./browser-row.ts";
import { clockWords } from "./clock.ts";
import { browserSteps, completeAddress, replayableSteps, replayFrames, replayStep, replayWhere, type ReplayShot, downloadWords, pageRideMessage, visitedWhen, findWords, outsideDoing, type OutsideSignin, handOverAsk, keyInputs, localPage, pagePoint, RING_MS, ringSpot, openableOutside, shownAddress, splitDoing, splitOpen, splitWidth, tabName, zoomWords, type SplitDownload, type SplitTab } from "./browser-split.ts";
import { parseThreadNote } from "../../../packages/protocol/src/thread-note.ts";
import { light as threadLight, threadBriefHTML, threadsNews, threadReportHTML, threadsBegunHTML, threadsMessageHTML, threadsRibbonHTML, threadSideFix, threadSideHeadHTML, type ThreadsLook, type ThreadState } from "./threads-view.ts";
import { agentPlace, projectSlug, type NearbyAgent } from "../../../packages/protocol/src/agents-nearby.ts";
import { advance, cubeSvg, moving, restingCube } from "./working-cube.ts";
import { isHomeSky, mountMilkyWay, type HomeSky, type MilkyWay } from "./milkyway.ts";
import { awaySentences, lastPrompt, type AwayAsk, type AwayPart } from "./away.ts";
import { StateReceiver, type StateUpdate } from "./state-wire.ts";
import { codeDiff } from "@demesne/workbench/change-diff.ts";
import { subagentPhrase } from "@demesne/workbench/subagent-phrases.ts";
import { lastChecks } from "@demesne/workbench/turn-activity.ts";
import { editRetries, editFailed, foundryResult, type EditAttempts } from "./edit-retries.ts";
import { fileName, readPaths, stretchWords, stretches } from "./steps-fold.ts";
import { noteKey, notesMessage, reviewRows, type DiffNote } from "./turn-review.ts";
import { pointLabel, pointMessage, type PointPick, type PointSource, type Pointed } from "./point.ts";
import { linkMockups, mentionedMockups, mockupRefs, splitMockupRefs, type MockupName } from "./foundry-mention.ts";
import { chatsPage as chatsPageHtml, type ChatsPageChat, type ChatsSearch, type ChatsTab } from "./chats-page.ts";
import { readingLine, scheduledPage } from "./scheduled-page.ts";
import { agentMood, forYou, moodTitle, newSince, storiesOf, storyAgents, todayPage, unseenStories, whoName, type TodayUi } from "./today-page.ts";
import { agentFace } from "@demesne/brand";
import type { AgentRunsOn, MemoryView, SocialPost, SocialProfile, SocialRemembered, SocialsView } from "@demesne/client";
import { dayLine } from "./assistant-chat.ts";
import { chatOf, codeWithFiles, earlierOf, foundryPage, savedLine, shelfKey, versionsOf as foundryVersionsOf, type FoundryOpen } from "./foundry-page.ts";
import { galleryGrid, galleryPage, MAKE_KINDS, pageHead, type FoundryGallery, type GalleryView } from "./foundry-gallery.ts";
import { placeEdit } from "./foundry-edit.ts";
import { knobAt, knobsToSend, type KnobStore } from "./foundry-knobs.ts";
import { changeMessage, changeSaid, type FoundryChange } from "./foundry-change.ts";
import { FoundryLine, lineSays, plainAnswer, type LineAsk } from "./foundry-line.ts";
import { watchFoundrySites } from "./foundry-sites.ts";
import { errorMessage as foundryErrorMessage, watchFoundryErrors, type FoundryErrorState } from "./foundry-errors.ts";
import { keptNote, newNoteStore, notesMessage as foundryNotesMessage, notePictureFile, readKeptNote, watchFoundryNotes, type FoundryNote } from "./foundry-notes.ts";
import { FoundryChatArtifacts } from "./foundry-inline.ts";
import { WorkingLine, workingPhrases } from "./working-line.ts";
import { planLook, planMoved, planOf, planRibbonHTML, UPDATE_PLAN } from "./plan-ribbon.ts";
import { waitingFor, waitRow } from "./wait-row.ts";
import { cleanLook, pageLookGroup, pageLookRow, pageName, showPicture } from "./page-look-row.ts";
import { answersAfter, askedIn, askRowHTML } from "./ask-row.ts";
import { researchRowHTML } from "./research-row.ts";
import { crewRowHTML } from "./crew-row.ts";
import { catchUp, seenStore } from "./catch-up.ts";
import { foldsUp, partsLabel, pasteLabel, splitPastes, withPastes, type Paste } from "./pastes.ts";
import { fitImage, type FitOptions } from "./fit-image.ts";
import { chatPile, pileHTML, showPile, stepPicture, stepShotHTML, type PileShot } from "./shot-pile.ts";
import { chatRoutines, routinesCardHTML, routineTarget, ROUTINE_TOOL, ROUTINE_VERBS, ROUTINES_CARD } from "./routine-card.ts";
import { chatShown, latestShown, lookShown, peekShown, shownCardHTML, SHOWN_CARD, unpeekShown, type Shown } from "./shown-card.ts";
import { fileChipHTML, isPicture, MAX_FILE_BYTES, refusal, sizeWord } from "./file-chips.ts";
import { droppedLink, fieldLink, SOURCES_CARD, sourceOfStep, sourcesCardHTML, usedSources, type SourcesView } from "./sources-card.ts";
import { landShot, shotCardHTML, shotKey, shotPaste, shotsNote, type Rect, type WindowShot } from "./window-shots.ts";
import { drawPdf, fileName as previewFileName, foldPreview, growPreview, PREVIEW_CARD, previewCardHTML, rectOfElement, resizePreview, type OpenPreview } from "./file-preview.ts";
import { watchFoundryStages } from "./foundry-stage.ts";
import { drawKept } from "./foundry-keep.ts";
import { NOTHING_CAME, outAfter, outFor, outOnPage, outUnsent, type FoundryOut } from "./foundry-out.ts";
import type { MailState, MockupAsk } from "./foundry-mail.ts";
import { previewable, type CopyFormat, type FilePreview } from "@demesne/protocol";
import { RepoFlowView } from "./repo-flow.ts";
import { FileEditView } from "./file-edit.ts";
import { deferredChanges } from "./display-runs.ts";
import { animate, spring, stagger } from "animejs";
import { customizePage, type CustomizeUi } from "./customize-page.ts";
import { tableCells, tableCsv, tableMarkdown } from "./md-table.ts";
import { GLASS_DEFAULT, GLASS_SHARP_DEFAULT, glassAlphas, isInk, isSettingsSection, notifyKinds, parseNumber, settingsNav, settingsHome, settingsPage, SETTINGS_ORDER, type BrowserSigninsView, type Ink, type MemoryPageView, type NotifyKind, type SettingsInfo, type SettingsSection, type SettingsView } from "./settings-page.ts";
import type { CustomizeView } from "./customize.ts";
import type { ChatCache, FoundryArtifact, FoundryArtifactDetail, FoundryListResponse, FoundryShelfVersion, PlanLimits, ProjectLook, Routine, RoutineReading } from "@demesne/protocol";
import { cacheHalfHTML } from "./cache-line.ts";
import { glanceHTML, type Glance } from "./glance.ts";
import { backChoices, backState } from "./back-later.ts";
import { agoWords, prHandable, prHandText, prStanding } from "./pr-row.ts";
import { pullRequestNews, type SessionPullRequest } from "../../../packages/protocol/src/pull-requests.ts";
import { PLAN_LIMIT_AMBER, planUsed, planWindows } from "@demesne/protocol";
import { markNear, timelineMarks, type Mark, type TurnFacts } from "./timeline.ts";
import type { WorkspaceHost } from "./host.ts";
import type { WorkspaceRun, WorkspaceApproval, WorkspaceQuestion } from "./session-model.ts";
import { chatChanges, chatServers, contextInUse } from "./cards.ts";
import { whereCard } from "./where-card.ts";
import { OpenTabs } from "./tabs.ts";
import { GoogleAIForm } from "./google-ai-form.ts";
import { handleTabStripKey, updateTabStrip } from "./tab-strip.ts";
import { updateCheckLine, type AppUpdate } from "./release-line.ts";
import { keepNews, NEWS, newsSeen, startNews, unopened, whatsNewPage } from "./whats-new.ts";
import { chatIcon, DEMESNE_FACE, foldMark, SHAPES, type ChatIcon } from "./chat-icons.ts";
import { MemoryPill, tidiesToShow } from "./memory-pill.ts";
import { pills, type PillSpec } from "./pill.ts";
import { lightRows } from "./row-light.ts";
import { askDetails, askNote, askVerb } from "./approval-words.ts";
import { failReason } from "./fail-reason.ts";
import { commandLines } from "./command-lines.ts";
import { resultHTML, resultOpens, stepWhy } from "./step-result.ts";
import { CARD_LAP_MS, cardNews, cardWords } from "./card-light.ts";
import { brokeNews, brokeSeen, type BrokeSeen } from "./broke-news.ts";
import type {
  ToolEntry,
} from "@demesne/workbench/entries.ts";
import type {
  ModelDescriptor,
  ModelScore,
  ModelScoreboardResponse,
} from "@demesne/protocol";

type Snapshot = ReturnType<WorkspaceHost["snapshot"]>;
type OverlayName =
  | "models"
  | "themes"
  | "providers"
  | "cleanup"
  | "sessions"
  | "rename"
  | "session"
  | "confirm-archive"
  | "confirm-undo"
  | "help";
declare global {
  interface Window {
    demesne: {
      mode?: "desktop";
      request<T = unknown>(
        method: string,
        args?: Record<string, unknown>,
      ): Promise<T>;
      subscribe(callback: (update: StateUpdate) => void): () => void;
      ready(): void;
    };
    demesneInspect?: () => unknown;
  }
}
quietDom();
const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id)! as T;
const editor = document.querySelector<HTMLTextAreaElement>("textarea")!;
const windowsDesktopChat = isWindowsDesktopChat(window.demesne.mode, navigator);
const composerDOM = new ChatDOM(windowsDesktopChat);
const composerHeight = windowsDesktopChat ? new ComposerHeight() : null;
// Talk instead of typing: the Mac's own Dictation, only in the Mac app.
el("composer-talk").hidden = !(window.demesne.mode === "desktop" && /Mac/i.test(navigator.platform));
/// Big pastes waiting in the composer, as chips.
const pastes: Paste[] = [];
const h = (value: unknown) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );
const shortcut = (key: string) => /Mac/i.test(navigator.platform) ? key.replace(/^Ctrl\+/, "⌘") : key;
const k = (key: string) => `<kbd>${h(shortcut(key))}</kbd>`;
/// A model by its name, or its id in words when the provider gives no name:
/// "qwen/qwen3.8-27b-instruct" reads "Qwen3.8 27B Instruct". A GPT keeps its dashes ("GPT-6.2-Sol"),
/// as its own name does, so it doesn't change once the catalog is read.
const modelWords = (model: { id: string; displayName?: string | null }) => model.displayName?.trim() || model.id.split("/").at(-1)!.split(/[-_]/).filter(Boolean)
  .map((word) => /^\d+(\.\d+)?[bkm]$/i.test(word) ? word.toUpperCase() : /^(gpt|glm|llm|vl|it)$/i.test(word) ? word.toUpperCase() : word.replace(/^./, (c) => c.toUpperCase())).join(/(^|\/)gpt-/i.test(model.id) ? "-" : " ");
/// The agent tool whose chat this is (agent-cli.ts), or null for a model's chat.
const housedHere = (snapshot: Snapshot | null = state) => snapshot?.session ? snapshot.housed?.find((agent) => agent.sessionId === snapshot.session!.id) ?? null : null;
const AGENT_NAMES: Record<string, string> = { claude: "Claude Code", codex: "Codex", gemini: "Gemini" };
/// "agent:claude" reads "Claude Code"; a model's id is left as it is.
const agentWords = (model: string) => model.startsWith("agent:") ? AGENT_NAMES[model.slice(6)] ?? model.slice(6) : null;
/// A session view, not the start screen: it has turns, or it is the assistant.
const projectLabel = (path: string) => path.replace(/[\\/]$/, "").split(/[\\/]/).at(-1) || path;
/// A chat that isn't in a project: no files or commands.
const isPlain = (snapshot: Snapshot | null = state) => Boolean(snapshot?.session && !snapshot.session.workspace);
/// The always-on assistant's one chat is open.
const inAssistant = (snapshot: Snapshot | null = state) => Boolean(snapshot?.assistant && snapshot.session?.id === snapshot.assistant.sessionId);
const inSession = (snapshot: Snapshot | null = state) =>
  Boolean(snapshot && (snapshot.runs.length || inAssistant(snapshot)));
/// The working line under a live turn: waiting on you or writing a command
/// is said at once; otherwise the model's latest thought and its steps take
/// turns (working-line.ts).
function workingLine(line: WorkingLine, run: WorkspaceRun) {
  if (!active(run)) return line.update(null);
  const steps = tools(run), latest = steps.findLast((tool) => tool.state === "running" || tool.waiting);
  const fixed = pendingQuestion() ? "Waiting for your answer"
    : latest?.waiting ? `Waiting for your approval${latest.name === "run_command" ? "" : ` · ${verb(latest)}`}`
      : latest?.drafting ? "Writing a command…"
        : latest?.name === "wait_for" && latest.state === "running" ? `Waiting for ${waitingFor(latest.input.pattern)}`
        : latest?.name === "look_at_page" && latest.state === "running" ? `Looking at ${pageName(latest.input.url)}`
        : latest?.name === "agents" && latest.state === "running" && latest.input.action === "wait" ? `Waiting for ${backgroundNames(run, latest.input.ids)}` : undefined;
  const thinking = run.entries.findLast((entry) => entry.type === "reasoning");
  line.update(workingPhrases({
    fixed,
    thinking: thinking?.type === "reasoning" ? thinking.raw : null,
    steps: steps.filter((tool) => !tool.drafting && tool.name !== "agents").map((tool) => ({ verb: verb(tool), target: stepTarget(tool), startedAt: tool.startedAt, running: tool.state === "running", files: tool.name === "read_files" ? readPaths(tool).length || 1 : 1 })),
  }, Date.now()), fixed !== undefined);
}
/// Who a wait is for: background sub-agents are a1, a2… in the order the chat started them.
function backgroundNames(run: WorkspaceRun, ids: unknown): string {
  const crew = run.entries.filter((entry): entry is ToolEntry => entry.type === "tool" && entry.name === "subagent" && entry.input.background === true);
  const wanted = Array.isArray(ids) && ids.length ? ids.map((id) => crew[Number(String(id).replace(/\D/g, "")) - 1]).filter((one): one is ToolEntry => Boolean(one)) : crew.filter((one) => one.state === "running" && one.crew === "working");
  const names = [...new Set(wanted.map((one) => { const agent = cliAgent(one); return agent ? CLI_NAMES[agent] ?? agent : "an agent"; }))];
  return names.length === 1 ? names[0]! : names.length ? `${names.length} agents` : "the agents";
}
/// A step's target in a few words: a file's name, a command's program, a page's title.
function stepTarget(tool: ToolEntry) {
  if (tool.name === "run_command") return (tool.detail ?? "").replace(/^\$\s*/, "").replace(/^\S*\//, "");
  if (tool.name === "foundry_save" || tool.name === "foundry_models" || tool.name === "foundry_edit") return typeof tool.input.title === "string" ? tool.input.title : "";
  if (tool.name === "read_files") { const paths = readPaths(tool); return paths.length > 1 ? `${paths.length} files` : fileName(paths[0] ?? tool.detail ?? ""); }
  if (tool.name === "remember") return typeof tool.input.rule === "string" ? tool.input.rule : "";
  if (tool.name === "run_tests") { const files = Array.isArray(tool.input.files) ? tool.input.files.map((file) => String(file).split("/").at(-1)) : []; return [files.length > 2 ? `${files.length} files` : files.join(", "), typeof tool.input.name === "string" ? `“${tool.input.name}”` : ""].filter(Boolean).join(" ") || "all tests"; }
  if (tool.name === ROUTINE_TOOL) return routineTarget(tool);
  if (tool.name === "wait_for") return waitingFor(tool.input.pattern);
  if (tool.name === "look_at_page") return pageName(tool.input.url);
  if (tool.name === "browser") return browserTarget(tool);
  if (tool.name === "database") return tool.input.action === "list" ? "" : String(tool.input.table ?? tool.input.database ?? "the database");
  if (tool.name === "production") return tool.input.action === "error" ? String(tool.input.issue ?? "") : typeof tool.input.query === "string" ? tool.input.query : "";
  if (tool.name === "open") return [tool.input.target, tool.input.app].filter((one): one is string => typeof one === "string" && Boolean(one)).map((one) => /^[a-z][a-z0-9+.-]*:\/\//i.test(one) ? pageName(one) : one.split(/[\\/]/).at(-1) ?? one).join(" in ");
  if (tool.name === "computer") return tool.input.action !== "screen" && typeof tool.input.app === "string" ? tool.input.app : "";
  if (tool.name === "show") return typeof tool.input.url === "string" ? pageName(tool.input.url) : String(tool.input.title ?? tool.input.path ?? "").split("/").at(-1) ?? "";
  if (tool.name === "web_search" || tool.name === "search_files") return typeof tool.input.query === "string" ? tool.input.query : "";
  if (tool.name === "web_fetch") return (tool.detail ?? "").split("/")[0] ?? "";
  if (tool.name === "read_source") return sourceName(tool);
  if (tool.name.startsWith("github_")) {
    const pr = tool.input.pr, number = typeof pr === "number" ? `#${pr}` : typeof pr === "string" ? pr.replace(/^https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/(\d+).*$/, "#$1").replace(/^(\d+)$/, "#$1") : "";
    if (tool.name === "github_check_log") return typeof tool.input.check === "string" && tool.input.check ? tool.input.check : `failed checks${number ? ` on ${number}` : ""}`;
    return number || "this branch's PR";
  }
  const path = String(tool.input.path ?? tool.detail ?? "");
  return isAgentStep(tool) ? "" : path.split("/").at(-1) ?? path;
}
/// The thinking level each /model row would switch to: picked with ←→,
/// else the current choice for the current model, else the model's default.
const modelLevels = new Map<string, string>();
function modelLevel(model: ModelDescriptor): string | undefined {
  const levels = model.reasoningLevels;
  if (!levels?.length) return undefined;
  return resolveReasoningLevel(model, modelLevels.get(model.id) ?? (model.id === state?.model.id ? state.reasoning : undefined));
}
/// A provider with more models than this (OpenRouter) collapses in /model.
const LARGE_CATALOG = 25;
/// How many models the picker numbers first (current + two most used).
/// The current model and the two you use most (pass 282 A).
const SHORT_MODELS = 3;
/// Menus draw at most this many rows; the filter narrows the rest.
const MAX_MENU_ROWS = 60;
const btn = (
  action: string,
  label: string,
  data: Record<string, unknown> = {},
  className = "",
  disabled = false,
) =>
  `<button type="button"${disabled ? " disabled" : ""} class="${className}" data-action="${action}" data-args="${h(JSON.stringify(data))}">${label}</button>`;
const num = (value: number | null | undefined) =>
  value == null || !Number.isFinite(value)
    ? "—"
    : value >= 1e6
      ? `${(value / 1e6).toFixed(1)}m`
      : value >= 1000
        ? `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`
        : String(value);
const duration = (ms: number | null | undefined) =>
  ms == null || !Number.isFinite(ms)
    ? "—"
    : ms < 1000
      ? `${Math.round(ms)}ms`
      : ms < 100000
        ? `${(ms / 1000).toFixed(1)}s`
        : `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
const clock = (value: string | number | undefined) =>
  value && Number.isFinite(new Date(value).getTime())
    ? new Date(value).toLocaleTimeString([], {
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "—";
const age = (date: string) => {
  const ms = Date.now() - Date.parse(date);
  return ms < 60000
    ? "just now"
    : ms < 3600000
      ? `${Math.floor(ms / 60000)}m ago`
      : ms < 86400000
        ? `${Math.floor(ms / 3600000)}h ago`
        : ms < 172800000
          ? "yesterday"
          : new Date(date).toLocaleDateString([], {
              month: "short",
              day: "numeric",
            });
};
const active = (run: WorkspaceRun) =>
  run.status === "running" || run.status === "queued";
const mark = (status: string) =>
  status === "done" || status === "completed"
    ? "✓"
    : status === "failed" || status === "denied"
      ? "×"
      : status === "stopped" ||
          status === "cancelled" ||
          status === "interrupted"
        ? "■"
        : "◌";
const tone = (status: string) =>
  status === "done" || status === "completed"
    ? "success"
    : status === "failed" || status === "denied"
      ? "danger"
      : status === "running" || status === "queued"
        ? "amber"
        : "muted";
/// Computer use (pass 283): what it did, then the app it did it in.
const COMPUTER_VERBS: Record<string, string> = { open: "Opened", screen: "Looked at the screen", look: "Looked at", click: "Clicked in", type: "Typed in", select: "Selected in", key: "Pressed keys in", scroll: "Scrolled", drag: "Dragged in", move: "Pointed in" };
const verb = (tool: ToolEntry) =>
  ({
    run_command: "Run",
    ask_user: "Asked",
    compact_session: "Compact",
    apply_theme: "Apply theme",
    view_image: "View",
    read_file: "Read",
    read_files: "Read",
    write_file: "Write",
    edit_file: "Edit",
    search_files: "Search",
    web_search: "Searched the web",
    web_fetch: "Read",
    remember: tool.input.design === true ? tool.input.forget === true ? "Taste forgotten" : (typeof tool.input.learned_from === "string" && tool.input.learned_from.trim() ? "Taste learned" : "Design rule kept")
      : tool.input.learned === "lesson" ? tool.input.forget === true ? "Lesson forgotten" : "Learned a lesson" : "Remembered",
    run_tests: "Ran tests",
    command_logs: "Read a command's output",
    command_stop: "Stopped a command",
    notify_phone: "Notify your phone",
    generate_image: "Made a picture",
    capture_window: tool.detail ? "Looked at" : "Looked at a window",
    personal_files: tool.input.action === "list" ? "Listed" : "Read",
    search_personal_files: "Searched your files",
    assistant_notes: tool.input.action === "read" ? "Read its notes" : "Wrote in its notes",
    routine: ROUTINE_VERBS[String(tool.input.action)] ?? "Routines",
    update_plan: "Planned",
    wait_for: "Waited for",
    look_at_page: "Opened",
    browser: BROWSER_VERBS[String(tool.input.action)] ?? "Browser",
    open: "Opened",
    show: "Showed",
    computer: COMPUTER_VERBS[String(tool.input.action)] ?? "Used",
    list_files: "List",
    move_path: "Move",
    delete_path: "Delete",
    git_diff: "Diff",
    git_status: "Git status",
    git_history: "History",
    session_tools: "Tool",
    recall_turn: "Recalled",
    read_source: "Read",
    subagent: "Agent",
    start_threads: "Started threads",
    message_thread: "Told",
    foundry_save: "Made",
    foundry_models: "Every model drew",
    foundry_edit: "Changed",
    foundry_read: "Looked in Foundry",
    foundry_compare: "Compared",
    use_skill: "Using skill",
    github_pr: "Looked at",
    github_check_log: "Read the log of",
    github_reply: tool.input.comment ? "Replied on" : "Commented on",
    database: ({ list: "Looked for databases", schema: "Read the tables of", query: "Queried", explain: "Explained a query on", try: "Tried a change on" } as Record<string, string>)[String(tool.input.action)] ?? "Database",
    production: ({ errors: "Read production errors", error: "Read the error", logs: "Read production logs" } as Record<string, string>)[String(tool.input.action)] ?? "Production",
  })[tool.name] ?? (tool.name === "heartbeat" ? HEARTBEAT_VERBS[String(tool.input.action)] ?? "Heartbeat" : toolWords(tool.name));
/// A tool with no words of its own, in words: "mcp__linear__search_issues"
/// reads "Linear · search issues".
const toolWords = (name: string) => name.replace(/^mcp__(.+?)__/, "$1 · ").replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
/// The model's own browser, as the step rows name what it did there.
const BROWSER_VERBS: Record<string, string> = { open: "Opened", read: "Read the page", text: "Read the page", click: "Clicked", type: "Typed", choose: "Chose", extract: "Read the table", save: "Saved the page", state: "Read the app's state", key: "Pressed", scroll: "Scrolled", hover: "Pointed at",
  back: "Went back", forward: "Went forward", reload: "Reloaded", wait: "Waited", picture: "Looked at the page", hand_over: "Handed you the page", close: "Closed its browser" };
/// The heartbeat tool's actions, as the step rows name them.
const HEARTBEAT_VERBS: Record<string, string> = { send: "Send", inbox: "Inbox", agents: "Agents", approve: "Approve pairing", deny: "Deny pairing" };
const tools = (run: WorkspaceRun) =>
  run.entries.filter((entry): entry is ToolEntry => entry.type === "tool");
let state: Snapshot | null = null;
const pickerModelId = () => state!.model.id;
const pickModel = (args: Record<string, unknown>) => api("model", args);
let overlay: OverlayName | null = null,
  overlayQuery = "",
  overlayIndex = 0,
  models: ModelDescriptor[] = [],
  /// The model scoreboard, by provider and model id.
  modelScores = new Map<string, ModelScore>(),
  modelsLoading = false,
  /// The model picker opens on the current model once the list arrives.
  modelIndexPending = false,
  /// The tool (provider) whose models are open in the picker, one at a time (pass 282 A).
  modelsOpen: string | null = null,
  modelsQuery = "",
  overlayRows: {
    label: string;
    value: string;
    action: string;
    data: Record<string, unknown>;
    group?: string;
    hint?: string;
    description?: string;
    /// The model picker's rows: the short list, one row per tool, the open
    /// tool's models (and a search's matches).
    kind?: "short" | "tool" | "rest";
  }[] = [];
let completionItems: {
    label: string;
    description: string;
    hint: string;
    group: string;
    value: string;
    kind: "command" | "mention" | "mockup";
    icon?: string;
  }[] = [],
  completionIndex = 0,
  completionDismissed = false;
let follow = true,
  stopArmed = 0,
  draftTimer: ReturnType<typeof setTimeout> | undefined,
  lastDraftVersion = -1,
  lastSession = "";
/// Turns whose plan checklist is open; closed until you click Checklist.
const planOpen = new Set<string>();
const expanded = new Set<string>(),
  detailsOpen = new Set<string>(),
  detailsClosed = new Set<string>(),
  runNodes = new Map<
    string,
    {
      signature: string;
      node: HTMLElement;
      content: HTMLElement;
      artifacts: FoundryChatArtifacts;
      working: WorkingLine;
      run?: WorkspaceRun;
      index?: number;
      views: Map<number, MarkdownView>;
    }
  >();
/// What every turn's look shares, as of the last conversation draw.
let conversationShared = "", conversationHoused: unknown = null, conversationProcesses: unknown = null;
/// The briefing line's unfolded parts: whether what broke is shown open.
let brokeShown = false;
const chatTitle = (id: string) => state?.sessions.find((item) => item.id === id)?.title || "your chat";
/// Steps of a chat whose steps are open.
const stepsOpen = new Set<string>();
/// Turns watched while they ran: the newest keeps its steps open after it
/// ends, so the answer doesn't jump up; they fold when the next message goes.
const runsSeenLive = new Set<string>();
const heldOpen = (id: string) => runsSeenLive.has(id) && state?.runs.at(-1)?.id === id;
/// The thread open beside its orchestrator (pass 279 A), drawn by renderThreadSide.
const threadSide = {
  for: "", signature: "", turns: new Map<string, { node: HTMLElement; run: unknown; signature: string }>(),
  working: null as WorkingLine | null,
  width: (() => { try { return Number(localStorage.getItem("demesne-thread-side")) || 0; } catch { return 0; } })(),
};
/// Steps whose diff or output is unfolded in place, keyed run:tool.
const stepOpen = new Set<string>();
// File diffs are opt-in: keep the chat compact until an edit row is opened.
const fileEditsOpen = new Set<string>();
/// Live previews: the page a running dev server serves unfolds under the
/// step that started it. Phone width and "show output" are per step.
const previewPhone = new Set<string>(), previewOutput = new Set<string>(), previewSeen = new Set<string>();
/// Point at it: the preview being pointed at, and what was picked so far.
/// Picks ride with the next message as chips, like notes on the changes.
let pointing: string | null = null;
const pointed: Pointed[] = [];
const serving = (tool: ToolEntry) => tool.name === "run_command" ? state?.processes.find((command) => command.toolCallId === tool.toolCallId && command.serves) ?? null : null;
/// Review in the turn: the receipt's "N files changed" unfolds the turn's
/// diffs under the answer. A note on a line rides with the next message.
interface ReviewFile { path: string; rows: ReturnType<typeof codeDiff>["rows"]; added: number; removed: number; created: boolean }
const reviewOpen = new Set<string>(), reviewFiles = new Map<string, ReviewFile[] | { error: string } | "loading">();
const diffNotes = new Map<string, DiffNote>();
let noteEditing: { runId: string; path: string; side: "old" | "new"; line: number } | null = null, noteDraft = "", reviewVersion = 0;
/// The turn whose changes the undo confirmation reverts.
let undoTurnId: string | null = null;
const expandedCompactions = new Set<string>();
/// "Since you looked": when each chat was last on screen, and the line for
/// this visit (worked out once, as the chat opens).
const seen = seenStore.read();
let catchUpFor = "", catchUpSince: number | null = null, catchUpOpened = 0, catchUpLine: HTMLElement | null = null, catchUpPlaced = false, seenWritten = 0;
let compactionCard: HTMLElement | null = null;
let compactionCardSignature = "";
/// A long chat opens on its newest turns; the older ones mount above them a
/// few at a time while the window is idle. Turns before this one wait.
/// "" mounts everything; null means the chat just opened and picks its start.
let mountFrom: string | null = "", mountIdle = 0;
const FIRST_TURNS = 6, MORE_TURNS = 4;
let overlaySignature = "",
  approvalSignature = "",
  heroSignature = "";
const diffCache = new Map<string, { added: number; removed: number }>();
/// The last few requests and how they ended, for demesneInspect.
const recentRequests: { method: string; at: number; outcome: string }[] = [];
async function api<T = unknown>(
  method: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const entry = { method, at: Date.now(), outcome: "pending" };
  if (recentRequests.push(entry) > 20) recentRequests.shift();
  try {
    const allowed = method === "permission" && args.decision === "allow_always" ? state?.approvals.find((approval) => approval.id === args.id)?.rule : undefined;
    const result = await window.demesne.request<T>(method, {
      ...args,
      sessionId: state?.session?.id,
    });
    if (allowed) ruleLearned(allowed);
    entry.outcome = "ok";
    return result;
  } catch (error) {
    entry.outcome = (method.startsWith("google-ai-") || method.startsWith("anthropic-") || method.startsWith("compatible-")) ? "error (credential request; details omitted)" : `error: ${error instanceof Error ? error.message : String(error)}`;
    throw error;
  }
}
/// A passing notice is a silver pill in its place (pass 260 A): the middle
/// seat on the composer unless `how` names another seat or mark.
function notice(message: string, how: Partial<PillSpec> = {}) {
  pills.show({ seat: "middle", mark: "note", words: message, ...how });
}
/// The daemon went away (pass 296 A): one silver pill at the foot of the sidebar, where the app speaks for itself.
/// "Starting Demesne again" while it is brought back; "Demesne stopped", with Start, only when that didn't work.
let outageKey = "", outageTimer: ReturnType<typeof setTimeout> | undefined, outageOver: (() => void) | undefined;
function renderOutage(next: Snapshot) {
  const out = next.untrustedWorkspace || next.setup ? null : next.outage;
  const key = out ? `${out.state} ${out.first} ${out.startable}` : "";
  if (key === outageKey) return;
  outageKey = key;
  clearTimeout(outageTimer);
  if (!out) { outageOver?.(); outageOver = undefined; return; }
  const title = out.why ?? undefined;
  const say = () => {
    outageOver = out.state === "starting" ? pills.show({ seat: "left", mark: "dot", stays: true, title, words: out.first ? "Starting Demesne" : "Starting Demesne again" })
      : out.startable ? pills.show({ seat: "left", mark: "bang", need: true, stays: true, title, words: "Demesne stopped", action: { label: "Start", run: () => void act(() => api("start-daemon")) } })
      // It runs on another computer, or a scheduled task owns it: the window keeps asking.
      : pills.show({ seat: "left", mark: "bang", need: true, stays: true, title, words: "Waiting for Demesne" });
  };
  // Usually back, or there, before you'd read it.
  if (out.state === "starting") outageTimer = setTimeout(say, out.first ? 1200 : 400);
  else say();
}
/// Something failed: the same pill, with the amber dot.
function fail(error: unknown, how: Partial<PillSpec> = {}) {
  notice(errorWords(error), { mark: "bang", need: true, ...how });
}
async function act(task: () => Promise<unknown>) {
  try {
    return await task();
  } catch (error) {
    fail(error);
    return null;
  }
}
/// "Always" taught Demesne a rule: the middle seat says so, and Ask again
/// takes the rule back out of your config.
function ruleLearned(rule: string) {
  const what = rule.slice(rule.indexOf(":") + 1).replace(/ \*$/, " …");
  const words = rule.startsWith("edit") || rule.startsWith("write") ? `Demesne will edit ${what && what !== "." ? what : "this project"} without asking` : `Demesne will run ${what} without asking`;
  notice(words, { mark: "rule", seconds: 6, action: { label: "Ask again", run: () => void api("allow-rule-remove", { rule }).catch(fail) } });
}
/// The same model, whether or not either id carries its provider prefix.
const sameModel = (a: string | undefined, b: string | undefined) =>
  Boolean(a && b) && (a === b || a!.split("/").at(-1) === b!.split("/").at(-1));
function context() {
  const plan = state?.provider?.contextPlan,
    usage = state?.provider?.usage;
  const used =
    plan?.estimatedInputTokens ??
    usage?.totalTokens ??
    (state?.runs.length === 0 ? 0 : null);
  // The last request's plan was sized for the model it ran on. After you
  // switch models, the size is the chosen model's until its first request.
  const fresh = Boolean(plan) && sameModel(state?.provider?.model, state?.model.id);
  const capacity = (fresh ? plan!.capacityTokens : null) ?? state?.model.contextWindow ?? null;
  return {
    used,
    capacity,
    fresh,
    estimated: plan?.estimatedInputTokens != null,
    percentage:
      used != null && capacity ? Math.round((used / capacity) * 100) : null,
  };
}
let sidebarSignature = "";
/// Each chat's state at the last draw, and the rows lit with their news (pass 260 A).
let rowTones = new Map<string, string>(), rowLit = new Map<string, number>(), rowLitTimer: ReturnType<typeof setTimeout> | undefined;
/// The full time, for a row's tooltip.
const fullTime = (date: string) => new Date(date).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
/// When each chat was last looked at (its updatedAt then): a chat that has
/// moved on since, while you were elsewhere, gets the blue "new reply" dot.
const SEEN_KEY = "demesne.sidebar.seen";
const seenChats: Record<string, string> = (() => {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}") ?? {}; } catch { return {}; }
})();
function markSeen(id: string, updatedAt: string) {
  if (seenChats[id] === updatedAt) return;
  seenChats[id] = updatedAt;
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(seenChats)); } catch { /* storage may be off */ }
}
/// What a row's dot means, in words: for its tooltip and screen readers.
const STATE_WORDS: Record<string, string> = { warn: "needs you", working: "working", bad: "failed", acc: "new reply" };
/// What a chat's row says where its time was, when it has something to say.
const STATE_SAYS: Record<string, string> = { warn: "asks you", working: "working", bad: "failed", acc: "finished" };
type Chat = Snapshot["sessions"][number];
/// What a chat's dot says, in the sidebar and on its tab: amber when it
/// needs you, a breathing dot while it works, a cross when it failed, blue
/// for a reply you haven't seen.
function chatTone(item: Chat) {
  const selected = item.id === state!.session?.id;
  const waiting = Boolean(state!.approvals.length || state!.questions.length);
  const asks = selected ? waiting : Boolean(item.waiting);
  const working = selected ? Boolean(state!.activeTurnId) && !waiting : !asks && (item.status === "running" || item.status === "queued");
  // Looking at a chat marks it seen; one that has moved on since, while
  // you were elsewhere, carries the blue dot until you open it.
  if (selected || !(item.id in seenChats)) markSeen(item.id, item.updatedAt);
  const fresh = !selected && item.status === "completed" && seenChats[item.id] !== item.updatedAt;
  return asks ? "warn" : working ? "working" : item.status === "failed" ? "bad" : fresh ? "acc" : "";
}
/// Chats deleted from the sidebar a moment ago: they leave the list at once
/// and are archived after UNDO_MS, so ⌘Z can bring the last one back.
const UNDO_MS = 5_000;
const pendingDeletes = new Map<string, ReturnType<typeof setTimeout>>();
/// The chat whose title is being renamed in place, in the sidebar.
let renaming: string | null = null;
/// Initially show six chats per group; Show more and search reveal the rest.
const SIDEBAR_ROWS = 6;
const expandedProjectChats = new Set<string>();
const projectOrder = new SidebarProjectOrder(
  document.getElementById("sidebar-sessions"),
  () => state ? [document.getElementById("sidebar-sessions")?.dataset.workspace || state.workspace, ...JSON.parse(document.getElementById("sidebar-sessions")?.dataset.projects ?? "[]")].filter(Boolean) : [],
  renderSidebar,
);
/// How the list is laid out: by project, by day, or by what each chat
/// needs; newest first or by name. Group and sort unfolds under a heading.
type SidebarView = { group: "project" | "date" | "status"; sort: "recent" | "name" };
const sidebarView: SidebarView = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem("demesne-sidebar-view") ?? "null");
    return { group: ["project", "date", "status"].includes(saved?.group) ? saved.group : "project", sort: saved?.sort === "name" ? "name" : "recent" };
  } catch { return { group: "project", sort: "recent" }; }
})();
/// Groups folded or unfolded by hand: "p:" and a project's folder,
/// "pinned", "plain", or a day or state ("d:Today", "s:Working"). Without
/// one, the project you are in is open and other projects are folded.
const foldedGroups: Record<string, boolean> = (() => {
  try { return JSON.parse(localStorage.getItem("demesne-sidebar-folded") ?? "{}") ?? {}; } catch { return {}; }
})();
function saveSidebarLayout() {
  try {
    localStorage.setItem("demesne-sidebar-view", JSON.stringify(sidebarView));
    localStorage.setItem("demesne-sidebar-folded", JSON.stringify(foldedGroups));
  } catch { /* storage may be off */ }
}
/// Whether a group shows its chats. On Home or in a plain chat every project
/// starts folded.
function groupIsOpen(key: string) {
  if (key in foldedGroups) return !foldedGroups[key];
  const here = document.getElementById("sidebar-sessions")?.dataset.workspace || state?.workspace;
  return !key.startsWith("p:") || (!isPlain() && key === `p:${here}`);
}
/// The heading whose Group and sort line is unfolded beneath it.
let viewOpenAt = "";
/// How many chats are archived, read when Group and sort unfolds.
let archivedCount: number | null = null;
let openProjectFor: string | undefined;
/// Projects whose agents are unfolded under their line.
const agentsShown = new Set<string>();
/// An agent's mark: its client's initial on a tone of its own.
const agentMark = (agent: NearbyAgent) => `<span class="agent-mark" data-provider="${h(agent.provider)}" aria-hidden="true">${h((agent.provider === "codex" ? "x" : agent.name[0] ?? "?"))}</span>`;
/// The group just unfolded from its heading animates once, not on every redraw.
let unfoldingGroup = "";
/// Conversations deleted from the sidebar, hidden at once while the daemon
/// archives them.
const deletedSessions = new Set<string>();
const ICON_BRANCH = '<svg class="ico sidebar-branch" viewBox="0 0 24 24" aria-hidden="true"><line x1="6" x2="6" y1="3" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg>';
const ICON_ARCHIVE = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/></svg>';
/// The row whose Bring it back words are unfolded under it.
let backOpenFor: string | null = null;
const ICON_PR = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/><path d="M6 8v8"/><path d="M18 16V9a3 3 0 0 0-3-3h-3"/><path d="m14 4-2 2 2 2"/></svg>';
/// Its pull request on the row: what gh last said about each chat's pull
/// request, the row whose news is unfolded, and when you last looked at each
/// (its activityAt then). A pull request you haven't looked at counts from
/// when it opened.
const pullRequests = new Map<string, SessionPullRequest>();
let prOpenFor: string | null = null, prOpenSince = "", prKey = "";
const PR_SEEN_KEY = "demesne-pr-seen";
const prSeen: Record<string, string> = (() => {
  try { return JSON.parse(localStorage.getItem(PR_SEEN_KEY) ?? "{}") ?? {}; } catch { return {}; }
})();
const prSeenAt = (id: string, pr: SessionPullRequest) => prSeen[id] ?? pr.createdAt;
function markPrSeen(id: string, at: string) {
  if (prSeen[id] === at) return;
  prSeen[id] = at;
  try { localStorage.setItem(PR_SEEN_KEY, JSON.stringify(prSeen)); } catch { /* storage may be off */ }
}
const prNew = (id: string, pr: SessionPullRequest) => pr.state === "open" && pr.activityAt > prSeenAt(id, pr);
/// Whether a chat is away, back, or neither; "when its PR merges" asks gh.
const backOf = (item: { id: string; backAt?: string }) => backState(item.backAt, Date.now(), pullRequests.get(item.id)?.state === "merged");
/// Asks the daemon what gh says; `fresh` asks gh again now for that chat.
async function refreshPullRequests(fresh?: string) {
  const ids = (state?.sessions ?? []).filter((item) => item.prUrl).map((item) => item.id);
  for (const id of [...pullRequests.keys()]) if (!ids.includes(id)) pullRequests.delete(id);
  if (!ids.length) return;
  let found: Record<string, SessionPullRequest>;
  try { found = await api<Record<string, SessionPullRequest>>("session-prs", fresh ? { ids: [fresh], fresh: true } : { ids }); } catch { return; }
  let changed = false;
  for (const [id, pr] of Object.entries(found)) {
    if (JSON.stringify(pullRequests.get(id)) !== JSON.stringify(pr)) changed = true;
    pullRequests.set(id, pr);
    // An unfolded row shows its news, so it counts as looked at.
    if (prOpenFor === id) markPrSeen(id, pr.activityAt);
  }
  if (changed) { renderSidebar(); renderNotifications(); if (pageOpen === "foundry") renderPage(); }
}
setInterval(() => { if (prKey) void refreshPullRequests(); }, 60_000);
/// Each project's face (the sidebar facelift): its own icon, trimmed to what
/// is drawn and shown as a small rounded tile, or a letter on its colour.
/// The colour is also the light the open project casts on the sidebar; for an
/// icon it is the icon's own brightest colour.
type ProjectFace = { src: string | null; tone: string };
const projectFaces = new Map<string, ProjectFace>();
let facesAsked = new Set<string>();
async function loadProjectFaces(paths: string[]) {
  const missing = paths.filter((path) => !facesAsked.has(path));
  if (!missing.length) return;
  for (const path of missing) facesAsked.add(path);
  let found: Record<string, string | null>;
  try { found = await api<Record<string, string | null>>("project-faces", { paths: missing }); } catch { facesAsked = new Set([...facesAsked].filter((path) => !missing.includes(path))); return; }
  await Promise.all(missing.map(async (path) => {
    const fallback = projectTone(projectLabel(path));
    const src = found[path];
    projectFaces.set(path, src ? await trimFace(src, fallback) : { src: null, tone: fallback });
  }));
  sidebarSignature = "";
  renderSidebar();
}
/// Crops an icon to its drawn part (a Mac icon keeps a wide clear margin) and
/// finds its liveliest colour. Falls back to the letter when it won't load.
function trimFace(src: string, fallback: string): Promise<ProjectFace> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onerror = () => resolve({ src: null, tone: fallback });
    image.onload = () => {
      try {
        const size = 96, canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const context = canvas.getContext("2d", { willReadFrequently: true })!;
        context.drawImage(image, 0, 0, size, size);
        const { data } = context.getImageData(0, 0, size, size);
        let top = size, left = size, bottom = -1, right = -1, red = 0, green = 0, blue = 0, weight = 0;
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          const at = (y * size + x) * 4, alpha = data[at + 3]!;
          if (alpha < 24) continue;
          top = Math.min(top, y); bottom = Math.max(bottom, y); left = Math.min(left, x); right = Math.max(right, x);
          const r = data[at]!, g = data[at + 1]!, b = data[at + 2]!;
          const max = Math.max(r, g, b), min = Math.min(r, g, b), saturation = max ? (max - min) / max : 0;
          if (saturation < 0.25 || max < 90) continue;
          const pull = saturation * max * alpha;
          red += r * pull; green += g * pull; blue += b * pull; weight += pull;
        }
        if (bottom < 0) { resolve({ src: null, tone: fallback }); return; }
        const side = Math.max(bottom - top, right - left) + 1, out = document.createElement("canvas");
        out.width = out.height = 48;
        out.getContext("2d")!.drawImage(canvas, left, top, side, side, 0, 0, 48, 48);
        const hex = (value: number) => Math.round(value / weight).toString(16).padStart(2, "0");
        resolve({ src: out.toDataURL("image/png"), tone: weight ? `#${hex(red)}${hex(green)}${hex(blue)}` : fallback });
      } catch { resolve({ src: null, tone: fallback }); }
    };
    image.src = src;
  });
}
/// The face itself, wearing a ring for what is happening inside the project:
/// a turning blue arc while a chat there works, amber while one asks you.
function projectFaceHTML(path: string, ring: "" | "working" | "warn") {
  const face = projectFaces.get(path) ?? { src: null, tone: projectTone(projectLabel(path)) };
  // A project without its own icon file shows a plain grey folder (pass 239 1).
  const inner = face.src ? `<img src="${h(face.src)}" alt="" draggable="false">` : chatIcon("list");
  return `<span class="project-face${face.src ? " has-icon" : " folder"}${ring ? ` ring-${ring}` : ""}" style="--face:${h(face.tone)}" aria-hidden="true">${inner}</span>`;
}
const ICON_PIN = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-1 6 4 4H6l4-4z"/><path d="M12 14v6"/></svg>';
const ICON_GROUP_ICONS: Record<string, string> = {
  pinned: '<svg class="ico sidebar-group-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-1 6 4 4H6l4-4z"/><path d="M12 14v6"/></svg>',
  back: '<svg class="ico sidebar-group-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>',
  d: '<svg class="ico sidebar-group-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14" rx="1.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
  s: '<svg class="ico sidebar-group-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><path d="M12 8v4l2.5 1.5"/></svg>',
};
const ICON_PLUS_SMALL = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12"/><path d="M6 12h12"/></svg>';
const ICON_SORT = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16"/><path d="m3 8 4-4 4 4"/><path d="M17 20V4"/><path d="m13 16 4 4 4-4"/></svg>';
const VIEW_WORDS = { project: "Project", date: "Date", status: "Status", recent: "Recent", name: "Name" } as const;
/// The day a chat falls under when the list is grouped by date.
function sidebarDay(date: string) {
  const then = new Date(date), now = new Date();
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime()) / 86_400_000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "This week" : days < 30 ? "This month" : "Earlier";
}
/// Pinned chats lead, then one group per project and Just a chat; worktree
/// chats remain with their parent.
/// The Assistant row under New chat: selected while its chat is open, and
/// the same marks as a chat's row (amber when it needs you, the breathing
/// dot while it works, blue for something it did while you were elsewhere).
function renderAssistantRow() {
  const row = document.getElementById("sidebar-assistant"), rail = document.getElementById("rail-assistant");
  const assistant = state?.assistant ?? null;
  // Pass 213: the Assistant has no row of its own; it comes up in Search,
  const query = (document.getElementById("sidebar-search") as HTMLInputElement | null)?.value.trim().toLowerCase() ?? "";
  if (row) row.hidden = !assistant || !query || !"assistant".includes(query);
  if (rail) rail.hidden = true;
  if (!assistant || !row) return;
  const open = inAssistant() && !pageOpen;
  const asks = open ? Boolean(state!.approvals.length || state!.questions.length) : assistant.waiting;
  const working = open ? Boolean(state!.activeTurnId) && !asks : !asks && (assistant.status === "running" || assistant.status === "queued");
  const id = assistant.sessionId;
  if (id && assistant.updatedAt && (open || !(id in seenChats))) markSeen(id, assistant.updatedAt);
  const fresh = Boolean(id) && !open && assistant.status === "completed" && Boolean(assistant.updatedAt) && seenChats[id!] !== assistant.updatedAt;
  const tone = asks ? "warn" : working ? "working" : assistant.status === "failed" ? "bad" : fresh ? "acc" : "";
  row.classList.toggle("on", open);
  if (open) row.setAttribute("aria-current", "page"); else row.removeAttribute("aria-current");
  const mark = row.querySelector<HTMLElement>(".sidebar-session-mark");
  if (mark) { mark.className = `sidebar-session-mark ${tone}`; mark.hidden = !tone || (open && tone === "working"); }
  const about = STATE_WORDS[tone] ?? "";
  row.title = about ? `Assistant, ${about}` : "Assistant";
  row.setAttribute("aria-label", row.title);
  const badge = rail?.querySelector<HTMLElement>(".rail-badge");
  if (badge) { badge.hidden = !tone || (open && tone === "working"); badge.classList.toggle("blue", tone !== "warn"); }
}
/// What Scheduled and Foundry say on their rows (pass 213): when the next
/// routine runs, and how many mockups arrived since you last looked.
let places: { next: string | null; foundryNew: number } = { next: null, foundryNew: 0 };
/// Agent faces are drawn on a 100×100 tile with the head in the middle;
/// the sidebar crops in to the head and shoulders so they read when small.
const roundFace = (svg: string) => svg.replace('viewBox="0 0 100 100"', 'viewBox="15 13 70 70"');
/// Whether the agents row at the bottom is open (pass 217 C), kept per window.
let agentsOpen = (() => { try { return localStorage.getItem("demesne-agents-open") === "1"; } catch { return false; } })();
const FOUNDRY_SEEN = "demesne-foundry-seen";
function foundrySeenAt() {
  try { const at = Number(localStorage.getItem(FOUNDRY_SEEN)); if (at) return at; localStorage.setItem(FOUNDRY_SEEN, String(Date.now())); } catch { /* storage off */ }
  return Date.now();
}
function foundryLooked() {
  try { localStorage.setItem(FOUNDRY_SEEN, String(Date.now())); } catch { /* storage off */ }
  places = { ...places, foundryNew: 0 };
  renderPlaces();
}
export function nextWords(next: string | null | undefined, now = new Date()) {
  if (!next) return "";
  const at = new Date(next);
  if (Number.isNaN(at.getTime())) return "";
  const time = clockWords(at);
  const day = Math.round((new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
  return day <= 0 ? `next ${time}` : day === 1 ? `tomorrow ${time}` : `next ${at.toLocaleDateString([], { weekday: "short" })}`;
}
function renderPlaces() {
  const scheduled = document.getElementById("sidebar-say-scheduled"), foundry = document.getElementById("sidebar-say-foundry");
  if (scheduled) scheduled.textContent = nextWords(places.next);
  if (foundry) foundry.textContent = places.foundryNew ? `${places.foundryNew} new` : "";
}
async function refreshPlaces() {
  if (!state) return;
  try {
    const routines = await api<Routine[]>("routines");
    const next = routines.filter((routine) => routine.on && routine.next).map((routine) => routine.next!).sort()[0] ?? null;
    places = { ...places, next };
  } catch { /* keeps the last words */ }
  try {
    const seen = foundrySeenAt();
    const shelf = await api<FoundryListResponse>("foundry-shelf");
    const versions = shelf.versions ?? shelf.artifacts.map((item) => ({ createdAt: item.updatedAt }));
    places = { ...places, foundryNew: pageOpen === "foundry" ? 0 : versions.filter((version) => Date.parse(version.createdAt) > seen).length };
  } catch { /* keeps the last words */ }
  renderPlaces();
}
setTimeout(() => { void refreshPlaces(); }, 1500);
setInterval(() => { void refreshPlaces(); }, 120_000);
function renderSidebar() {
  renderAssistantRow();
  const list = document.getElementById("sidebar-sessions");
  if (!state || !list || projectOrder.dragging) return;
  // While a title is being renamed, the list holds still under the cursor.
  if (renaming && list.parentElement?.querySelector(".sidebar-rename")) return;
  const query = (document.getElementById("sidebar-search") as HTMLInputElement | null)?.value.trim().toLowerCase() ?? "";
  // A live thread's chat has its row under its orchestrator, with its light: not a second row among the chats.
  const threadChats = new Set(state.threads.list.flatMap((fix) => fix.sessionId && fix.status !== "applied" && fix.status !== "discarded" ? [fix.sessionId] : []));
  const sessions = state.sessions.filter(item => !deletedSessions.has(item.id) && !threadChats.has(item.id));
  const prs = sessions.filter((item) => item.prUrl).map((item) => `${item.id}=${item.prUrl}`).join(",");
  if (prs !== prKey) { prKey = prs; void refreshPullRequests(); }
  const projectWorkspace = list.dataset.workspace || state.workspace;
  const projectPaths = projectOrder.paths();
  void loadProjectFaces(projectPaths);
  // A chat in the open project stays under it; one in another folder switches
  // the window to that folder.
  const projectFor = (item: typeof sessions[number]) => !item.workspace ? null : item.id === state!.session?.id ? projectWorkspace : item.workspace;
  const plainNow = isPlain();
  const waiting = state.approvals.length ? "approval" : state.questions.length ? "answer" : "";
  // Switching to a project unfolds it.
  if (openProjectFor !== undefined && openProjectFor !== projectWorkspace && foldedGroups[`p:${projectWorkspace}`]) {
    delete foldedGroups[`p:${projectWorkspace}`];
    saveSidebarLayout();
  }
  openProjectFor = projectWorkspace;
  const isOpen = (key: string) => Boolean(query) || groupIsOpen(key);
  const agents = state.agents ?? [];
  // Agent tools Demesne runs itself: their chats show under Agents, not as chats.
  const housed = state.housed ?? [];
  const housedIds = new Set(housed.flatMap((agent) => agent.sessionId ? [agent.sessionId] : []));
  // The open chat's time moves with every streamed word; its row says it by
  // the minute, so that's all the list redraws for.
  const openId = state.session?.id;
  const signature = JSON.stringify([sessions.map((item) => item.id === openId ? { ...item, updatedAt: item.updatedAt?.slice(0, 16) } : item), projectPaths, sidebarView, foldedGroups, viewOpenAt, agents, housed, [...agentsShown], [...expandedProjectChats], [...deletedSessions], state.session?.id, state.session?.title, state.connection, archivedCount, state.activeTurnId, query, waiting, state.session?.workspace?.gitBranch, inSession(), renaming, backOpenFor, prOpenFor, [...pullRequests].map(([id, pr]) => [id, pr.state, pr.activityAt, pr.number, prSeenAt(id, pr)]), pageOpen, plainNow, Math.floor(Date.now() / 60_000), newSince(socialsView, todaySeen()), todayDot.size, socialsView?.reel?.id, reelSeen(), [...helpingAgents()], state.threads.list.map((fix) => [fix.id, fix.from, fix.title, fix.status, fix.waiting, fix.review, fix.activity?.steps, fix.sessionId])]);
  if (signature === sidebarSignature) return;
  sidebarSignature = signature;
  const current = state.session;
  // One cube on screen at most: it turns in the conversation, and a working
  // chat is a small breathing dot here.
  const dot = (tone: string) => `<span class="sidebar-session-mark ${tone}" aria-hidden="true"></span>`;
  const nav = list.parentElement ?? list;
  const focusedControl = document.activeElement instanceof HTMLButtonElement && nav.contains(document.activeElement)
    ? { action: document.activeElement.dataset.action, args: document.activeElement.dataset.args } : null;
  const focusedRow = document.activeElement?.closest(".sidebar-item")?.querySelector(".sidebar-session");
  const focused = focusedRow ? [...nav.querySelectorAll(".sidebar-session")].indexOf(focusedRow) : -1;
  const titleOf = (item: typeof sessions[number]) => item.id === current?.id ? inSession() ? current!.title : "New chat" : item.turns ? item.title : "New chat";
  const tones = new Map(sessions.map((item) => [item.id, chatTone(item)] as const));
  // A chat that just finished or asks, while you are elsewhere, lights its own row.
  rowLit = lightRows(rowTones, tones, pageOpen ? null : current?.id ?? null, rowLit, Date.now());
  rowTones = tones;
  clearTimeout(rowLitTimer);
  if (rowLit.size) rowLitTimer = setTimeout(() => { sidebarSignature = ""; renderSidebar(); }, Math.max(50, Math.min(...rowLit.values()) - Date.now() + 20));
  // An empty chat is the composer itself, and the New chat row above already
  // names it; it joins the list once it has a turn.
  const listed = sessions.filter((item) => !housedIds.has(item.id) && (backOf(item) !== "away" || item.id === current?.id) && (titleOf(item) !== "New chat" || tones.get(item.id) === "working" || (item.id === current?.id && Boolean(waiting))));
  const matches = (item: typeof sessions[number]) => !query || titleOf(item).toLowerCase().includes(query) || Boolean(item.workspace?.toLowerCase().includes(query));
  const sorted = (items: typeof sessions) => sidebarView.sort === "name" ? [...items].sort((a, b) => titleOf(a).localeCompare(titleOf(b))) : items;
  const whereWords = (item: typeof sessions[number]) => { const project = projectFor(item); return project ? projectLabel(project) : "Just a chat"; };
  // One line per chat: a mark for its state and its title. A quiet chat ends
  // there; one with something to say ends in its word, and a list by date or
  // state names the project. Its time and branch are on the card you get by
  // resting on it. Pointing at it shows Pin and Archive. The tooltip and the
  // accessible name say in words what the mark shows.
  const row = (item: typeof sessions[number], right: string, nested: boolean) => {
    const id = item.id, title = titleOf(item), tone = tones.get(id) ?? "", selected = id === current?.id && !pageOpen;
    const about = STATE_WORDS[tone] ?? "";
    const project = projectFor(item);
    const here = project === projectWorkspace || project === null;
    // The conversation already shows this turn working; keep the state in its accessible name.
    const quietWork = selected && tone === "working";
    // Use the idle mark's space even when the working indicator is suppressed.
    const markTone = quietWork ? "" : tone;
    const mark = markTone || !item.pinned ? dot(markTone) : `<span class="sidebar-pin-mark" aria-hidden="true">${ICON_PIN}</span>`;
    const pr = pullRequests.get(id);
    // A chat that needs you says so where its time was, in its state's
    // colour: asks you, working, finished, failed, back now.
    const back = backOf(item) === "back" && !selected;
    const say = back ? "back now" : selected && tone !== "warn" ? "" : STATE_SAYS[tone] ?? "";
    const side = say || (quietWork || pr || (id === current?.id && !inSession()) ? "" : right);
    const open = btn(here ? "select-session" : "project-session", `${mark}<span class="sidebar-session-name">${h(title)}</span>${side ? `<span class="sidebar-session-age${say ? ` sidebar-say-state ${back ? "warn" : tone}` : ""}">${h(side)}</span>` : ""}`, { id, ...(project ? { path: project } : {}) }, `sidebar-session${selected ? " selected" : ""}${side ? " has-side" : ""}`)
      .replace("<button ", `<button data-about="${h(about)}" data-when="${h(fullTime(item.updatedAt))}" data-updated="${h(item.updatedAt)}" aria-label="${h(about ? `${title}, ${about}` : title)}" aria-keyshortcuts="Delete"${selected ? ' aria-current="page"' : ""} `);
    // Pin and Archive sit on the row itself: no menu, no dialog. The keyboard
    // archives with Delete on the row, so they stay out of the tab order.
    const pin = btn("pin-session", ICON_PIN, { id, pinned: !item.pinned }, `sidebar-pin${item.pinned ? " on" : ""}`).replace("<button ", `<button title="${item.pinned ? "Unpin" : "Pin"}" aria-label="${h(`${item.pinned ? "Unpin" : "Pin"} ${title}`)}" tabindex="-1" `);
    const archive = tone === "working" ? "" : btn("delete-session", ICON_ARCHIVE, { id }, "sidebar-delete").replace("<button ", `<button title="Archive" aria-label="Archive ${h(title)}" tabindex="-1" `);
    // Bring it back later is in the right-click menu: a few times unfold under the row.
    const backLine = backOpenFor === id ? `<div class="sidebar-back-line" role="group" aria-label="Bring it back"><span class="sidebar-back-label">Bring it back</span>${backChoices(new Date(), pr?.state === "open" ? pr.number : undefined).map((choice) => btn("bring-back", h(choice.label), { id, at: choice.at }, "sidebar-back-opt")).join("")}</div>` : "";
    // Its pull request sits where the time would: #N, a blue dot for news
    // since you looked, purple once merged. The number unfolds the news.
    const fresh = pr ? prNew(id, pr) : false;
    const prWords = pr ? `#${pr.number} ${pr.state === "open" ? fresh ? "has news" : pr.draft ? "draft" : "open" : pr.state}` : "";
    const chip = pr ? btn("pr-open", `${ICON_PR}<span>#${pr.number}</span>${fresh ? '<span class="sidebar-pr-dot" aria-hidden="true"></span>' : ""}`, { id }, `sidebar-pr ${pr.state}${fresh ? " new" : ""}${prOpenFor === id ? " on" : ""}`)
      .replace("<button ", `<button title="${h(`${pr.title} · ${prWords}`)}" aria-label="${h(`Pull request ${prWords}`)}" aria-expanded="${prOpenFor === id}" tabindex="-1" `) : "";
    const prLine = pr && prOpenFor === id ? (() => {
      const github = btn("pr-github", "GitHub", { id }, "sidebar-back-opt");
      if (pr.state === "merged") return `<div class="sidebar-pr-line" role="group" aria-label="Pull request #${pr.number}"><span class="sidebar-pr-head">Merged ${h(agoWords(pr.mergedAt ?? pr.activityAt))}</span>${tone === "working" ? "" : btn("delete-session", "Archive", { id }, "sidebar-back-opt key")}${github}</div>`;
      if (pr.state === "closed") return `<div class="sidebar-pr-line" role="group" aria-label="Pull request #${pr.number}"><span class="sidebar-pr-head">Closed without merging</span>${github}</div>`;
      const news = pullRequestNews(pr, prOpenSince);
      const head = news.length ? `<b>${news.length} new on #${pr.number}</b>` : `<b>#${pr.number}</b> ${h(pr.title)}`;
      const lines = (news.length ? news : prStanding(pr)).map((line) => `<span class="sidebar-pr-note">${h(line)}</span>`).join("");
      const hand = prHandable(pr, prOpenSince) ? btn("pr-hand", "Hand it to the chat", { id }, "sidebar-back-opt key") : "";
      return `<div class="sidebar-pr-line" role="group" aria-label="Pull request #${pr.number}"><span class="sidebar-pr-head">${head}</span>${lines}${hand}${github}</div>`;
    })() : "";
    if (renaming === id) return `<div class="sidebar-item${nested ? " kid" : ""}"><form class="sidebar-rename" data-id="${h(id)}">${dot(quietWork ? "" : tone)}<input name="title" value="${h(title)}" maxlength="200" aria-label="Rename ${h(title)}" autocomplete="off"></form></div>`;
    return `<div class="sidebar-item${nested ? " kid" : ""}${back ? " back" : ""}${pr && !say ? " has-pr" : ""}${rowLit.has(id) ? " lit" : ""}">${open}<span class="sidebar-row-actions">${pin}${archive}${say ? "" : chip}</span></div>${backLine}${prLine}`;
  };
  // A group's rows, the first six unless searching or expanded.
  // The agents: a letter tile, the name, and how it is (a dot
  // while it works or has a new reply). Clicking opens its chat.
  const todayCount = newSince(socialsView, todaySeen());
  const storyRings = unseenStories(socialsView, todayUi.storySeen);
  const helping = helpingAgents();
  // Pass 213: the agents sit on one line at the bottom, above you, always in
  // the same spot; their feed, Today, is on the label's line.
  const todayLink = btn("today-page", `<span>Today${todayCount ? ` · <b>${todayCount} new</b>` : ""}</span>${todayDot.size ? `<i class="today-dot" title="An agent answered you"></i>` : ""}${socialsView?.reel && reelSeen() !== socialsView.reel.id ? `<i class="today-reel" title="This week's reel is ready"></i>` : ""}`, {}, `sidebar-today${pageOpen === "today" ? " on" : ""}`)
    .replace("<button ", `<button title="Today, your agents' feed" `);
  // Pass 217 C: the agents fold into one row of stacked faces with a short
  // line on what they are doing; clicking it opens a row per agent.
  const agentInfo = housed.map((agent) => {
    const helps = helping.has(agent.id);
    const tone = agent.state === "working" || helps ? "working" : agent.sessionId && tones.get(agent.sessionId) === "acc" ? "acc" : "";
    const word = helps && agent.state !== "working" ? "helping" : tone === "working" ? "working" : tone === "acc" ? "new reply" : "ready";
    const face = `<span class="agent-mark agent-face${storyRings.has(agent.id) ? " has-story" : ""}" data-provider="${h(agent.id)}" aria-hidden="true">${roundFace(agentFace(agent.id, agentMood(agent.id, agent.state === "working" ? "working" : agent.sessionId ? tones.get(agent.sessionId) ?? "" : "", socialsView?.posts, Date.now(), socialsView?.moods)))}</span>`;
    return { agent, tone, word, face: `<span class="sidebar-face${tone ? ` ${tone}` : ""}">${face}</span>` };
  });
  const agentSummary = () => {
    const busy = agentInfo.filter((one) => one.tone);
    if (!busy.length) return `${agentInfo.length === 1 ? "ready" : "all ready"}`;
    return busy.map((one) => `<span class="${one.tone}">${h(one.agent.name.split(/\s+/)[0] ?? one.agent.name)} ${one.tone === "acc" ? "replied" : one.word}</span>`).join(" · ");
  };
  const housedLines = () => {
    const head = btn("housed-agents-toggle", `<span class="sidebar-agents-stack">${agentInfo.map((one) => one.face).join("")}</span><span class="sidebar-agents-words"><b>${agentInfo.length === 1 ? h(agentInfo[0]!.agent.name) : `${agentInfo.length} agents`}</b><small>${agentSummary()}</small></span><svg class="sidebar-agents-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>`, {}, "sidebar-agents-group")
      .replace("<button ", `<button aria-expanded="${agentsOpen}" title="${agentsOpen ? "Fold your agents" : "Show your agents"}" `);
    const rows = agentInfo.map(({ agent, word, tone, face }) => btn("agent-open", `${face}<span class="housed-name">${h(agent.name)}</span><small class="${tone}">${word}</small>`,
      { id: agent.id }, `sidebar-housed-row${agent.sessionId && agent.sessionId === current?.id && !pageOpen ? " on" : ""}`)
      .replace("<button ", `<button aria-label="${h(`${agent.name}, ${word}`)}" title="${h(`${socialsView?.moods?.[agent.id] ? moodTitle(agent.name, socialsView.moods[agent.id]) : agent.address ? `${agent.name} · ${agent.address}` : `${agent.name}, run by Demesne`} · ${word}`)}" `)).join("");
    return `<div class="sidebar-housed${agentsOpen ? " open" : ""}" role="group" aria-label="Agents"><div class="sidebar-label sidebar-housed-label"><span>Agents</span>${todayLink}</div>${head}<div class="sidebar-agents-rows"${agentsOpen ? "" : " hidden"}>${rows}</div></div>`;
  };
  // An orchestrator's threads hang under its row (pass 211 A), each with its
  // light; a row opens that thread's own chat, a chat like any other (pass
  // 232). A merged thread leaves the sidebar as it leaves the ribbon.
  const threadLines = (id: string) => {
    const mine = state!.threads.list.filter((fix) => fix.from === id && fix.status !== "discarded" && fix.status !== "applied");
    return mine.length ? `<div class="sidebar-threads" role="group" aria-label="Threads">${mine.map((fix) => btn("thread-jump", `${threadLight(fix)}<span class="sidebar-session-name">${h(fix.title)}</span>`, { id: fix.id, chat: fix.sessionId, go: "chat" }, `sidebar-thread${fix.sessionId && fix.sessionId === state!.session?.id && !pageOpen ? " on" : ""}`)).join("")}</div>` : "";
  };
  const groupRows = (key: string, items: typeof sessions, nested: (item: typeof sessions[number]) => boolean = () => false, right: (item: typeof sessions[number]) => string = () => "") => {
    const limit = query || expandedProjectChats.has(key) ? Infinity : SIDEBAR_ROWS;
    const rows = items.slice(0, limit).map((item) => row(item, right(item), nested(item)) + threadLines(item.id));
    if (items.length > limit) rows.push(btn("project-more", `Show ${items.length - limit} more`, { key }, "sidebar-more"));
    else if (!query && expandedProjectChats.has(key) && items.length > SIDEBAR_ROWS) rows.push(btn("project-more", "Show fewer", { key }, "sidebar-more"));
    return rows;
  };
  // Group and sort, unfolded in place under the heading it was opened from.
  const viewLine = (key: string) => {
    if (viewOpenAt !== key) return "";
    const choice = (word: keyof typeof VIEW_WORDS, args: Record<string, string>, on: boolean) =>
      btn("sidebar-view", VIEW_WORDS[word], args, `sidebar-view-opt${on ? " on" : ""}`).replace("<button ", `<button aria-pressed="${on}" `);
    const archived = btn("chats-page", `<span>Archived chats</span><span class="sidebar-view-count">${archivedCount === null ? "" : `${archivedCount} `}›</span>`, { tab: "archived" }, "sidebar-view-archived");
    return `<div class="sidebar-view-line" role="group" aria-label="Group and sort"><div class="sidebar-view-row"><span class="sidebar-view-label">Group</span>${(["project", "date", "status"] as const).map((group) => choice(group, { group }, sidebarView.group === group)).join("")}</div><div class="sidebar-view-row"><span class="sidebar-view-label">Sort</span>${(["recent", "name"] as const).map((sort) => choice(sort, { sort }, sidebarView.sort === sort)).join("")}</div>${archived}</div>`;
  };
  // Every heading folds its group; pointing at it trades the count for
  // Group and sort.
  const viewButton = (key: string) => btn("sidebar-view-open", ICON_SORT, { key }, `sidebar-view-button${viewOpenAt === key ? " on" : ""}`)
    .replace("<button ", `<button title="Group and sort" aria-label="Group and sort" aria-expanded="${viewOpenAt === key}" `);
  const group = (key: string, label: string, rows: string[], count: number) => {
    const open = isOpen(key);
    const icon = ICON_GROUP_ICONS[key] ?? ICON_GROUP_ICONS[key.split(":")[0]!] ?? "";
    const toggle = btn("group-toggle", `${icon}<span>${h(label)}</span>`, { key }, "sidebar-group-toggle").replace("<button ", `<button aria-expanded="${open}" `);
    return `<section class="sidebar-group-block" data-group="${h(key)}"><div class="sidebar-group-row">${toggle}<span class="sidebar-group-count">${count || ""}</span>${viewButton(key)}</div>${viewLine(key)}<div class="sidebar-group-chats${key === unfoldingGroup && open ? " unfolding" : ""}"${open ? "" : " hidden"}>${rows.join("")}</div></section>`;
  };

  // Agents are yours, not a project's: one list at the top of the sidebar,
  // the same whichever project is open. Each works in the open project.
  const housedList = document.getElementById("sidebar-housed");
  if (housedList) {
    const show = !query && housed.length > 0;
    housedList.hidden = !show;
    housedList.innerHTML = show ? housedLines() : "";
  }
  // Pinned chats lead the list, whichever project they are in, under the
  // same small label as Projects: a group of chats, not a place to go.
  const pinnedChats = sorted(listed.filter((item) => item.pinned && matches(item)));
  const pinnedList = document.getElementById("sidebar-pinned");
  if (pinnedList) {
    pinnedList.hidden = !pinnedChats.length;
    pinnedList.innerHTML = pinnedChats.length ? `<div class="sidebar-label"><span>Pinned</span></div><div class="sidebar-group-chats sidebar-pinned-chats">${groupRows("pinned", pinnedChats).join("")}</div>` : "";
  }
  const rest = listed.filter((item) => !item.pinned);
  const groups: string[] = [];
  let plainGroup = "";
  if (sidebarView.group === "project") {
    for (const [index, path] of projectPaths.entries()) {
      const name = projectLabel(path);
      const projectMatches = Boolean(query) && path.toLowerCase().includes(query);
      const projectSessions = sessions.filter(item => projectFor(item) === path);
      const found = rest.filter(item => projectFor(item) === path && (projectMatches || titleOf(item).toLowerCase().includes(query)));
      const matching = sorted(found);
      if (query && !projectMatches && !matching.length) continue;
      const key = `p:${path}`, expanded = isOpen(key), active = path === projectWorkspace;
      const rows = groupRows(key, matching);
      // The whole line is the fold, its folder shut or open with it; + starts
      // a chat in the project.
      // The face's ring says what its chats' marks say: one asks you, or one works.
      const asks = projectSessions.filter(item => tones.get(item.id) === "warn").length;
      const asking = asks > 0, busy = projectSessions.some(item => tones.get(item.id) === "working");
      const label = btn("project-toggle", `${projectFaceHTML(path, asking ? "warn" : busy ? "working" : "")}<span>${h(name)}</span>`, { path }, "sidebar-project-name")
        .replace("<button ", `<button draggable="true" aria-expanded="${expanded}" aria-controls="project-chats-${index}" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" title="${h(path)} · Drag to reorder (Alt+↑/↓)"${active ? ' aria-current="location"' : ""}${query ? " aria-disabled=\"true\"" : ""} `);
      const start = btn("project-new", ICON_PLUS_SMALL, { path }, "sidebar-project-new").replace("<button ", `<button title="${h(`New chat in ${name}`)}" aria-label="${h(`New chat in ${name}`)}" `);
      // Each project's line says its state on the right, so a closed project
      // still shows what it needs: a chat waiting on you, work in progress,
      // or how many chats it holds.
      // Other agents at work here (Heartbeat): their marks lead the state, and
      // clicking them unfolds who they are, with Message.
      const here = agents.filter(agent => agent.project === projectSlug(path));
      const showing = here.length > 0 && agentsShown.has(path);
      const marks = here.length ? btn("agents-toggle", here.slice(0, 3).map(agentMark).join(""), { path }, "sidebar-agents")
        .replace("<button ", `<button title="${h(here.map(agent => `${agent.name} ${agentPlace(agent)}`).join(" · "))}" aria-label="${h(`${here.length} ${here.length === 1 ? "agent" : "agents"} working in ${name}`)}" aria-expanded="${showing}" `) : "";
      const status = asking && !expanded ? `<span class="sidebar-project-state sidebar-say-state warn">${asks > 1 ? `${asks} ask` : "asks"} you</span>`
        // An open project names its branch; a folded one, how many chats it holds.
        : expanded && active && state.session?.workspace?.gitBranch ? `<span class="sidebar-project-state sidebar-project-branch" title="On ${h(state.session.workspace.gitBranch)}">${ICON_BRANCH}<span>${h(state.session.workspace.gitBranch)}</span></span>`
        : here.length || expanded ? "" : `<span class="sidebar-group-count">${found.length || ""}</span>`;
      const agentRows = showing ? `<div class="sidebar-agent-rows">${here.map(agent => `<div class="sidebar-agent-row" title="${h(agent.address)}">${agentMark(agent)}<span>${h(agent.name)} · ${h(agentPlace(agent).replace(/^on /, ""))}</span>${btn("agent-message", "Message", { address: agent.address, name: agent.name }, "sidebar-agent-message")}</div>`).join("")}</div>` : "";
      groups.push(`<section class="sidebar-project${active ? " active" : ""}" data-project="${h(path)}" style="--face:${h(projectFaces.get(path)?.tone ?? projectTone(name))}"><div class="sidebar-project-header">${label}${marks}${status}${start}${viewButton(key)}</div>${viewLine(key)}${agentRows}<div class="sidebar-project-chats${key === unfoldingGroup && expanded ? " unfolding" : ""}" id="project-chats-${index}"${expanded ? "" : " hidden"}>${rows.length ? rows.join("") : '<p class="sidebar-empty">No chats yet</p>'}</div></section>`);
    }
    // Chats with no project follow, under a plain grey Chats label.
    const plainChats = sorted(rest.filter((item) => !item.workspace && matches(item)));
    if (plainChats.length) plainGroup = group("plain", "Chats", groupRows("plain", plainChats), plainChats.length);
  } else {
    // By date or by state, every chat in one list, each naming its project.
    const buckets = new Map<string, typeof sessions>();
    const STATE_GROUPS: Record<string, string> = { warn: "Needs you", working: "Working", bad: "Failed", acc: "New replies", "": "Done" };
    const order = sidebarView.group === "date" ? ["Today", "Yesterday", "This week", "This month", "Earlier"] : Object.values(STATE_GROUPS);
    for (const label of order) buckets.set(label, []);
    for (const item of sorted(rest.filter(matches))) buckets.get(sidebarView.group === "date" ? sidebarDay(item.updatedAt) : STATE_GROUPS[tones.get(item.id) ?? ""]!)!.push(item);
    for (const [label, items] of buckets) {
      if (!items.length) continue;
      const key = `${sidebarView.group === "date" ? "d" : "s"}:${label}`;
      groups.push(group(key, label, groupRows(key, items, undefined, whereWords), items.length));
    }
  }
  list.innerHTML = groups.length || plainGroup || pinnedChats.length ? groups.join("") : `<p class="sidebar-empty">${query ? "No matching conversations or projects" : "No chats yet"}</p>`;
  const chatList = document.getElementById("sidebar-chats");
  if (chatList) {
    chatList.hidden = !plainGroup;
    chatList.innerHTML = plainGroup;
  }
  unfoldingGroup = "";
  const editing = nav.querySelector<HTMLInputElement>(".sidebar-rename input");
  if (editing && document.activeElement !== editing) { editing.focus(); editing.select(); }
  // A redraw keeps keyboard focus where it was, or on the row that moved up.
  if (focusedControl && !editing) {
    const sameControl = [...nav.querySelectorAll<HTMLButtonElement>("button")].find(button =>
      button.dataset.action === focusedControl.action && button.dataset.args === focusedControl.args && !button.closest("[hidden]"));
    const buttons = [...nav.querySelectorAll<HTMLElement>(".sidebar-session")].filter(button => !button.closest("[hidden]"));
    (sameControl ?? (focused >= 0 ? buttons[Math.min(focused, buttons.length - 1)] : null) ?? document.getElementById("sidebar-search"))?.focus({ preventScroll: true });
  }
  renderTabs();
  // Chats that need you count on the Dock icon.
  const needsYou = sessions.filter((item) => item.id === current?.id ? Boolean(waiting) : item.waiting).length;
  document.dispatchEvent(new CustomEvent("demesne:needs-you", { detail: needsYou }));
  // And while anything works (a chat or a queued one), the Dock shows it working.
  const busyNow = Boolean(state?.activeTurnId || sessions.some((item) => item.status === "running" || item.status === "queued"));
  document.dispatchEvent(new CustomEvent("demesne:working", { detail: busyNow }));
}
document.getElementById("sidebar-search")?.addEventListener("input", renderSidebar);
// The list moves with the arrow keys, Home and End; Delete or Backspace
// deletes the focused chat, and ⌘Z brings the last one back.
document.getElementById("sidebar-projects")?.addEventListener("keydown", (event) => {
  const rows = [...document.querySelectorAll<HTMLElement>("#sidebar-projects .sidebar-session")].filter(row => !row.closest("[hidden]"));
  const index = rows.indexOf(event.target as HTMLElement);
  if (index < 0 || event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key;
  if (key === "ArrowDown" || key === "ArrowUp" || key === "Home" || key === "End") {
    event.preventDefault();
    const next = key === "Home" ? 0 : key === "End" ? rows.length - 1 : Math.max(0, Math.min(rows.length - 1, index + (key === "ArrowUp" ? -1 : 1)));
    rows[next]?.focus({ preventScroll: true });
    return;
  }
  if (key === "Delete" || key === "Backspace") {
    const remove = rows[index]!.parentElement?.querySelector<HTMLElement>(".sidebar-delete");
    if (!remove) return;
    event.preventDefault();
    remove.click();
  }
});
// Right-click a chat or a project in the sidebar (pass 136 A): Demesne's own
// menu at the pointer. Deleting asks once, in place: the row turns into
// "Delete forever?" and a second click confirms. Removing a project deletes
// its chats in Demesne; its folder and files on disk are never touched.
type RowMenu = { kind: "chat"; id: string } | { kind: "tab"; id: string } | { kind: "project"; path: string };
let rowMenu: RowMenu | null = null, rowMenuSure = false, rowMenuAt = { x: 0, y: 0 };
function closeRowMenu() {
  rowMenu = null; rowMenuSure = false;
  document.getElementById("row-menu")?.remove();
  document.querySelectorAll(".row-menu-on").forEach((node) => node.classList.remove("row-menu-on"));
}
function renderRowMenu() {
  if (!rowMenu || !state) return closeRowMenu();
  let menu = document.getElementById("row-menu");
  if (!menu) { menu = document.createElement("div"); menu.id = "row-menu"; menu.setAttribute("role", "menu"); document.body.append(menu); }
  const item = (label: string, what: string, extra = "", cls = "") => btn("row-menu", `<span>${label}</span>${extra ? `<small>${extra}</small>` : ""}`, { what }, `row-menu-item${cls ? ` ${cls}` : ""}`).replace("<button ", '<button role="menuitem" ');
  const line = '<hr class="row-menu-line">';
  if (rowMenu.kind === "tab") {
    const pinned = tabs.isPinned(rowMenu.id);
    menu.innerHTML = item(pinned ? "Unpin tab" : "Pin tab", "tab-pin", pinned ? "" : "keeps it at the left") + (pinned ? "" : item("Close tab", "tab-close"));
  } else if (rowMenu.kind === "chat") {
    const chat = state.sessions.find((one) => one.id === (rowMenu as { id: string }).id);
    const working = chat?.status === "running" || chat?.status === "queued";
    menu.innerHTML = item("Open", "open") + item("Rename", "rename") + item(chat?.pinned ? "Unpin" : "Pin", "pin") + item("Bring it back later", "back") + line
      + (working ? '<p class="row-menu-note">It is working. Stop it to archive or delete it.</p>'
        : item("Archive", "archive") + (rowMenuSure ? item("Delete forever?", "delete", "", "danger sure") + '<p class="row-menu-note">The chat and its history are gone for good.</p>' : item("Delete…", "delete", "", "danger")));
  } else {
    const path = rowMenu.path, here = document.getElementById("sidebar-sessions")?.dataset.workspace || state.workspace;
    const count = state.sessions.filter((one) => one.workspace === path).length;
    menu.innerHTML = item("New chat here", "new") + item(/Mac/i.test(navigator.platform) ? "Show in Finder" : /Win/i.test(navigator.platform) ? "Show in Explorer" : "Show in Files", "reveal") + line
      + (count ? item("Archive all its chats", "archive-all", String(count)) : "")
      + (path === here ? '<p class="row-menu-note">Open another project to remove this one.</p>'
        : rowMenuSure ? item("Remove from Demesne?", "remove", "", "danger sure") + `<p class="row-menu-note">${count ? `Its ${count} ${count === 1 ? "chat is" : "chats are"} deleted. ` : ""}The folder and your code stay on disk.</p>`
        : item("Remove from Demesne…", "remove", "", "danger"));
  }
  const box = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(4, Math.min(rowMenuAt.x, innerWidth - box.width - 6))}px`;
  menu.style.top = `${Math.max(4, Math.min(rowMenuAt.y, innerHeight - box.height - 6))}px`;
}
document.addEventListener("contextmenu", (event) => {
  const target = event.target as HTMLElement;
  // Right-click a tab: pin or unpin it, or close it.
  const barTab = target.closest<HTMLElement>(":is(#workspace-tabs, #workspace-pins) .bar-tab[data-tab]");
  if (barTab) {
    event.preventDefault();
    closeRowMenu();
    rowMenu = { kind: "tab", id: barTab.dataset.tab! };
    rowMenuAt = { x: event.clientX, y: event.clientY };
    barTab.classList.add("row-menu-on");
    renderRowMenu();
    document.querySelector<HTMLButtonElement>("#row-menu button")?.focus({ preventScroll: true });
    return;
  }
  const chatRow = target.closest<HTMLElement>("#sidebar-projects .sidebar-item");
  const chatButton = chatRow?.querySelector<HTMLElement>('[data-action="select-session"], [data-action="project-session"]');
  const projectRow = target.closest<HTMLElement>("#sidebar-projects .sidebar-project-header");
  const projectButton = projectRow?.querySelector<HTMLElement>('[data-action="project-toggle"]');
  const args = JSON.parse((chatButton ?? projectButton)?.dataset.args ?? "{}");
  if (!(chatButton && args.id) && !(projectButton && args.path)) { if (rowMenu) closeRowMenu(); return; }
  event.preventDefault();
  closeRowMenu();
  rowMenu = chatButton ? { kind: "chat", id: String(args.id) } : { kind: "project", path: String(args.path) };
  rowMenuAt = { x: event.clientX, y: event.clientY };
  (chatRow ?? projectRow)!.classList.add("row-menu-on");
  renderRowMenu();
  document.querySelector<HTMLButtonElement>("#row-menu button")?.focus({ preventScroll: true });
});
document.addEventListener("mousedown", (event) => { if (rowMenu && !(event.target as Element).closest("#row-menu")) closeRowMenu(); }, true);
document.addEventListener("keydown", (event) => { if (rowMenu && event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeRowMenu(); } }, true);
window.addEventListener("blur", () => { if (rowMenu) closeRowMenu(); });
async function rowMenuAction(what: string): Promise<unknown> {
  const menu = rowMenu;
  if (!menu || !state) return;
  if ((what === "delete" || what === "remove") && !rowMenuSure) { rowMenuSure = true; renderRowMenu(); document.querySelector<HTMLButtonElement>("#row-menu .sure")?.focus({ preventScroll: true }); return; }
  closeRowMenu();
  if (menu.kind === "tab") {
    if (what === "tab-pin") { tabs.pin(menu.id, !tabs.isPinned(menu.id)); tabsSignature = ""; renderTabs(); return; }
    if (what === "tab-close") return closeTab(menu.id);
    return;
  }
  if (menu.kind === "chat") {
    const id = menu.id, chat = state.sessions.find((one) => one.id === id);
    if (what === "open") return goChat(id);
    if (what === "rename") { renaming = id; sidebarSignature = ""; renderSidebar(); return; }
    if (what === "pin") return dispatch("pin-session", { id, pinned: !chat?.pinned });
    if (what === "back") return dispatch("back-open", { id });
    if (what === "archive") return dispatch("delete-session", { id });
    if (what === "delete") {
      deletedSessions.add(id); renderSidebar();
      try { await api("delete-chat", { id }); } catch (error) { deletedSessions.delete(id); renderSidebar(); throw error; }
    }
    return;
  }
  const path = menu.path;
  if (what === "new") return dispatch("project-new", { path });
  if (what === "reveal") return api("reveal-project", { path });
  if (what === "archive-all") { for (const chat of state.sessions.filter((one) => one.workspace === path)) await api("archive", { id: chat.id }); return; }
  if (what === "remove") {
    await api("remove-project", { path });
    const list = document.getElementById("sidebar-sessions");
    if (list) list.dataset.projects = JSON.stringify((JSON.parse(list.dataset.projects ?? "[]") as string[]).filter((one) => one !== path));
    sidebarSignature = ""; renderSidebar();
  }
}
// Double-click a title to rename it in place: Enter or leaving the field
// keeps it, Escape puts it back.
// The first click opens the chat and redraws the row, so the second click
// may not complete on the same element: the second press starts the rename.
// Only a chat that was already open renames: two quick clicks that open a
// chat (a common way to open one) leave its title alone.
let renameArmed: string | null = null;
document.getElementById("sidebar-projects")?.addEventListener("mousedown", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>(".sidebar-session");
  if (!button || button.dataset.action !== "select-session" || event.button !== 0) return;
  const id = JSON.parse(button.dataset.args ?? "{}").id ?? null;
  if (event.detail < 2) { renameArmed = id && id === state?.session?.id ? id : null; return; }
  if (!id || renameArmed !== id) return;
  event.preventDefault();
  renaming = id;
  renderSidebar();
}, true);
function endRename(save: boolean) {
  const form = document.querySelector<HTMLFormElement>(".sidebar-rename");
  const id = renaming, title = form?.querySelector("input")?.value.trim() ?? "";
  renaming = null;
  sidebarSignature = "";
  renderSidebar();
  const was = state?.sessions.find((item) => item.id === id)?.title;
  if (save && id && title && title !== was) void act(() => api("rename", { id, title }));
}
// Rest on a chat to see where it stands (pass 76 C): after a moment its card
// sits beside the row, read from that chat's state. It goes when the pointer
// leaves the row or a click lands.
const glanceCache = new Map<string, { key: string; glance: Glance }>();
let glanceTimer: ReturnType<typeof setTimeout> | undefined, glanceRow: HTMLElement | null = null;
function hideGlance() {
  clearTimeout(glanceTimer);
  glanceRow = null;
  document.getElementById("sidebar-glance")?.remove();
}
async function showGlance(row: HTMLElement) {
  const id = JSON.parse(row.dataset.args ?? "{}").id as string | undefined;
  if (!id) return;
  const key = row.dataset.updated ?? "", cached = glanceCache.get(id);
  let glance = cached?.key === key ? cached.glance : null;
  if (!glance) {
    try { glance = await api<Glance>("session-glance", { id }); } catch { return; }
    glanceCache.set(id, { key, glance });
  }
  if (glanceRow !== row || !row.isConnected) return;
  const card = document.getElementById("sidebar-glance") ?? Object.assign(document.createElement("div"), { id: "sidebar-glance", role: "tooltip" });
  const title = row.querySelector(".sidebar-session-name, .bar-tab-name")?.textContent ?? "";
  card.innerHTML = glanceHTML(title, row.dataset.about ?? "", row.dataset.when ?? "", glance, (model) => modelWords({ id: model, displayName: models.find((item) => item.id === model)?.displayName }));
  document.body.append(card);
  const box = row.getBoundingClientRect(), side = document.getElementById("desktop-sidebar")?.getBoundingClientRect();
  // A tab's glance hangs under it; a row's sits beside the sidebar.
  if (row.closest("#workspace-tabs, #workspace-pins")) {
    card.style.left = `${Math.round(Math.max(8, Math.min(box.left, innerWidth - card.offsetWidth - 8)))}px`;
    card.style.top = `${Math.round(box.bottom + 8)}px`;
  } else {
    card.style.left = `${Math.round((side?.right ?? box.right) + 6)}px`;
    card.style.top = `${Math.round(Math.max(8, Math.min(box.top - 6, innerHeight - card.offsetHeight - 8)))}px`;
  }
  row.setAttribute("aria-describedby", "sidebar-glance");
}
// A click puts the card away, and it stays away for that chat until the
// pointer goes to another one (the row is redrawn under it after a click).
let glanceQuiet = "";
const glanceId = (row: HTMLElement | null) => row ? String(JSON.parse(row.dataset.args ?? "{}").id ?? "") : "";
function glanceOver(row: HTMLElement | null) {
  if (row === glanceRow) return;
  const id = glanceId(row);
  // The same chat redrawn: carry on with the new row, card and all.
  if (row && glanceRow && !glanceRow.isConnected && id === glanceId(glanceRow)) {
    glanceRow = row;
    if (!document.getElementById("sidebar-glance")) { clearTimeout(glanceTimer); glanceTimer = setTimeout(() => void showGlance(row), 450); }
    return;
  }
  hideGlance();
  if (id !== glanceQuiet) glanceQuiet = "";
  if (!row || id === glanceQuiet) return;
  glanceRow = row;
  glanceTimer = setTimeout(() => void showGlance(row), 450);
}
function glanceDown(event: PointerEvent) {
  const row = (event.target as Element).closest<HTMLElement>(".sidebar-item, .bar-tab")?.querySelector<HTMLElement>("[data-updated]") ?? null;
  hideGlance();
  glanceQuiet = glanceId(row);
}
// A row's Pin, Archive and bell belong to the row, so pointing at them keeps its card.
document.getElementById("desktop-sidebar")?.addEventListener("pointerover", (event) =>
  glanceOver((event.target as Element).closest<HTMLElement>(".sidebar-item")?.querySelector<HTMLElement>(".sidebar-session[data-updated]") ?? null));
document.getElementById("desktop-sidebar")?.addEventListener("pointerleave", () => { hideGlance(); glanceQuiet = ""; });
document.getElementById("desktop-sidebar")?.addEventListener("pointerdown", glanceDown);
// The tabs glance the same way, except the one you're on.
const tabStrip = document.getElementById("workspace-tabs");
tabStrip?.addEventListener("keydown", event => {
  if (handleTabStripKey(event, tabStrip)) event.stopPropagation();
});
tabStrip?.addEventListener("pointerover", (event) =>
  glanceOver((event.target as Element).closest<HTMLElement>(".bar-tab:not(.on)")?.querySelector<HTMLElement>("[data-updated]") ?? null));
tabStrip?.addEventListener("pointerleave", () => { hideGlance(); glanceQuiet = ""; });
tabStrip?.addEventListener("pointerdown", glanceDown);
// Pinned tabs glance and take arrow keys like the others.
const tabPins = document.getElementById("workspace-pins");
tabPins?.addEventListener("keydown", (event) => { if (handleTabStripKey(event, tabPins)) event.stopPropagation(); });
tabPins?.addEventListener("pointerover", (event) =>
  glanceOver((event.target as Element).closest<HTMLElement>(".bar-tab:not(.on)")?.querySelector<HTMLElement>("[data-updated]") ?? null));
tabPins?.addEventListener("pointerleave", () => { hideGlance(); glanceQuiet = ""; });
tabPins?.addEventListener("pointerdown", glanceDown);
// The "N more" chip follows the strip as it scrolls and as the window resizes.
tabStrip?.addEventListener("scroll", () => updateTabsMore(), { passive: true });
// The strip narrows when "4 more" or a chat's call appears beside it, and with
// the window: the open tab comes back into view, unless you scrolled away.
let tabsHeld = true;
for (const away of ["wheel", "touchmove"] as const) tabStrip?.addEventListener(away, () => { tabsHeld = false; }, { passive: true });
if (tabStrip && typeof ResizeObserver !== "undefined") new ResizeObserver(() => {
  if (tabsHeld) tabStrip.querySelector(".bar-tab.on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  updateTabsMore();
}).observe(tabStrip);
document.getElementById("workspace-more")?.addEventListener("click", () => showMoreTabs());
// A middle click closes a tab.
tabStrip?.addEventListener("auxclick", (event) => {
  const id = (event.target as Element).closest<HTMLElement>(".bar-tab[data-tab]")?.dataset.tab;
  if (event.button !== 1 || !id) return;
  event.preventDefault();
  void act(async () => closeTab(id));
});
// Double-click a tab's title to rename its chat: Enter or leaving keeps it,
// Escape puts it back.
tabStrip?.addEventListener("dblclick", (event) => {
  const name = (event.target as Element).closest<HTMLElement>(".bar-tab[data-tab] .bar-tab-name");
  const id = name?.closest<HTMLElement>(".bar-tab")?.dataset.tab;
  if (!name || !id) return;
  tabRenaming = id;
  const input = Object.assign(document.createElement("input"), { className: "bar-tab-rename", value: name.textContent ?? "", maxLength: 200 });
  input.setAttribute("aria-label", `Rename ${name.textContent ?? "chat"}`);
  name.replaceWith(input);
  input.focus();
  input.select();
  const done = (save: boolean) => {
    if (tabRenaming !== id) return;
    tabRenaming = null;
    tabsSignature = "";
    const title = input.value.trim(), was = state?.sessions.find((item) => item.id === id)?.title;
    renderTabs();
    if (save && title && title !== was) void act(() => api("rename", { id, title }));
  };
  input.addEventListener("keydown", (key) => {
    if (key.key === "Enter" || key.key === "Escape") { key.preventDefault(); key.stopPropagation(); done(key.key === "Enter"); }
  });
  input.addEventListener("blur", () => done(true));
});
// Drag a tab along the bar to put it somewhere else.
let tabDragged: string | null = null;
tabStrip?.addEventListener("dragstart", (event) => {
  const tab = (event.target as Element).closest<HTMLElement>(".bar-tab[data-tab]");
  if (!tab || tabRenaming) { event.preventDefault(); return; }
  tabDragged = tab.dataset.tab!;
  hideGlance();
  event.dataTransfer?.setData("text/plain", tab.textContent ?? "");
  if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
  tab.classList.add("dragging");
});
tabStrip?.addEventListener("dragover", (event) => {
  const over = (event.target as Element).closest<HTMLElement>(".bar-tab[data-tab]");
  if (!tabDragged || !over) return;
  event.preventDefault();
  const box = over.getBoundingClientRect(), after = event.clientX > box.left + box.width / 2;
  const to = tabs.ids.indexOf(over.dataset.tab!) + (after ? 1 : 0), from = tabs.ids.indexOf(tabDragged);
  if (over.dataset.tab === tabDragged || to === from || to === from + 1) return;
  tabs.move(tabDragged, to > from ? to - 1 : to);
  tabsSignature = "";
  renderTabs();
  tabStrip.querySelector(`.bar-tab[data-tab="${CSS.escape(tabDragged)}"]`)?.classList.add("dragging");
});
tabStrip?.addEventListener("drop", (event) => event.preventDefault());
tabStrip?.addEventListener("dragend", () => {
  tabDragged = null;
  tabStrip.querySelector(".bar-tab.dragging")?.classList.remove("dragging");
});
// The Mac's ⌘W comes from the menu.
document.addEventListener("demesne:close-tab", () => {
  if (state?.session && inSession() && !pageOpen && !inAssistant()) void act(async () => closeTab(state!.session!.id));
  else void act(async () => closeTab(""));
});
document.addEventListener("pointerdown", hideGlance, true);
document.getElementById("sidebar-projects")?.addEventListener("scroll", hideGlance, { passive: true });
document.getElementById("sidebar-projects")?.addEventListener("submit", (event) => { event.preventDefault(); endRename(true); });
// A press anywhere else keeps the new title. Focus taken by the app itself
// (the composer, as the chat opens) goes back to the field.
document.addEventListener("pointerdown", (event) => {
  if (renaming && !(event.target as HTMLElement).closest(".sidebar-rename")) endRename(true);
}, true);
document.getElementById("sidebar-projects")?.addEventListener("focusout", (event) => {
  const form = (event.target as HTMLElement).closest(".sidebar-rename");
  if (!form || !renaming) return;
  const next = (event as FocusEvent).relatedTarget as HTMLElement | null;
  if (next?.matches("textarea")) setTimeout(() => { if (renaming && form.isConnected) form.querySelector("input")?.focus(); });
  else if (next) endRename(true);
});
document.getElementById("sidebar-projects")?.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && (event.target as HTMLElement).closest(".sidebar-rename")) { event.preventDefault(); event.stopPropagation(); endRename(false); }
}, true);
/// Brings back the chat deleted last, while it still waits to be archived.
function undoDelete() {
  const id = [...pendingDeletes.keys()].at(-1);
  if (!id) return false;
  clearTimeout(pendingDeletes.get(id));
  pendingDeletes.delete(id);
  deletedSessions.delete(id);
  renderSidebar();
  return true;
}
let statusSignature = "";
const SHIP_PROMPT = "Commit these changes, push the branch, and open a pull request. If this is the default branch, make a new branch for them first.";
/// The context ring's breakdown, unfolded above it until Esc or a click away.
let contextCardOpen = false;
// Compacting a mostly empty context frees little and loses detail, so the
// link waits until the chat is half full; /compact works at any size.
function worthCompacting(percentage: number | null | undefined) {
  return (percentage ?? 0) >= 50;
}

/// The context word under the composer opens one card (pass 112 A, 177 C):
/// what the chat holds and how long it lasts on top, your plan's windows
/// below. The same card also sits in the right column once either is half
/// used.
function renderContextCard() {
  const card = el("context-card"), word = el("composer-context");
  const c = context(), limits = currentPlan();
  const showContext = inSession() && c.percentage != null, showPlan = Boolean(limits && planWindows(limits).length);
  const open = contextCardOpen && (showContext || showPlan) && !columnContextCard();
  word.setAttribute("aria-expanded", String(open));
  word.classList.toggle("on", open);
  card.hidden = !open;
  if (!open) return;
  const html = contextCardHTML(c, limits, showContext, showPlan);
  if (html === card.dataset.html) return;
  card.innerHTML = html;
  card.dataset.html = html;
}
/// The context card in the right column, when it is on screen there.
function columnContextCard() {
  const node = document.querySelector<HTMLElement>("#cards [data-card=context]");
  return node && node.offsetParent ? node : null;
}
/// The open chat's cache line (pass 243 A): how much of it the provider read
/// from its cache. Asked for when the card is drawn and the chat has moved
/// on since the last answer: another chat, another request, a turn ending.
let chatCacheOf: { key: string; session: string; cache: ChatCache | null } | null = null;
function chatCache(): ChatCache | null {
  const session = state?.session?.id;
  if (!session) return null;
  const key = `${session}:${state!.runs.length}:${state!.activeTurnId ?? ""}:${state!.provider?.usage?.totalTokens ?? ""}`;
  if (chatCacheOf?.key !== key) {
    // The last answer stays up while the next one is on its way.
    chatCacheOf = { key, session, cache: chatCacheOf?.session === session ? chatCacheOf.cache : null };
    void api<ChatCache | null>("session-cache", { id: session }).then((cache) => {
      if (chatCacheOf?.key !== key) return;
      chatCacheOf.cache = cache ?? null;
      renderContextCard();
      renderCards();
    }, () => {});
  }
  return chatCacheOf.cache;
}
function contextCardHTML(c: ReturnType<typeof context>, limits: PlanLimits | undefined, showContext: boolean, showPlan: boolean) {
  const compact = showContext && worthCompacting(c.percentage) ? btn("compact", state!.activeTurnId ? "Compact after this turn" : "Compact now", {}, "link context-compact") : "";
  const cache = showContext ? cacheHalfHTML(chatCache(), Date.now(), modelWords({ id: state!.model.id, displayName: state!.model.displayName }), Boolean(state!.activeTurnId)) : "";
  const halves = [showContext ? contextHalf(c) : "", cache, showPlan ? planHalf(limits!) : ""].filter(Boolean);
  return halves.join('<div class="context-divider"></div>') + (compact ? `<div class="context-foot">${compact}</div>` : "");
}
/// What is in the chat, in words first: how many more turns like the last
/// few fit, then the parts. Compaction's own notes (Keep, the turn lane) and
/// the biggest single things stay out of it: they are Demesne's to manage.
function contextHalf(c: ReturnType<typeof context>) {
  const plan = state?.provider?.contextPlan, parts = plan?.parts;
  const capacity = c.capacity ?? 0, used = c.used ?? 0;
  const kept = c.fresh ? plan?.reserves.totalTokens ?? 0 : 0;
  const pieces = parts
    ? [
        { name: "Instructions", tokens: parts.instructionTokens, tone: "i" },
        { name: "Tools", tokens: plan!.estimatedToolDefinitionTokens, tone: "b" },
        { name: "Your messages and replies", tokens: parts.conversationTokens, tone: "a" },
        { name: "Files and command output", tokens: parts.toolOutputTokens, tone: "o" },
      ]
    : plan
      ? [{ name: "Conversation", tokens: plan.estimatedMessageTokens, tone: "a" }, { name: "Tools", tokens: plan.estimatedToolDefinitionTokens, tone: "b" }]
      : [{ name: "Conversation", tokens: used, tone: "a" }];
  // What is kept free depends on the model; a new one's comes with its first request.
  if (kept) pieces.push({ name: "Kept free for the answer", tokens: kept, tone: "c" });
  const share = (tokens: number) => (capacity ? (tokens / capacity) * 100 : 0);
  const shown = pieces.filter((piece) => piece.tokens > 0);
  return `<div class="context-head"><span>Context</span><span>${c.percentage}% · ${c.estimated ? "~" : ""}${tokensShort(used)} of ${capacity ? tokensShort(capacity) : "—"}</span></div>` +
    (contextWords(c) ? `<p class="context-say">${contextWords(c)}</p>` : "") +
    `<div class="context-bar">${shown.map((piece) => `<i class="tone-${piece.tone}" style="width:${share(piece.tokens).toFixed(2)}%"></i>`).join("")}</div>` +
    `<div class="context-legend">${shown.map((piece) => `<u class="tone-${piece.tone}"></u><span>${piece.name}</span><em>${tokensShort(piece.tokens)}</em>`).join("")}</div>`;
}
/// One sentence: room left in turns, and what Demesne does when it fills.
function contextWords(c: ReturnType<typeof context>) {
  const plan = state?.provider?.contextPlan;
  if (!plan || !c.fresh || !plan.maximumPlannedInputTokens || !c.capacity) return "";
  if (plan.budgetStatus !== "within_soft_limit") return "This chat is full enough that Demesne is shortening old command output to make room. Compacting starts it again from a summary.";
  const soft = Math.round((plan.maximumPlannedInputTokens / c.capacity) * 100);
  const after = plan.parts?.keep
    ? "Demesne compacts it by itself from each turn's note before it fills."
    : `${soft >= 95 ? "Near full" : `Past ${soft}%`}, Demesne shortens old command output first, and you can compact at any time.`;
  const perTurn = plan.parts?.tokensPerTurn;
  if (!perTurn) return after;
  const turns = Math.floor((plan.maximumPlannedInputTokens - plan.estimatedInputTokens) / perTurn);
  if (turns < 1) return `About one more turn like the last few fits. ${after}`;
  return `About <b>${turns > 50 ? "50+" : turns} more turns</b> like the last few fit. ${after}`;
}
function planHalf(limits: PlanLimits) {
  const rows = planWindows(limits).map(({ name, window }) => {
    const used = Math.round(window.usedPercent);
    return `<div class="plan-window${used >= PLAN_LIMIT_AMBER ? " warn" : ""}"><div><span>${name === "weekly" ? "This week" : `${name[0]!.toUpperCase()}${name.slice(1)} window`}</span><em>${used}% used${resetWords(window.resetsAt).replace(",", " ·")}</em></div><div class="context-bar"><i style="width:${used}%"></i></div></div>`;
  });
  return `<div class="context-head plan-head"><span>${h(planName(limits))}</span>${limits.plan ? `<span>${h(capital(limits.plan))}</span>` : ""}</div>${rows.join("")}`;
}
const capital = (word: string) => `${word[0]!.toUpperCase()}${word.slice(1)}`;
const planName = (limits: PlanLimits) => `${capital(limits.provider)} plan`;
/// The cards on the right (pass 169 A): they step back so the chat leads.
/// The environment card says where this chat runs (pass 173 A); every other
/// card is one dim line (what this chat changed, its preview, its context
/// once half full, the agents near its edits, the connectors it called) that
/// unfolds on hover, or stays open after a click. A card shows only while the
/// chat uses it, and a chat that uses none has no column (pass 86 A). The
/// only colour is a pink dot on what needs you.
const CARD_ICON = {
  context: chatIcon("context"),
  changes: chatIcon("changes"),
  agents: chatIcon("person"),
  preview: chatIcon("preview"),
  connectors: chatIcon("connectors"),
} as const;
const cardsOpen = new Set<string>((() => { try { return JSON.parse(localStorage.getItem("demesne-cards-open") ?? "[]") as string[]; } catch { return []; } })());
let cardsSignature = "";
/// Cards making their one lap of light (pass 271 A), and when each began.
const cardLaps = new Map<string, number>();
/// Screenshots from the capture keys (window-shots.ts), each its own card
/// after the last card; the ones still to land, with where their window was.
const windowShots: WindowShot[] = [];
const shotsLanding = new Map<string, Rect | undefined>();
const chatShots = () => windowShots.filter((shot) => shot.sessionId === state?.session?.id);
/// The file open in its preview card (file-preview.ts), in the chat it was
/// opened from.
let preview: OpenPreview | null = null;
const chatPreview = () => preview && preview.sessionId === state?.session?.id ? preview : null;
/// The Sources card's field and drop state (sources-card.ts).
const sourceView: Omit<SourcesView, "open"> = { field: false, dragging: false };
let sourceText = "", sourceFocus = false, sourceFreshTimer: ReturnType<typeof setTimeout> | undefined;
const sourceName = (tool: ToolEntry) => state?.sources.find((source) => source.id === tool.input.id)?.name ?? "a source";
/// A step that read one of your sources says so, in pink.
const yourSource = (tool: ToolEntry) => tool.state !== "failed" && tool.state !== "denied" && state?.sources.length && sourceOfStep(state.sources, tool) ? '<span class="your-source"> · your source</span>' : "";
/// Keeps a source, slides its row in, and opens the card to show it.
async function keepSource(args: Record<string, unknown>) {
  const source = await api<{ id: string }>("source-add", args);
  sourceView.field = false; sourceView.error = undefined; sourceText = "";
  if (source?.id) {
    sourceView.fresh = source.id;
    clearTimeout(sourceFreshTimer);
    sourceFreshTimer = setTimeout(() => { sourceView.fresh = undefined; renderCards(); }, 1600);
  }
  renderCards();
}
async function dropSources(event: DragEvent) {
  const files = [...event.dataTransfer?.files ?? []];
  const pathFor = (window as { demesneDesktop?: { pathForFile?: (file: File) => string } }).demesneDesktop?.pathForFile;
  if (files.length) {
    for (const file of files) {
      const path = pathFor?.(file) ?? "";
      if (path) await keepSource({ path });
      else notice(`${file.name || "That file"} couldn't be kept: its place on disk isn't known.`, { mark: "bang", need: true });
    }
    return;
  }
  const link = droppedLink(event.dataTransfer?.getData("text/uri-list") || event.dataTransfer?.getData("text/plain") || "");
  if (link) await keepSource({ url: link });
}
function card(name: keyof typeof CARD_ICON, line: string, right: string, body: string, need = false) {
  const open = cardsOpen.has(name);
  return `<section class="card${open ? " open" : ""}${need ? " need" : ""}" data-card="${name}"><button type="button" class="card-head" data-action="card-fold" data-args='${JSON.stringify({ name })}' aria-expanded="${open}">${CARD_ICON[name]}<span class="card-line">${line}</span>${need ? '<i class="card-need" title="Needs you"></i>' : ""}<span class="card-sum">${right}</span></button><div class="card-body">${body}</div></section>`;
}
// The chat's browser, beside the chat (pass 248 D) ---------------------------

/// The split's own state: which chat, whether it is open, what you closed, the newest picture.
type SplitFrame = { src: string; /** The page itself is on show (a real view the app puts over the split), not a picture. */ live?: boolean; width: number; height: number; url: string; title: string; back: boolean; forward: boolean; /** The page is still loading: a thin silver line runs along the bar. */ loading?: boolean; /** How far you zoomed it, when not 100%. */ zoom?: number; /** A site on the internet: whether ads and trackers are blocked, and how many were. */ shield?: { on: boolean; blocked: number } };
const split = {
  session: "", open: false, openedTurn: null as string | null, closedTurn: null as string | null, closedAsk: null as string | null,
  seq: 0, frame: null as null | SplitFrame,
  /// Who holds the page: the model asked ("model"), you took it ("person"), or nobody.
  held: null as null | "model" | "person", heldAt: 0, handedAsk: "",
  /// When you last went somewhere from the bar: the page that loads then is yours, and rides with your next message.
  personAt: 0,
  tabs: [] as SplitTab[],
  /// A new tab you opened: the home screen (just the Demesne logo) shows until you go somewhere.
  home: false,
  ringAt: 0,
  /// Find on the page (⌘F): the bar under the toolbar, what you typed, and where it is in the matches.
  find: { open: false, text: "", found: null as null | { matches: number; at: number } },
  /// A Google sign-in sent to your own browser, as the daemon last said.
  outside: null as null | OutsideSignin,
  pumping: false, width: (() => { try { return Number(localStorage.getItem("demesne-browser-split")) || 0; } catch { return 0; } })(),
};
/// A finished turn's browser steps played back in the split (pass 289, 8): the picture after each step, the
/// spot it pressed, and a glass step bar. ‹ › or ← → step, Esc ends. The live page is put away meanwhile.
let splitReplay: null | { turn: string; frames: (ReplayShot & { label: string })[]; at: number } = null;
const BROWSER_SPLIT_LABEL = "The chat’s browser";
const BS_ICONS = {
  back: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  forward: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  reload: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12.5 8a4.5 4.5 0 1 1-1.3-3.2M12.5 3v2.6H9.9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  plus: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v9M3.5 8h9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  out: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9 3h4v4M13 3 7.5 8.5M11.5 9.5v3a.5.5 0 0 1-.5.5H3.5a.5.5 0 0 1-.5-.5V5a.5.5 0 0 1 .5-.5h3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  close: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  point: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="4.25" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 1.75v2.5M8 11.75v2.5M1.75 8h2.5M11.75 8h2.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  up: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 10 8 5.5l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  down: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6 8 10.5 12.5 6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  shield: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2 3.25 3.75v3.9c0 3 2 5.3 4.75 6.35 2.75-1.05 4.75-3.35 4.75-6.35v-3.9L8 2Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
  shieldOff: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2 3.25 3.75v3.9c0 3 2 5.3 4.75 6.35 2.75-1.05 4.75-3.35 4.75-6.35v-3.9L8 2Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" opacity=".55"/><path d="M2.5 2.5l11 11" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
  saved: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v7.5M4.75 7 8 10.25 11.25 7M3 13h10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
/// What each chat's browser downloaded while the app was open: the bar shows the newest, and shows it in its folder on a click.
const splitDownloads = new Map<string, SplitDownload[]>();
const splitButton = (go: string, label: string, icon: keyof typeof BS_ICONS = go as keyof typeof BS_ICONS) => `<button type="button" class="bs-icon" data-go="${go}" aria-label="${label}" title="${label}">${BS_ICONS[icon]}</button>`;
/// The page reaches your mouse and keys only while you hold it.
const splitYours = () => Boolean(split.held && split.frame && !split.home);
/// Draws the split, or takes it away. Called with the cards, on every change of the chat.
function renderBrowserSplit() {
  const aside = el("browser-split"), app = el("app");
  const s = state;
  if (!s?.session || !inSession() || pageOpen) { app.classList.remove("browser-split-on"); aside.hidden = true; placeSplitView(); return; }
  if (split.session !== s.session.id) {
    splitReplay = null;
    Object.assign(split, { session: s.session.id, open: false, openedTurn: null, closedTurn: null, closedAsk: null, seq: 0, frame: null, held: null, tabs: [], home: false, ringAt: 0, find: { open: false, text: "", found: null }, outside: null });
    // Another chat's page does not stay up while this one's first picture comes.
    splitDrawn = splitWanted = ""; const old = aside.querySelector<HTMLCanvasElement>(".bs-page"); if (old) old.hidden = true;
  }
  const run = s.runs.find((one) => one.id === s.activeTurnId && active(one));
  const next = splitOpen(split, run);
  split.open = next.open; split.openedTurn = next.openedTurn;
  app.classList.toggle("browser-split-on", split.open);
  aside.hidden = !split.open;
  if (!split.open) { placeSplitView(); return; }
  if (!aside.firstElementChild) buildBrowserSplit(aside);
  const total = el("workspace").clientWidth || innerWidth;
  aside.style.width = `${splitWidth(split.width || Math.round(total * 0.48), total)}px`;
  const ask = handOverAsk(run), last = browserSteps(run).at(-1);
  if (ask && !split.held && split.handedAsk !== ask.toolCallId) split.held = "model";
  const took = split.held === "person" && !ask;
  const working = run && last && last.state === "running" && !ask ? `${verb(last as unknown as ToolEntry)} ${stepTarget(last as unknown as ToolEntry)}`.trim() : null;
  // A page you hand back stops being a new tab: the model carries on where it was.
  if (split.home && !split.held) split.home = false;
  // Nobody waits once the turn is over: the page is then simply open, with no words and no amber edge.
  const doing = outsideDoing(split.outside) ?? splitDoing(ask, took ? null : working, took && Boolean(run));
  const yours = splitYours();
  aside.classList.toggle("yours", yours && !split.home);
  aside.classList.toggle("done", !run);
  aside.classList.toggle("home", split.home || !split.frame);
  renderSplitHead(aside, doing);
  renderSplitTabs(aside, yours);
  renderSplitFind(aside);
  renderSplitReplay(aside);
  const view = aside.querySelector<HTMLElement>(".bs-view")!;
  view.tabIndex = yours ? 0 : -1;
  view.setAttribute("aria-label", yours ? (ask ? `The page is yours: ${ask.reason}` : "The page is yours") : "The page the model is on");
  placeSplitView();
  void pumpBrowserFrames();
}
/// The replay over the split's page: the step's picture, a ring where it pressed, and the glass step bar.
function renderSplitReplay(aside: HTMLElement) {
  const view = aside.querySelector<HTMLElement>(".bs-view")!;
  let layer = view.querySelector<HTMLElement>(".bs-replay");
  aside.classList.toggle("replaying", Boolean(splitReplay));
  if (!splitReplay) { if (layer) layer.hidden = true; return; }
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "bs-replay";
    layer.innerHTML = `<div class="bs-r-stage"><img class="bs-r-page" alt=""><i class="bs-r-ring" hidden></i></div><div class="bs-r-bar" role="group" aria-label="Replay of the browser steps"><button type="button" class="bs-icon" data-replay="back" aria-label="Step back" title="Step back (←)">${BS_ICONS.back}</button><span class="bs-r-words"><span class="bs-r-label"></span><span class="bs-r-where"></span></span><button type="button" class="bs-icon" data-replay="next" aria-label="Next step" title="Next step (→)">${BS_ICONS.forward}</button><span class="bs-r-dots"></span><button type="button" class="bs-icon" data-replay="end" aria-label="End the replay" title="End the replay (Esc)">${BS_ICONS.close}</button></div>`;
    layer.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>("[data-replay]");
      if (!button || !splitReplay) return;
      const what = button.dataset.replay!, total = splitReplay.frames.length;
      if (what === "end") return endSplitReplay();
      splitReplay.at = what === "back" ? Math.max(0, splitReplay.at - 1) : what === "next" ? Math.min(total - 1, splitReplay.at + 1) : Math.max(0, Math.min(total - 1, Number(what) || 0));
      renderSplitReplay(aside);
    });
    view.append(layer);
  }
  layer.hidden = false;
  const { frames, at } = splitReplay, frame = frames[at]!;
  const img = layer.querySelector<HTMLImageElement>(".bs-r-page")!, ring = layer.querySelector<HTMLElement>(".bs-r-ring")!;
  if (img.getAttribute("src") !== frame.src) img.src = frame.src;
  img.alt = `${frame.label} · ${frame.url}`;
  ring.hidden = !frame.pointer;
  if (frame.pointer) { ring.style.left = `${frame.pointer.x / frame.width * 100}%`; ring.style.top = `${frame.pointer.y / frame.height * 100}%`; }
  layer.querySelector(".bs-r-label")!.textContent = frame.label;
  layer.querySelector(".bs-r-where")!.textContent = `${replayWhere(at, frames.length)} · ← → to step · Esc ends`;
  layer.querySelector<HTMLButtonElement>('[data-replay="back"]')!.disabled = at === 0;
  layer.querySelector<HTMLButtonElement>('[data-replay="next"]')!.disabled = at === frames.length - 1;
  const dots = layer.querySelector<HTMLElement>(".bs-r-dots")!;
  const want = frames.map((one, index) => `<button type="button" data-replay="${index}" class="${index === at ? "on" : ""}" aria-label="Step ${index + 1}: ${h(one.label)}" title="${h(one.label)}"></button>`).join("");
  if (dots.innerHTML !== want) dots.innerHTML = want;
  const url = aside.querySelector<HTMLInputElement>(".bs-url");
  if (url && document.activeElement !== url) url.value = shownAddress(frame.url);
}
function endSplitReplay() {
  if (!splitReplay) return;
  splitReplay = null;
  const url = el("browser-split").querySelector<HTMLInputElement>(".bs-url");
  if (url && document.activeElement !== url) url.value = shownAddress(split.frame?.url);
  renderBrowserSplit();
}
/// "Replay browser" under a finished turn: the pictures the daemon kept of each step that did something.
async function startSplitReplay(turn: string) {
  const run = state?.runs.find((one) => one.id === turn);
  const steps = replayableSteps(run) as unknown as ToolEntry[];
  const { steps: shots } = await api<{ steps: ReplayShot[] }>("browser-replay", { turn });
  const frames = replayFrames(shots, steps as never[], (step: ToolEntry) => `${verb(step)} ${stepTarget(step)}`.trim());
  if (!frames.length) { notice("Nothing to replay: the pictures of this turn are gone"); return; }
  splitReplay = { turn, frames, at: 0 };
  split.open = true; split.closedTurn = null;
  renderCards();
}
/// In the desktop app the chat's page is a real view of the window, not a picture: the app is told where
/// the split's page area is, and puts the page there. It is put away whenever the area is not on show,
/// or is covered by something of ours.
let splitPlaced = "";
function placeSplitView() {
  const aside = el("browser-split"), view = aside.querySelector<HTMLElement>(".bs-view");
  let rect: { x: number; y: number; width: number; height: number } | null = null;
  if (view && split.open && !aside.hidden && !splitReplay && split.frame?.live && !split.home && document.visibilityState === "visible") {
    const box = view.getBoundingClientRect();
    // While the page is yours and the model waits, its amber edge stays in sight around it.
    const edge = aside.classList.contains("yours") && !aside.classList.contains("done") ? 2 : 0;
    // Anything of ours over the area (a notice, a card) would be under the real page: it steps aside instead.
    const clear = [0.06, 0.5, 0.94].every((kx) => [0.06, 0.5, 0.94].every((ky) => { const top = document.elementFromPoint(box.left + box.width * kx, box.top + box.height * ky); return Boolean(top && view.contains(top)); }));
    if (clear && box.width >= 160 && box.height >= 160) rect = { x: box.left + edge, y: box.top + edge, width: box.width - edge * 2, height: box.height - edge * 2 };
  }
  const key = rect ? `${split.session}|${[rect.x, rect.y, rect.width, rect.height].map(Math.round).join()}` : "";
  if (key === splitPlaced) return;
  splitPlaced = key;
  void api("desktop-browser-place", { chat: split.session, rect }).catch(() => {});
}
/// The bar over the page (pass 256 A): back, forward, reload, the address, a new tab, open in your own browser and ×,
/// always there. Using any of them makes the page yours. What the model is doing shows as a few words at the end of the address.
function renderSplitHead(aside: HTMLElement, doing: { tone: string; words: string } | null) {
  const url = aside.querySelector<HTMLInputElement>(".bs-url")!;
  const page = Boolean(split.frame);
  aside.querySelector<HTMLButtonElement>('[data-go="back"]')!.disabled = !page || !(split.home || split.frame?.back);
  aside.querySelector<HTMLButtonElement>('[data-go="forward"]')!.disabled = !page || split.home || !split.frame?.forward;
  aside.querySelector<HTMLButtonElement>('[data-go="reload"]')!.disabled = !page || split.home;
  aside.querySelector<HTMLButtonElement>('[data-go="new"]')!.disabled = !page;
  aside.querySelector<HTMLButtonElement>('[data-go="outside"]')!.disabled = split.home || !openableOutside(split.frame?.url);
  url.readOnly = !page;
  url.tabIndex = page ? 0 : -1;
  url.placeholder = split.home ? "Type an address" : "";
  if (document.activeElement !== url) url.value = split.home ? "" : shownAddress(split.frame?.url);
  url.title = split.frame?.title ?? "";
  const words = aside.querySelector<HTMLElement>(".bs-doing")!;
  const html = doing ? `<i></i><span>${h(doing.words)}</span>` : "";
  if (words.dataset.html !== html) { words.innerHTML = html; words.dataset.html = html; }
  words.className = `bs-doing ${doing?.tone ?? ""}`;
  words.title = doing?.words ?? "";
  words.hidden = !doing || split.home;
  aside.querySelector<HTMLElement>(".bs-load")!.hidden = !(split.frame?.loading && !split.home);
  // Pointing works on the page itself (the real view in the window), and doesn't take it from the model.
  const aim = aside.querySelector<HTMLButtonElement>('[data-go="point"]')!, aiming = pointing === "browser";
  aim.disabled = !split.frame?.live || split.home;
  aim.classList.toggle("on", aiming);
  aim.setAttribute("aria-pressed", String(aiming));
  aim.title = aiming ? "Pointing: click something on the page, Esc to stop" : "Point at something on the page; it goes in your next message";
  const saved = aside.querySelector<HTMLButtonElement>(".bs-down")!, got = downloadWords(splitDownloads.get(split.session) ?? []);
  const savedHtml = got ? `${BS_ICONS.saved}<span>${h(got.text)}</span>${got.more ? `<b>+${got.more}</b>` : ""}` : "";
  if (saved.dataset.html !== savedHtml) { saved.innerHTML = savedHtml; saved.dataset.html = savedHtml; }
  saved.hidden = !got || split.home;
  saved.title = got?.title ?? "";
  saved.setAttribute("aria-label", got ? `Downloaded ${got.text}${got.more ? ` and ${got.more} more` : ""}: show it in its folder` : "");
  // The shield (pass 289, 7): how many ads and trackers were kept off this page; a click turns blocking off (or on) for the site.
  const shield = aside.querySelector<HTMLButtonElement>(".bs-shield")!, guard = split.home ? undefined : split.frame?.shield;
  const site = (() => { try { return new URL(split.frame?.url ?? "").hostname.replace(/^www\./, ""); } catch { return "this site"; } })();
  const shieldHtml = guard ? (guard.on ? `${BS_ICONS.shield}${guard.blocked ? `<span>${guard.blocked}</span>` : ""}` : BS_ICONS.shieldOff) : "";
  if (shield.dataset.html !== shieldHtml) { shield.innerHTML = shieldHtml; shield.dataset.html = shieldHtml; }
  shield.hidden = !guard;
  shield.classList.toggle("off", guard?.on === false);
  shield.title = !guard ? "" : guard.on ? `${guard.blocked ? `${guard.blocked === 1 ? "1 ad or tracker" : `${guard.blocked} ads and trackers`} kept off this page.` : "Ads, trackers and cookie banners are kept off."} Click to turn this off for ${site}.` : `Ads and trackers are let through on ${site}. Click to block them again.`;
  shield.setAttribute("aria-label", shield.title);
  const zoom = aside.querySelector<HTMLButtonElement>(".bs-zoom")!, zoomed = split.home ? "" : zoomWords(split.frame?.zoom);
  if (zoom.textContent !== zoomed) zoom.textContent = zoomed;
  zoom.hidden = !zoomed;
}
/// The find bar (⌘F): under the toolbar, it pushes the page down a little rather than covering it.
function renderSplitFind(aside: HTMLElement) {
  const bar = aside.querySelector<HTMLElement>(".bs-find")!, open = split.find.open && Boolean(split.frame?.live) && !split.home;
  if (bar.hidden === open) { bar.hidden = !open; placeSplitView(); }
  const input = bar.querySelector<HTMLInputElement>(".bs-find-text")!;
  if (document.activeElement !== input && input.value !== split.find.text) input.value = split.find.text;
  const count = bar.querySelector<HTMLElement>(".bs-find-count")!, words = findWords(split.find.text, split.find.found);
  if (count.textContent !== words) count.textContent = words;
  count.classList.toggle("none", split.find.found?.matches === 0);
  for (const button of bar.querySelectorAll<HTMLButtonElement>('[data-find="back"], [data-find="next"]')) button.disabled = !split.find.found?.matches;
}
function openFind() {
  if (!split.open || !split.frame?.live || split.home) return;
  const aside = el("browser-split");
  split.find.open = true;
  renderSplitFind(aside);
  const input = aside.querySelector<HTMLInputElement>(".bs-find-text")!;
  input.focus(); input.select();
  if (split.find.text) void findOnPage(true);
}
function closeFind() {
  if (!split.find.open) return;
  split.find = { open: false, text: "", found: null };
  void api("desktop-browser-view", { chat: split.session, stop: true }).catch(() => {});
  renderSplitFind(el("browser-split"));
}
/// Looks for the words on the page; `again` goes to the next match (or the one before, `back`).
async function findOnPage(again: boolean, back = false) {
  const text = split.find.text, chat = split.session;
  if (!text.trim()) {
    split.find.found = null;
    renderSplitFind(el("browser-split"));
    void api("desktop-browser-view", { chat, stop: true }).catch(() => {});
    return;
  }
  let found: { matches: number; at: number } | null = null;
  try { const got = await api<{ matches?: number; at?: number }>("desktop-browser-view", { chat, find: text, again, back }); found = { matches: Number(got?.matches) || 0, at: Number(got?.at) || 0 }; }
  catch { /* the page went: no count */ }
  if (split.session !== chat || split.find.text !== text || !split.find.open) return;
  split.find.found = found;
  renderSplitFind(el("browser-split"));
}
/// ⌘+ ⌘− ⌘0 on the page: its own zoom, not the app's. The chip in the bar shows it, and a click on it goes back to 100%.
async function zoomPage(way: "in" | "out" | "reset") {
  if (!split.open || !split.frame?.live || split.home) return;
  try {
    const got = await api<{ zoom?: number }>("desktop-browser-view", { chat: split.session, zoom: way });
    if (split.frame && typeof got?.zoom === "number") { split.frame.zoom = got.zoom; renderBrowserSplit(); }
  } catch (error) { fail(error); }
}
/// Point at it, on the chat's page: your next click there picks what is under it, and it rides with your next
/// message as a chip, like a pick in a live preview. A page on this computer is looked up in the project's code too.
let pointingPage = "";
async function pointAtPage() {
  if (pointing === "browser") return void stopPointing();
  stopPointing();
  const chat = split.session;
  pointing = "browser"; pointingPage = chat;
  renderBrowserSplit();
  let pick: PointPick | null = null;
  try { pick = await api<PointPick | null>("desktop-browser-point", { chat }); }
  catch (error) { fail(error); }
  finally { if (pointing === "browser" && pointingPage === chat) { pointing = null; pointingPage = ""; } renderBrowserSplit(); }
  if (!pick || state?.session?.id !== chat) return;
  let source: PointSource | null = null;
  if (localPage(pick.page)) try { const { picture: _picture, ...asked } = pick; source = await api<PointSource | null>("point-source", { pick: asked }); } catch { /* sent without a source */ }
  pointed.push({ ...pick, id: `${Date.now()}:${pointed.length}`, source });
  renderComposer();
  editor.focus();
}
function stopPointing() {
  if (pointing === "browser") void api("desktop-browser-point", { chat: pointingPage, cancel: true }).catch(() => {});
  else if (pointing) void api("desktop-point", { cancel: true }).catch(() => {});
}
// A file the page downloaded (into the project's .demesne/downloads) shows in the bar.
document.addEventListener("demesne:browser-download", (event) => {
  const { chat, name, path, bytes } = (event as CustomEvent<{ chat?: string; name?: string; path?: string; bytes?: number }>).detail ?? {};
  if (!chat || !name || !path) return;
  const list = splitDownloads.get(chat) ?? [];
  list.push({ name, path, bytes: Number(bytes) || 0 });
  splitDownloads.set(chat, list.slice(-8));
  if (chat === split.session) renderBrowserSplit();
});
// Find and zoom keys pressed on the page itself come from the window.
document.addEventListener("demesne:browser-key", (event) => {
  const { chat, key } = (event as CustomEvent<{ chat?: string; key?: string }>).detail ?? {};
  if (!chat || chat !== split.session || !split.open) return;
  if (key === "address" || key === "new-tab") void openSplitYourself(key === "new-tab");
  else if (key === "find") openFind();
  else if (key === "find-next" || key === "find-back") { if (split.find.open) void findOnPage(true, key === "find-back"); else openFind(); }
  else if (key === "zoom-in" || key === "zoom-out" || key === "zoom-reset") void zoomPage(key === "zoom-in" ? "in" : key === "zoom-out" ? "out" : "reset");
});
/// One chip per tab, when the chat's browser has more than one. While the page is yours, a chip switches to it.
function renderSplitTabs(aside: HTMLElement, _yours: boolean) {
  const row = aside.querySelector<HTMLElement>(".bs-tabs")!;
  // Each chip closes with its own ×, but the last page: × in the bar closes the browser.
  const closable = split.tabs.length > 1;
  const close = (what: string, name: string) => `<button type="button" class="bs-tab-x" data-close-tab="${what}" aria-label="Close ${h(name)}" title="Close tab">${BS_ICONS.close}</button>`;
  const chips = split.tabs.map((tab) => { const on = tab.active && !split.home, name = tabName(tab); return `<span class="bs-chip${on ? " on" : ""}"><button type="button" class="bs-tab${on ? " on" : ""}" data-tab="${tab.n}" ${on ? "disabled" : ""} title="${h(tab.url)}">${h(name)}</button>${closable ? close(String(tab.n), name) : ""}</span>`; });
  if (split.home) chips.push(`<span class="bs-chip on"><button type="button" class="bs-tab on" disabled>New tab</button>${close("home", "New tab")}</span>`);
  const html = chips.length > 1 ? chips.join("") : "";
  if (row.dataset.html !== html) { row.innerHTML = html; row.dataset.html = html; }
  row.hidden = !html;
}
/// Shows the picture of the page (the hidden browser; the real page in the window needs none).
/// The picture is drawn on a canvas, and only once it is ready: the last one stays up meanwhile.
/// (An <img> whose src changes ten times a second goes blank between pictures, which flickers.)
let splitDrawing = "", splitWanted = "", splitDrawn = "";
function showSplitPicture(aside: HTMLElement) {
  const page = aside.querySelector<HTMLCanvasElement>(".bs-page"), src = split.frame?.src;
  // The page itself is on show: no picture to draw.
  if (page && (split.frame?.live || split.home)) { page.hidden = true; splitDrawn = splitWanted = ""; placeSplitView(); return; }
  if (!page || !src) return;
  placeSplitView();
  // The page is as wide as the split, so it shows at its own size. A phone-width page keeps its width, in the middle.
  const room = aside.querySelector<HTMLElement>(".bs-view")?.clientWidth ?? 0;
  page.style.width = split.frame && split.frame.width < room - 24 ? `${split.frame.width}px` : "";
  if (src === splitDrawn) return;
  splitWanted = src;
  if (splitDrawing) return;
  const draw = async (): Promise<void> => {
    const now = splitWanted;
    splitDrawing = now;
    try {
      const image = new Image();
      image.src = now;
      await image.decode();
      if (page.width !== image.naturalWidth || page.height !== image.naturalHeight) {
        // A new size clears a canvas: draw on a spare one first, so the swap is one step.
        const spare = document.createElement("canvas");
        spare.width = image.naturalWidth; spare.height = image.naturalHeight;
        spare.getContext("2d")!.drawImage(image, 0, 0);
        page.width = spare.width; page.height = spare.height;
        page.getContext("2d")!.drawImage(spare, 0, 0);
      } else page.getContext("2d")!.drawImage(image, 0, 0);
      splitDrawn = now;
      page.hidden = false;
    } catch { /* a picture that would not decode: the last one stays */ }
    splitDrawing = "";
    // Newer ones came meanwhile: only the newest is drawn.
    if (splitWanted !== now && splitWanted !== splitDrawn) return draw();
  };
  void draw();
}
/// A soft ring where the model last clicked or typed, fading out.
function showSplitRing(aside: HTMLElement, pointer: { x: number; y: number; ago: number } | undefined) {
  const ring = aside.querySelector<HTMLElement>(".bs-ring")!;
  const spot = split.frame && !split.frame.live ? ringSpot(pointer, split.frame) : null;
  if (!spot || !pointer) { if (!pointer) ring.hidden = true; return; }
  const at = Date.now() - pointer.ago;
  if (Math.abs(at - split.ringAt) < 120) return;
  split.ringAt = at;
  ring.style.left = `${spot.left}%`; ring.style.top = `${spot.top}%`;
  ring.hidden = false;
  ring.classList.remove("on"); void ring.offsetWidth; ring.classList.add("on");
  setTimeout(() => { if (split.ringAt === at) ring.hidden = true; }, RING_MS);
}
function buildBrowserSplit(aside: HTMLElement) {
  aside.setAttribute("aria-label", BROWSER_SPLIT_LABEL);
  aside.innerHTML = `<div class="bs-grip" role="separator" aria-orientation="vertical" aria-label="Drag to resize"></div>`
    + `<div class="bs-head"><span class="bs-nav">${splitButton("back", "Back")}${splitButton("forward", "Forward")}${splitButton("reload", "Reload")}</span>`
    + `<label class="bs-addr"><input class="bs-url" readonly spellcheck="false" autocomplete="off" aria-label="Address"><span class="bs-doing" hidden></span></label>`
    + `<button type="button" class="bs-shield" data-go="shield" hidden></button><button type="button" class="bs-down" data-go="downloads" hidden></button><button type="button" class="bs-zoom" data-go="zoom-reset" title="Back to 100%" hidden></button>${splitButton("point", "Point at something on the page", "point")}${splitButton("new", "New tab", "plus")}${splitButton("outside", "Open in your browser", "out")}<button type="button" class="bs-icon bs-close" data-action="browser-split-close" aria-label="Close the browser" title="Close the browser">${BS_ICONS.close}</button><i class="bs-load" hidden></i></div>`
    + `<div class="bs-suggest" role="listbox" aria-label="Pages the browser has been to" hidden></div>`
    + `<div class="bs-tabs" hidden></div>`
    + `<div class="bs-find" role="search" hidden><input class="bs-find-text" spellcheck="false" autocomplete="off" placeholder="Find on page" aria-label="Find on page"><span class="bs-find-count" aria-live="polite"></span>`
    + `<button type="button" class="bs-icon" data-find="back" aria-label="Previous match" title="Previous match">${BS_ICONS.up}</button><button type="button" class="bs-icon" data-find="next" aria-label="Next match" title="Next match">${BS_ICONS.down}</button><button type="button" class="bs-icon" data-find="close" aria-label="Close find" title="Close (Esc)">${BS_ICONS.close}</button></div>`
    + `<div class="bs-view"><div class="bs-stage"><canvas class="bs-page" aria-hidden="true" hidden></canvas><i class="bs-ring" hidden></i></div><div class="bs-home"><svg viewBox="0 0 100 100" role="img" aria-label="Demesne"><use href="#demesne-mark"/></svg></div></div>`;
  const view = aside.querySelector<HTMLElement>(".bs-view")!, img = aside.querySelector<HTMLCanvasElement>(".bs-page")!;
  const yours = splitYours;
  const send = (events: unknown[]) => { if (events.length) void api("browser-input", { events }).catch(() => {}); };
  const at = (event: MouseEvent) => pagePoint(event.clientX, event.clientY, img.getBoundingClientRect(), split.frame!);
  const go = (to: string) => void api("browser-go", { to }).catch((error) => fail(error));
  const BUTTONS = ["left", "middle", "right"] as const;
  let moved = 0;
  const mine = () => { if (!yours() && split.frame) void takeSplit(); return yours(); };
  img.addEventListener("mousedown", (event) => { if (!mine()) return; event.preventDefault(); view.focus({ preventScroll: true }); send([{ type: "mouseDown", ...at(event), button: BUTTONS[event.button] ?? "left", clickCount: event.detail || 1 }]); });
  img.addEventListener("mouseup", (event) => { if (!yours()) return; send([{ type: "mouseUp", ...at(event), button: BUTTONS[event.button] ?? "left", clickCount: event.detail || 1 }]); });
  img.addEventListener("mousemove", (event) => { if (!yours() || Date.now() - moved < 60) return; moved = Date.now(); send([{ type: "mouseMove", ...at(event) }]); });
  img.addEventListener("contextmenu", (event) => { if (yours()) event.preventDefault(); });
  view.addEventListener("wheel", (event) => {
    if (!mine()) return;
    event.preventDefault();
    send([{ type: "mouseWheel", ...at(event), deltaX: -event.deltaX, deltaY: -event.deltaY }]);
  }, { passive: false });
  view.addEventListener("keydown", (event) => {
    if (event.isComposing || !keyInputs(event).length || !mine()) return;
    const events = keyInputs(event);
    if (!events.length) return;
    event.preventDefault();
    send(events);
  });
  view.addEventListener("paste", (event) => {
    if (!yours()) return;
    const text = event.clipboardData?.getData("text/plain") ?? "";
    event.preventDefault();
    if (text) send([{ type: "text", text: text.slice(0, 4000) }]);
  });
  // The bar's buttons and the address work any time; using one makes the page yours, as scrolling it does.
  const url = aside.querySelector<HTMLInputElement>(".bs-url")!;
  const own = async () => { if (!split.held) await takeSplit(); return Boolean(split.held); };
  const home = (on: boolean) => { split.home = on; showSplitPicture(aside); renderBrowserSplit(); };
  // Where the browsers have been, under the bar as you type (pass 289, 6): this chat's pages and yours, then the model's in other chats.
  // It sits above the page, which moves down for it, so the real page in the window never covers it.
  const suggest = aside.querySelector<HTMLElement>(".bs-suggest")!;
  type Row = { url: string; title: string; at: number; chat?: string };
  let asked = 0;
  const closeSuggest = () => { asked++; if (!suggest.hidden) { suggest.hidden = true; suggest.innerHTML = ""; placeSplitView(); } };
  const showSuggest = (yours: Row[], others: Row[]) => {
    const now = Date.now(), bare = (one: string) => one.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
    const row = (one: Row) => `<button type="button" class="bs-sug" role="option" data-url="${h(one.url)}" title="${h(one.url)}"><span class="bs-sug-url">${h(bare(one.url))}</span><span class="bs-sug-meta">${h([one.chat ? `“${one.chat}”` : one.title, visitedWhen(one.at, now)].filter(Boolean).join(" · "))}</span></button>`;
    const html = yours.map(row).join("") + (others.length ? `<div class="bs-sug-label">Opened by the model in other chats</div>${others.map(row).join("")}` : "");
    const was = suggest.hidden;
    suggest.innerHTML = html; suggest.hidden = !html;
    if (was !== suggest.hidden) placeSplitView();
  };
  const moveSuggest = (by: number) => {
    const rows = [...suggest.querySelectorAll<HTMLElement>(".bs-sug")];
    if (!rows.length) return;
    const at = rows.findIndex((one) => one.classList.contains("on"));
    rows[at]?.classList.remove("on");
    const next = rows[(at + by + rows.length + (at < 0 && by < 0 ? 1 : 0)) % rows.length]!;
    next.classList.add("on");
    url.value = next.dataset.url!.replace(/^https:\/\//, "");
  };
  url.addEventListener("input", (event) => {
    if (url.readOnly) return;
    const typed = url.value, mine = ++asked, adding = (event as InputEvent).inputType?.startsWith("insert");
    if (!typed.trim()) { closeSuggest(); return; }
    void api<{ yours: Row[]; others: Row[] }>("browser-history", { q: typed }).then((got) => {
      if (mine !== asked || document.activeElement !== url || url.value !== typed) return;
      showSuggest(got.yours, got.others);
      // The rest of a page you have been to, filled in and selected, so typing on replaces it.
      const rest = adding && url.selectionEnd === typed.length ? completeAddress(typed, got.yours.map((one) => one.url)) : "";
      if (rest) { url.value = typed + rest; url.setSelectionRange(typed.length, url.value.length); }
    }).catch(() => {});
  });
  suggest.addEventListener("mousedown", (event) => event.preventDefault());
  suggest.addEventListener("click", (event) => {
    const one = (event.target as HTMLElement).closest<HTMLElement>(".bs-sug");
    if (!one) return;
    url.value = one.dataset.url!;
    url.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  url.addEventListener("keydown", async (event) => {
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !suggest.hidden) { event.preventDefault(); moveSuggest(event.key === "ArrowDown" ? 1 : -1); return; }
    if (event.key === "Escape" && !suggest.hidden) { closeSuggest(); return; }
    if (event.key === "Escape") { url.blur(); if (split.home) home(false); else renderBrowserSplit(); return; }
    if (event.key !== "Enter" || url.readOnly || !url.value.trim()) return;
    event.preventDefault();
    closeSuggest();
    const to = url.value.trim(), fresh = split.home;
    split.personAt = Date.now();
    url.blur();
    if (!await own()) return;
    split.home = false;
    try { await api("browser-go", { to, ...(fresh ? { newTab: true } : {}) }); }
    catch (error) { fail(error); }
    showSplitPicture(aside); renderBrowserSplit();
  });
  url.addEventListener("focus", () => {
    if (url.readOnly) return;
    // The whole address while you edit it.
    if (!split.home) url.value = split.frame?.url ?? url.value;
    url.select();
  });
  url.addEventListener("blur", () => { closeSuggest(); renderBrowserSplit(); });
  aside.querySelector<HTMLElement>(".bs-head")!.addEventListener("click", async (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-go]");
    if (!button || button.disabled) return;
    const what = button.dataset.go!;
    // Pointing and zoom are looking at the page, not using it: the model keeps it.
    if (what === "point") { void pointAtPage(); return; }
    if (what === "zoom-reset") { void zoomPage("reset"); return; }
    // Turning blocking off for a site is looking after the page, not using it: the model keeps it.
    if (what === "shield") { const on = split.frame?.shield?.on === false; void api("browser-shield", { on }).then(() => { if (split.frame?.shield) { split.frame.shield = { on, blocked: 0 }; renderBrowserSplit(); } }).catch((error) => fail(error)); return; }
    if (what === "downloads") { const last = splitDownloads.get(split.session)?.at(-1); if (last) void api("desktop-show-download", { path: last.path }).catch((error) => fail(error)); return; }
    if (what === "outside") { const address = split.frame?.url; if (openableOutside(address)) void api("open-link", { url: address }).catch(() => {}); return; }
    if (!await own()) return;
    if (what === "new") { home(true); url.focus(); return; }
    // Back from a new tab is the page it was opened over.
    if (what === "back" && split.home) { home(false); return; }
    split.personAt = Date.now();
    go(what);
  });
  aside.querySelector<HTMLElement>(".bs-tabs")!.addEventListener("click", (event) => {
    // A chip's ×: the new tab goes back to the page it was opened over; a page's tab closes (closing one is using the browser, so the page is yours).
    const shut = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-close-tab]");
    if (shut) {
      if (shut.dataset.closeTab === "home") { home(false); return; }
      void (async () => { if (!await own()) return; try { await api("browser-go", { to: `close:${shut.dataset.closeTab}` }); } catch (error) { fail(error); } })();
      return;
    }
    const chip = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-tab]");
    if (!chip || chip.disabled) return;
    void (async () => { if (!split.held) await takeSplit(); if (!split.held) return; split.home = false; showSplitPicture(aside); renderBrowserSplit(); go(`tab:${chip.dataset.tab}`); })();
  });
  // The find bar: typing finds as you go, Enter is the next match (Shift+Enter the one before), Esc closes it.
  const find = aside.querySelector<HTMLElement>(".bs-find")!, findText = find.querySelector<HTMLInputElement>(".bs-find-text")!;
  findText.addEventListener("input", () => { split.find.text = findText.value; void findOnPage(false); });
  findText.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Enter") { event.preventDefault(); void findOnPage(true, event.shiftKey); }
    else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeFind(); }
  });
  find.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-find]");
    if (!button || button.disabled) return;
    if (button.dataset.find === "close") closeFind();
    else void findOnPage(true, button.dataset.find === "back");
  });
  // The line between chat and browser moves either way; the width is kept.
  const grip = aside.querySelector<HTMLElement>(".bs-grip")!;
  grip.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    grip.setPointerCapture(event.pointerId);
    aside.classList.add("resizing");
    const right = el("workspace").getBoundingClientRect().right, total = el("workspace").clientWidth;
    const move = (e: PointerEvent) => { split.width = splitWidth(right - e.clientX, total); aside.style.width = `${split.width}px`; placeSplitView(); };
    const up = () => {
      grip.removeEventListener("pointermove", move); aside.classList.remove("resizing");
      try { localStorage.setItem("demesne-browser-split", String(split.width)); } catch {}
    };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", up, { once: true });
    grip.addEventListener("pointercancel", up, { once: true });
  });
  // The real page follows its place as the window changes around it.
  addEventListener("resize", placeSplitView);
  // The replay steps with ← → (and Home, End) and ends with Esc, unless you are typing somewhere.
  document.addEventListener("keydown", (event) => {
    if (!splitReplay || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
    const into = event.target as HTMLElement | null;
    if (into?.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']")) return;
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); endSplitReplay(); return; }
    const next = replayStep(event.key, splitReplay.at, splitReplay.frames.length);
    if (next == null) return;
    event.preventDefault(); event.stopPropagation();
    if (next !== splitReplay.at) { splitReplay.at = next; renderSplitReplay(el("browser-split")); }
  }, true);
  document.addEventListener("visibilitychange", placeSplitView);
  setInterval(placeSplitView, 400);
}
/// You go back to the chat (a click in it, or the composer taking your typing): the page goes back to the model.
async function handSplitBack() {
  if (!split.held) return;
  split.handedAsk = handOverAsk(state?.runs.find((one) => one.id === state?.activeTurnId))?.toolCallId ?? "";
  split.held = null; split.heldAt = Date.now();
  renderCards();
  await api("browser-hand-back", {}).catch(() => {});
}
/// You scroll, click or type on the picture of the page (the hidden browser): it is yours from then on.
/// (The real page in the window makes itself yours, and the daemon says so.)
async function takeSplit() {
  if (split.held) return;
  split.held = "person"; split.heldAt = Date.now();
  renderCards();
  // Before the model has opened a page, taking it starts the chat's browser for you.
  await api("browser-take", split.frame ? {} : { fresh: true }).catch(() => {});
}
/// You open the chat's browser yourself (⌘L, or ⌘T in it): the split opens at its address bar, the page is yours,
/// and a new tab (or the first page) waits for an address. Where you go then rides with your next message.
async function openSplitYourself(newTab: boolean) {
  if (!state?.session || !inSession() || pageOpen) return;
  const aside = el("browser-split");
  const run = state.runs.find((one) => one.id === state!.activeTurnId && active(one));
  split.open = true; if (run) split.closedTurn = null;
  renderBrowserSplit();
  if (!split.held) await takeSplit();
  if (newTab || !split.frame) { split.home = true; showSplitPicture(aside); }
  renderBrowserSplit();
  const url = aside.querySelector<HTMLInputElement>(".bs-url");
  url?.focus(); url?.select();
}
/// The page you went to in the chat's browser: it goes with your next message, with a small picture of it (a data URL), unless you drop it.
let ridingPage: { chat: string; url: string; title: string; picture?: string } | null = null;
function rideWith(chat: string, url: string, title: string) {
  if (!/^(https?|file):/.test(url)) return;
  const same = ridingPage?.chat === chat && ridingPage.url === url;
  ridingPage = { chat, url, title, ...(same && ridingPage?.picture ? { picture: ridingPage.picture } : {}) };
  renderComposer();
  if (same) return;
  // Its picture once it has drawn.
  // Its picture once it has drawn: the real page in the window, else the split's last picture of it.
  const fromFrame = () => { const src = split.frame?.src ?? ""; return /^data:image\/(png|jpeg);base64,/.test(src) && split.frame?.url === url ? src : ""; };
  setTimeout(() => void api<{ picture?: string; url?: string }>("desktop-browser-view", { chat, picture: true }).catch(() => null).then((got) => {
    const picture = got?.picture && (got.url ?? url) === url ? `data:image/png;base64,${got.picture}` : fromFrame();
    if (picture && ridingPage?.chat === chat && ridingPage.url === url) { ridingPage.picture = picture; renderComposer(); }
  }), 900);
}
const backToChat = (event: Event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (split.held && split.open && target?.closest("#main") && !target.closest("#browser-split")) void handSplitBack();
};
document.addEventListener("pointerdown", backToChat, true);
document.addEventListener("focusin", (event) => { if (event.target instanceof HTMLTextAreaElement) backToChat(event); }, true);
/// Asks for newer pictures while the split shows; the daemon waits a moment for one.
async function pumpBrowserFrames() {
  if (split.pumping) return;
  split.pumping = true;
  try {
    while (split.open && state?.session?.id === split.session && !pageOpen) {
      if (document.visibilityState !== "visible") { await new Promise((resolve) => setTimeout(resolve, 500)); continue; }
      const session = split.session;
      type Got = { seq?: number; src?: string; live?: boolean; width?: number; height?: number; url?: string; title?: string; back?: boolean; forward?: boolean; loading?: boolean; zoom?: number; shield?: { on: boolean; blocked: number }; held?: "model" | "person"; tabs?: SplitTab[]; pointer?: { x: number; y: number; ago: number }; outside?: OutsideSignin };
      let got: Got | null = null;
      // The view's shape, so the page is drawn as tall as the split shows it.
      const view = el("browser-split").querySelector<HTMLElement>(".bs-view");
      const aspect = view && view.clientWidth > 0 ? view.clientHeight / view.clientWidth : undefined;
      const askedAt = Date.now();
      try { got = await api("browser-frame", { after: split.seq, ...(aspect ? { aspect } : {}), dark: document.documentElement.dataset.appearance !== "light", ...(view && view.clientWidth > 0 ? { width: view.clientWidth, dpr: devicePixelRatio || 1 } : {}) }); } catch { await new Promise((resolve) => setTimeout(resolve, 1000)); continue; }
      if (split.session !== session || !got) continue;
      const aside = el("browser-split");
      let redraw = false;
      const held = got.held ?? null;
      // An answer asked for before you took or handed back the page is out of date about who holds it.
      if (held !== split.held && askedAt > split.heldAt) { split.held = held; redraw = true; }
      const outside = got.outside ?? null;
      if (JSON.stringify(outside) !== JSON.stringify(split.outside)) { split.outside = outside; redraw = true; }
      if ((got.src || got.live) && Number(got.seq) > split.seq) {
        (window as unknown as { __at?: number }).__at = Number((got as { at?: number }).at) || 0;
        split.seq = Number(got.seq);
        const first = !split.frame, before = split.frame;
        split.frame = { src: got.src ?? "", ...(got.live ? { live: true } : {}), width: Number(got.width) || 1280, height: Number(got.height) || 800, url: String(got.url ?? ""), title: String(got.title ?? ""), back: Boolean(got.back), forward: Boolean(got.forward), ...(got.loading ? { loading: true } : {}), ...(typeof got.zoom === "number" && got.zoom > 0 ? { zoom: got.zoom } : {}), ...(got.shield ? { shield: got.shield } : {}) };
        const tabs = Array.isArray(got.tabs) ? got.tabs : [];
        if (JSON.stringify(tabs) !== JSON.stringify(split.tabs)) { split.tabs = tabs; redraw = true; }
        showSplitPicture(aside);
        showSplitRing(aside, got.pointer);
        if (first || before?.url !== split.frame.url || before?.title !== split.frame.title || before?.back !== split.frame.back || before?.forward !== split.frame.forward || Boolean(before?.loading) !== Boolean(split.frame.loading) || before?.zoom !== split.frame.zoom || JSON.stringify(before?.shield) !== JSON.stringify(split.frame.shield)) redraw = true;
        // You went somewhere yourself: that page goes with your next message.
        if ((split.held === "person" || Date.now() - split.personAt < 10_000) && split.frame.url && (before?.url !== split.frame.url || (ridingPage?.url === split.frame.url && ridingPage.title !== split.frame.title))) rideWith(session, split.frame.url, split.frame.title);
        // A new page: what you are finding is looked for on it.
        if (before && before.url !== split.frame.url && split.find.open && split.find.text) void findOnPage(false);
      }
      if (redraw) renderBrowserSplit();
      // While the page is yours the next picture is asked for at once; watching can breathe.
      if (!split.held) await new Promise((resolve) => setTimeout(resolve, 60));
    }
  } finally { split.pumping = false; }
}

function renderCards() {
  renderBrowserSplit();
  // A page in place of the chat (Settings, Customize…) hides the chat's cards.
  const aside = el("cards"), app = el("app");
  const hide = () => { app.classList.remove("cards-on", "cards-context"); aside.hidden = true; cardsSignature = ""; };
  if (!state || !inSession() || pageOpen) return hide();
  const s = state, root = isPlain(s) ? "" : s.workspace ?? "";
  const c = context(), plan = s.provider?.contextPlan;
  // What this chat itself did, rewound turns left out.
  const used = s.runs.filter((run) => !rewoundBy(run)).flatMap(tools);
  const files = chatChanges(s.files.filter((file) => file.status), used.flatMap((t) => t.phase === "change" && t.state === "done" ? t.changes?.map((change) => change.path) ?? [String(t.input.path ?? "")] : []), root);
  const changes = { files: files.length, added: files.reduce((sum, file) => sum + (file.additions ?? 0), 0), removed: files.reduce((sum, file) => sum + (file.deletions ?? 0), 0) };
  const calls = new Set(used.map((t) => t.toolCallId));
  const previews = s.processes.filter((command) => command.serves && command.status === "running" && (!command.toolCallId || calls.has(command.toolCallId)));
  // Demesne can't see which files another agent edits, so an agent in this
  // project shows while this chat has edits of its own it could collide with.
  const here = root && files.length ? s.agents.filter((agent) => agent.project === projectSlug(root)) : [];
  const servers = chatServers(s.connectors.servers, used.map((t) => t.name));
  const showContext = c.percentage != null && contextInUse(c.percentage);
  const limits = currentPlan(), planTop = limits && planUsed(limits);
  const planHalfUsed = Boolean(planTop && planTop.window.usedPercent >= 50);
  // The environment card leads in a project chat; a plain chat has none, so it keeps its width.
  const housed = housedHere(s), workspace = s.session?.workspace;
  const where = whereCard({ root, branch: workspace?.gitBranch, ahead: workspace?.gitAhead, behind: workspace?.gitBehind, uncommitted: s.files.filter((file) => file.status).length, model: housed ? { id: housed.model, displayName: housed.name, provider: "run by Demesne" } : s.model, reasoning: housed ? null : s.reasoning, capacity: c.capacity, connection: s.connection, server: s.server });
  const showWhere = Boolean(root);
  // Screenshots waiting to go with your next message keep their own card;
  // the pictures of the turn that is running pile into one (pass 202 A), and
  // the pile goes when the answer is done (pass 247 A).
  const shots = chatShots();
  const seenRuns = s.runs.filter((run) => !rewoundBy(run));
  // What the chat opened or showed (pass 210 A): the newest of the last
  // answer as just the picture (pass 286 A), gone once you send your next
  // message; the earlier pictures in the pile.
  const allShown = chatShown(seenRuns);
  arrivedShown(s.session?.id ?? "", seenRuns, allShown);
  const shownNow = latestShown(chatShown(seenRuns.slice(-1)));
  if (!shownNow) unpeekShown();
  // Routines this chat made, as it last left them.
  const madeRoutines = chatRoutines(seenRuns);
  const pile = chatPile(seenRuns.filter(active), new Set(shownNow?.picture ? [shownNow.picture.id] : []));
  const pileGoing = pileLeaving(s.session?.id ?? "", pile);
  const filePreview = chatPreview();
  // What you keep with the chat (pass 204), and which the last answer used.
  const sources = s.sources ?? [], dragging = sourceView.dragging && Boolean(s.session);
  const sourcesUsed = usedSources(sources, seenRuns.length ? tools(seenRuns.at(-1)!) : []);
  if (!showWhere && !sources.length && !dragging && !files.length && !previews.length && !showContext && !planHalfUsed && !here.length && !servers.length && !shots.length && !pile.length && !pileGoing.length && !filePreview && !shownNow && !madeRoutines.length) return hide();
  app.classList.add("cards-on");
  app.classList.toggle("cards-wide", Boolean(filePreview?.wide));
  app.classList.toggle("cards-context", showContext || planHalfUsed);
  aside.hidden = false;
  const signature = JSON.stringify([c, chatCacheOf?.cache, planHalfUsed && limits, planHalfUsed && Math.floor(Date.now() / 60_000), plan?.parts, plan?.budgetStatus, s.activeTurnId ? 1 : 0, plan?.estimatedMessageTokens, plan?.estimatedToolDefinitionTokens, plan?.reserves.totalTokens, files, here, previews.map((command) => command.serves), servers, Boolean(s.activeTurnId), [...cardsOpen], showWhere && where, sources, [...sourcesUsed], dragging, sourceView.field, sourceView.error, sourceView.fresh, shots.map((shot) => [shot.id, shot.big]), pile.map((shot) => shot.id), pileGoing.length, shownNow && [shownNow.id, shownNow.picture && Boolean(pileSrc(shownNow.picture.id))], filePreview && [filePreview.path, filePreview.data?.modifiedAt, filePreview.error, filePreview.wide, filePreview.sheet, filePreview.slide], madeRoutines]);
  if (signature === cardsSignature) return;
  cardsSignature = signature;
  const row = (icon: string, label: string, right = "", title = "") => `<div class="card-row"${title ? ` title="${h(title)}"` : ""}>${icon}<span class="card-label">${label}</span>${right ? `<span class="card-right">${right}</span>` : ""}</div>`;
  const out: string[] = [];
  if (showWhere) {
    const open = cardsOpen.has("where");
    out.push(`<section class="card env${open ? " open" : ""}" data-card="where"><button type="button" class="card-head" data-action="card-fold" data-args='{"name":"where"}' aria-expanded="${open}">${where.rows}</button><div class="card-body">${where.more}</div></section>`);
  }
  const sourcesCard = sourcesCardHTML(sources, sourcesUsed, { ...sourceView, dragging, open: cardsOpen.has(SOURCES_CARD) });
  if (sourcesCard) out.push(sourcesCard);
  // The context card itself (pass 177 C) once the chat or the plan is half
  // used: one line like the others, the whole card when it opens; a short
  // window folds its parts list away first.
  if (showContext || planHalfUsed) {
    const planWord = planHalfUsed ? ` · <span class="${planTop!.window.usedPercent >= PLAN_LIMIT_AMBER ? "warn" : ""}">plan ${Math.round(planTop!.window.usedPercent)}%</span>` : "";
    out.push(card("context", `${c.percentage != null ? `${c.percentage}% context` : "Context"}${planWord}`, c.percentage != null ? `<span class="card-meter"><i style="width:${Math.min(100, c.percentage)}%"></i></span>` : "",
      `<div class="ctx-card">${contextCardHTML(c, limits, c.percentage != null, planHalfUsed)}</div>`));
  }
  if (files.length) {
    const shownFiles = files.slice(0, 6);
    out.push(card("changes", files.length === 1 ? "1 file changed" : `${files.length} files changed`, counts(changes),
      shownFiles.map((file) => row("", previewable(file.path) ? fileLink(file.path, file.path.split("/").at(-1) ?? file.path) : h(file.path.split("/").at(-1) ?? file.path), counts({ added: file.additions ?? 0, removed: file.deletions ?? 0 }), file.path)).join("") +
      `<div class="card-foot"><span>${files.length > shownFiles.length ? `${files.length - shownFiles.length} more · ` : ""}not committed</span>${btn("ship", "Commit & PR", {}, "link")}</div>`, true));
  }
  if (here.length)
    out.push(card("agents", here.length === 1 ? `${h(here[0]!.name)} ${h(agentPlace(here[0]!))}` : `${here.length} agents here`, here.slice(0, 3).map(agentMark).join(""),
      here.map((agent) => `<div class="card-row card-hover" title="${h(agent.address)}">${agentMark(agent)}<span class="card-label">${h(agent.name)}<em> · ${h(agentPlace(agent).replace(/^on /, ""))}</em></span>${btn("agent-message", "Message", { address: agent.address, name: agent.name }, "card-act")}</div>`).join("")));
  if (previews.length)
    out.push(card("preview", h(new URL(previews[0]!.serves!).host), previews.length > 1 ? `${previews.length}` : '<span class="pv-live" aria-hidden="true"></span>',
      previews.map((command) => `<div class="card-row"><span class="pv-live" aria-hidden="true"></span><span class="card-label">${h(new URL(command.serves!).host)}</span>${btn("open-link", "Open ↗", { url: command.serves }, "link")}</div>`).join("")));
  if (servers.length)
    out.push(card("connectors", h(servers.map((server) => server.name).join(", ")), servers.some((server) => server.state === "failed") ? '<span class="card-dot failed"></span>' : "",
      servers.map((server) => row(`<span class="card-dot ${server.state}" aria-hidden="true"></span>`, h(server.name), server.state === "ready" ? `${server.tools} tool${server.tools === 1 ? "" : "s"}` : server.state === "failed" ? "Didn’t start" : "Starting…")).join("")));
  const routinesCard = routinesCardHTML(madeRoutines, cardsOpen.has(ROUTINES_CARD));
  if (routinesCard) out.push(routinesCard);
  // The running turn's screenshots, in one pile; it lifts away once the answer is done.
  if (pile.length) out.push(`<section class="card pile" data-card="pile">${pileHTML(pile, pileSrc, pileLanding(s.session?.id ?? "", pile.at(-1)?.id))}</section>`);
  else if (pileGoing.length) out.push(`<section class="card pile leaving" data-card="pile">${pileHTML(pileGoing, pileSrc, undefined, true)}</section>`);
  // Screenshots still to send come last, in the order they were taken.
  for (const shot of shots) out.push(shotCardHTML(shot));
  // What the chat opened or showed, then a file you opened, come last (pass 188 A).
  if (shownNow) out.push(shownCardHTML(shownNow, pileSrc));
  if (filePreview) out.push(previewCardHTML(filePreview));
  // Only the cards that changed are replaced, so the others keep their
  // hover and never repaint while the chat streams.
  const next = new Map(out.map((html) => [/data-card="([a-z0-9-]+)"/.exec(html)![1]!, html]));
  const landing: [HTMLElement, WindowShot][] = [];
  for (const node of [...aside.children] as HTMLElement[]) if (!next.has(node.dataset.card ?? "")) node.remove();
  let index = 0;
  for (const [key, html] of next) {
    let node = aside.querySelector<HTMLElement>(`:scope > [data-card="${key}"]`);
    if (!node || node.dataset.html !== html) {
      const fresh = document.createElement("template");
      fresh.innerHTML = html;
      const replacement = fresh.content.firstElementChild as HTMLElement;
      replacement.dataset.html = html;
      const shot = shots.find((one) => shotKey(one) === key);
      // A screenshot glides in from its window (window-shots.ts).
      if (!node && shot && shotsLanding.has(shot.id)) landing.push([replacement, shot]);
      // A card the chat just started using slides in.
      else if (!node && key !== PREVIEW_CARD) {
        replacement.classList.add("arriving");
        replacement.addEventListener("animationend", () => replacement.classList.remove("arriving"), { once: true });
      }
      // A redrawn preview keeps its PDF pages until they're drawn again.
      const pages = node?.querySelector("[data-pdf]"), into = replacement.querySelector("[data-pdf]");
      if (pages && into) into.replaceChildren(...pages.childNodes);
      if (!node && key === PREVIEW_CARD && filePreview?.landing) arrivingPreview = replacement;
      // A card that says something new makes one lap of light (pass 271 A).
      const head = ":scope > button.card-head";
      if (node && replacement.querySelector(head) && cardNews(key, cardWords(node.querySelector(head)), cardWords(replacement.querySelector(head)))) {
        cardLaps.set(key, Date.now());
        setTimeout(() => { if (Date.now() - (cardLaps.get(key) ?? 0) >= CARD_LAP_MS - 50) { cardLaps.delete(key); aside.querySelector(`:scope > [data-card="${key}"]`)?.classList.remove("lap"); } }, CARD_LAP_MS);
      }
      // A lap that is still going carries on where it was on the redrawn card.
      const lapAt = cardLaps.get(key);
      if (lapAt !== undefined) { replacement.classList.add("lap"); replacement.style.setProperty("--lap-at", `${-(Date.now() - lapAt)}ms`); }
      if (node) node.replaceWith(replacement);
      node = replacement;
    }
    const at = aside.children[index] ?? null;
    if (node !== at) aside.insertBefore(node, at);
    index++;
  }
  for (const [node, shot] of landing) landWhenSeen(node, shot);
  // The link field keeps what you typed across redraws.
  const sourceInput = aside.querySelector<HTMLInputElement>(".src-input");
  if (sourceInput) {
    if (sourceInput.value !== sourceText) sourceInput.value = sourceText;
    if (sourceFocus) { sourceInput.focus({ preventScroll: true }); sourceInput.setSelectionRange(sourceText.length, sourceText.length); }
  }
  sourceFocus = false;
  if (arrivingPreview) void landPreview(arrivingPreview);
  else if (filePreview?.data?.kind === "pdf") { const pages = aside.querySelector<HTMLElement>(`[data-card="${PREVIEW_CARD}"] [data-pdf]`); if (pages) void drawPdf(pages, filePreview.data.data, filePreview.wide ? 30 : 3).catch(() => {}); }
}

// File previews (pass 188 A) ------------------------------------------------

/// A file name a click previews: in answers (markdown.ts marks them), in
/// the steps and in the Changes card.
const fileLink = (path: string, label: string) => `<button type="button" class="file-link" data-action="preview-file" data-args="${h(JSON.stringify({ path }))}" data-preview-path="${h(path)}">${h(label)}</button>`;
/// The name a preview came from, still on screen if it is.
function previewName(path: string): HTMLElement | null {
  const names = [...document.querySelectorAll<HTMLElement>("[data-preview-path]")].filter((name) => name.dataset.previewPath === path && name.offsetParent && !name.closest("#cards"));
  const seen = names.filter((name) => { const r = name.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
  return seen.at(-1) ?? names.at(-1) ?? null;
}
const wideEnough = () => matchMedia("(min-width: 1100px)").matches;
async function openPreview(path: string, source?: Element) {
  if (!state?.session) return;
  const sessionId = state.session.id, from = source ? rectOfElement(source) : undefined;
  if (preview?.sessionId === sessionId && preview.path === path) return closePreview();
  // No room for the column: the file opens in its own app.
  if (!wideEnough()) {
    const data = await api<FilePreview>("file-preview", { path });
    if (data?.absolute) await api("open-preview", { absolute: data.absolute });
    return;
  }
  const loading = api<FilePreview>("file-preview", { path }).then((data) => ({ data }), (error: unknown) => ({ error: errorWords(error) }));
  if (chatPreview()) await closePreview();
  const got = await loading;
  if (state?.session?.id !== sessionId) return;
  preview = { sessionId, path, name: previewFileName(path), ...got, wide: false, sheet: 0, slide: 0, from, landing: true };
  renderCards();
}
let arrivingPreview: HTMLElement | null = null;
async function landPreview(card: HTMLElement) {
  arrivingPreview = null;
  const open = preview;
  if (!open) return;
  open.landing = false;
  card.style.visibility = "hidden";
  const pages = card.querySelector<HTMLElement>("[data-pdf]");
  if (pages && open.data?.kind === "pdf") await drawPdf(pages, open.data.data, 3).catch(() => { pages.innerHTML = '<div class="fp-empty">This PDF couldn\u2019t be drawn. Open it to read it.</div>'; });
  card.style.visibility = "";
  if (!card.isConnected || !card.offsetParent) return;
  const name = previewName(open.path);
  await growPreview(card, name ? rectOfElement(name) : open.from, name);
}
/// Open and show (pass 210 A): the steps already acted on, so a file is put
/// in its preview once.
const shownSeen = new Set<string>(), shownChats = new Set<string>();
/// Resting on the picture card floats a bigger copy over the chat (pass 286 A),
/// after a short pause so passing over it does nothing.
let shownPeekTimer: ReturnType<typeof setTimeout> | undefined;
document.addEventListener("pointerover", (event) => {
  const box = (event.target as HTMLElement | null)?.closest?.<HTMLElement>("#cards .sh-box");
  if (!box || box.contains(event.relatedTarget as Node | null)) return;
  clearTimeout(shownPeekTimer);
  shownPeekTimer = setTimeout(() => { if (box.isConnected && box.matches(":hover")) peekShown(box); }, 160);
});
document.addEventListener("pointerout", (event) => {
  const box = (event.target as HTMLElement | null)?.closest?.<HTMLElement>("#cards .sh-box");
  if (!box || box.contains(event.relatedTarget as Node | null)) return;
  clearTimeout(shownPeekTimer);
  unpeekShown();
});
/// A step that just showed something, in the chat's last turn: a file goes
/// to the file preview card; anything else replaces the file preview. What a
/// chat showed before it was opened here is only remembered.
function arrivedShown(sessionId: string, runs: readonly WorkspaceRun[], all: readonly Shown[]) {
  if (!sessionId || !runs.length) return;
  if (!shownChats.has(sessionId)) { shownChats.add(sessionId); for (const one of all) shownSeen.add(one.id); return; }
  const last = all.at(-1);
  if (!last || shownSeen.has(last.id) || !chatShown([runs.at(-1)!]).some((one) => one.id === last.id)) return;
  shownSeen.add(last.id);
  if (last.shown === "file" && last.path) {
    const open = chatPreview();
    // No room for the column: it waits for a click, it never opens over the chat.
    if (open?.path !== last.path && wideEnough()) queueMicrotask(() => void openPreview(last.path!));
  } else if (chatPreview()) queueMicrotask(() => void closePreview());
}
async function closePreview() {
  const open = chatPreview();
  if (!open) return;
  const aside = el("cards"), card = aside.querySelector<HTMLElement>(`[data-card="${PREVIEW_CARD}"]`), width = aside.offsetWidth;
  const name = previewName(open.path);
  if (card) await foldPreview(card, name ? rectOfElement(name) : open.from, name);
  if (preview === open) preview = null;
  renderCards();
  if (open.wide && !aside.hidden) resizePreview(aside, width, null, undefined);
}
function widenPreview() {
  const open = chatPreview();
  if (!open || !open.data) return;
  const aside = el("cards"), width = aside.offsetWidth;
  const height = aside.querySelector<HTMLElement>(`[data-card="${PREVIEW_CARD}"] .fp-box`)?.offsetHeight;
  open.wide = !open.wide;
  renderCards();
  resizePreview(aside, width, aside.querySelector<HTMLElement>(`[data-card="${PREVIEW_CARD}"]`), height);
}
/// A screenshot lands when the window can be seen: at once, or when you
/// come back to Demesne if it was hidden.
function landWhenSeen(node: HTMLElement, shot: WindowShot) {
  const from = shotsLanding.get(shot.id);
  shotsLanding.delete(shot.id);
  const go = () => { if (node.isConnected && node.offsetParent) void landShot(node, from); };
  if (document.visibilityState !== "hidden") { go(); return; }
  node.style.visibility = "hidden";
  document.addEventListener("visibilitychange", function seen() {
    if (document.visibilityState === "hidden") return;
    document.removeEventListener("visibilitychange", seen);
    node.style.visibility = "";
    requestAnimationFrame(go);
  });
}
/// The capture keys took a window (electron/capture-keys.ts).
document.addEventListener("demesne:window-shot", (event) => {
  const shot = (event as CustomEvent<{ app?: string; title?: string; data?: string; text?: string; textNote?: string; from?: Rect; error?: string }>).detail;
  if (shot.error) { fail(shot.error); return; }
  if (!state?.session || !shot.data) { notice("Open a chat, then press the keys again to add the window."); return; }
  const sessionId = state.session.id;
  void act(async () => {
    const bytes = Uint8Array.from(atob(shot.data!), (char) => char.charCodeAt(0));
    const fitted = await fitImage(new Blob([bytes], { type: "image/png" }), { side: 4096, bytes: 15 * 1024 * 1024 });
    const name = `${(shot.app || "window").replace(/[^\w .-]+/g, "").trim() || "window"}.png`;
    const image = await api("attach", { name, mimeType: fitted.type, data: fitted.url.slice(fitted.url.indexOf(",") + 1) }) as { id: string } | undefined;
    if (!image?.id) return;
    attachmentPreviews.set(image.id, fitted.url);
    windowShots.push({ id: image.id, sessionId, app: shot.app ?? "", title: shot.title ?? "", url: fitted.url, text: shot.text ?? "", textNote: shot.textNote, at: Date.now() });
    shotsLanding.set(image.id, shot.from);
    composerSignature = "";
    renderComposer();
    renderCards();
  });
});
/// The sidebar's foot: who you are and what pays for the models, the theme
/// switch, and Settings.
const ICON_SUN = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>';
const ICON_MOON = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
const isLightTheme = (name: string) => {
  const option = state?.themeOptions.find((item) => item.name === name);
  if (name==="system" && option?.systemFallback) return !systemDark();
  return option?.appearance ? option.appearance === "light" : /light|latte/.test(name);
};
function renderFoot() {
  if (!state) return;
  const you = state.you || document.body.dataset.user || "You", first = you.split(/\s+/)[0] || you;
  const plan = state.model.provider === "Codex" ? "Codex plan" : state.chatgptAccount?.planEnabled ? "ChatGPT plan" : state.model.provider || "";
  const light = isLightTheme(state.theme);
  const limits = currentPlan(), top = limits && planUsed(limits);
  const used = top ? `${Math.round(top.window.usedPercent)}% used` : "";
  // There's room for one of the two: how much is used, once the plan says it. Resting on it says both.
  const planLine = [plan, used].filter(Boolean).join(" · "), short = used || plan;
  const html = [first, planLine, light].join("\0");
  const foot = document.querySelector<HTMLElement>(".sidebar-foot");
  if (!foot || foot.dataset.html === html) return;
  foot.dataset.html = html;
  el("sidebar-avatar").textContent = first[0]?.toUpperCase() ?? "";
  el("sidebar-you").textContent = first;
  el("sidebar-you").title = you;
  // Whole or not at all: in its own box it wraps out of sight when it doesn't fit (workspace.css).
  el("sidebar-plan").innerHTML = short ? `<span>${h(short)}</span>` : "";
  el("sidebar-plan").title = [planLine, state.chatgptAccount?.email].filter(Boolean).join("\n");
  const theme = el("sidebar-theme"), word = light ? "Dark theme" : "Light theme";
  theme.innerHTML = light ? ICON_MOON : ICON_SUN;
  theme.title = word;
  theme.setAttribute("aria-label", word);
}
/// The sun and moon swap between your last light and dark themes.
function flipTheme(): void {
  if (!state) return;
  const light = isLightTheme(state.theme), names = state.themes;
  try { localStorage.setItem(light ? "demesne-theme-light" : "demesne-theme-dark", state.theme); } catch {}
  let saved: string | null = null;
  try { saved = localStorage.getItem(light ? "demesne-theme-dark" : "demesne-theme-light"); } catch {}
  const next = saved && names.includes(saved) && isLightTheme(saved) !== light ? saved
    : names.includes(light ? "demesne" : "demesne-light") ? (light ? "demesne" : "demesne-light")
    : names.find((name) => isLightTheme(name) !== light);
  if (next) void act(() => dispatch("settings-set", { method: "theme", args: { name: next } }));
}
function renderStatus() {
  if (!state) return;
  renderSidebar();
  renderFoot();
  const c = context(),
    last = state.runs.at(-1),
    phase = state.approvals.length
      ? "approval"
      : pendingQuestion()
        ? "waiting"
        : state.activeTurnId
          ? "running"
          : state.processes.some(
                (command) =>
                  command.check &&
                  ["running", "stopping"].includes(command.status),
              )
            ? "checking"
            : last?.status === "failed"
              ? "failed"
              : last && ["cancelled", "interrupted"].includes(last.status)
                ? "stopped"
                : state.connection === "online"
                  ? "ready"
                  : state.connection;
  const signature = JSON.stringify([
    phase,
    state.model.id,
    // The footer shows the thinking level next to the model.
    state.reasoning,
    c,
    last?.receipt?.tokensPerSecond,
    state.provider?.usage,
    state.provider?.metrics,
    state.workspace,
    state.session?.title,
    state.session?.autoApprove,
    state.runs.length,
    inSession(),
    pageOpen,
  ]);
  renderCards();
  const rim = rimState(phase);
  applyRim(rim);
  renderContextWord();
  if (signature + JSON.stringify(rim) === statusSignature) return;
  statusSignature = signature + JSON.stringify(rim);
  // A quiet footer: a spinner while working, a word only when the state
  // needs attention (failed, approval, offline…). "ready" says nothing.
  const working = Boolean(state.activeTurnId) && !["approval", "waiting", "failed"].includes(phase);
  // The composer names the model and the context used, and a session's top
  // bar carries its live state, so a session has no status bar.
  // Offline and connecting are the banner's to say.
  el("status").dataset.quiet = String(["ready", "offline", "connecting"].includes(phase));
  el("status").hidden = inSession();
  const housedAgent = housedHere(), modelChip = el("composer-model");
  // An agent's chat runs that agent: its name, and no model to pick.
  modelChip.toggleAttribute("disabled", Boolean(housedAgent));
  modelChip.title = housedAgent ? `This chat runs ${housedAgent.name}, started by Demesne` : "Change model";
  if (housedAgent) modelChip.textContent = housedAgent.name;
  else el("composer-model").innerHTML = `${h(state.model.id ? modelWords({ id: state.model.id, displayName: state.model.displayName ?? models.find((model) => model.id === state!.model.id)?.displayName }) : "") || "Choose a model"}${state.reasoning ? `<span class="composer-effort">${h(state.reasoning[0]!.toUpperCase() + state.reasoning.slice(1))}</span>` : ""}`;
  renderContextWord();
  renderContextCard();
  el("status").innerHTML =
    `${working ? `<span class="state">${spinner()}</span>` : phase === "ready" ? "" : `<span class="state ${phase === "failed" ? "danger" : phase === "approval" || phase === "waiting" ? "amber" : ""}"><img src="assets/${phase === "approval" || phase === "waiting" ? "activity-dot" : "ready-dot"}.svg" width="8" height="8" alt="">${h(phase)}</span>`}<span>${h((state.model.displayName ?? state.model.id) || "Connecting…")}${state.reasoning ? `<span class="muted"> · ${h(state.reasoning)}</span>` : ""}</span><div class="spacer"></div><div class="context">${c.percentage == null ? "<span>ctx —</span>" : `<div class="meter"><i style="--usage:${Math.min(100, c.percentage)}%"></i></div><span>${num(c.used)} · ${c.percentage}%</span>`}</div>${inSession() ? "" : btn("page-open", `${k("Ctrl+,")} settings`, { page: "settings" }, "key-action") + btn("insert-command", `${k("Ctrl+K")} commands`, {}, "key-action")}`;
  // The open tab's dot carries the live state; the rim's words are its tooltip.
  rimNow = rim;
  renderTabs();
}
/// Your plan's limits (pass 112 A): the context word names the fuller
/// window, and the context card gives each window and its reset.
let planLimits: PlanLimits[] = [], planLimitsAt = 0, planLimitsTurn: string | null = null;
async function loadPlanLimits() {
  planLimitsAt = Date.now();
  try { planLimits = await api<PlanLimits[]>("plan-limits") ?? []; } catch { return; }
  renderContextWord();
  renderContextCard();
  renderCards();
}
const currentPlan = () => (state ? planLimits.find((item) => item.provider === state!.model.provider) : undefined);
const resetWords = (at: string | null) => {
  if (!at) return "";
  const date = new Date(at), time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return `, resets ${date.getTime() - Date.now() < 86_400_000 ? time : `${date.toLocaleDateString([], { weekday: "short" })} ${time}`}`;
};
/// One dim word beside the model (pass 177 C): the context used, then your
/// plan's fuller window, amber from 75%. It opens the context card.
function renderContextWord() {
  const node = document.getElementById("composer-context");
  if (!node || !state) return;
  const c = context(), limits = currentPlan(), top = limits && planUsed(limits);
  const used = top ? Math.round(top.window.usedPercent) : null;
  const parts = [
    c.percentage == null ? "" : `<span class="cw-context">${c.percentage}%</span>`,
    used == null ? "" : `<span class="cw-plan${used >= PLAN_LIMIT_AMBER ? " warn" : ""}">plan ${used}%</span>`,
  ].filter(Boolean);
  const html = inSession() ? parts.join('<span class="cw-dot"> · </span>') : "";
  if (node.innerHTML !== html) node.innerHTML = html;
  node.hidden = !html;
  const title = [
    c.percentage == null ? "" : `${num(c.used)} of ${num(c.capacity)} · ${c.percentage}% of the context used`,
    limits && top ? `${planName(limits)}: ${used}% of your ${top.name} limit` : "",
  ].filter(Boolean).join("\n");
  node.title = title;
  node.setAttribute("aria-label", title || "Context used");
}
// Each answer brings fresh numbers: look right after a turn ends, every 20
// seconds while one works, and every minute otherwise.
setInterval(() => {
  if (!state || document.hidden) return;
  const turn = state.activeTurnId ?? null, since = Date.now() - planLimitsAt;
  if ((planLimitsTurn && !turn) || since > (turn ? 20_000 : 60_000)) void loadPlanLimits();
  planLimitsTurn = turn;
  // "Warm for 24 more minutes" counts down while the card is open.
  if (contextCardOpen) renderContextCard();
}, 2_000);
/// The rim says the state (pass 74 B): the panel's hairline edge carries the
/// open chat's state, readable from across the room. A blue light runs along
/// it while a turn works, a still amber arc means it waits on you, and a red
/// dash marks a failed check or turn until you next touch the window.
type Rim = { kind: "work" | "wait" | "fail"; words: string } | null;
let rimFailSeen = "", rimFailShown = "";
function rimState(phase: string): Rim {
  if (!state || !inSession() || pageOpen) return null;
  if (phase === "approval") {
    const tool = state.approvals[0];
    return { kind: "wait", words: tool ? `Waiting on you · ${approvalWords(tool)}` : "Waiting on you" };
  }
  if (phase === "waiting") return { kind: "wait", words: "Waiting on your answer" };
  if (phase === "running" || phase === "checking") {
    const last = state.runs.at(-1), step = last ? tools(last).findLast((tool) => tool.state === "running") : undefined;
    const doing: Record<string, string> = { Run: "Running", Read: "Reading", Write: "Writing", Edit: "Editing", Search: "Searching", List: "Listing", Agent: "Asking an agent" };
    const target = step ? (step.name === "run_command" ? (step.detail ?? "").replace(/^\$\s*/, "").replace(/^\S*\//, "") : String(step.input.path ?? step.detail ?? "")) : "";
    const words = step ? `${doing[verb(step)] ?? verb(step)}${target && verb(step) !== "Agent" ? ` ${target}` : ""}` : phase === "checking" ? "Checking" : "Working";
    return { kind: "work", words: words.length > 48 ? `${words.slice(0, 47)}…` : words };
  }
  const last = state.runs.at(-1);
  if (!last || active(last)) return null;
  const check = lastChecks(tools(last)).find((t) => t.state === "failed" || t.state === "denied");
  if (last.status !== "failed" && !check) return null;
  rimFailShown = last.id;
  if (rimFailSeen === last.id) return null;
  return { kind: "fail", words: check ? "Check failed" : "Turn failed" };
}
/// A short name for what an approval asks: "run bun test?", "edit hello.ts?".
function approvalWords(tool: WorkspaceApproval) {
  const input = tool.input ?? {};
  // The program by its name, not its path: "bun run check", as the row says.
  const argv = Array.isArray(input.argv) ? input.argv.map(String).map((part, index) => index ? part : part.split(/[\\/]/).at(-1)!).join(" ") : typeof input.command === "string" ? input.command : "";
  const path = typeof input.path === "string" ? input.path.split(/[\\/]/).at(-1) : "";
  const words = tool.name === "run_command" && argv ? `run ${argv}` : path ? `${/write|create/.test(tool.name) ? "write" : "edit"} ${path}` : tool.name.replaceAll("_", " ");
  return words ? `${words.length > 40 ? `${words.slice(0, 39)}…` : words}?` : "";
}
function applyRim(rim: Rim) {
  const app = el("app");
  for (const kind of ["work", "wait", "fail"]) app.classList.toggle(`rim-${kind}`, rim?.kind === kind && (kind !== "work" || activityBorder));
}
// Looking at the window (a click or a key) settles a failure's red dash.
for (const type of ["pointerdown", "keydown"] as const)
  document.addEventListener(type, () => {
    if (rimFailShown && rimFailSeen !== rimFailShown && el("app").classList.contains("rim-fail")) {
      rimFailSeen = rimFailShown;
      queueMicrotask(() => { statusSignature = ""; renderStatus(); });
    }
  }, true);
/// The top bar's tabs (pass 101): the chats you keep open, each with the
/// same dot as its sidebar row. Pointing at one shows its glance, a chat
/// that needs you elsewhere calls you over. Pages, Home and the assistant
/// show as the one tab you are on, until you leave them.
const tabs = new OpenTabs((() => { try { return localStorage; } catch { return null; } })());
let tabOn: string | null = null, tabClosed: string | null = null, tabRenaming: string | null = null, tabsSignature = "", rimNow: Rim = null;
/// Where a chat opens from the bar: in place, or by switching to its project.
function chatTarget(id: string): [string, Record<string, unknown>] {
  const item = state?.sessions.find((chat) => chat.id === id), project = item?.workspace;
  const here = document.getElementById("sidebar-sessions")?.dataset.workspace || state?.workspace;
  const threadBranch = state?.threads.list.some((job) => job.sessionId === id);
  return !project || project === here || threadBranch ? ["select-session", { id }] : ["project-session", { id, path: project }];
}
const goChat = (id: string): Promise<unknown> => { const [action, args] = chatTarget(id); return dispatch(action, args); };
/// The chat that needs you, other than the one you're on.
const waitingElsewhere = () => state?.sessions.find((item) => item.waiting && item.id !== state!.session?.id && !deletedSessions.has(item.id));
/// The folded strip's open chats (pass 129 A): a letter tile per open tab,
/// with a dot when it works (blue) or waits for you (amber); the label shows
/// beside it on hover.
function renderRailChats(open: { item: Chat; tone: string; on: boolean }[]) {
  const host = document.getElementById("rail-chats");
  if (!host) return;
  host.innerHTML = open.slice(0, 8).map(({ item, tone, on }) => {
    const title = item.title || "New chat", about = STATE_WORDS[tone] ?? "";
    const [action, args] = chatTarget(item.id);
    const letter = (/[\p{L}\p{N}]/u.exec(title)?.[0] ?? "·").toUpperCase();
    return `<button type="button" class="rail-chat${on ? " on" : ""}" data-action="${action}" data-args="${h(JSON.stringify(args))}" data-tip="${h(about ? `${title} · ${about}` : title)}" aria-label="${h(about ? `${title}, ${about}` : title)}"${on ? ' aria-current="page"' : ""}>${h(letter)}${tone && !(on && tone === "working") ? `<i class="rail-chat-dot ${tone}" aria-hidden="true"></i>` : ""}</button>`;
  }).join("");
}
function renderTabs() {
  const strip = document.getElementById("workspace-tabs");
  if (!strip || !state) return;
  // While a tab's title is being renamed, the bar holds still.
  if (tabRenaming && strip.querySelector(".bar-tab-rename")) return;
  const current = state.session, sessions = state.sessions.filter((item) => !deletedSessions.has(item.id));
  const byId = new Map(sessions.map((item) => [item.id, item] as const));
  if (state.sessions.length) tabs.keep((id) => state!.sessions.some((item) => item.id === id));
  const chatOpen = Boolean(current && inSession() && !pageOpen && !inAssistant());
  // The tab just closed stays closed while its chat hands over.
  if (current?.id !== tabClosed) tabClosed = null;
  if (chatOpen && current!.id !== tabClosed && tabs.open(current!.id, tabOn)) tabsSignature = "";
  if (chatOpen) tabOn = current!.id;
  const call = waitingElsewhere();
  const here = pageOpen === "scheduled" ? "Scheduled" : pageOpen === "foundry" ? "Foundry" : pageOpen === "customize" ? "Customize" : pageOpen === "settings" ? "Settings" : pageOpen === "today" ? "Today" : pageOpen === "news" ? "What's new" : pageOpen ? "All chats" : inAssistant() ? current?.title ?? "Assistant" : chatOpen ? "" : "New chat";
  const shown = tabs.ids.filter((id) => byId.has(id));
  const tones = shown.map((id) => chatTone(byId.get(id)!));
  // The open chat's own time moves with every streamed word; its tab has no
  // glance to key by it, so it doesn't redraw the strip.
  // A thread's own chat is a tab like any other; its light says how the thread stands (pass 232, pass 246 C).
  const threadOf = (id: string) => state!.threads.list.find((fix) => fix.sessionId === id);
  const signature = JSON.stringify([shown.map((id) => [id, id === current?.id ? current.title : byId.get(id)!.title, chatOpen && id === current!.id ? "" : byId.get(id)!.updatedAt]), tones, tabs.pinned, chatOpen && current!.id, here, call?.id, call?.title, rimNow?.words, shown.map((id) => { const fix = threadOf(id); return fix ? threadLight(fix) : ""; })]);
  if (signature === tabsSignature) return;
  renderRailChats(shown.map((id, index) => ({ item: byId.get(id)!, tone: tones[index]!, on: chatOpen && id === current!.id })));
  tabsSignature = signature;
  const tab = (id: string, tone: string) => {
    const item = byId.get(id)!, on = chatOpen && id === current!.id, title = (id === current?.id ? current.title : item.title) || "New chat", about = STATE_WORDS[tone] ?? "";
    const [action, args] = chatTarget(id);
    const tip = on && rimNow ? `${title} · ${rimNow.words}` : about ? `${title}, ${about}` : title;
    const project = item.workspace ? item.workspace.split(/[\\/]/).filter(Boolean).pop() ?? "Just a chat" : "Just a chat";
    const pinned = tabs.isPinned(id), thread = threadOf(id);
    // Pointing at a tab adds its project and state on a second line.
    const sub = [project, STATE_SAYS[tone]].filter(Boolean).join(" · ");
    const words = pinned
      ? `<span class="bar-pin-face" aria-hidden="true">${h((project === "Just a chat" ? title : project).trim().charAt(0).toLowerCase() || "·")}</span>`
      : `<span class="bar-tab-words"><span class="bar-tab-name"${on ? ' id="workspace-title"' : ""}>${h(title)}</span><span class="bar-tab-sub" aria-hidden="true">${h(sub)}</span></span>`;
    // The close slot is always kept, so a name never moves when × shows.
    const close = pinned ? "" : btn("tab-close", "×", { id }, "bar-tab-close").replace("<button ", `<button title="Close tab" aria-label="Close ${h(title)}" tabindex="-1" `);
    return `<div class="bar-tab${on ? " on" : ""}${pinned ? " pinned" : ""}${tone ? ` t-${tone}` : ""}" draggable="true" data-tab-key="chat:${h(id)}" data-tab="${h(id)}"><button type="button" role="tab" id="workspace-tab-${h(encodeURIComponent(id))}" aria-controls="workspace" tabindex="${on ? 0 : -1}" aria-selected="${on}" data-action="${action}" data-args="${h(JSON.stringify(args))}" data-about="${h(about)}" data-when="${h(fullTime(item.updatedAt))}" data-updated="${h(item.updatedAt)}" title="${h(pinned ? `${tip} (pinned)` : tip)}" aria-label="${h(about ? `${title}, ${about}` : title)}${pinned ? ", pinned" : ""}">${thread ? `<span class="tab-light" aria-hidden="true">${threadLight(thread)}</span>` : on && tone === "working" ? "" : `<span class="sidebar-session-mark ${tone}" aria-hidden="true"></span>`}${words}</button>${close}</div>`;
  };
  const page = here ? `<div class="bar-tab on here" data-tab-key="page"><span class="bar-tab-label" role="tab" id="workspace-tab-page" aria-controls="workspace" tabindex="0" aria-selected="true"><span class="bar-tab-name" id="workspace-title">${h(here)}</span></span>${shown.length && tabOn && byId.has(tabOn) ? btn("tab-close", "×", { id: "" }, "bar-tab-close").replace("<button ", `<button title="Back to ${h(byId.get(tabOn)!.title)}" aria-label="Close ${h(here)}" tabindex="-1" `) : ""}</div>` : "";
  const callButton = call ? (() => { const [action, args] = chatTarget(call.id); return `<button type="button" class="bar-call" data-action="${action}" data-args="${h(JSON.stringify(args))}" title="Go there (${h(shortcut("Ctrl+Shift+A"))})" aria-keyshortcuts="Control+Shift+A Meta+Shift+A"><i aria-hidden="true"></i><span>${h(call.title || "A chat")} needs you</span></button>`; })() : "";
  // Pinned tabs live in their own row before the strip, so they stay put while it scrolls.
  const pins = document.getElementById("workspace-pins");
  const pinnedIds = shown.filter((id) => tabs.isPinned(id));
  if (pins) updateTabStrip(pins, pinnedIds.map((id) => tab(id, tones[shown.indexOf(id)]!)).join(""), editor);
  updateTabStrip(strip, `${shown.filter((id) => !pins || !tabs.isPinned(id)).map((id) => tab(id, tones[shown.indexOf(id)]!)).join("")}${page}`, editor);
  const selected = strip.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ?? pins?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ?? null;
  const panel = document.getElementById("workspace");
  if (selected) panel?.setAttribute("aria-labelledby", selected.id);
  else panel?.removeAttribute("aria-labelledby");
  const callSlot = document.getElementById("workspace-call");
  if (callSlot) callSlot.innerHTML = callButton;
  updateTabsMore();
  // Scrolled into view only when it changes: scrolling asks the browser to lay out the page.
  const focus = strip.contains(document.activeElement) ? document.activeElement as HTMLElement : selected;
  if (focus && focus.id !== tabsInView) { tabsInView = focus.id; tabsHeld = true; focus.scrollIntoView({ block: "nearest", inline: "nearest" }); }
}
let tabsInView = "";
/// Past the bar's width the tabs scroll under a soft fade, and a chip says how
/// many are out of sight. Its dot says one of them asks you; a click scrolls
/// to that one (or the next one along). No menu.
function updateTabsMore() {
  const strip = document.getElementById("workspace-tabs"), more = document.getElementById("workspace-more");
  if (!strip || !more) return;
  const box = strip.getBoundingClientRect();
  const hidden = [...strip.querySelectorAll<HTMLElement>(".bar-tab")].filter((tab) => { const r = tab.getBoundingClientRect(); return r.right > box.right + 1 || r.left < box.left - 1; });
  strip.classList.toggle("fade-right", strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1);
  strip.classList.toggle("fade-left", strip.scrollLeft > 1);
  const asks = hidden.some((tab) => tab.classList.contains("t-warn"));
  const html = hidden.length ? `<span>${hidden.length} more</span>${asks ? '<i aria-hidden="true"></i>' : ""}` : "";
  if (more.innerHTML !== html) more.innerHTML = html;
  more.hidden = !hidden.length;
  more.title = hidden.length ? `${hidden.length} more ${hidden.length === 1 ? "tab" : "tabs"}${asks ? ", one asks you" : ""}` : "";
  placeTabJoin();
}
/// Milky Way joins the open tab to the page (pass 278 A): the page's edge leaves a gap where the tab
/// and its curves meet it. The gap follows the tab as the strip scrolls and the window resizes; a tab
/// scrolled out of sight leaves no gap.
const TAB_CURVE = 10;
let tabJoin = "";
addEventListener("resize", () => placeTabJoin());
function placeTabJoin() {
  const page = document.querySelector<HTMLElement>("#desktop-shell > .live-app"), tab = document.querySelector<HTMLElement>("#desktop-toolbar .bar-tab.on");
  if (!page) return;
  const strip = tab?.parentElement, at = page.getBoundingClientRect();
  let left = 0, right = 0;
  if (tab && strip) {
    const r = tab.getBoundingClientRect(), box = strip.getBoundingClientRect();
    const l = Math.max(r.left, box.left), rr = Math.min(r.right, box.right);
    if (rr - l > TAB_CURVE) { left = Math.round(l - at.left - TAB_CURVE); right = Math.round(rr - at.left + TAB_CURVE); }
  }
  const next = `${left},${right}`;
  if (next === tabJoin) return;
  tabJoin = next;
  // No open tab in sight, no gap: the page's own fallbacks say where things go then.
  if (right <= left) { page.style.removeProperty("--tab-l"); page.style.removeProperty("--tab-r"); return; }
  page.style.setProperty("--tab-l", `${left}px`);
  page.style.setProperty("--tab-r", `${right}px`);
}
function showMoreTabs() {
  const strip = document.getElementById("workspace-tabs");
  if (!strip) return;
  const box = strip.getBoundingClientRect();
  const hidden = [...strip.querySelectorAll<HTMLElement>(".bar-tab")].filter((tab) => { const r = tab.getBoundingClientRect(); return r.right > box.right + 1 || r.left < box.left - 1; });
  tabsHeld = false;
  const target = hidden.find((tab) => tab.classList.contains("t-warn")) ?? hidden.find((tab) => tab.getBoundingClientRect().left >= box.left) ?? hidden[0];
  target?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
}
/// Closes a tab; the one you were on hands over to its neighbour, or Home.
function closeTab(id: string): Promise<unknown> | void {
  // A pinned tab stays: unpin it first (right-click the tab).
  if (id && tabs.isPinned(id)) return;
  if (!id) { if (pageOpen) return openPage(""); if (tabOn && tabs.has(tabOn)) return goChat(tabOn); return; }
  const open = state?.session?.id === id && !pageOpen;
  const next = tabs.close(id);
  tabClosed = open ? id : null;
  tabsSignature = "";
  renderTabs();
  if (open) return next ? goChat(next) : dispatch("new-session", {});
}
function reopenTab() {
  const id = tabs.reopen((id) => Boolean(state?.sessions.some((item) => item.id === id)));
  if (!id) return;
  tabsSignature = "";
  return goChat(id);
}
function totals(run: WorkspaceRun, tool: ToolEntry) {
  const deferred = deferredChanges(tool);
  if (deferred) return deferred;
  const key = `${run.id}:${tool.id}:${tool.state}:${tool.draftArguments?.length ?? 0}:${tool.changes?.length ?? 0}`;
  let total = diffCache.get(key);
  if (!total) {
    total = { added: 0, removed: 0 };
    for (const change of tool.changes ?? []) {
      const diff = codeDiff(change.before ?? "", change.after ?? "");
      total.added += diff.added;
      total.removed += diff.removed;
    }
    if (!tool.changes?.length && tool.diff) {
      const diff = codeDiff(tool.diff.oldText, tool.diff.newText);
      total = { added: diff.added, removed: diff.removed };
    }
    if (diffCache.size >= 512) diffCache.delete(diffCache.keys().next().value!);
    diffCache.set(key, total);
  }
  return total;
}
const counts = (value: { added: number; removed: number }) =>
  `<span class="counts"><span class="plus">+${value.added}</span><span class="minus">−${value.removed}</span></span>`;
/// The next prompt the model suggested at the end of the last finished turn.
function nextSuggestion(): string | null {
  if (pendingQuestion()) return null;
  const run = state?.runs.at(-1);
  if (!run || run.status !== "completed" || state!.activeTurnId) return null;
  const answer = run.entries.findLast((entry) => entry.type === "assistant");
  return answer?.type === "assistant" ? splitNextPrompt(answer.raw).next : null;
}
/// Work in progress: eight small cubes that make one. On each beat they
/// part, the whole turns a quarter on a random axis, and they close. One
/// timer turns every mark together, and a mark drawn mid-beat starts where
/// the others are, so repaints never restart it.
let cube = restingCube(performance.now());
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const cubeMarks = document.getElementsByClassName("cube-mark") as HTMLCollectionOf<HTMLElement>;
let cubeFrame = 0;
const spinner = () => (wakeCubes(), `<span class="cube-mark" aria-hidden="true">${cubeSvg(cube, performance.now(), reducedMotion())}</span>`);
/// Words for work in progress, with a silver shine sweeping across them.
/// The delay keeps a repainted line in step with the sweep instead of
/// restarting it (3s each way).
const shine = (text: string) => `<span class="shine" style="animation-delay:-${Date.now() % 6000}ms">${h(text)}</span>`;
/// A step's target in mono: a path, a command by its program's name, a
/// question's first words, a sub-agent's task, with a saying that cycles
/// the whole time the sub-agent works (changed in place by a timer).
function toolTarget(run: WorkspaceRun, tool: ToolEntry) {
  if (tool.name === "ask_user") {
    const asked = Array.isArray(tool.input.questions) ? tool.input.questions as { question?: unknown }[] : [];
    const first = typeof asked[0]?.question === "string" ? asked[0].question : "";
    return first ? `${h(first)}${asked.length > 1 ? `<span class="muted"> · ${asked.length - 1} more</span>` : ""}` : "";
  }
  if (tool.name === "foundry_save") return h(String(tool.input.title || (tool.input.id ? "a new version" : "an artifact")));
  if (tool.name === "foundry_models") { const n = Array.isArray(tool.input.models) ? tool.input.models.length : 0; return h(`${String(tool.input.title || "a mockup")}${n ? ` · with ${n} other ${n === 1 ? "model" : "models"}` : " · with your other models"}`); }
  if (tool.name === "foundry_edit") { const n = Array.isArray(tool.input.edits) ? tool.input.edits.length : 0; return h(String(tool.input.title || (n ? `${n} edit${n === 1 ? "" : "s"}` : "an artifact"))); }
  if (tool.name === "foundry_read") return "";
  if (tool.name === "read_source") return h(sourceName(tool));
  // A lesson by what brings it back: its first file, then the check (pass 293 A).
  if (tool.name === "remember" && tool.input.learned === "lesson") {
    const files = Array.isArray(tool.input.files) ? tool.input.files.filter((file): file is string => typeof file === "string") : [];
    const first = files[0] ? `<span class="name">${h(fileName(files[0]))}</span>${files.length > 1 ? `<span class="dir"> +${files.length - 1}</span>` : ""}` : "";
    const check = typeof tool.input.check === "string" && tool.input.check ? `<span class="dir">${h(tool.input.check)}</span>` : "";
    return [first, check].filter(Boolean).join(" ") || h(String(tool.input.rule ?? ""));
  }
  // Other things kept by their words, never by the tool's name.
  if (tool.name === "remember") { const rule = String(tool.input.rule ?? "").trim(); return h(rule.length > 60 ? `${rule.slice(0, 59)}…` : rule); }
  // A try names its steps: click “Add”, type “Milk”, press Enter.
  if (tool.name === "use_skill") return `<span class="step-skill">${h(String(tool.input.name ?? ""))}</span>`;
  // A tool with nothing to name is its verb alone, never its raw name again.
  const base = (tool.detail ?? "").replace(/^\$\s*/, "");
  // A command by its program's name: the full path is on hover.
  if (tool.name === "run_command") return h(base.replace(/^\S*\//, ""));
  // A file by its name first, the folder dim after it; a read of several
  // files names each one. The full paths are on hover.
  if (tool.name === "read_files") { const paths = readPaths(tool); return paths.length > 1 ? paths.map((path) => `<span class="name">${h(fileName(path))}</span>`).join(", ") : paths[0] ? fileFirst(paths[0]) : h(base); }
  if (FILE_TOOLS.has(tool.name) && !tool.drafting && base && !/\s/.test(base)) return fileFirst(base);
  if (!isAgentStep(tool) || tool.state !== "running") return h(base);
  // Still being written by the model: not running yet.
  if (tool.drafting) return `${h(base || "…")}<span class="muted"> · writing</span>`;
  const slot = run.entries.filter((entry) => entry.type === "tool" && isAgentStep(entry)).indexOf(tool);
  const model = tool.subagentModel ?? state!.model.id;
  const phrase = matchMedia("(prefers-reduced-motion: reduce)").matches ? "working" : subagentPhrase(slot, Date.now(), model);
  return `${h(base)}<span class="muted"> · </span><span class="phrase" data-subagent-phrase data-slot="${slot}" data-model="${h(model)}">${h(phrase)}</span>`;
}
/// Tools whose target is one path.
const FILE_TOOLS = new Set(["read_file", "write_file", "edit_file", "view_image", "delete_path", "list_files"]);
/// "live.ts apps/desktop/workspace": the name you read, the folder you don't.
function fileFirst(path: string) {
  const at = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return at < 0 ? `<span class="name">${h(path)}</span>` : `<span class="name">${h(path.slice(at + 1))}</span> <span class="dir">${h(path.slice(0, at))}</span>`;
}
/// A sub-agent running on one of your agent tools (Claude Code, Codex,
/// Gemini): its id, from the "agent:<id> · " its progress lines carry.
const CLI_NAMES: Record<string, string> = { claude: "Claude Code", codex: "Codex", gemini: "Gemini" };
/// A sub-agent, or a hand-off (an agent tool making a change in its own copy).
function isAgentStep(tool: ToolEntry) { return tool.name === "subagent" || tool.name === "hand_off"; }
function cliAgent(tool: ToolEntry): string | null {
  const id = isAgentStep(tool) && tool.subagentModel?.startsWith("agent:") ? tool.subagentModel.slice(6) : "";
  return id && Object.hasOwn(CLI_NAMES, id) ? id : null;
}
/// "read live.ts" → "Read live.ts": a sub-agent's step as a line of words.
const nowWords = (text: string) => text.replace(/^(read|search|list)\b/, (verb) => verb === "read" ? "Read" : verb === "search" ? "Searched" : "Listed");
/// The agent tools helping a turn of this chat right now, for the sidebar.
function helpingAgents(): Set<string> {
  const run = state?.activeTurnId ? state.runs.find((item) => item.id === state!.activeTurnId) : undefined;
  return new Set((run?.entries ?? []).flatMap((entry) => entry.type === "tool" && entry.state === "running" ? [cliAgent(entry)].filter((id): id is string => Boolean(id)) : []));
}
/// "3 steps": how far a sub-agent has got, on the right of its row.
function subagentSteps(tool: ToolEntry) {
  const steps = isAgentStep(tool) ? (tool.trace ?? []).length : 0;
  return steps ? `${steps} step${steps === 1 ? "" : "s"}` : "";
}
/// One quiet line per step: an icon for the kind of work, the verb, the
/// target in mono, and what came of it on the right. An edit or a command
/// carries a chevron and unfolds its diff or output under the row.
/// A step's icon by its kind, coloured by kind (chat-icons.ts, pass 236 D);
/// an agent's step shows Demesne's face.
const stepIconFor = (kind: string) => kind === "agent" ? DEMESNE_FACE
  : chatIcon(kind in SHAPES ? kind as ChatIcon : "other", `step-ico k-${kind in SHAPES ? kind : "other"}`);
const stepIcon = (tool: ToolEntry, historical = false) => {
  if (!historical && editFailed(tool)) return stepIconFor("warning");
  const kind = tool.name === "run_command" || tool.name === "run_tests" ? "run"
    : tool.phase === "change" || ["foundry_edit", "foundry_save"].includes(tool.name) ? "edit"
    : tool.name === "foundry_compare" ? "check" : tool.name === "foundry_read" ? "read"
    : tool.name === "search_files" || tool.name === "web_search" ? "search"
    : tool.name === "list_files" ? "list"
    : isAgentStep(tool) ? "agent"
    : tool.name === "ask_user" ? "ask"
    : tool.name === "heartbeat" ? "mail"
    : tool.name === "remember" && tool.input.learned === "lesson" ? "lesson"
    : ["read_file", "read_files", "read_source", "web_fetch", "view_image", "git_diff", "git_status", "git_history", "github_pr", "github_check_log"].includes(tool.name) ? "read"
    : "other";
  return stepIconFor(kind);
};
const ICON_SWITCH = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h12l-3-3"/><path d="M21 17H9l3 3"/><path d="M15 7a6 6 0 0 1 6 6"/></svg>';
const ICON_SPARK = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/></svg>';
const ICON_COPY = chatIcon("copy");
const ICON_UNDO = chatIcon("undo");
const ICON_AGAIN = chatIcon("again");
const ICON_REPLAY = chatIcon("play");
const CHEVRON = chatIcon("chev", "chev");
/// Whether a step has something to unfold: an edit's diff, a command's
/// output, a sub-agent's own steps and what it found.
const foldable = (tool: ToolEntry) =>
  (tool.phase === "change" && tool.state !== "running" && !tool.drafting && (Boolean(tool.changes?.length) || Boolean(tool.diff))) ||
  (tool.name === "run_command" && !tool.waiting && !tool.drafting && Boolean(tool.toolCallId)) ||
  (isAgentStep(tool) && !tool.drafting && Boolean(tool.toolCallId)) ||
  resultOpens(tool);
/// What the steps you opened gave back, by tool call (pass 297 A). It is asked
/// for when a step first opens; `slow` says so when it takes a moment.
const stepResults = new Map<string, { key: string; text?: string; cut?: boolean; error?: string; slow?: boolean }>();
/// How many opened steps' results stay in hand once they are closed again.
const STEP_RESULTS_KEPT = 40;
let stepResultsVersion = 0;
function stepResult(run: WorkspaceRun, tool: ToolEntry) {
  const id = tool.toolCallId, had = stepResults.get(id);
  if (had) return had;
  for (const [old, one] of stepResults) { if (stepResults.size < STEP_RESULTS_KEPT) break; if (!stepOpen.has(one.key)) stepResults.delete(old); }
  const asked: { key: string; text?: string; cut?: boolean; error?: string; slow?: boolean } = { key: `${run.id}:${tool.id}` };
  stepResults.set(id, asked);
  const show = () => { stepResultsVersion++; if (stepOpen.has(asked.key)) renderConversation(); };
  const wait = setTimeout(() => { asked.slow = true; show(); }, 250);
  void api<{ text: string; cut: boolean }>("step-result", { turnId: run.id, toolCallId: id })
    .then(({ text, cut }) => { asked.text = text; asked.cut = cut; }, (error: unknown) => { asked.error = errorWords(error); })
    .finally(() => { clearTimeout(wait); show(); });
  return asked;
}
/// A turn the answer to an open question started reads as that answer,
/// not as a message you typed.
function answerAsked(run: WorkspaceRun) {
  const lines = run.content.split("\n").map((line) => /^Answer to your question "(.*)": (.*)$/.exec(line));
  if (!lines.length || lines.some((line) => !line)) return null;
  return `<div class="request-asked">${askedLine({ questions: lines.map((line) => ({ question: line![1]! })), answers: lines.map((line) => ({ answer: line![2]! })) })}</div>`;
}
/// "✓ Asked · where to cache · On disk": a question once it's answered.
function askedLine(asked: { questions: { question: string }[]; answers: { answer: string | null }[] }) {
  const pairs = asked.questions.map((q, n) => `<span class="ask-q-was">${h(q.question)}</span><span class="ask-a">${h(asked.answers[n]?.answer ?? "Let it decide")}</span>`).join('<span class="ask-sep">·</span>');
  return `<div class="tool-row ask-asked"><span class="ask-tick" aria-hidden="true">✓</span><b>Asked</b>${pairs}</div>`;
}
/// "Waits for your answer: where to cache": an open question the agent has
/// worked past, at the end of its steps, so what's left for you isn't up
/// where it asked. It goes once you answer or the turn ends (the card then
/// sits at the end itself); a click goes to the card.
function parkedLines(run: WorkspaceRun) {
  if (!active(run)) return "";
  const asked = run.entries.map((entry) => entry.type === "tool" ? entry.toolCallId : undefined);
  const last = run.entries.findLastIndex((entry) => entry.type === "tool");
  return (state?.questions ?? []).filter((q) => q.open && q.turnId === run.id && (q.answers?.length ?? 0) < q.questions.length && asked.indexOf(q.toolCallId) >= 0 && asked.indexOf(q.toolCallId) < last)
    .map((q) => btn("question-back", `<span class="ask-park" aria-hidden="true"></span><b>Waits for your answer</b><span class="ask-q-was">${h(q.questions[q.answers?.length ?? 0]!.question)}</span>`, { id: q.id }, "tool-row ask-parked")).join("");
}
/// Wait and watch: "Waiting for “ready” · bun run dev", then how it ended (wait-row.ts).
function waitStep(run: WorkspaceRun, tool: ToolEntry) {
  const at = run.entries.indexOf(tool);
  const started = run.entries.slice(0, at < 0 ? undefined : at).findLast((entry): entry is ToolEntry => entry.type === "tool" && entry.name === "run_command" && entry.input.background === true);
  const row = waitRow({ state: tool.drafting ? "running" : tool.state, pattern: tool.input.pattern, command: started ? stepTarget(started) : "", message: tool.message, durationMs: tool.durationMs, icon: "" });
  return btn("tool", `${stepIcon(tool)}<span class="verb">${h(row.verb)}</span><code class="target">${row.target}</code><span class="sp"></span><small class="meta">${row.meta}</small>`,
    { runId: run.id, id: tool.id }, `tool-row wait-row ${row.tone}`) + row.tail;
}
/// The pile belongs to the turn that is running (pass 247 A). When the answer
/// is done it lifts away: these are its pictures while it goes, then none.
const PILE_LEAVES_MS = 900;
let pileUp: { sessionId: string; shots: PileShot[]; leftAt: number } | null = null;
function pileLeaving(sessionId: string, pile: readonly PileShot[]): PileShot[] {
  if (pile.length) { pileUp = { sessionId, shots: [...pile], leftAt: 0 }; return []; }
  if (!pileUp || pileUp.sessionId !== sessionId) { pileUp = null; return []; }
  if (!pileUp.leftAt) { pileUp.leftAt = Date.now(); setTimeout(renderCards, PILE_LEAVES_MS + 40); }
  if (Date.now() - pileUp.leftAt < PILE_LEAVES_MS) return pileUp.shots;
  pileUp = null;
  return [];
}
/// The newest picture each chat's pile showed: a new one drops on top.
/// It stays marked a moment, so a redraw doesn't cut its drop short.
const pileTops = new Map<string, { id: string; at: number }>();
function pileLanding(sessionId: string, top: string | undefined): string | undefined {
  const before = pileTops.get(sessionId);
  if (!top) return undefined;
  if (!before) { pileTops.set(sessionId, { id: top, at: 0 }); return undefined; }
  if (before.id !== top) pileTops.set(sessionId, { id: top, at: Date.now() });
  return Date.now() - pileTops.get(sessionId)!.at < 1200 ? top : undefined;
}
const pileSrc = (id: string) => attachmentPreviews.get(id) ?? lookPicture(id);
/// See the app: its pictures, fetched once from the chat's images and kept.
const lookPictures = new Map<string, string>(), lookLoading = new Set<string>();
function lookPicture(id: string): string | undefined {
  const known = lookPictures.get(id);
  if (known || lookLoading.has(id)) return known;
  lookLoading.add(id);
  void api<string>("tool-picture", { id }).then((src) => {
    if (typeof src !== "string" || !src.startsWith("data:image/")) return;
    lookPictures.set(id, src);
    if (lookPictures.size > 60) lookPictures.delete(lookPictures.keys().next().value!);
    document.querySelectorAll<HTMLImageElement>(`img[data-picture="${CSS.escape(id)}"]`).forEach((img) => { img.src = src; });
  }).catch(() => {});
  return undefined;
}
function lookStep(run: WorkspaceRun, tool: ToolEntry) {
  const row = pageLookRow(tool, lookPicture);
  return btn("tool", `${stepIcon(tool)}<span class="verb">${h(row.verb)}</span><code class="target">${row.target}</code><span class="sp"></span><small class="meta">${row.meta}</small>`,
    { runId: run.id, id: tool.id }, `tool-row wait-row look-row ${row.tone}`) + row.below;
}
/// Who you asked (pass 178 B): a turn's Heartbeat sends are one row.
const askedOpen = new Set<string>();
const isSend = (tool: ToolEntry) => tool.name === "heartbeat" && tool.input.action === "send";
const firstSend = (run: WorkspaceRun, tool: ToolEntry) => isSend(tool) && run.entries.find((entry): entry is ToolEntry => entry.type === "tool" && isSend(entry)) === tool;
function askedAnswers(run: WorkspaceRun) {
  const asked = askedIn(run.entries);
  if (!asked.length || !state) return { asked, answers: new Map<string, { text: string; performative: string }>() };
  const at = state.runs.findIndex((other) => other.id === run.id);
  return { asked, answers: answersAfter(state.runs, at, asked.map((item) => item.to)) };
}
function askStep(run: WorkspaceRun) {
  const { asked, answers } = askedAnswers(run);
  const housed = state?.housed ?? [];
  return askRowHTML({ asked, answers, runId: run.id, open: asked.length ? askedOpen.has(`${run.id}:${asked[0]!.key}`) : false, mail: stepIconFor("mail"),
    face: (agent, mood) => agent && CLI_NAMES[agent] ? `<span class="agent-face" data-provider="${h(agent)}">${agentFace(agent, mood === "focus" ? "focus" : "calm")}</span>` : `<span class="ask-d"><svg viewBox="0 0 100 100"><use href="#demesne-mark"/></svg></span>`,
    working: (agent) => housed.some((item) => item.id === agent && item.state === "working") });
}
/// Sub-agents at work (pass 183 A): a round of sub-agents is one line.
const crewOpen = new Set<string>();
/// When each sub-agent last took a step, for "the newest step any of them took".
const crewSeen = new Map<string, { steps: number; at: number }>();
const isSubagent = (entry: WorkspaceRun["entries"][number]): entry is ToolEntry => entry.type === "tool" && entry.name === "subagent";
/// The sub-agents sent in one go with this one: the run of them around it.
function crewOf(run: WorkspaceRun, tool: ToolEntry): ToolEntry[] {
  const at = run.entries.indexOf(tool);
  let start = at, end = at;
  while (start > 0 && isSubagent(run.entries[start - 1]!)) start--;
  while (end < run.entries.length - 1 && isSubagent(run.entries[end + 1]!)) end++;
  return run.entries.slice(start, end + 1) as ToolEntry[];
}
const crewKey = (run: WorkspaceRun, members: ToolEntry[]) => `${run.id}:${members[0]!.id}`;
function crewStep(run: WorkspaceRun, tool: ToolEntry) {
  const members = crewOf(run, tool), key = crewKey(run, members);
  let newest: { text: string; at: number } | null = null;
  for (const member of members) {
    const steps = member.trace?.length ?? 0, seen = crewSeen.get(member.toolCallId);
    if (!seen || seen.steps !== steps) { if (crewSeen.size > 400) crewSeen.clear(); crewSeen.set(member.toolCallId, { steps, at: Date.now() }); }
    const last = member.trace?.at(-1)?.text.replace(/^[^·]+ · /, "");
    const at = crewSeen.get(member.toolCallId)!.at;
    if (((member.state === "running" && !member.crew?.match(/reported|stopped/)) || member.drafting) && last && (!newest || at > newest.at)) newest = { text: nowWords(last), at };
  }
  const running = members.find((member) => member.state === "running" && member.crew !== "reported" && member.crew !== "stopped");
  const slot = running ? run.entries.filter((entry) => entry.type === "tool" && isAgentStep(entry)).indexOf(running) : 0;
  const model = running?.subagentModel ?? state!.model.id;
  return crewRowHTML({
    members: members.map((member) => ({
      runId: run.id, id: member.id, agent: cliAgent(member), task: String(member.input.description ?? member.detail ?? "Sub-agent"),
      state: member.state, drafting: member.drafting, steps: member.trace?.length ?? 0, durationMs: member.durationMs,
      toolCallId: member.toolCallId, ...(member.crew ? { crew: member.crew } : {}), ...(member.asked?.length ? { asked: member.asked } : {}),
      found: ["failed", "denied", "stopped"].includes(member.state) ? (member.message ?? "").replace(/^Error: (sub-agent failed: )?/, "") : member.report,
      open: stepOpen.has(`${run.id}:${member.id}`), fold: stepOpen.has(`${run.id}:${member.id}`) ? agentFold(run, member) : undefined,
    })),
    key, open: crewOpen.has(key), newest: newest?.text,
    phrase: running ? { slot, model, text: matchMedia("(prefers-reduced-motion: reduce)").matches ? "working" : subagentPhrase(slot, Date.now(), model) } : undefined,
    face: (agent, mood) => agent && CLI_NAMES[agent] ? `<span class="agent-face" data-provider="${h(agent)}">${agentFace(agent, mood)}</span>` : `<span class="ask-d"><svg viewBox="0 0 100 100"><use href="#demesne-mark"/></svg></span>`,
  });
}
/// A running crew changes in place: only its parts that changed are swapped.
function patchCrew(content: HTMLElement, run: WorkspaceRun, tool: ToolEntry) {
  const members = crewOf(run, tool), key = crewKey(run, members);
  const was = [...content.querySelectorAll<HTMLElement>("[data-crew]")].find((node) => node.dataset.crew === key);
  if (!was) return false;
  const next = document.createElement("template");
  next.innerHTML = crewStep(run, tool);
  const now = next.content.firstElementChild as HTMLElement | null;
  if (!now?.matches("[data-crew]")) return false;
  const oldHead = was.querySelector<HTMLElement>(":scope > .crew-row"), newHead = now.querySelector<HTMLElement>(":scope > .crew-row");
  if (!oldHead || !newHead) return false;
  syncChildren(oldHead, newHead);
  for (const attr of [...newHead.attributes]) if (oldHead.getAttribute(attr.name) !== attr.value) oldHead.setAttribute(attr.name, attr.value);
  const oldLines = was.querySelector<HTMLElement>(":scope > .crew-lines"), newLines = now.querySelector<HTMLElement>(":scope > .crew-lines");
  if (oldLines && newLines) {
    // A line and an open guide keep their nodes: only what's inside them changes.
    const old = [...oldLines.children] as HTMLElement[], fresh = [...newLines.children] as HTMLElement[];
    fresh.forEach((node, i) => {
      const before = old[i];
      if (!before) oldLines.append(node);
      else if (before.className === node.className && (node.matches(".crew-line") || node.matches(".agent-steps"))) {
        syncChildren(before, node);
        for (const attr of [...node.attributes]) if (before.getAttribute(attr.name) !== attr.value) before.setAttribute(attr.name, attr.value);
      }
      else if (steadyHTML(before) !== steadyHTML(node)) before.replaceWith(node);
    });
    for (const node of old.slice(fresh.length)) node.remove();
  }
  else if (newLines) was.append(newLines);
  else oldLines?.remove();
  return true;
}
/// Deep research (pass 182 A): one quiet line; click for who took what.
const researchOpen = new Set<string>();
const researchFace = (agent: string | null, mood: "focus" | "calm") => agent && CLI_NAMES[agent] ? `<span class="agent-face" data-provider="${h(agent)}">${agentFace(agent, mood)}</span>` : `<span class="ask-d"><svg viewBox="0 0 100 100"><use href="#demesne-mark"/></svg></span>`;
function researchStep(run: WorkspaceRun, tool: ToolEntry) {
  const key = `${run.id}:${tool.id}`;
  return researchRowHTML({ research: tool.research, tool, open: researchOpen.has(key), key, face: researchFace, icon: stepIcon(tool) });
}
/// What the row shows depends on mail that came later: part of a turn's signature.
function askedSignature(run: WorkspaceRun): string {
  if (!run.entries.some((entry) => entry.type === "tool" && isSend(entry))) return "";
  const { asked, answers } = askedAnswers(run);
  return JSON.stringify([asked.map((item) => item.state), [...answers.keys()], [...askedOpen].filter((key) => key.startsWith(`${run.id}:`)),
    (state?.housed ?? []).filter((item) => asked.some((one) => one.agent === item.id)).map((item) => item.state)]);
}
/// A step that read or wrote one file a preview can show: its path.
const stepPreviewPath = (tool: ToolEntry) => ["read_file", "write_file", "edit_file"].includes(tool.name) && typeof tool.input.path === "string" && previewable(tool.input.path) ? tool.input.path : "";
/// Tools with no step of their own, so they don't count as one either.
const UNSHOWN_TOOLS = new Set([UPDATE_PLAN, "tool_search", "use_tool", "agents"]);
function toolRow(run: WorkspaceRun, tool: ToolEntry, historical = false) {
  // The plan is the ribbon; loading tools (tool_search) is plumbing; waiting
  // on, asking or stopping background agents shows on their crew line.
  if (UNSHOWN_TOOLS.has(tool.name)) return "";
  if (isSend(tool)) return firstSend(run, tool) ? askStep(run) : "";
  // Finding who to ask is part of asking: no row of its own beside the one above.
  if (tool.name === "heartbeat" && tool.input.action === "agents" && run.entries.some((entry) => entry.type === "tool" && isSend(entry))) return "";
  if (tool.name === "wait_for") return waitStep(run, tool);
  if (tool.name === "look_at_page") return lookStep(run, tool);
  if (tool.name === "research") return researchStep(run, tool);
  // A round of sub-agents is one line, drawn at its first.
  if (tool.name === "subagent") return crewOf(run, tool)[0] === tool ? crewStep(run, tool) : "";
  // An open question is a card at its step; one the turn waits on is asked
  // at the end of the conversation; an answered one folds into one line.
  if (tool.name === "ask_user") {
    if (tool.toolCallId && state?.questions.some((q) => q.open && q.toolCallId === tool.toolCallId)) return `<div class="ask-slot" data-ask-slot="${h(tool.toolCallId)}"></div>`;
    if (tool.state === "running" || tool.waiting || tool.drafting) return "";
    const asked = tool.toolCallId ? state?.answered[tool.toolCallId] : undefined;
    if (asked) return askedLine(asked);
  }
  const key = `${run.id}:${tool.id}`, open = hasFileEdit(tool) ? fileEditsOpen.has(key) : stepOpen.has(key), canFold = foldable(tool);
  const now = tool.state === "running" || tool.drafting, served = serving(tool)?.serves;
  const cli = cliAgent(tool);
  // A step that didn't work says so one way, whatever it was; a test run says how its tests did.
  const bad = tool.state === "failed" || tool.state === "denied", tests = tool.name === "run_tests" ? (tool.message ?? "").split("\n")[0]! : "";
  const badMeta = `<span class="danger">×</span> ${h(tests || (tool.exitCode != null ? `exit ${tool.exitCode}` : tool.state))}`;
  const meta = historical && editFailed(tool) ? h(tool.state) : served ? `<span class="pv-live" aria-hidden="true"></span>${h(new URL(served).host)}` : tool.name === "browser" && tool.input.action === "hand_over" && now ? `<span class="amber">waiting for you</span>` : tool.waiting
    ? `<span class="amber">${tool.name === "ask_user" || state?.questions.some((q) => q.toolCallId === tool.toolCallId) ? "waiting for your answer" : "waiting for you"}</span>`
    : tool.phase === "change"
      ? tool.drafting ? "writing…" : tool.state === "done" ? counts(totals(run, tool)) : bad ? badMeta : `<span class="${tone(tool.state)}">${h(tool.state)}</span>`
      : tool.name === "run_command" && tool.input.background === true && tool.state === "done"
        ? "background"
        : now
          ? subagentSteps(tool) || ""
          : tool.state === "done"
            ? `<span class="success">✓</span> ${tool.exitCode != null && tool.exitCode !== 0 ? `exit ${tool.exitCode} · ` : ""}${isAgentStep(tool) && subagentSteps(tool) ? `${subagentSteps(tool)} · ` : ""}${tests ? `${h(tests)} · ` : ""}${duration(tool.durationMs)}`
            : bad
              ? badMeta
              : `<span class="muted">${h(mark(tool.state))}</span> ${h(tool.state)}`;
  const words = toolTarget(run, tool);
  const target = words && `<code class="target"${stepPreviewPath(tool) ? ` data-preview-path="${h(stepPreviewPath(tool))}"` : ""} title="${h(tool.name === "read_files" ? readPaths(tool).join("\n") || tool.detail || tool.name : tool.detail ?? tool.name)}">${words}</code>`;
  const row = btn(
    canFold ? "step" : "tool",
    // A running step keeps its own icon and plain words: the working line
    // under the turn carries the cube and the silver.
    `${cli ? `<span class="agent-face step-face" data-provider="${h(cli)}" aria-hidden="true">${agentFace(cli, now ? "focus" : "calm")}</span>` : stepIcon(tool, historical)}<span class="verb">${served ? "Serving" : cli ? h(CLI_NAMES[cli]!) : h(verb(tool))}</span>${target}${yourSource(tool)}${cli && tool.subagentWhy ? `<span class="auto-chip" title="${h(tool.subagentWhy)}">auto</span>` : ""}${canFold ? CHEVRON : ""}<span class="sp"></span><small class="meta">${meta}</small>`,
    { runId: run.id, id: tool.id },
    `tool-row ${!historical && editFailed(tool) ? "failed" : ""} ${tool.waiting ? "waiting" : ""} ${open ? "open" : ""}`,
  ).replace("<button ", `<button aria-expanded="${canFold ? open : "false"}" `);
  // A finished step can become "now" again: files and chat go back to here.
  const back = canRewind(run) && tool.toolCallId && ["done", "failed", "denied"].includes(tool.state) && !tool.waiting
    ? btn("rewind", `${ICON_UNDO}Rewind to here`, { turnId: run.id, toolCallId: tool.toolCallId }, "step-rewind").replace("<button ", '<button title="Put the files and the chat back to just after this step" ')
    : "";
  // Something made in Foundry opens from its step.
  // Only once the turn is over, like the chip: never while it is still being made.
  const foundryId = tool.input.id ?? (!active(run) ? foundryResult(tool).id : undefined);
  const made = (tool.name === "foundry_save" || tool.name === "foundry_models" || tool.name === "foundry_edit") && tool.state === "done" && !active(run)
    ? btn("foundry-open-step", "Open ›", { id: foundryId ?? null, title: tool.input.title ?? null, message: foundryId ? null : tool.message ?? null }, "fd-step-open")
    : "";
  // A commit or a merge draws the tree under its step (repo-flow.ts); the
  // drawing itself is kept across repaints and dropped into this slot.
  const tree = tool.repo && tool.state === "done" ? repoSlot(tool) : "";
  // What a running sub-agent is on right now, on a quiet line under its row.
  const last = isAgentStep(tool) && tool.state === "running" && !open && !tool.race ? tool.trace?.at(-1)?.text.replace(/^[^·]+ · /, "") : undefined;
  const nowLine = last ? `<div class="agent-now">${h(nowWords(last))}</div>` : "";
  const card = tool.race ? raceCard(tool.race, tool.state === "running") : tool.handoff && tool.state !== "running" ? handoffCard(tool.handoff) : "";
  // A window the chat captured stays as a small picture on its step, once the
  // answer is done and the pile on the right has gone (pass 247 A).
  const taken = active(run) ? null : stepPicture(tool);
  const shot = taken ? stepShotHTML(taken, lookPicture) : "";
  // Why it didn't work, without a click; opened, the fold says it in full.
  const why = historical || (open && canFold) ? "" : stepWhy(tool);
  const whyLine = why ? `<div class="step-why">${h(why)}</div>` : "";
  return (back || made || shot ? `<div class="step-line${shot ? " shot-line" : ""}">${row}${shot}${made}${back}</div>` : row) + whyLine + lessonLines(tool) + nowLine + tree + card + (hasFileEdit(tool) ? (open ? fileEditSlot(tool) : "") : open && canFold ? stepFold(run, tool) : "");
}
/// Lessons from earlier failures that came back with a step: a quiet line
/// under its row, with when and why each was learned (pass 293 A).
function lessonLines(tool: ToolEntry) {
  if (!tool.lessons?.length || tool.state !== "done") return "";
  return tool.lessons.map((lesson) => `<div class="lesson-line">${chatIcon("lesson", "lesson-ico")}<span class="lesson-text"><b>Lesson</b> · ${h(lesson.text)}</span>`
    + `<span class="lesson-when">${h([lesson.day ? `from ${lessonDay(lesson.day)}` : "", lesson.after ? `after ${lesson.after}` : ""].filter(Boolean).join(", "))}</span></div>`).join("");
}
/// "2026-12-20" as "Dec 20", or "Dec 20, 2025" from another year.
function lessonDay(day: string) {
  const at = new Date(`${day}T12:00:00`);
  if (Number.isNaN(at.getTime())) return day;
  return at.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(at.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
}
function retryRow(run: WorkspaceRun, group: EditAttempts) {
  const first = group.attempts[0]!, latest = group.attempts.at(-1)!;
  const key = `${run.id}:retry:${first.id}`, broken = editFailed(latest);
  const verify = latest.name === "foundry_compare", pending = latest.state === "running";
  const verb = broken ? (verify ? "Check failed" : "Edit failed")
    : pending ? (verify ? "Checking" : "Editing") : latest.state === "stopped" ? "Stopped" : verify ? "Verified" : "Updated";
  const title = group.label || "Foundry page", file = first.name === "edit_file" || first.name === "write_file";
  const why = (attempt: ToolEntry) => failReason(attempt.message ?? "", attempt.state);
  // One try is its reason alone; several are the tries in order, each with its own.
  const detail = group.attempts.length === 1 ? `<div class="retry-note">${h(why(first))}</div>` : group.attempts.map((attempt, index) =>
    toolRow(run, attempt, true) + (editFailed(attempt) ? `<div class="retry-note">Attempt ${index + 1}: ${h(why(attempt))}</div>` : "")).join("");
  const saved = foundryResult(latest);
  const note = latest.state === "done" ? [latest.input.note, saved.note, latest.input.description, saved.description, latest.input.claim].find(value => typeof value === "string" && value.trim()) : "";
  const foundryEdits = latest.name === "foundry_edit" && latest.state === "done" && Array.isArray(latest.input.edits)
    ? latest.input.edits.filter((edit): edit is { find: string; replace: string } =>
        Boolean(edit && typeof edit.find === "string" && typeof edit.replace === "string" && edit.find !== edit.replace)) : [];
  const excerpts = foundryEdits.map(edit => `<pre class="retry-diff"><del>${h(edit.find.slice(0, 1200))}</del><ins>${h(edit.replace.slice(0, 1200))}</ins></pre>`).join("");
  const changes = hasFileEdit(latest) ? counts(totals(run, latest)) : "";
  const meta = latest.waiting ? '<span class="amber">waiting for you</span>' : group.attempts.length > 1 ? `${group.attempts.length} attempts` : broken ? `<span class="danger">×</span> ${h(latest.state)}` : "";
  return `<details class="explored stretch edit-retries" data-detail="${h(key)}"${detailsOpen.has(key) ? " open" : ""}><summary>${stepIconFor(broken ? "warning" : verify ? "check" : "edit")}<span class="verb">${broken && group.attempts.length === 1 ? (verify ? "Check" : "Edit") : verb}</span><span class="files" title="${h(title)}">${file ? fileFirst(title) : h(title)}</span>${CHEVRON}<span class="sp"></span><small class="meta">${changes} ${meta}</small></summary><div>${note ? `<div class="retry-note">${h(note)}</div>` : ""}${excerpts}${detail}</div></details>`;
}
/// The pictures a finished turn's steps took, small beside its step count
/// while the steps are folded away (pass 247 A): the newest three, then how
/// many more. Unfolded, each is on its own step.
function receiptShots(run: WorkspaceRun) {
  const taken = chatPile([run]).filter((shot) => shot.by === "chat");
  if (!taken.length) return "";
  return `<span class="receipt-shots">${taken.slice(-3).map((shot) => stepShotHTML(shot, lookPicture)).join("")}${taken.length > 3 ? `<span class="receipt-more">+${taken.length - 3}</span>` : ""}</span>`;
}
const hasFileEdit = (tool: ToolEntry) => tool.phase === "change" && tool.state === "done" && Boolean(tool.changes?.length);
const fileEditSlot = (tool: ToolEntry) => `<div data-file-edit="${h(tool.toolCallId)}"></div>`;
const fileEditViews = new Map<string, FileEditView>();
const fileEditRequests = new Map<string, Promise<NonNullable<ToolEntry["changes"]>>>();
const fileEditKey = (run: WorkspaceRun, tool: ToolEntry) => `${state?.session?.id}:${run.id}:${tool.toolCallId}:${deferredChanges(tool)?.revision ?? 0}`;
function placeFileEdits(container: ParentNode, run: WorkspaceRun) {
  for (const slot of container.querySelectorAll<HTMLElement>("[data-file-edit]")) {
    const tool = run.entries.find((entry): entry is ToolEntry => entry.type === "tool" && entry.toolCallId === slot.dataset.fileEdit);
    if (!tool?.changes?.length) continue;
    const key = fileEditKey(run, tool), sessionId = state?.session?.id;
    const place = (changes: NonNullable<ToolEntry["changes"]>) => {
      if (state?.session?.id !== sessionId || !slot.isConnected) return;
      let view = fileEditViews.get(key);
      if (!view) { view = new FileEditView(changes, tool.state === "done"); fileEditViews.set(key, view); }
      slot.replaceWith(view.element);
      view.render(stepsSeenRunning.has(tool.toolCallId) || (tool.startedAt >= windowOpenedAt && Date.now() - tool.startedAt < 30_000));
    };
    const view = fileEditViews.get(key);
    if (view) { place(tool.changes); continue; }
    if (!deferredChanges(tool)) { place(tool.changes); continue; }
    slot.textContent = "Loading recorded edit…";
    let request = fileEditRequests.get(key);
    if (!request) {
      request = api<NonNullable<ToolEntry["changes"]>>("file-edit-details", { sessionId, turnId: run.id, toolCallId: tool.toolCallId });
      fileEditRequests.set(key, request);
    }
    void request.then(place, error => {
      if (state?.session?.id !== sessionId || !slot.isConnected) return;
      slot.textContent = error instanceof Error ? error.message : "Could not load the recorded edit.";
      const retry = document.createElement("button"); retry.textContent = "Try again";
      retry.onclick = () => { fileEditRequests.delete(key); if (slot.parentElement) placeFileEdits(slot.parentElement, run); };
      slot.append(retry);
    });
  }
}
const repoSlot = (tool: ToolEntry) => `<div class="repo-flow-slot" data-repo-flow="${h(tool.toolCallId)}"></div>`;
/// The trees drawn under commit and merge steps, by tool call. Each plays
/// once, when it first appears in the turn that is running.
const repoViews = new Map<string, RepoFlowView>();
const repoResize = new ResizeObserver((entries) => {
  for (const entry of entries) for (const view of repoViews.values()) if (view.element === entry.target) view.fit(entry.contentRect.width + 28);
});
/// Steps this window watched run play their tree; so does one that ran
/// moments ago (a quick step can finish between two paints). A reload or
/// history shows it settled.
const windowOpenedAt = Date.now(), stepsSeenRunning = new Set<string>();
function placeRepoFlows(container: ParentNode, run: WorkspaceRun) {
  for (const slot of container.querySelectorAll<HTMLElement>("[data-repo-flow]")) {
    const tool = run.entries.find((entry): entry is ToolEntry => entry.type === "tool" && entry.toolCallId === slot.dataset.repoFlow);
    if (!tool?.repo) continue;
    let view = repoViews.get(tool.toolCallId);
    if (!view) {
      const root = state?.session?.workspace?.root ?? "";
      view = new RepoFlowView(tool.repo, String(tool.detail ?? "").replace(/^\$\s*/, ""), { repo: root.split(/[\\/]/).filter(Boolean).at(-1) ?? "" });
      repoViews.set(tool.toolCallId, view);
      repoResize.observe(view.element);
    }
    slot.replaceWith(view.element);
    // It spreads across the chat column it sits in.
    view.fit(view.element.clientWidth);
    // It plays once for a step that just ran in this window, even the last
    // one of a turn that has already finished; history and a reload show it
    // settled.
    view.render(stepsSeenRunning.has(tool.toolCallId) || (tool.startedAt >= windowOpenedAt && Date.now() - tool.startedAt < 30_000));
  }
}
/// Rewind waits for running work, and only conversation turns rewind.
const canRewind = (run: WorkspaceRun) => !state!.activeTurnId && !run.kind && run.status !== "running" && run.status !== "queued";
/// The rewind that stopped inside this turn, if one did.
const rewindIn = (run: WorkspaceRun) => state!.rewinds.find((rewind) => rewind.turnId === run.id && rewind.toolCallId);
/// The rewind that folded this turn away, if one did.
const rewoundBy = (run: WorkspaceRun) => state!.rewinds.find((rewind) => rewind.hiddenTurnIds.includes(run.id));
/// Ask again (pass 115): the answers this message shares its spot with.
const versionsOf = (run: WorkspaceRun) => state!.versions.find((group) => group.turnIds.includes(run.id));
const lastAsk = () => state!.runs.findLast((run) => !run.kind);
/// The model in the composer, in words, when it isn't the one that answered.
function otherModel(run: WorkspaceRun) {
  const answered = (run.receipt?.model ?? "").split("/").at(-1) ?? "", now = state!.model.id ?? "";
  return now && answered && now.split("/").at(-1) !== answered ? modelWords({ id: now, displayName: state!.model.displayName }) : "";
}
/// Only the chat's last message, settled, with no images, that changed no files.
function canAskAgain(run: WorkspaceRun, files: number) {
  const last = lastAsk();
  return !housedHere() && !state!.activeTurnId && !run.kind && !run.fromDrive && !run.fromRoutine && !run.attachments?.length && files === 0
    && Boolean(last) && (last!.id === run.id || Boolean(versionsOf(run)?.turnIds.includes(last!.id)))
    && ["completed", "failed", "cancelled", "interrupted"].includes(run.status);
}
/// ‹ 1 of 2 › between a message's answers; it moves only while the chat hasn't gone on.
function versionArrows(run: WorkspaceRun) {
  const group = versionsOf(run);
  if (!group || group.turnIds.length < 2) return "";
  const at = group.turnIds.indexOf(run.id), last = lastAsk(), open = !state!.activeTurnId && Boolean(last && group.turnIds.includes(last.id));
  const arrow = (to: string | undefined, label: string, mark: string) =>
    btn("choose-version", mark, { turnId: to ?? "" }, "version-arrow").replace("<button ", `<button aria-label="${label}" title="${label}"${to && open ? "" : " disabled"} `);
  return `<span class="versions">${arrow(group.turnIds[at - 1], "Earlier answer", "‹")}<span class="version-n">${at + 1} of ${group.turnIds.length}</span>${arrow(group.turnIds[at + 1], "Later answer", "›")}</span>`;
}
/// A rewind's one line where the undone part was: what went back, and Redo
/// until the next message.
function rewindLine(rewind: Snapshot["rewinds"][number]) {
  const hidden = state!.runs.filter((run) => rewind.hiddenTurnIds.includes(run.id));
  const cut = rewind.toolCallId ? state!.runs.find((run) => run.id === rewind.turnId) : undefined;
  const at = cut ? cut.entries.findIndex((entry) => entry.type === "tool" && entry.toolCallId === rewind.toolCallId) : -1;
  const after = cut ? cut.entries.slice(at + 1) : [];
  const steps = after.filter((entry) => entry.type === "tool").length + hidden.reduce((sum, run) => sum + tools(run).length, 0);
  const undone = [
    steps ? `${steps} step${steps === 1 ? "" : "s"}` : "",
    hidden.length ? `${hidden.length} message${hidden.length === 1 ? "" : "s"}` : "",
    after.some((entry) => entry.type === "assistant") ? "the answer" : "",
  ].filter(Boolean);
  const words = [
    "Rewound",
    undone.length ? `${undone.length > 1 ? `${undone.slice(0, -1).join(", ")} and ${undone.at(-1)}` : undone[0]} undone` : "",
    rewind.files.length === 1 ? `${rewind.files[0]!.split("/").at(-1)} put back` : rewind.files.length ? `${rewind.files.length} files put back` : "",
    rewind.commands ? `<span title="Rewind can't take back what commands did">${rewind.commands} command${rewind.commands === 1 ? "" : "s"} ran</span>` : "",
  ].filter(Boolean);
  return `<div class="rewind-line" title="${h(rewind.files.join("\n"))}"><span class="rw-mark" aria-hidden="true">${ICON_UNDO}</span><span class="rw-what">${words.join('<span class="muted"> · </span>')}</span>${rewind.redoable && !state!.activeTurnId ? btn("rewind-redo", "Redo", {}, "link rw-redo") : ""}</div>`;
}
/// What unfolds under a step: the edit's diff with a little context, the
/// command's recorded output (its tail), loaded when first opened, or a
/// sub-agent's own guide.
function stepFold(run: WorkspaceRun, tool: ToolEntry) {
  if (isAgentStep(tool)) return agentFold(run, tool);
  if (tool.phase === "change") {
    if (tool.changes?.length) return `<div class="step-fold">${fileEditSlot(tool)}</div>`;
    const files = tool.changes?.length ? tool.changes.map((change) => ({ path: change.path, before: change.before ?? "", after: change.after ?? "" })) : tool.diff ? [{ path: String(tool.input.path ?? tool.detail ?? ""), before: tool.diff.oldText, after: tool.diff.newText }] : [];
    const blocks = files.map((file) => {
      const rows = codeDiff(file.before, file.after).rows, keep = new Set<number>();
      rows.forEach((row, index) => { if (row.kind !== "context") for (let i = Math.max(0, index - 2); i <= Math.min(rows.length - 1, index + 2); i++) keep.add(i); });
      let out = "", last = -1, shown = 0;
      for (let i = 0; i < rows.length && shown < 80; i++) {
        if (!keep.has(i)) continue;
        if (last >= 0 && i !== last + 1) out += '<div class="gap"><span></span><span>⋯</span><span></span></div>';
        const row = rows[i]!;
        out += `<div class="${row.kind === "added" ? "ad" : row.kind === "removed" ? "rm" : ""}"><span>${row.old ?? row.next ?? ""}</span><span>${row.kind === "added" ? "+" : row.kind === "removed" ? "−" : ""}</span><span>${h(row.text)}</span></div>`;
        last = i; shown++;
      }
      if (shown >= 80) out += '<div class="gap"><span></span><span>⋯</span><span>longer diff folded</span></div>';
      return `${files.length > 1 ? `<div class="fold-path">${h(file.path)}</div>` : ""}<div class="diff">${out || '<div><span></span><span></span><span class="muted">no change</span></div>'}</div>`;
    });
    return `<div class="step-fold">${blocks.join("")}</div>`;
  }
  if (resultOpens(tool)) {
    const got = stepResult(run, tool);
    const inside = got.text !== undefined ? resultHTML(tool.name, tool.input, got.text, state!.workspace) + (got.cut ? `<div class="out muted">It goes on; this is as much as fits here.</div>` : "")
      : got.error ? `<div class="out muted">${h(got.error)} ${btn("step-again", "Try again", { id: tool.toolCallId }, "link")}</div>`
        : got.slow ? `<div class="out muted">Loading…</div>` : "";
    return inside && `<div class="step-fold sr">${inside}</div>`;
  }
  const record = state!.processes.find((command) => command.toolCallId === tool.toolCallId);
  const key = `${run.id}:${tool.id}`;
  if (record?.serves && !previewOutput.has(key)) {
    const url = record.serves, host = new URL(url).host, phone = previewPhone.has(key);
    const tab = (label: string, on: boolean, action: string, args: Record<string, unknown>) => btn(action, label, args, `pv-btn${on ? " on" : ""}`);
    return `<div class="step-fold pv" data-preview="${h(key)}"><div class="pv-bar"><span class="pv-live" aria-hidden="true"></span><span class="pv-url" title="${h(url)}">${h(host)}</span><span class="sp"></span>${tab("Desktop", !phone, "preview-width", { key, phone: false })}${tab("Phone", phone, "preview-width", { key, phone: true })}${tab(pointing === key ? "Pointing · Esc" : "⌖ Point", pointing === key, "preview-point", { key }).replace("<button ", '<button title="Point at something in the page; it goes in your next message with the code behind it" ')}${tab("Reload", false, "preview-reload", { key })}${tab("Output", false, "preview-output", { key })}${tab("Open ↗", false, "open-link", { url })}</div><div class="pv-view${phone ? " phone" : ""}"><iframe src="${h(url)}" name="pv-${h(key)}" title="Preview of ${h(host)}" sandbox="allow-scripts allow-same-origin allow-forms allow-modals" referrerpolicy="no-referrer"></iframe></div></div>`;
  }
  const text = record ? [record.stdout, record.stderr].map((part) => part.trim()).filter(Boolean).join("\n").split("\n").slice(-40).join("\n") : "";
  const body = text ? `<pre class="out">${h(text)}</pre>` : `<div class="out muted">${record?.outputLoaded === false ? "Loading output…" : record ? "No output." : "Output not recorded."}</div>`;
  const back = record?.serves ? btn("preview-output", "Preview", { key }, "pv-btn pv-back") : "";
  return `<div class="step-fold"><div class="fold-cmd">$ ${h(String(tool.detail ?? "").replace(/^\$\s*/, ""))}${back}</div>${body}</div>`;
}
/// A sub-agent's guide, one level in under its row: its reads, searches and
/// lists as the same quiet lines as the turn's own (three or more reads in a
/// row fold as Explored), the last one shining while it runs, and at the end
/// what it found, clipped to a few lines until clicked. No thinking: a
/// sub-agent runs with it off.
const foundOpen = new Set<string>();
function agentFold(run: WorkspaceRun, tool: ToolEntry) {
  const key = `${run.id}:${tool.id}`, live = tool.state === "running";
  const steps = (tool.trace ?? []).map((segment) => {
    const text = segment.text.replace(/^[^·]+ · /, "");
    const match = /^(read|search|list|git \w+)(?: (.*))?$/.exec(text);
    const kind = match?.[1] === "read" || match?.[1]?.startsWith("git") ? "read" : match?.[1] === "search" ? "search" : match?.[1] === "list" ? "list" : text.startsWith("Ran ") ? "run" : "other";
    const verb = match?.[1] === "read" ? "Read" : match?.[1] === "search" ? "Searched" : match?.[1] === "list" ? "Listed" : match?.[1]?.startsWith("git") ? "Checked git" : text;
    return { kind, verb, target: match ? match[2] ?? "" : "" };
  });
  const line = (kind: string, verb: string, target: string, meta: string, shining = false) =>
    `<div class="tool-row quiet">${stepIconFor(kind)}<span class="verb">${shining ? shine(verb) : h(verb)}</span>${target ? `<code class="target" title="${h(target)}">${h(target)}</code>` : ""}<span class="sp"></span><small class="meta">${meta}</small></div>`;
  const cli = cliAgent(tool);
  let body = cli && tool.subagentWhy ? `<div class="agent-why"><b>Why ${h(CLI_NAMES[cli]!)}:</b> ${h(tool.subagentWhy.replace(/^[^:]+:\s*/, ""))}</div>`
    : tool.subagentModel ? `<div class="tool-row quiet agent-on">${cli ? `<span class="agent-face step-face" data-provider="${h(cli)}" aria-hidden="true">${agentFace(cli, "calm")}</span>` : stepIconFor("agent")}<span class="verb">on ${h(cli ? CLI_NAMES[cli]! : tool.subagentModel)}</span></div>` : "";
  for (let i = 0; i < steps.length; i++) {
    const last = i === steps.length - 1 && live;
    let j = i;
    while (j < steps.length && steps[j]!.kind === "read" && !(j === steps.length - 1 && live)) j++;
    if (j - i >= 3) {
      const fold = `${key}:explored:${i}`;
      body += `<details class="explored" data-detail="${fold}"${detailsOpen.has(fold) ? " open" : ""}><summary>${stepIconFor("read")}<span class="verb">Explored · ${j - i} reads</span><span class="sp"></span><small class="meta"></small></summary><div>${steps.slice(i, j).map((step) => line(step.kind, step.verb, step.target, '<span class="success">✓</span>')).join("")}</div></details>`;
      i = j - 1;
      continue;
    }
    body += line(steps[i]!.kind, steps[i]!.verb, steps[i]!.target, last ? "" : '<span class="success">✓</span>', last);
  }
  if (live && !steps.length) body += line("agent", "Starting", "", "", true);
  if (tool.state === "failed" || tool.state === "denied" || tool.state === "stopped")
    body += `<div class="agent-found"><b><span class="danger">×</span> ${h(tool.state === "stopped" ? "Stopped" : "Failed")}</b>${tool.message ? ` · ${h(tool.message.replace(/^Error: (sub-agent failed: )?/, "").split("\n")[0] ?? "")}` : ""}</div>`;
  else if (tool.report) {
    const open = foundOpen.has(key), text = tool.report.trim(), clipped = !open && text.length > 240;
    body += `<div class="agent-found"><b>${tool.name === "hand_off" ? "Said" : "Found"}</b> · ${h(clipped ? `${text.slice(0, 240).trimEnd()}…` : text)}${text.length > 240 ? btn("agent-found", open ? "less" : "more", { key }, "link agent-more") : ""}</div>`;
  }
  return `<div class="agent-steps" role="group">${body}</div>`;
}
/// A hand-off's change card (pass 165 A): what the agent changed in its own
/// copy, with Bring it in, Ask for changes and Discard, and once brought in,
/// Undo. Where it is now comes from the daemon (the turn's own record is how
/// it was when the turn ended); the diff loads when a file is opened.
const handoffNow = new Map<string, { status: string; error?: string; patch?: string }>();
const handoffAsked = new Set<string>();
const handoffOpenFile = new Map<string, string>();
const handoffBusy = new Set<string>();
function handoffFetch(id: string) {
  if (handoffAsked.has(id)) return;
  handoffAsked.add(id);
  void api<{ handoff: { status: string; error?: string }; patch: string }>("handoff", { id }).then((found) => {
    handoffNow.set(id, { status: found.handoff.status, ...(found.handoff.error ? { error: found.handoff.error } : {}), patch: found.patch });
    follow = false;
    renderConversation();
  }).catch(() => { /* the turn's own record stands */ });
}
/// One file's part of a git patch, as colored lines.
function patchFor(patch: string, path: string) {
  const parts = patch.split(/^(?=diff --git )/m);
  const part = parts.find((chunk) => chunk.startsWith(`diff --git a/${path} `) || chunk.includes(` b/${path}\n`)) ?? "";
  const body = part.split("\n").filter((line) => !/^(diff --git|index |--- |\+\+\+ |new file mode|deleted file mode|similarity|rename )/.test(line));
  if (!body.length || !part) return '<div class="ho-diff muted">No diff to show</div>';
  const shown = body.slice(0, 400);
  return `<pre class="ho-diff">${shown.map((line) => `<span class="${line.startsWith("+") ? "a" : line.startsWith("-") ? "d" : line.startsWith("@@") ? "at" : ""}">${h(line)}</span>`).join("\n")}${body.length > shown.length ? `\n<span class="muted">… ${body.length - shown.length} more lines</span>` : ""}</pre>`;
}
function handoffCard(card: NonNullable<ToolEntry["handoff"]>) {
  handoffFetch(card.id);
  const now = handoffNow.get(card.id), status = now?.status ?? card.status, error = now ? now.error : card.error;
  const name = CLI_NAMES[card.agent] ?? card.agent, busy = handoffBusy.has(card.id);
  const added = card.files.reduce((sum, file) => sum + file.added, 0), removed = card.files.reduce((sum, file) => sum + file.removed, 0);
  const open = handoffOpenFile.get(card.id);
  const files = card.files.map((file) => btn("handoff-file", `${fileFirst(file.path)}<span class="sp"></span><small><span class="add">+${file.added}</span> <span class="del">−${file.removed}</span></small>`,
    { id: card.id, path: file.path }, `ho-file ${open === file.path ? "open" : ""}`) + (open === file.path ? now?.patch !== undefined ? patchFor(now.patch, file.path) : '<div class="ho-diff muted">Loading…</div>' : "")).join("");
  const state = status === "applied" ? `<span class="success">Brought in</span>` : status === "discarded" ? "Discarded" : status === "working" ? "Working…" : status === "failed" ? `<span class="danger">Didn't finish</span>` : "Not in your files yet";
  const actions = status === "ready"
    ? btn("handoff-act", "Bring it in", { id: card.id, action: "apply" }, "ho-go", busy) + btn("handoff-again", "Ask for changes", { id: card.id, agent: card.agent }, "ho-btn", busy) + btn("handoff-act", "Discard", { id: card.id, action: "discard" }, "ho-btn quiet", busy)
    : status === "applied" ? btn("handoff-act", `${ICON_UNDO}Undo`, { id: card.id, action: "undo" }, "ho-btn", busy)
    : status === "failed" && card.files.length ? btn("handoff-act", "Discard", { id: card.id, action: "discard" }, "ho-btn quiet", busy) : "";
  const changed = card.files.length ? `${name} changed ${card.files.length} file${card.files.length === 1 ? "" : "s"}` : `${name} changed nothing`;
  return `<div class="ho-card ${h(status)}" data-handoff="${h(card.id)}">
    <div class="ho-h"><span class="agent-face step-face" data-provider="${h(card.agent)}" aria-hidden="true">${agentFace(card.agent, "calm")}</span><b>${h(changed)}</b>${card.files.length ? `<span class="add">+${added}</span><span class="del">−${removed}</span>` : ""}<span class="sp"></span><small>${state}</small></div>
    ${files ? `<div class="ho-files">${files}</div>` : ""}
    ${card.checks.length ? `<div class="ho-checks">Ran ${card.checks.slice(0, 4).map((check) => `<code>${h(check.length > 60 ? `${check.slice(0, 59)}…` : check)}</code>`).join(" ")}</div>` : ""}
    ${error && status !== "applied" ? `<div class="ho-error">${h(error)}</div>` : ""}
    ${actions ? `<div class="ho-actions">${actions}</div>` : ""}
  </div>`;
}

/// A race's card (pass 290 A): one row per agent tool, what each is on
/// while it works, then its tests, size and time, with Kept on the pick and
/// one line on why. The kept one's files sit under it, as on a hand-off
/// card; a click on another finished row keeps that one instead. Bring it
/// in brings the kept change into your files and discards the others.
const raceChoice = new Map<string, string>();
const raceBusy = new Set<string>();
function raceTime(ms: number) { const s = Math.max(1, Math.round(ms / 1000)); return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`; }
function raceTests(tests: NonNullable<ToolEntry["race"]>["entries"][number]["tests"]) {
  if (!tests) return "";
  if (!tests.ran) return '<span class="muted">No tests found</span>';
  if (tests.timedOut) return '<span class="bad">✗ Tests timed out</span>';
  const total = tests.passed !== null && tests.failed !== null ? tests.passed + tests.failed : null;
  return tests.ok ? `<span class="ok">✓ ${tests.passed ?? "All"} tests pass</span>` : `<span class="bad">✗ ${tests.failed ?? "Some"}${total ? ` of ${total}` : ""} fail</span>`;
}
function handoffCardsSignature(run: { entries: readonly { type: string }[] }) {
  return run.entries.flatMap((entry) => {
    if (entry.type !== "tool") return [];
    const tool = entry as ToolEntry;
    const ids = tool.race ? tool.race.entries.flatMap((item) => item.handoffId ? [item.handoffId] : []) : tool.handoff ? [tool.handoff.id] : [];
    if (!ids.length) return [];
    return [ids.map((id) => [id, handoffNow.get(id)?.status ?? "", handoffNow.get(id)?.patch !== undefined, handoffOpenFile.get(id) ?? "", handoffBusy.has(id)]),
      tool.race ? [raceChoice.get(tool.race.id) ?? "", raceBusy.has(tool.race.id)] : []];
  });
}
function raceCard(race: NonNullable<ToolEntry["race"]>, running: boolean) {
  const done = race.phase === "done" && !running;
  const ready = race.entries.filter((entry) => entry.status === "ready" && entry.handoffId);
  for (const entry of ready) handoffFetch(entry.handoffId!);
  const live = (entry: (typeof race.entries)[number]) => entry.handoffId ? handoffNow.get(entry.handoffId)?.status ?? entry.status : entry.status;
  const brought = ready.find((entry) => live(entry) === "applied");
  const settled = Boolean(brought) || (ready.length > 0 && ready.every((entry) => live(entry) === "discarded"));
  const keptAgent = brought?.agent ?? raceChoice.get(race.id) ?? race.kept;
  const kept = done ? race.entries.find((entry) => entry.agent === keptAgent && entry.status === "ready") : undefined;
  const busy = raceBusy.has(race.id);
  const name = (agent: string) => CLI_NAMES[agent] ?? agent;
  const faces = (kept ? [kept, ...race.entries.filter((entry) => entry !== kept)] : race.entries)
    .map((entry) => `<span class="agent-face step-face" data-provider="${h(entry.agent)}" aria-hidden="true">${agentFace(entry.agent, !done ? "focus" : entry === kept ? "happy" : entry.status === "failed" || entry.tests?.ok === false ? "stuck" : "calm")}</span>`).join("");
  const head = !done ? `Racing ${race.entries.length} agents on the same change`
    : kept ? `Raced ${race.entries.length} agents · ${brought ? "brought in" : "keeping"} ${name(kept.agent)}'s` : `Raced ${race.entries.length} agents · none to keep`;
  const state = !done ? (race.phase === "checking" ? "Running the tests" : race.phase === "judging" ? "Picking the best" : "Working…")
    : brought ? '<span class="success">Brought in</span>' : settled ? "Discarded" : kept ? "Not in your files yet" : "";
  const rows = race.entries.map((entry) => {
    const face = `<span class="agent-face step-face" data-provider="${h(entry.agent)}" aria-hidden="true">${agentFace(entry.agent, entry === kept ? "happy" : "calm")}</span>`;
    if (entry.now || (!done && entry.status === "working")) return `<div class="rc-row">${face}<b>${h(name(entry.agent))}</b><span class="now">${h(entry.now ? nowWords(entry.now) : "Starting")}</span></div>`;
    if (entry.status === "failed" || !entry.files.length) return `<div class="rc-row">${face}<b>${h(name(entry.agent))}</b><span class="bad" title="${h(entry.error ?? "")}">${entry.status === "failed" ? "Didn't finish" : "Changed nothing"}</span><span></span><span class="t">${raceTime(entry.ms)}</span><span></span></div>`;
    const cells = `${face}<b>${h(name(entry.agent))}</b>${raceTests(entry.tests) || '<span class="muted">Waiting for tests</span>'}<span class="n"><span class="add">+${entry.added}</span> <span class="del">−${entry.removed}</span></span><span class="t">${raceTime(entry.ms)}</span>${entry === kept ? `<span class="kept">${brought ? "In" : "Kept"}</span>` : "<span></span>"}`;
    return done && !settled && entry.handoffId ? btn("race-row", cells, { race: race.id, agent: entry.agent }, `rc-row pick ${entry === kept ? "win" : ""}`, busy) : `<div class="rc-row ${entry === kept ? "win" : ""}">${cells}</div>`;
  }).join("");
  const why = !done ? `<div class="rc-why">Each works in its own copy of the project. When all are done, Demesne runs ${race.command ? `<code>${h(race.command)}</code>` : "the project's tests"} on each and keeps the best.</div>`
    : kept && race.why && kept.agent === race.kept ? `<div class="rc-why"><b>Why ${h(name(kept.agent))}:</b> ${h(race.why)}</div>`
    : kept ? `<div class="rc-why">You picked ${h(name(kept.agent))}'s.</div>` : "";
  const open = kept?.handoffId ? handoffOpenFile.get(kept.handoffId) : undefined;
  const patch = kept?.handoffId ? handoffNow.get(kept.handoffId)?.patch : undefined;
  const files = kept && kept.handoffId ? kept.files.map((file) => btn("handoff-file", `${fileFirst(file.path)}<span class="sp"></span><small><span class="add">+${file.added}</span> <span class="del">−${file.removed}</span></small>`,
    { id: kept.handoffId!, path: file.path }, `ho-file ${open === file.path ? "open" : ""}`) + (open === file.path ? patch !== undefined ? patchFor(patch, file.path) : '<div class="ho-diff muted">Loading…</div>' : "")).join("") : "";
  const actions = !done ? "" : brought ? btn("race-act", `${ICON_UNDO}Undo`, { race: race.id, action: "undo", keep: brought.handoffId!, all: [] }, "ho-btn", busy)
    : settled || !kept ? "" : btn("race-act", "Bring it in", { race: race.id, action: "apply", keep: kept.handoffId!, all: ready.map((entry) => entry.handoffId!) }, "ho-go", busy)
      + btn("handoff-again", "Ask for changes", { id: kept.handoffId!, agent: kept.agent }, "ho-btn", busy)
      + btn("race-act", "Discard all", { race: race.id, action: "discard", keep: "", all: ready.map((entry) => entry.handoffId!) }, "ho-btn quiet", busy)
      + (ready.length > 1 ? '<span class="rc-hint">Click a row to keep another</span>' : "");
  return `<div class="ho-card rc ${done ? "done" : "racing"}" data-race="${h(race.id)}">
    <div class="ho-h"><span class="rc-faces">${faces}</span><b>${h(head)}</b><span class="sp"></span><small>${state}</small></div>
    <div class="rc-rows">${rows}</div>
    ${why}
    ${files ? `<div class="ho-files">${files}</div>` : ""}
    ${actions ? `<div class="ho-actions">${actions}</div>` : ""}
  </div>`;
}

/// A sent message, its big pastes shown folded as they were in the composer.
function requestText(content: string) {
  const { text, refs } = splitMockupRefs(content);
  return splitPastes(text).map((part) => part.kind === "text" ? linkMockups(h(part.text), refs)
    // The parts of a mockup that notes were pinned to (pass 233 A) fold like a paste: the words stay, the markup is one chip.
    : part.kind === "parts" ? `<details class="paste-chip parts-chip"><summary title="What the model gets: each pin's part, spot and markup">${PARTS_ICON}${h(partsLabel(part.text))}</summary><pre>${h(part.text)}</pre></details>`
    : `<details class="paste-chip"><summary title="${h(part.text.split("\n").slice(0, 6).join("\n"))}">${PASTE_ICON}${h(pasteLabel(part.text))}</summary><pre>${h(part.text)}</pre></details>`).join("");
}
const PASTE_ICON = '<span class="pc-ic" aria-hidden="true">TXT</span>';
const PARTS_ICON = '<span class="pc-ic" aria-hidden="true">⌖</span>';
/// The Foundry steps that make or change a page.
const FOUNDRY_WORK = new Set(["foundry_save", "foundry_models", "foundry_edit", "foundry_read", "foundry_try"]);
function runHTML(run: WorkspaceRun, index: number) {
  const rewound = rewoundBy(run);
  if (rewound) return rewindLine(rewound);
  const cut = rewindIn(run);
  if (cut) {
    const at = run.entries.findIndex((entry) => entry.type === "tool" && entry.toolCallId === cut.toolCallId);
    if (at >= 0) run = { ...run, entries: run.entries.slice(0, at + 1) };
  }
  // The plan is the ribbon at the top, never a step row of its own.
  const plan = planOf(tools(run));
  // Foundry works quietly (pass 192 A): once a page is being made, words
  // between its steps are progress talk, and only the answer after the last
  // step shows. The working line says what it is on meanwhile.
  const making = run.entries.findIndex((entry) => entry.type === "tool" && FOUNDRY_WORK.has(entry.name));
  const lastStep = run.entries.findLastIndex((entry) => entry.type === "tool");
  const quiet = new Set(making < 0 ? [] : run.entries.flatMap((entry, at) => entry.type === "assistant" && at > making && at < lastStep ? [entry.id] : []));
  // Foundry trying its own page is its business, never a step row.
  run = { ...run, entries: run.entries.filter((entry) => entry.type !== "tool" || (entry.name !== UPDATE_PLAN && entry.name !== "foundry_try")) };
  const retries = editRetries(tools(run));
  const items = tools(run),
    files = new Set(
      items
        .filter((t) => t.phase === "change" && t.state === "done")
        .flatMap(
          (t) =>
            t.changes?.map((c) => c.path) ?? [
              String(t.input.path ?? t.detail ?? ""),
            ],
        ),
    ).size;
  // Completed traces fold into the receipt. While streaming, show the full
  // latest trace unless the reader explicitly collapses it.
  // A step serving a live page keeps the trace open so its preview shows.
  const live = active(run), fold = run.status === "completed" && !cut && !stepsOpen.has(run.id) && !heldOpen(run.id) && !items.some((tool) => serving(tool));
  let body = plan ? planRibbonHTML(plan, { runId: run.id, live, open: planOpen.has(run.id) }) : "", steps = "";
  // Files sent with the message were read with it (pass 205 A): one line each.
  const sentFiles = run.status === "queued" ? [] : (run.attachments ?? []).filter((one) => one.kind === "file");
  if (sentFiles.length) body += `<div class="steps file-reads">${sentFiles.map((file) => `<div class="tool-row file-read">${stepIconFor("read")}<span class="verb">Read</span><code class="target"><span class="name">${h(file.filename)}</span></code><span class="sp"></span><small class="meta"><span class="success">✓</span> ${file.size != null ? h(sizeWord(file.size)) : ""}</small></div>`).join("")}</div>`;
  const flush = () => { if (steps) { body += `<div class="steps">${steps}</div>`; steps = ""; } };
  for (let i = 0; i < run.entries.length; i++) {
    const entry = run.entries[i]!,
      key = `${run.id}:${entry.id}`;
    if (entry.type === "tool") {
      const retry = retries.get(entry.id);
      if (retry) {
        if (retry.attempts[0] === entry) steps += retryRow(run, retry);
        continue;
      }
    }
    if (entry.type === "assistant") {
      if (quiet.has(entry.id)) continue;
      flush();
      body += `<div class="answer"><span class="answer-mark" aria-hidden="true"><svg viewBox="0 0 100 100"><use href="#demesne-mark"/></svg></span><div class="markdown" data-answer="${h(run.id)}" data-entry="${entry.id}"></div></div>`;
    }
    if (fold && (entry.type === "reasoning" || entry.type === "tool")) {
      // Folded steps keep their trees: a commit or merge stays drawn.
      if (entry.type === "tool" && entry.repo && entry.state === "done") { flush(); body += repoSlot(entry); }
      // So do lessons that came back: they say why the model did what it did.
      if (entry.type === "tool" && entry.lessons?.length && entry.state === "done") { flush(); body += `<div class="steps">${lessonLines(entry)}</div>`; }
      if (entry.type === "tool" && entry.name === "start_threads" && entry.state === "done") { flush(); body += threadsSlot(entry); }
      if (entry.type === "tool" && entry.race) { flush(); body += raceCard(entry.race, entry.state === "running"); }
      else if (entry.type === "tool" && entry.handoff) { flush(); body += handoffCard(entry.handoff); }
      // Who this turn asked stays in sight, with how many have answered.
      if (entry.type === "tool" && firstSend(run, entry)) { flush(); body += `<div class="steps">${askStep(run)}</div>`; }
      // So does a research line: the work behind the report.
      if (entry.type === "tool" && entry.name === "research") { flush(); body += `<div class="steps">${researchStep(run, entry)}</div>`; }
      if (entry.type === "tool" && hasFileEdit(entry) && fileEditsOpen.has(key)) { flush(); body += fileEditSlot(entry); }
      continue;
    }
    // Thinking is never shown: like frontier apps, the working line says what it is about while it runs.
    if (entry.type === "tool") {
      // Theme questions stand together; otherwise finished reads, edits and
      // writes up to the next command (or the step running now) are one
      // line, "Changed 9 files · 2 new · read 7 · live.ts, host.ts".
      let j = i + 1;
      while (j < run.entries.length && run.entries[j]!.type === "tool" && !retries.has(run.entries[j]!.id)) j++;
      const group = run.entries.slice(i, j) as ToolEntry[];
      const themed: ToolEntry[] = [];
      if (run.kind === "themefy") for (const tool of group) { if (tool.phase === "inspect" && tool.state === "done" && !tool.waiting && tool.name !== "subagent") themed.push(tool); else break; }
      if (themed.length >= 3) {
        const sum = themed.reduce((n, t) => n + (t.durationMs ?? 0), 0);
        const summary = `Theme questions · ${themed.filter((tool) => tool.name === "ask_user").length}${themed.some((tool) => tool.name === "apply_theme" && tool.state === "done") ? " · palette applied" : ""}`;
        steps += `<details class="explored" data-detail="${key}"${detailsOpen.has(key) ? " open" : ""}><summary>${stepIcon(themed[0]!)}<span class="verb">${h(summary)}</span><span class="sp"></span><small class="meta">${duration(sum)}</small></summary><div>${themed.map((tool) => toolRow(run, tool)).join("")}</div></details>`;
        i += themed.length - 1;
        continue;
      }
      for (const part of stretches(group, 2, cleanLook)) {
        if (part.kind === "one" && part.tool.name === "start_threads" && part.tool.state === "done") { flush(); body += threadsSlot(part.tool); continue; }
        if (part.kind === "one") { steps += toolRow(run, part.tool); continue; }
        if (part.kind === "looks") {
          // Page checks in a row (pass 271): one line, every picture in one strip.
          const look = pageLookGroup(part.tools, lookPicture), lookKey = `${run.id}:${part.tools[0]!.id}`;
          // Opened side by side (pass 272): while any still open, one running row says how many are done.
          const lookMeta = look.running ? spinner() : `<span class="success">✓</span> ${duration(look.durationMs)}`;
          steps += `<details class="explored stretch look-group${look.running ? " running" : ""}" data-detail="${lookKey}"${detailsOpen.has(lookKey) ? " open" : ""}><summary>${stepIcon(part.tools[0]!)}<span class="verb">${h(look.verb)}</span>${look.files ? `<span class="files">${h(look.files)}</span>` : ""}${look.below ? CHEVRON : ""}<span class="sp"></span><small class="meta">${lookMeta}</small></summary><div>${look.below}</div></details>`;
          continue;
        }
        const words = stretchWords(part.tools, (tool) => totals(run, tool as ToolEntry)), first = part.tools[0]!, stretchKey = `${run.id}:${first.id}`;
        const meta = words.changed ? counts(words) : `<span class="success">✓</span> ${duration(words.durationMs)}`;
        steps += `<details class="explored stretch" data-detail="${stretchKey}"${detailsOpen.has(stretchKey) ? " open" : ""}><summary>${stepIconFor(words.changed ? "edit" : "read")}<span class="verb">${h(words.verb)}</span>${words.files ? `<span class="files">${h(words.files)}</span>` : ""}${CHEVRON}<span class="sp"></span><small class="meta">${meta}</small></summary><div>${part.tools.map((tool) => toolRow(run, tool)).join("")}</div></details>`;
      }
      i = j - 1;
    }
    if (entry.type === "notice" && !entry.closesTurn) {
      if (entry.steer) { steps += steerLine(entry.text); continue; }
      if (entry.quiet) { steps += `<div class="tool-row switch">${ICON_SWITCH}<span class="verb">${h(entry.text)}</span></div>`; continue; }
      flush();
      body += `<div class="system-band"><b>system</b><span>${h(entry.text)}</span></div>`;
    }
  }
  // Words you sent that the model hasn't read yet wait at the end of the guide.
  if (live && run.id === state!.activeTurnId) for (const steer of state!.steers ?? []) steps += steerLine(steer.text, true);
  steps += parkedLines(run);
  flush();
  const receipt = run.receipt,
    checks = lastChecks(items),
    passed =
      checks.length > 0 &&
      checks.every((tool) => tool.state === "done" && tool.exitCode === 0),
    failed = checks.some(
      (tool) => tool.state === "failed" || tool.state === "denied",
    ),
    stopped = checks.some((tool) => tool.state === "stopped");
  // One receipt line: what changed, the checks, the steps behind it, the
  // time, and the model only when it isn't the one in the composer.
  let footer = "";
  if (cut) footer = rewindLine(cut);
  else if (!active(run)) {
    const closed = run.entries.findLast(
      (e) => e.type === "notice" && e.closesTurn,
    );
    const error =
      run.status === "failed"
        ? run.entries.some((e) => e.type === "assistant") ? closed?.type === "notice" ? closed.text : "Failed"
          : `${(closed?.type === "notice" ? closed.text : "Failed").replace(/\.$/, "")} · no final response`
        : ["cancelled", "interrupted"].includes(run.status)
          ? stoppedWords(run, items.filter((t) => t.state === "stopped" && t.name === "run_command").length, closed?.type === "notice" ? closed.text : "")
          : "";
    const changed = items.filter((t) => t.phase === "change" && t.state === "done");
    const paths = [...new Set(changed.flatMap((t) => t.changes?.map((c) => c.path) ?? [String(t.input.path ?? t.detail ?? "")]))];
    const total = changed.reduce((sum, t) => { const each = totals(run, t); return { added: sum.added + each.added, removed: sum.removed + each.removed }; }, { added: 0, removed: 0 });
    // The threads it started stay in view when the steps are folded: nothing of theirs unfolds.
    const steps = items.filter((tool) => !UNSHOWN_TOOLS.has(tool.name) && !(tool.name === "start_threads" && tool.state === "done")).length;
    const model = answeredBy(receipt?.model ?? "");
    const speed = receipt?.tokensPerSecond ? `${Math.round(receipt.tokensPerSecond)} tok/s` : "";
    // "model · 1.7s · 38 tok/s", then what changed, the checks, the steps.
    const parts = [
      error ? `<span class="${run.status === "failed" ? "danger" : ""}">${h(error)}</span>` : "",
      [model ? h(model) : "", receipt?.durationMs != null ? duration(receipt.durationMs) : "", speed].filter(Boolean).join(" · "),
      files ? btn("review-turn", `${files === 1 ? "1 file changed" : `${files} files changed`} ${counts(total)}${CHEVRON}`, { id: run.id }, `receipt-files${reviewOpen.has(run.id) ? " open" : ""}`).replace("<button ", `<button aria-expanded="${reviewOpen.has(run.id)}" title="${h(paths.join("\n"))}" `) : "",
      checks.length ? `<span class="receipt-checks ${passed ? "success" : failed ? "danger" : ""}" title="${h(checks.map((check) => check.detail ?? check.name).join("\n"))}">${passed ? "checks passed" : failed ? "checks failed" : stopped ? "checks stopped" : "checks unknown"}</span>` : "",
      run.status === "completed" && steps
        ? btn("toggle-steps", fold ? `${steps} step${steps === 1 ? "" : "s"}` : "hide steps", { id: run.id }, "receipt-steps") + (fold ? receiptShots(run) : "")
        : "",
      receipt?.mode === "Plan" || run.planOnly ? "plan" : "",
      mailReply(run),
      versionArrows(run),
    ].filter(Boolean);
    const answered = run.entries.some((e) => e.type === "assistant");
    const actions = [
      answered ? btn("copy-answer", `${ICON_COPY}Copy`, { id: run.id }, "receipt-action copy-answer") : "",
      files && !state!.activeTurnId ? btn("undo-turn", `${ICON_UNDO}Undo changes`, { id: run.id }, "receipt-action") : "",
      replayableSteps(run).length >= 2 ? btn("browser-replay", `${ICON_REPLAY}Replay browser`, { id: run.id }, "receipt-action").replace("<button ", '<button title="Play the browser steps back, one picture a step" ') : "",
      canAskAgain(run, files) ? btn("ask-again", `${ICON_AGAIN}${otherModel(run) ? `Ask again on ${h(otherModel(run))}` : "Ask again"}`, { turnId: run.id }, "receipt-action ask-again").replace("<button ", '<button title="Ask the same thing again; the answers share this spot with ‹ › to compare" ') : "",
    ].filter(Boolean).join("");
    // A turn that only answered needs no receipt: its time is on the ask.
    const bare = run.status === "completed" && !files && !checks.length && !steps && !(receipt?.mode === "Plan" || run.planOnly) && !model && !mailReply(run) && !versionArrows(run);
    footer = bare ? "" : `<div class="turn-receipt">${parts.map((part) => `<span>${part}</span>`).join("")}${actions ? `<span class="receipt-actions">${actions}</span>` : ""}</div>`;
  }
  const trail = "";
  const answered = run.entries.some((e) => e.type === "assistant");
  const asks = `<span class="ask-actions">${btn("edit-ask", "edit", { id: run.id })}${live || state!.activeTurnId ? "" : btn("retry-ask", "retry", { id: run.id })}${canRewind(run) ? btn("rewind", "rewind", { turnId: run.id }).replace("<button ", '<button title="Put the files and the chat back to just before this message" ') : ""}</span>`;
  const queued = live && state!.queue.trim() ? `<div class="next-line"><span class="next-label">NEXT</span><span class="next-text">${h(state!.queue.trim())}</span>${btn("queue-action", "edit", { action: "edit" })}${btn("queue-action", "send now", { action: "now" })}${btn("queue-action", "×", { action: "drop" }, "next-drop")}</div>` : "";
  const attached = run.attachments?.length
    ? `<div class="request-att">${run.attachments.map((image) => image.kind === "file" ? fileChipHTML(image, { small: true }) : attachmentPreviews.has(image.id)
      ? `<img src="${attachmentPreviews.get(image.id)}" alt="${h(image.filename)}" title="${h(image.filename)}">`
      : `<span class="att-name" title="${h(`${image.width}×${image.height}`)}">${h(image.filename)}</span>`).join("")}</div>` : "";
  const request = answerAsked(run) ?? mailRequest(run) ?? threadReport(run) ?? threadNoted(run) ?? threadAsked(run) ?? routineAsked(run) ?? `${attached}<div class="request"><span class="text">${requestText(run.content)}</span><span class="request-meta">${asks}<time>${clock(run.createdAt).slice(0, 5)}</time></span></div>`;
  const review = reviewOpen.has(run.id) && !live ? reviewHTML(run.id) : "";
  const day = assistantDay(run, index);
  return `${day ? `<div class="day-line"><span>${h(day)}</span></div>` : ""}${request}<div class="response ${live ? "running" : run.status === "failed" ? "failed" : ""}">${body}${trail}${footer}${review}</div>${queued}`;
}
/// The model that answered, by the name the composer and the picker give it.
/// A turn no model answered (compacting with nothing to compact) has none.
function answeredBy(id: string) {
  if (!id || id === "Model not recorded") return "";
  return agentWords(id) ?? modelWords({ id, displayName: models.find((item) => sameModel(item.id, id))?.displayName ?? (sameModel(state!.model.id, id) ? state!.model.displayName : null) });
}
/// Why a turn that didn't finish stopped: you stopped it, or Demesne did.
function stoppedWords(run: WorkspaceRun, commands: number, said: string) {
  if (run.status === "interrupted") return said && !/\bdaemon\b/i.test(said) ? said : "Demesne closed before this finished";
  return `Stopped by you${commands ? ` · ${commands} command${commands === 1 ? "" : "s"} interrupted` : ""}`;
}
/// The turn's changed files under its receipt: a header line per file, its
/// changes with a little context, and the notes left on its lines.
function reviewHTML(runId: string) {
  const files = reviewFiles.get(runId);
  if (!files || files === "loading") return '<div class="turn-review"><p class="rv-status">Loading the changes…</p></div>';
  if (!Array.isArray(files)) return `<div class="turn-review"><p class="rv-status danger">Couldn’t load the changes: ${h(files.error)}</p></div>`;
  if (!files.length) return '<div class="turn-review"><p class="rv-status">These changes are no longer in the files.</p></div>';
  const blocks = files.map((file) => {
    const lines = reviewRows(file.rows).map((row) => {
      if (row.kind === "gap") return `<div class="rv-gap">${h(row.text)}</div>`;
      const side = row.kind === "removed" ? "old" : "new", line = (side === "old" ? row.old : row.next) ?? 0;
      const key = noteKey(file.path, side, line), note = diffNotes.get(key);
      const editing = noteEditing?.runId === runId && noteKey(noteEditing.path, noteEditing.side, noteEditing.line) === key;
      const args = { id: runId, path: file.path, side, line };
      const mark = row.kind === "added" ? "+" : row.kind === "removed" ? "−" : "";
      const cell = btn("note-line", `<span class="no">${line}</span><span class="mk">${mark}</span><span class="code">${h(row.text) || " "}</span>`, args, `rv-l ${row.kind === "added" ? "ad" : row.kind === "removed" ? "rm" : ""}${note ? " noted" : ""}`).replace("<button ", `<button title="Leave a note on line ${line}" `);
      const noteRow = editing
        ? `<div class="rv-note editing"><input id="rv-note-input" value="${h(noteDraft)}" aria-label="Note on line ${line}" placeholder="Note on line ${line} · Enter to keep, Esc to drop" autocomplete="off" spellcheck="true"></div>`
        : note ? btn("note-line", h(note.text), args, "rv-note").replace("<button ", '<button title="Edit this note" ') : "";
      return cell + noteRow;
    }).join("");
    return `<div class="rv-file"><div class="rv-head"><code>${h(file.path)}</code>${file.added ? `<span class="add">+${file.added}</span>` : ""}${file.removed ? `<span class="del">−${file.removed}</span>` : ""}${file.created ? '<span class="rv-new">new</span>' : ""}</div><div class="rv-diff">${lines || '<div class="rv-gap">no change</div>'}</div></div>`;
  });
  return `<div class="turn-review">${blocks.join("")}</div>`;
}
async function toggleReview(runId: string) {
  if (reviewOpen.delete(runId)) {
    if (noteEditing?.runId === runId) noteEditing = null;
    reviewVersion++;
    return renderConversation();
  }
  reviewOpen.add(runId);
  reviewFiles.set(runId, "loading");
  reviewVersion++;
  renderConversation();
  try {
    const review = await api("changes", { scope: "turn", turnId: runId }) as { files: { path: string; rows: ReviewFile["rows"]; added: number; removed: number; beforeExists?: boolean }[] };
    reviewFiles.set(runId, review.files.map((file) => ({ path: file.path, rows: file.rows, added: file.added, removed: file.removed, created: file.beforeExists === false })));
  } catch (error) {
    reviewFiles.set(runId, { error: error instanceof Error ? error.message : String(error) });
  }
  reviewVersion++;
  renderConversation();
}
function editNote(runId: string, path: string, side: "old" | "new", line: number) {
  if (noteEditing) saveNote();
  noteEditing = { runId, path, side, line };
  noteDraft = diffNotes.get(noteKey(path, side, line))?.text ?? "";
  reviewVersion++;
  renderConversation();
  const input = document.getElementById("rv-note-input") as HTMLInputElement | null;
  input?.focus({ preventScroll: true });
  input?.setSelectionRange(input.value.length, input.value.length);
}
/// Enter or leaving the field keeps the note; an empty note removes it.
function saveNote(keep = true) {
  if (!noteEditing) return;
  const { path, side, line } = noteEditing, key = noteKey(path, side, line);
  noteEditing = null;
  if (keep && noteDraft.trim()) diffNotes.set(key, { path, side, line, text: noteDraft.trim() });
  else if (keep) diffNotes.delete(key);
  noteDraft = "";
  reviewVersion++;
  renderConversation();
  renderComposer();
}
const ICON_MAIL = '<svg class="ico mail-mark" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>';
/// Mail from another agent sits where a typed ask sits, since it is one, but
/// its bubble takes the accent surface and opens with who sent it and what
/// kind of message it is, so a scroll never mistakes it for your words. It
/// has no edit or retry: the words are the sender's.
/// Threads (pass 232). Under the reply that started threads sits one quiet
/// line of what it started (filled in by renderThreads, so its rings stay
/// live without repainting the turn); a thread reporting back is one quiet line.
function threadsSlot(tool: ToolEntry) {
  const titles = (Array.isArray(tool.input.threads) ? tool.input.threads : []).map((item) => String((item as { title?: unknown } | null)?.title ?? "").trim()).filter(Boolean);
  return `<div class="tr-begun" data-threads data-titles="${h(JSON.stringify(titles))}" data-at="${Number(tool.startedAt) || 0}"></div>`;
}
function threadReport(run: WorkspaceRun): string | null {
  const report = parseThreadReport(run.content);
  return report ? threadReportHTML(report, clock(run.createdAt).slice(0, 5)) : null;
}
/// A thread's own chat opens on its brief, not on the long prompt it was given.
/// A turn an orchestrator's note started in its thread: the purpose is the
/// heading, the note sits under it.
function threadNoted(run: WorkspaceRun): string | null {
  const note = parseThreadNote(run.content);
  if (!note) return null;
  return `<div class="request mail thread-note"><span class="mail-from"><span class="mail-kind">Orchestrator</span><span class="tn-purpose">${h(note.purpose)}</span></span><span class="text">${requestText(note.text)}</span><span class="request-meta"><time>${clock(run.createdAt).slice(0, 5)}</time></span></div>`;
}
function threadAsked(run: WorkspaceRun): string | null {
  if (!run.content.startsWith("You're one of the threads an orchestrator chat split")) return null;
  const branch = /on branch (\S+),/.exec(run.content)?.[1];
  const fix = state?.threads.list.find((item) => item.branch === branch) ?? null;
  return threadBriefHTML(fix, run.content, fix?.from ? { id: fix.from, title: chatTitle(fix.from) } : null);
}
function mailRequest(run: WorkspaceRun): string | null {
  const mail = parseMailTurn(run.content);
  if (!mail) return null;
  const senders = mail.messages.map((message) => message.from.replace(/^[^@]*@/, "")).filter(Boolean);
  const lines = mail.messages.map((message) =>
    `<span class="mail-from">${ICON_MAIL}<code class="mail-address" title="${h(message.from || "unknown sender")}">${h(message.from || "unknown sender")}</code><span class="mail-kind" title="${message.authority === "owner" ? "relayed by your own agent" : "from another agent"}">${h(message.performative)}${message.authority === "owner" ? " · owner" : ""}</span></span><span class="text">${h(message.text)}</span>`);
  for (const pair of mail.pairRequests) lines.push(`<span class="mail-from">${ICON_MAIL}<code class="mail-address">${h(pair.requester)}</code><span class="mail-kind">pairing</span></span><span class="text">${h(pair.node)} asks to pair with this machine.</span>`);
  return `<div class="request mail" title="Heartbeat mail to ${h(mail.address)}">${lines.join("")}<span class="request-meta"><time>${clock(run.createdAt).slice(0, 5)}</time></span></div>`;
}
/// Words you sent mid-turn: one line on the guide where the model read them,
/// faint with "on its way" until it does.
function steerLine(text: string, pending = false): string {
  // An orchestrator's note to its thread: who it is from and what for, then
  // the note itself, a few lines at most.
  const note = parseThreadNote(text);
  if (note) return `<div class="tool-row steer note"><span class="steer-mark">↳</span><span class="verb" title="${h(note.text)}"><span class="tn-who">Orchestrator</span>${h(note.purpose)}</span></div>${note.text ? `<div class="tn-text" title="${h(note.text)}">${h(note.text)}</div>` : ""}`;
  return `<div class="tool-row steer${pending ? " pending" : ""}"><span class="steer-mark">↳</span><span class="verb" title="${h(text)}">you: ${h(text)}</span>${pending ? '<small class="meta">on its way</small>' : ""}</div>`;
}

/// What a routine asked in the assistant's chat is the routine's, not yours:
/// one quiet line with its time and name, and "↗ phone" when its answer
/// goes to your phone.
function routineAsked(run: WorkspaceRun): string | null {
  if (!run.fromRoutine) return null;
  const phone = state?.assistant?.phone ? '<span class="ra-phone" title="Its answer goes to your phone">↗ phone</span>' : "";
  return `<div class="routine-asked" title="${h(run.content)}"><time>${clock(run.createdAt).slice(0, 5)}</time><b>${h(run.fromRoutine)}</b>${phone}</div>`;
}
/// In the assistant's chat, the first turn of each day says which day.
function assistantDay(run: WorkspaceRun, index: number): string {
  return inAssistant() ? dayLine(run.createdAt, state!.runs[index - 1]?.createdAt) : "";
}
/// "replied to claude@macbook": where a mail turn's answer went, for its
/// receipt. A send that answers nobody in particular still counts.
function mailReply(run: WorkspaceRun): string {
  const sent = run.entries.filter((entry): entry is ToolEntry => entry.type === "tool" && entry.name === "heartbeat" && entry.input.action === "send" && entry.state === "done");
  const to = [...new Set(sent.map((tool) => String(tool.input.to ?? "").replace(/\/[^/]*$/, "")).filter(Boolean))];
  return to.length ? `replied to <span class="mail-address">${h(to.join(", "))}</span>` : "";
}
/** Whole seconds since a moment, for clocks that tick in place. */
const elapsed = (since: string) => {
  const seconds = Math.max(0, Math.floor((Date.now() - Date.parse(since)) / 1000));
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
};
/** Text deltas keep the response shell, tool rows and finished Markdown blocks.
 * Structural transitions (tools, fold/unfold, receipts) rebuild only the shell
 * and move the existing Markdown nodes into it. Reasoning has no transcript
 * row: only the working line consumes it. */
function patchStream(
  saved: NonNullable<ReturnType<typeof runNodes.get>>,
  run: WorkspaceRun,
): "working-line" | "patched" | "rebuild" {
  const before = saved.run;
  if (
    !before ||
    before.status !== run.status ||
    before.content !== run.content ||
    before.entries.length > run.entries.length ||
    before.receipt !== run.receipt
  )
    return "rebuild";
  let reasoning = false, visible = false;
  for (let i = 0; i < run.entries.length; i++) {
    const entry = run.entries[i]!, previous = before.entries[i];
    if (entry === previous) continue;
    // A thought may first appear at the tail, or grow at its existing slot.
    // Never skip a change in visible entry order or a completed turn's receipt.
    if (run.status === "running" && entry.type === "reasoning" && (!previous || (previous.type === "reasoning" && entry.id === previous.id))) {
      reasoning = true;
      continue;
    }
    visible = true;
    if (!previous) return "rebuild";
    if (draftOnly(entry, previous) || runningRowOnly(entry, previous, run.id)) continue;
    if (
      entry.type !== "assistant" ||
      previous.type !== "assistant" ||
      entry.id !== previous.id ||
      entry.at !== previous.at ||
      entry.streaming !== previous.streaming ||
      entry.receipt !== previous.receipt ||
      !saved.views.has(entry.id)
    )
      return "rebuild";
  }
  if (reasoning && !visible) return "working-line";
  for (let i = 0; i < run.entries.length; i++) {
    const entry = run.entries[i]!;
    if (entry !== before.entries[i] && entry.type === "assistant")
      saved.views.get(entry.id)!.update(splitNextPrompt(entry.raw).text, run.status === "running");
    else if (entry !== before.entries[i] && entry.type === "tool" && !patchDraftRow(saved.content, run, entry)) return "rebuild";
  }
  return "patched";
}
/// A step the model is still writing changes with every few characters;
/// only its words change, so the turn isn't rebuilt (which flickered).
function draftOnly(entry: WorkspaceRun["entries"][number], previous: WorkspaceRun["entries"][number]) {
  return entry.type === "tool" && previous.type === "tool" && entry.id === previous.id && entry.name === previous.name &&
    Boolean(entry.drafting) && Boolean(previous.drafting) && entry.state === previous.state && !entry.waiting && !previous.waiting;
}
// Closed running rows can update progress without detaching the answer text.
// Open folds and structural changes still take the full rendering path.
function runningRowOnly(entry: WorkspaceRun["entries"][number], previous: WorkspaceRun["entries"][number], runId: string) {
  return entry.type === "tool" && previous.type === "tool" && entry.id === previous.id && entry.name === previous.name &&
    entry.phase === previous.phase && entry.state === "running" && previous.state === "running" &&
    !entry.drafting && !previous.drafting && !entry.waiting && !previous.waiting && !entry.repo && !previous.repo && !entry.lessons && !previous.lessons &&
    // A sub-agent's guide grows in place when open (patchAgentLines).
    (isAgentStep(entry) || !stepOpen.has(`${runId}:${entry.id}`));
}
function patchDraftRow(content: HTMLElement, run: WorkspaceRun, tool: ToolEntry) {
  if (editRetries(tools(run)).has(tool.id)) return false;
  if (tool.name === "subagent" && !tool.drafting) return patchCrew(content, run, tool);
  const args = JSON.stringify({ runId: run.id, id: tool.id });
  const row = [...content.querySelectorAll<HTMLButtonElement>("button.tool-row")].find((node) => node.dataset.args === args);
  if (!row) return !toolRow(run, tool);
  const next = document.createElement("template");
  next.innerHTML = toolRow(run, tool);
  const fresh = next.content.querySelector<HTMLButtonElement>("button.tool-row");
  // A running sub-agent also has the line under its row: what it's on now,
  // or its own guide when open. Those are patched in place too.
  const extras = [...next.content.children].slice(1);
  if (!fresh || next.content.firstElementChild !== fresh || (extras.length && (!isAgentStep(tool) || extras.some((node) => !node.matches(".agent-now, .agent-steps"))))) return false;
  if (isAgentStep(tool)) patchAgentLines(row, extras as HTMLElement[]);
  // Read before the swap below, which moves the fresh target into the row.
  const title = fresh.querySelector(".target")?.getAttribute("title") ?? "";
  // The shining verb keeps running; only the words that changed are swapped.
  for (const part of [".verb", ".target", ".meta"]) {
    const was = row.querySelector(part), now = fresh.querySelector(part);
    if (!was || !now) return false;
    // (A shine's phase follows the clock, so the verb compares by its words.)
    if (part === ".verb" ? was.textContent !== now.textContent : was.innerHTML !== now.innerHTML) was.replaceWith(now);
  }
  row.querySelector(".target")?.setAttribute("title", title);
  for (const attr of [...row.attributes]) if (!fresh.hasAttribute(attr.name)) row.removeAttribute(attr.name);
  for (const attr of [...fresh.attributes]) if (row.getAttribute(attr.name) !== attr.value) row.setAttribute(attr.name, attr.value);
  return true;
}
/// Under a working sub-agent's row: its "now" line, or its guide when open.
/// Each step changes only the lines that changed, so the turn never redraws
/// (it flickered on every step) and the last line keeps shining.
function patchAgentLines(row: HTMLElement, fresh: HTMLElement[]) {
  const kinds = [".agent-now", ".agent-steps"];
  let at: Element = row;
  for (const kind of kinds) {
    const was = at.nextElementSibling?.matches(kind) ? at.nextElementSibling as HTMLElement : null;
    const now = fresh.find((node) => node.matches(kind));
    if (was && now) { syncChildren(was, now); at = was; }
    else if (now) { at.after(now); at = now; }
    else if (was) was.remove();
  }
}
/// The shine's phase follows the clock, so lines compare without it.
const steadyHTML = (node: Element) => node.outerHTML.replace(/ style="animation-delay:-\d+ms"/g, "");
function syncChildren(was: HTMLElement, now: HTMLElement) {
  if (!was.children.length && !now.children.length) { if (was.textContent !== now.textContent) was.textContent = now.textContent; return; }
  const old = [...was.children], next = [...now.children];
  next.forEach((node, i) => {
    const before = old[i];
    if (!before) was.append(node);
    else if (steadyHTML(before) !== steadyHTML(node)) before.replaceWith(node);
  });
  for (const node of old.slice(next.length)) node.remove();
}
// Attach the new shell before moving retained answers. Chromium's state-
// preserving move keeps streaming text animations alive through tool boundaries.
/// Brings `old` to look like `fresh` while keeping its nodes, so what moves
/// in it (a transition, a running animation) carries on instead of starting
/// over. Children are matched by position; a different shape is swapped.
function morph(old: Element, fresh: Element) {
  for (const attr of [...old.attributes]) if (!fresh.hasAttribute(attr.name)) old.removeAttribute(attr.name);
  for (const attr of [...fresh.attributes]) if (old.getAttribute(attr.name) !== attr.value) old.setAttribute(attr.name, attr.value);
  const was = [...old.childNodes], now = [...fresh.childNodes];
  const same = was.length === now.length && was.every((node, i) => node.nodeType === now[i]!.nodeType && (node.nodeType !== Node.ELEMENT_NODE || (node as Element).tagName === (now[i] as Element).tagName));
  if (!same) { old.replaceChildren(...now); return; }
  was.forEach((node, i) => {
    const next = now[i]!;
    if (node.nodeType === Node.ELEMENT_NODE) morph(node as Element, next as Element);
    else if (node.nodeValue !== next.nodeValue) node.nodeValue = next.nodeValue;
  });
}
/// What an open step shows, keyed by the step it belongs to.
const foldKey = (fold: Element) => (fold.previousElementSibling as HTMLElement | null)?.dataset.args ?? "";
function replaceTurnShell(content: HTMLElement, fragment: DocumentFragment, retained: Array<[HTMLElement, HTMLElement]>) {
  // The checklist ribbon is the same element from step to step and into its
  // pill: its line fills and its light keeps moving instead of being drawn
  // anew (it stuttered), its name rolls, and it shrinks when the turn ends.
  const ribbon = content.querySelector(".plan-ribbon"), freshRibbon = fragment.querySelector(".plan-ribbon");
  let ribbonWas: ReturnType<typeof planLook> | null = null;
  if (ribbon && freshRibbon) {
    ribbonWas = planLook(ribbon);
    morph(ribbon, freshRibbon);
    retained = [...retained, [freshRibbon as HTMLElement, ribbon as HTMLElement]];
  }
  // A step that was already open doesn't fade in again.
  const shown = new Set([...content.querySelectorAll(".step-fold")].map(foldKey));
  for (const fold of fragment.querySelectorAll<HTMLElement>(".step-fold")) if (shown.has(foldKey(fold))) fold.classList.add("steady");
  // The new shell is laid over the one on screen: rows, folds, previews and
  // pictures that are still there keep their nodes, and only what changed is
  // touched. Building it afresh and swapping it in flashed the see-through
  // window for a frame on every step, reloaded previews and thumbnails, and
  // replayed what fades in.
  // Edits and commit trees are live views placed after this; never written over.
  const slots = new Map(retained), keep = new Set<HTMLElement>([...retained.map(([, element]) => element), ...[...fileEditViews.values(), ...repoViews.values()].map((view) => view.element)]);
  reconcileChildren(content, [...fragment.childNodes], slots, keep);
  // A move into a parent the page has not styled yet starts whatever is
  // moving in the element over. Reading the new parent's style first lets
  // the ribbon's light, shine and fills carry on through the move.
  if (ribbon && ribbonWas && ribbon.parentElement) void getComputedStyle(ribbon.parentElement).display;
  // Slots inside parts that were new: their answers go in where they stand.
  for (const [slot, element] of retained) if (slot.isConnected) { placeAt(slot.parentNode!, element, slot); slot.remove(); }
  if (ribbon && ribbonWas) planMoved(ribbon, ribbonWas);
}
/// What a node is, for laying a new shell over the old: the step, entry,
/// fold or preview it belongs to, else its tag and first class.
function shellKey(node: Node) {
  if (node.nodeType !== Node.ELEMENT_NODE) return `#${node.nodeType}`;
  const element = node as HTMLElement, data = element.dataset;
  if (data.entry !== undefined) return `entry:${data.entry}`;
  if (data.preview !== undefined) return `preview:${data.preview}`;
  if (data.fileEdit !== undefined) return `edit:${data.fileEdit}`;
  if (data.repoFlow !== undefined) return `repo:${data.repoFlow}`;
  if (data.detail !== undefined) return `detail:${data.detail}`;
  if (data.args !== undefined) return `args:${element.tagName}:${data.action ?? ""}:${data.args}`;
  if (element.id) return `id:${element.id}`;
  return `${element.tagName}.${element.classList[0] ?? ""}`;
}
function placeAt(parent: Node, node: Node, before: Node | null) {
  if (node === before || (node.parentNode === parent && node.nextSibling === before)) return;
  const move = (parent as ParentNode & { moveBefore?: (node: Node, child: Node | null) => void }).moveBefore;
  if (node.isConnected && parent.isConnected && move) {
    try { move.call(parent, node, before); return; } catch { /* falls back to a plain insert */ }
  }
  parent.insertBefore(node, before);
}
/// Makes `parent`'s children match `fresh`, keeping every old node that has a
/// match (in order) and changing it in place. `slots` are stand-ins in the new
/// shell for live parts kept as they are (answers, the checklist).
function reconcileChildren(parent: Node, fresh: ChildNode[], slots: Map<HTMLElement, HTMLElement>, keep: Set<HTMLElement>) {
  const old = [...parent.childNodes], used = new Set<Node>();
  let from = 0;
  fresh.forEach((next, index) => {
    let node: Node = next;
    const live = next.nodeType === Node.ELEMENT_NODE ? slots.get(next as HTMLElement) : undefined;
    if (live) { node = live; slots.delete(next as HTMLElement); used.add(live); }
    else {
      const key = shellKey(next);
      let match = -1;
      for (let i = from; i < old.length; i++) {
        const candidate = old[i]!;
        if (!used.has(candidate) && !keep.has(candidate as HTMLElement) && shellKey(candidate) === key) { match = i; break; }
      }
      if (match >= 0) {
        const was = old[match]!;
        used.add(was); from = match + 1;
        morphNode(was, next, slots, keep);
        node = was;
      }
    }
    placeAt(parent, node, parent.childNodes[index] ?? null);
  });
  while (parent.childNodes.length > fresh.length) parent.lastChild!.remove();
}
function morphNode(was: Node, now: Node, slots: Map<HTMLElement, HTMLElement>, keep: Set<HTMLElement>) {
  if (was.nodeType !== Node.ELEMENT_NODE) { if (was.nodeValue !== now.nodeValue) was.nodeValue = now.nodeValue; return; }
  const old = was as Element, fresh = now as Element;
  for (const attr of [...old.attributes]) if (!fresh.hasAttribute(attr.name)) old.removeAttribute(attr.name);
  for (const attr of [...fresh.attributes]) if (old.getAttribute(attr.name) !== attr.value) old.setAttribute(attr.name, attr.value);
  // Nothing to compare inside a frame or a picture: its source is its content.
  if (old instanceof HTMLIFrameElement || old instanceof HTMLImageElement) return;
  reconcileChildren(old, [...fresh.childNodes], slots, keep);
}
/// An open checklist longer than it shows scrolls to the step it is on.
function planInView() {
  for (const list of document.querySelectorAll<HTMLElement>(".plan-ribbon.open .pr-list")) {
    const row = list.querySelector<HTMLElement>(".pr-row.n") ?? list.querySelector<HTMLElement>(".pr-row:not(.d)");
    if (row && list.scrollHeight > list.clientHeight) list.scrollTop = Math.max(0, row.offsetTop - list.clientHeight / 2);
  }
}
function revealCompactedTurn(id: string) {
  if (!state?.checkpoint) return;
  const compacted = compactedConversation(state.runs, state.checkpoint);
  if (compacted && (compacted.hiddenIds.has(id) || state.checkpoint.turnId === id))
    expandedCompactions.add(state.checkpoint.id);
}
/// Opens a chat from a page or the sidebar, in its own project, and says whether it did.
async function openChatFrom(id: string, path: string | null): Promise<boolean> {
  if (pageOpen) openPage("");
  if (state?.session?.id === id) return true;
  if (path && path !== (el("sidebar-sessions").dataset.workspace || state?.workspace)) document.dispatchEvent(new CustomEvent("demesne:open-project", { detail: { path, sessionId: id } }));
  else await api("select-session", { id });
  for (let tries = 0; tries < 80 && state?.session?.id !== id; tries++) await new Promise((done) => setTimeout(done, 50));
  return state?.session?.id === id;
}
/// Scrolls to the words you searched for in a turn, and marks them for a few seconds.
let foundTimer: ReturnType<typeof setTimeout> | undefined;
function showFound(turnId: string, query: string) {
  revealCompactedTurn(turnId);
  mountFrom = "";
  follow = false;
  renderConversation();
  const turn = document.getElementById(`turn-${turnId}`);
  if (!turn) return;
  const words = (query.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []), ranges: Range[] = [];
  const texts = document.createTreeWalker(turn, NodeFilter.SHOW_TEXT);
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const text = node.textContent!.toLowerCase();
    if (!node.parentElement?.getClientRects().length) continue;
    for (const word of words) for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + word.length)) {
      const range = document.createRange();
      range.setStart(node, at); range.setEnd(node, at + word.length); ranges.push(range);
    }
  }
  const first = ranges[0], stage = el("stage");
  if (!first) return turn.scrollIntoView({ block: "start" });
  stage.scrollTop += first.getBoundingClientRect().top - stage.getBoundingClientRect().top - stage.clientHeight / 3;
  CSS.highlights.set("found", new Highlight(...ranges));
  clearTimeout(foundTimer);
  foundTimer = setTimeout(() => CSS.highlights.delete("found"), 6_000);
}
/// The chat's turns, and the thread beside it (its steps fold with the same clicks).
function renderConversation() { renderChatTurns(); renderThreadSide(); }
function renderChatTurns() {
  if (!state) return;
  // A server that starts during the newest turn unfolds its page once.
  const newest = state.runs.at(-1);
  for (const entry of newest?.entries ?? []) {
    if (entry.type !== "tool" || !serving(entry)) continue;
    const key = `${newest!.id}:${entry.id}`;
    if (!previewSeen.has(key)) { previewSeen.add(key); stepOpen.add(key); }
  }
  const root = el("conversation"),
    stage = el("stage"),
    top = stage.scrollTop,
    liveBefore = follow;
  const ids = new Set<string>();
  let changed = false;
  const checkpoint = state.checkpoint;
  const compacted = compactedConversation(state.runs, checkpoint);
  const historyOpen = checkpoint ? expandedCompactions.has(checkpoint.id) : false;
  if (compacted && checkpoint) {
    if (!compactionCard) {
      compactionCard = document.createElement("section");
      compactionCard.className = "compaction-card";
      compactionCard.setAttribute("aria-label", "Conversation summary");
      root.prepend(compactionCard);
    }
    const signature = JSON.stringify([checkpoint.id, historyOpen, compacted.summary, compacted.count]);
    if (signature !== compactionCardSignature) {
      compactionCard.innerHTML = `<div class="compaction-heading"><strong>Conversation summary</strong><span class="muted">${compacted.count} earlier turn${compacted.count === 1 ? "" : "s"} ${historyOpen ? "expanded" : "collapsed"}</span></div><div class="compaction-summary">${markdown(compacted.summary)}</div><button type="button" data-action="toggle-compacted-history" aria-expanded="${historyOpen}" class="compaction-toggle">${historyOpen ? "Collapse older conversation" : "Expand full history"}</button>`;
      compactionCardSignature = signature;
      changed = true;
    }
  } else if (compactionCard) {
    compactionCard.remove(); compactionCard = null; compactionCardSignature = ""; changed = true;
  }
  let position = compactionCard ? 1 : 0;
  const visible = state.runs.flatMap((run, index) => {
    if (compacted && !historyOpen && (compacted.hiddenIds.has(run.id) || run.id === checkpoint!.turnId)) return [];
    // A rewind folds the turns after its cut into one line: on the turn it
    // stopped in, or in place of the first turn it took back.
    const folded = rewoundBy(run);
    if (folded && (folded.toolCallId || folded.hiddenTurnIds.find((id) => state!.runs.some((item) => item.id === id)) !== run.id)) return [];
    // Asked again: only the answer left showing takes the spot.
    const versions = versionsOf(run);
    if (versions && versions.chosen !== run.id) return [];
    return [{ run, index, versions }];
  });
  // Just opened: the newest turns, and the turn "Since you looked" opens at.
  if (mountFrom === null) {
    let start = Math.max(0, visible.length - FIRST_TURNS);
    const since = state.session && catchUpFor !== state.session.id ? seen[state.session.id] ?? null : catchUpSince;
    const before = since === null ? null : catchUp(state.runs, since, { approvals: 0, questions: 0 })?.before;
    const at = before ? visible.findIndex((item) => item.run.id === before) : -1;
    if (at >= 0) start = Math.min(start, at);
    mountFrom = start > 0 ? visible[start]!.run.id : "";
  }
  const first = mountFrom ? visible.findIndex((item) => item.run.id === mountFrom) : 0;
  if (first < 0) mountFrom = "";
  // Turns mounting above ones already showing: measured, to keep your place.
  const mountedAt = visible.findIndex((item) => runNodes.has(item.run.id));
  const prepending = !liveBefore && mountedAt > Math.max(0, first);
  const heightBefore = prepending ? stage.scrollHeight : 0;
  // Everything a turn's look depends on besides the turn itself: while none
  // of it changes, a turn whose record is the same object is left alone
  // without working out its signature (a long chat streams far cheaper).
  const shared = JSON.stringify([state.runs.length, [...expanded], [...stepsOpen], [...runsSeenLive], [...planOpen], [...askedOpen], [...crewOpen], [...researchOpen], [...fileEditsOpen], [...stepOpen], stepResultsVersion, [...previewOutput], [...detailsOpen], [...reviewOpen], reviewVersion,
    state.questions.length > 0, state.queue, state.steers, state.activeTurnId, Boolean(state.assistant?.phone), inAssistant(), state.rewinds, state.versions, lastAsk()?.id ?? null, state.model.id,
    // Hand-off and race cards' own state, so a click on one redraws its turn.
    [...handoffNow].map(([id, now]) => [id, now.status, now.patch !== undefined]), [...handoffOpenFile], [...handoffBusy], [...raceChoice], [...raceBusy]]);
  const sharedSame = shared === conversationShared && state.housed === conversationHoused && state.processes === conversationProcesses;
  conversationShared = shared; conversationHoused = state.housed; conversationProcesses = state.processes;
  for (const [place, { run, index, versions }] of visible.entries()) {
    if (place < first) continue;
    ids.add(run.id);
    const kept = runNodes.get(run.id);
    if (sharedSame && kept && kept.run === run && kept.index === index) {
      if (root.children[position] !== kept.node) root.insertBefore(kept.node, root.children[position] ?? null);
      position++;
      continue;
    }
    for (const entry of run.entries) if (entry.type === "tool" && entry.state === "running" && !entry.drafting) stepsSeenRunning.add(entry.toolCallId);
    if (active(run)) runsSeenLive.add(run.id);
    const signature = JSON.stringify([
      index === state.runs.length - 1,
      expanded.has(run.id),
      stepsOpen.has(run.id),
      heldOpen(run.id),
      planOpen.has(run.id),
      askedSignature(run),
      [...crewOpen].filter((key) => key.startsWith(`${run.id}:`)),
      run.entries.flatMap((entry) => entry.type === "tool" && entry.name === "research" ? [JSON.stringify(entry.research ?? null), researchOpen.has(`${run.id}:${entry.id}`)] : []),
      [...fileEditsOpen].filter(key => key.startsWith(`${run.id}:`)),
      // Unfolded steps, and the recorded output a command's fold shows.
      [...stepOpen].filter((key) => key.startsWith(`${run.id}:`)).map((key) => {
        const tool = run.entries.find((entry) => entry.type === "tool" && String(entry.id) === key.slice(run.id.length + 1));
        const record = tool?.type === "tool" && tool.name === "run_command" ? state!.processes.find((command) => command.toolCallId === tool.toolCallId) : null;
        const got = tool?.type === "tool" ? stepResults.get(tool.toolCallId) : undefined;
        if (got) return `${key}:${got.text !== undefined}:${got.error ?? ""}:${Boolean(got.slow)}`;
        return record ? `${key}:${record.outputLoaded}:${record.stdout.length}:${record.stderr.length}:${record.serves}:${previewOutput.has(key)}` : key;
      }),
      state.questions.length > 0,
      active(run) ? state.queue : "",
      active(run) ? state.steers : [],
      state.activeTurnId,
      reviewOpen.has(run.id) ? reviewVersion : 0,
      assistantDay(run, index),
      Boolean(state.assistant?.phone),
      state.rewinds.filter((rewind) => rewind.turnId === run.id || rewind.hiddenTurnIds.includes(run.id)),
      versions ?? null,
      lastAsk()?.id === run.id,
      state.model.id,
      // A commit or merge step's tree: the turn redraws the moment it lands,
      // whatever else is streaming.
      run.entries.flatMap((entry) => entry.type === "tool" && (entry.repo || entry.changes?.length) && entry.state === "done" ? [entry.toolCallId] : []),
      // A hand-off or race card: where its changes are now, the file open,
      // the row kept and a button at work, so a click redraws the card.
      handoffCardsSignature(run),
    ]);
    let saved = runNodes.get(run.id);
    if (!saved) {
      const node = document.createElement("article");
      node.className = "turn";
      node.id = `turn-${run.id}`;
      const content = document.createElement("div");
      content.className = "turn-content";
      const artifacts = new FoundryChatArtifacts({
        // The link takes you to the page in Foundry itself.
        open: (artifact) => openFoundry(artifact.id, artifact.version),
      });
      // The working line stays out of the turn's repaints, so streaming never restarts it.
      const working = new WorkingLine(spinner);
      node.append(content, working.element, artifacts.element);
      root.append(node);
      saved = { node, content, artifacts, working, signature: "", views: new Map() };
      runNodes.set(run.id, saved);
    }
    // Expanding inserts earlier turns before the retained turns already mounted.
    if (root.children[position] !== saved.node) root.insertBefore(saved.node, root.children[position] ?? null);
    position++;
    if (saved.signature === signature && saved.run === run) continue;
    const update = saved.signature === signature ? patchStream(saved, run) : "rebuild";
    if (update === "rebuild") {
      const template = document.createElement("template");
      template.innerHTML = runHTML(run, index);
      const retainedMarkdown: Array<[HTMLElement, HTMLElement]> = [];
      for (const slot of template.content.querySelectorAll<HTMLElement>(
        "[data-entry]",
      )) {
        const id = Number(slot.dataset.entry),
          entry = run.entries.find((entry) => entry.id === id);
        if (entry?.type !== "assistant") continue;
        let view = saved.views.get(id);
        if (!view) {
          // Paragraphs still being written change in place, on every platform:
          // swapping them for fresh nodes shimmered the streaming answer.
          view = new MarkdownView({ preserveNodes: true });
          saved.views.set(id, view);
        }
        view.element.dataset.answer = run.id;
        view.element.dataset.entry = String(id);
        view.update(splitNextPrompt(entry.raw).text, run.status === "running");
        retainedMarkdown.push([slot, view.element]);
      }
      replaceTurnShell(saved.content, template.content, retainedMarkdown);
      placeRepoFlows(saved.content, run);
      placeFileEdits(saved.content, run);
      const retained = new Set(
        [...saved.node.querySelectorAll<HTMLElement>("[data-entry]")].map(
          (node) => Number(node.dataset.entry),
        ),
      );
      for (const id of saved.views.keys())
        if (!retained.has(id)) saved.views.delete(id);
    }
    const rewind = rewindIn(run);
    const at = rewind && run.entries.findIndex((entry) => entry.type === "tool" && entry.toolCallId === rewind.toolCallId);
    // The link arrives with the finished turn, never while the model is still making or editing.
    saved.artifacts.update(rewoundBy(run) || active(run) ? [] : typeof at === "number" && at >= 0 ? run.entries.slice(0, at + 1) : run.entries);
    workingLine(saved.working, run);
    saved.signature = signature;
    saved.run = run;
    saved.index = index;
    // Thinking alone didn't change the transcript or the open checklist's scroll.
    if (update !== "working-line") changed = true;
  }
  for (const [id, saved] of runNodes)
    if (!ids.has(id)) {
      saved.artifacts.dispose();
      saved.working.dispose();
      saved.node.remove();
      runNodes.delete(id);
      changed = true;
    }
  const editKeys = new Set(state.runs.flatMap(run => run.entries.flatMap(entry => entry.type === "tool" && entry.changes?.length ? [fileEditKey(run, entry)] : [])));
  for (const key of fileEditRequests.keys()) if (!editKeys.has(key)) fileEditRequests.delete(key);
  for (const [key, view] of fileEditViews) {
    if (!editKeys.has(key)) { view.dispose(); fileEditViews.delete(key); }
    else if (!view.element.isConnected) view.suspend();
  }
  if (changed) placeQuestions();
  if (changed) fillThreadLists();
  if (changed) planInView();
  // A page over the chat scrolls the same stage: the chat moves nothing under it.
  if (changed && !pageOpen) {
    if (liveBefore) stage.scrollTop = stage.scrollHeight;
    // Older turns mounted above keep what you're reading where it was.
    else stage.scrollTop = top + (prepending && heightBefore ? stage.scrollHeight - heightBefore : 0);
  }
  renderCatchUp();
  if (first > 0 && !mountIdle) mountIdle = requestIdleCallback(() => {
    mountIdle = 0;
    if (!state || !mountFrom) return;
    const shown = visible.findIndex((item) => item.run.id === mountFrom);
    mountFrom = shown > MORE_TURNS ? visible[shown - MORE_TURNS]!.run.id : "";
    renderConversation();
  }, { timeout: 250 });
}
/// One line before the first turn you didn't see, for this visit; on the way
/// in, the chat opens at it so you read on from where you left.
function renderCatchUp() {
  if (!state) return;
  const id = state.session?.id ?? "";
  if (id !== catchUpFor) {
    catchUpFor = id; catchUpSince = id ? seen[id] ?? null : null; catchUpOpened = Date.now(); catchUpPlaced = false;
    catchUpLine?.remove(); catchUpLine = null;
  }
  // Only what happened before you came back: a turn you watch finish isn't news.
  const line = id && inSession() ? catchUp(state.runs.filter((run) => !run.completedAt || Date.parse(run.completedAt) <= catchUpOpened), catchUpSince, { approvals: state.approvals.length, questions: state.questions.length }) : null;
  const before = line ? runNodes.get(line.before)?.node : undefined;
  if (!line || !before) { catchUpLine?.remove(); catchUpLine = null; }
  else {
    if (!catchUpLine) { catchUpLine = document.createElement("div"); catchUpLine.className = "catch-up"; }
    const html = `<i></i><span><b>Since you looked</b> · ${h(line.words)}</span>`;
    if (catchUpLine.innerHTML !== html) catchUpLine.innerHTML = html;
    if (catchUpLine.nextElementSibling !== before) before.before(catchUpLine);
    if (!catchUpPlaced && !pageOpen) { catchUpPlaced = true; follow = false; el("stage").scrollTop = Math.max(0, catchUpLine.offsetTop - 16); }
  }
  // While the chat is in front of you, it's seen.
  if (id && inSession() && document.hasFocus() && !document.hidden) {
    seen[id] = Date.now();
    if (Date.now() - seenWritten > 5_000) { seenWritten = Date.now(); seenStore.write(seen); }
  }
}
window.addEventListener("blur", () => seenStore.write(seen));
window.addEventListener("pagehide", () => seenStore.write(seen));
/// Home's sky (the galaxy and the flagship) lives behind the start screen
/// only, and is left alone while a chat or a page is showing.
let homeSky: MilkyWay | null = null, homeSkyTried = false, homeSkyDark: boolean | null = null;
/// Settings › Appearance › Home's sky (pass 276): what flies over Home, kept on this computer.
let homeSkyPiece: HomeSky = "flagship";
try { const saved = localStorage.getItem("demesne-home-sky"); if (isHomeSky(saved)) homeSkyPiece = saved; } catch {}
const colorProbe = document.createElement("canvas").getContext("2d");
function inkIsDark() {
  if (!colorProbe) return true;
  // the canvas normalises any CSS colour to #rrggbb
  colorProbe.fillStyle = "#000"; colorProbe.fillStyle = getComputedStyle(document.body).getPropertyValue("--ink").trim() || "#000";
  const hex = String(colorProbe.fillStyle), [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0);
  return .2126 * r! + .7152 * g! + .0722 * b! < 128;
}
function renderHomeSky(show: boolean) {
  const host = document.getElementById("home-sky");
  if (!host) return;
  if (show && !homeSkyTried) {
    homeSkyTried = true;
    // the picture ends just above the greeting
    const floor = () => { const eyebrow = el("hero").querySelector(".hero-eyebrow, h1"); return eyebrow ? eyebrow.getBoundingClientRect().top - host.getBoundingClientRect().top : host.clientHeight * .47; };
    try { homeSkyDark = inkIsDark(); homeSky = mountMilkyWay(host, homeSkyDark, floor, homeSkyPiece); } catch { homeSky = null; }
  }
  host.hidden = !show || !homeSky;
  // Hidden, it only rests: reading the ink's colour asks the browser for
  // styles, which in a chat cost more than anything else on each update.
  if (!homeSky || !show) return;
  const dark = inkIsDark();
  if (dark !== homeSkyDark) { homeSkyDark = dark; homeSky.setDark(dark); }
  homeSky.refit();
}
/// When the window was last in front of you, kept on this computer: Home
/// says what happened since.
const LEFT_KEY = "demesne-left-at";
let leftAt: number | null = (() => { try { const at = Number(localStorage.getItem(LEFT_KEY)); return at > 0 ? at : null; } catch { return null; } })();
const leaving = () => { leftAt = Date.now(); try { localStorage.setItem(LEFT_KEY, String(leftAt)); } catch { /* storage may be off */ } };
window.addEventListener("blur", leaving);
window.addEventListener("pagehide", leaving);
document.addEventListener("visibilitychange", () => { if (document.hidden) leaving(); });
/// The chat whose approval is unfolded under Home's paragraph.
let awayAskShown: string | null = null;
/// Routines, for what ran on a schedule while you were away.
let homeRoutines: { at: number; routines: Routine[] } | null = null, homeRoutinesLoading = false;
function loadHomeRoutines() {
  if (homeRoutinesLoading || (homeRoutines && Date.now() - homeRoutines.at < 60_000)) return;
  homeRoutinesLoading = true;
  void api<Routine[]>("routines").then((routines) => { homeRoutines = { at: Date.now(), routines: Array.isArray(routines) ? routines : [] }; }, () => { homeRoutines = { at: Date.now(), routines: [] }; })
    .finally(() => { homeRoutinesLoading = false; heroSignature = ""; renderHero(); });
}
const awayPart = (part: AwayPart) => typeof part === "string" ? h(part)
  : "name" in part ? `<i>${h(part.name)}</i>`
  : "code" in part ? `<code>${h(part.code)}</code>`
  : btn(part.action, h(part.text), part.args ?? {}, `away-link${part.tone ? ` ${part.tone}` : ""}${part.open ? " on" : ""}`).replace("<button ", part.open === undefined ? "<button " : `<button aria-expanded="${part.open}" `);
/// All of a command you are asked to allow, each part on its own line.
const wholeCommand = (lines: string[], note = "") => `<div class="approval-fold approval-whole"><pre>${lines.map(h).join("\n")}</pre>${note ? `<small>${h(note)}</small>` : ""}</div>`;
/// A chat's approval on Home: the same amber row the chat shows, answered
/// here while the chat carries on.
function awayApproval(sessionId: string, ask: Extract<AwayAsk, { kind: "permission" }>) {
  const icon = ask.verb === "run" ? APPROVAL_ICONS.command : /edit|append/.test(ask.verb) ? APPROVAL_ICONS.edit : APPROVAL_ICONS.other;
  const habit = Boolean(ask.rule) && ask.allowedBefore >= 3;
  const always = ask.rule ? btn("away-permission", habit ? "Always here" : "Always", { session: sessionId, id: ask.id, decision: "allow_always" }, habit ? "allow" : "always").replace("<button ", `<button title="Saved to your config (${h(ask.rule)})" `) : "";
  const whole = ask.command ? commandLines(ask.command) : null, words = ask.cut ? "a long command" : whole?.words;
  return `<div class="approval-row" role="group" aria-label="Approval">${icon}<span class="approval-verb">${h(ask.verb.replace(/^./, (c) => c.toUpperCase()))}</span>${words ? `<span class="approval-what">${h(words)}</span>` : ask.target ? `<code>${h(ask.target)}</code>` : ""}<span class="approval-space"></span>`
    // Too long to have all of it here: it is read, and allowed, in its chat.
    + (ask.cut ? "" : habit ? always + btn("away-permission", "Once", { session: sessionId, id: ask.id, decision: "allow_once" }, "always") : btn("away-permission", "Allow", { session: sessionId, id: ask.id, decision: "allow_once" }, "allow") + always)
    + btn("away-permission", "Deny", { session: sessionId, id: ask.id, decision: "deny" }, "deny")
    + btn("select-session", ask.cut ? "Read it in its chat ›" : "Open chat ›", { id: sessionId }, "always")
    + `</div>${whole ? wholeCommand(whole.lines) : ""}`;
}
function refreshHomeGreeting() {
  if (!state || inSession() || pageOpen || document.hidden) return;
  const now = new Date(), hour = now.getHours();
  const period = hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 18 ? "afternoon" : "evening";
  const user = document.body.dataset.user?.trim();
  const heading = el("home-greeting"), greeting = `Good ${period}${user ? `, ${user}` : ""}`;
  const eyebrow = el("home-when"), weekday = now.toLocaleDateString(undefined, { weekday: "long" });
  if (heading.textContent !== greeting) heading.textContent = greeting;
  if (eyebrow.textContent !== weekday) eyebrow.textContent = weekday;
}
// An idle or just-woken Home can cross noon without a new daemon snapshot.
setInterval(refreshHomeGreeting, 60_000);
document.addEventListener("visibilitychange", refreshHomeGreeting);
function renderHero() {
  if (!state || inSession() || pageOpen) return;
  refreshHomeGreeting();
  const plain = isPlain();
  const slot = el("composer-slot"), home = el("hero-composer");
  if (slot.parentElement !== home) home.append(slot);
  const here = plain ? [] : state.sessions.filter((session) => session.workspace === state!.workspace && session.id !== state!.session?.id);
  if (!plain) loadHomeRoutines();
  const waiting = here.filter((session) => session.waiting);
  if (awayAskShown && !waiting.some((session) => session.id === awayAskShown && session.ask?.kind === "permission")) awayAskShown = null;
  // Routines that ran here since you left; their chats are named once.
  const ran = (homeRoutines?.routines ?? []).filter((routine) => routine.workspace === state!.workspace)
    .flatMap((routine) => routine.runs.filter((run) => leftAt != null && Date.parse(run.at) > leftAt!).map((run) => ({ title: state!.sessions.find((session) => session.id === run.sessionId)?.title || routine.text, at: run.at, sessionId: run.sessionId })))
    .filter((run) => !waiting.some((session) => session.id === run.sessionId))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const busy = here.filter((session) => !session.waiting && (session.status === "running" || session.status === "queued") && !ran.some((run) => run.sessionId === session.id));
  // An idle Home needs no status paragraph. Decisions come before typing;
  // actual background news and the way back to a chat come after it.
  const sentences = waiting.length || busy.length || ran.length ? awaySentences({
    now: Date.now(),
    leftAt,
    waiting: waiting.map((session) => ({ sessionId: session.id, title: chatTitle(session.id), ask: session.ask })),
    busy: busy.map((session) => ({ sessionId: session.id, title: chatTitle(session.id) })),
    routines: ran,
    asks: state.asks,
    shown: { ask: awayAskShown },
  }) : [];
  // Back to the chat you were last in, with the last thing you asked there. One the sentences name
  // (it waits, works or a routine ran it) is a click away already, so it isn't said twice.
  const said = new Set([...waiting, ...busy].map((session) => session.id).concat(ran.map((run) => run.sessionId)));
  const last = [...here].filter((session) => session.turns > 0 && !said.has(session.id)).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
  const asked = waiting.find((session) => session.id === awayAskShown)?.ask;
  const pickTitle = last && chatTitle(last.id);
  const signature = JSON.stringify([sentences, asked, last && [last.id, pickTitle, last.lastAsk, age(last.updatedAt)]]);
  if (signature === heroSignature) return;
  heroSignature = signature;
  const paragraph = (lines: AwayPart[][]) => lines.length ? `<p class="away">${lines.map(sentence => sentence.map(awayPart).join("")).join(" ")}</p>` : "";
  const fold = asked?.kind === "permission" ? `<div class="away-fold">${awayApproval(awayAskShown!, asked)}</div>` : "";
  const pick = last
    ? btn("select-session", `<span class="pick-word">Pick up</span><b>${h(pickTitle!)}</b>${last.lastAsk ? `<q>${h(last.lastAsk)}</q>` : ""}<span class="pick-age">${h(age(last.updatedAt))}</span><span class="pick-go" aria-hidden="true">›</span>`, { id: last.id }, "hero-pick")
    : "";
  const attention = el("home-attention"), after = el("home-after");
  attention.innerHTML = waiting.length ? paragraph(sentences.slice(0, 1)) + fold : "";
  attention.hidden = !attention.childElementCount;
  after.innerHTML = paragraph(sentences.slice(waiting.length ? 1 : 0)) + pick;
  after.hidden = !after.childElementCount;
  // Keep the sky above the greeting when Home gains or loses lines.
  if (homeSky && !document.getElementById("home-sky")?.hidden) homeSky.refit();
}
/// A page in place of the conversation, opened from the sidebar: All chats
/// (Active or Archived), Scheduled, Customize or Settings. "" when closed.
type PageKind = ChatsTab | "scheduled" | "foundry" | "customize" | "settings" | "today" | "news";
let pageOpen: "" | PageKind = "";
/// Today (agent socials): the feed, what is open in it, and when you last looked.
let socialsView: SocialsView | null = null;
const todayUi: TodayUi = { replying: "", sending: [], error: "", pictures: new Map(), picking: "", profile: null, share: { text: "", image: null, busy: false }, clips: new Map() };
/// The Friday reel's player: which frame it's on (kept across redraws), and
/// whether you've watched this week's reel (the Today row's pink ring).
const reelPlay = { id: "", index: 0, at: 0, hold: false, frame: 0 };
/// Stories (pass 141 B): when you last saw each agent's, and the player's clock.
const STORY_SEEN = "demesne-story-seen";
todayUi.storySeen = (() => { try { const value = JSON.parse(localStorage.getItem(STORY_SEEN) ?? "{}"); return value && typeof value === "object" ? value : {}; } catch { return {}; } })();
let storyTimer: ReturnType<typeof setTimeout> | undefined;
const STORY_MS = 4_000;
function showStory(agent: string, index: number) {
  clearTimeout(storyTimer);
  const story = storiesOf(socialsView, agent)[index];
  if (!story) { todayUi.story = null; renderPage(); renderSidebar(); return; }
  todayUi.story = { agent, index };
  if (story.at > (todayUi.storySeen![agent] ?? "")) {
    todayUi.storySeen![agent] = story.at;
    try { localStorage.setItem(STORY_SEEN, JSON.stringify(todayUi.storySeen)); } catch {}
  }
  renderPage();
  renderSidebar();
  storyTimer = setTimeout(() => pageOpen === "today" ? stepStory(1) : closeStory(), STORY_MS);
}
/// On through one agent's stories, then the next agent's you haven't seen.
function stepStory(by: number) {
  const open = todayUi.story;
  if (!open) return;
  const index = Math.max(0, open.index + by);
  if (index < storiesOf(socialsView, open.agent).length) return showStory(open.agent, index);
  const next = storyAgents(socialsView, todayUi.storySeen).find((agent) => agent !== open.agent && unseenStories(socialsView, todayUi.storySeen).has(agent));
  if (next) return showStory(next, 0);
  closeStory();
}
function closeStory() { clearTimeout(storyTimer); todayUi.story = null; renderPage(); renderSidebar(); }
document.addEventListener("keydown", (event) => {
  if (todayUi.zoom && pageOpen === "today" && event.key === "Escape") { event.preventDefault(); todayUi.zoom = ""; renderPage(); return; }
  if (!todayUi.story || pageOpen !== "today") return;
  if (event.key === "Escape") { event.preventDefault(); closeStory(); }
  else if (event.key === "ArrowRight") { event.preventDefault(); stepStory(1); }
  else if (event.key === "ArrowLeft") { event.preventDefault(); stepStory(-1); }
});
const REEL_SEEN = "demesne-reel-seen";
const reelSeen = () => { try { return localStorage.getItem(REEL_SEEN); } catch { return null; } };
function mountReel(root: HTMLElement) {
  cancelAnimationFrame(reelPlay.frame);
  const section = root.querySelector<HTMLElement>(".td-reel"), player = section?.querySelector<HTMLElement>(".td-player");
  if (!section || !player) return;
  const id = section.dataset.reel ?? "";
  if (reelPlay.id !== id) Object.assign(reelPlay, { id, index: 0, at: 0, hold: false });
  const frames = [...player.querySelectorAll<HTMLElement>(".td-fr")], bars = [...player.querySelectorAll<HTMLElement>(".td-bars b")];
  const length = (index: number) => {
    const frame = frames[index], video = frame?.querySelector("video");
    if (video && Number.isFinite(video.duration) && video.duration > 0) return video.duration * 1000;
    // Words stay long enough to read: a chapter or a long line gets more time.
    const words = (frame?.querySelector(".td-fr-words p")?.textContent ?? "").split(/\s+/).filter(Boolean).length;
    return Math.min(9000, Math.max(3600, words * 260));
  };
  const show = (index: number) => {
    reelPlay.index = Math.max(0, Math.min(frames.length - 1, index));
    frames.forEach((frame, at) => {
      frame.classList.toggle("on", at === reelPlay.index);
      const video = frame.querySelector("video");
      if (video) { if (at === reelPlay.index && !reelPlay.hold) { video.currentTime = 0; void video.play().catch(() => {}); } else video.pause(); }
    });
    bars.forEach((bar, at) => { bar.style.width = at < reelPlay.index ? "100%" : "0"; });
  };
  player.classList.toggle("hold", reelPlay.hold);
  show(reelPlay.index);
  let last = performance.now();
  const tick = (now: number) => {
    if (!player.isConnected) return;
    const step = now - last; last = now;
    if (!reelPlay.hold && pageOpen === "today" && document.visibilityState === "visible") {
      reelPlay.at += step;
      const total = length(reelPlay.index);
      bars[reelPlay.index]!.style.width = `${Math.min(100, reelPlay.at / total * 100)}%`;
      if (reelPlay.at >= total) {
        reelPlay.at = 0;
        // The last frame stays; you've seen this week's reel.
        if (reelPlay.index >= frames.length - 1) { reelPlay.hold = true; player.classList.add("hold", "done"); try { localStorage.setItem(REEL_SEEN, id); } catch {} renderSidebar(); return; }
        show(reelPlay.index + 1);
      }
    }
    reelPlay.frame = requestAnimationFrame(tick);
  };
  reelPlay.frame = requestAnimationFrame(tick);
  player.onclick = (event) => {
    const box = player.getBoundingClientRect(), x = (event.clientX - box.left) / box.width;
    if (x < 0.3 || x > 0.7) { reelPlay.at = 0; if (player.classList.contains("done")) { player.classList.remove("done"); reelPlay.hold = false; player.classList.remove("hold"); mountReel(root); } show(reelPlay.index + (x < 0.3 ? -1 : 1)); return; }
    reelPlay.hold = !reelPlay.hold;
    player.classList.toggle("hold", reelPlay.hold);
    const video = frames[reelPlay.index]?.querySelector("video");
    if (video) { if (reelPlay.hold) video.pause(); else void video.play().catch(() => {}); }
    if (!reelPlay.hold && player.classList.contains("done")) { player.classList.remove("done"); Object.assign(reelPlay, { index: 0, at: 0 }); mountReel(root); }
  };
}
/// What on Today was for you (an agent answering or naming you): ids seen,
/// and the ones you haven't looked at, for the sidebar's pink dot.
let todayKnown: Set<string> | null = null;
const todayDot = new Set<string>();
const picturesLoading = new Set<string>();
/// The posts' pictures, fetched once each while Today is open.
function loadPictures() {
  const reel = socialsView?.reel;
  if (reel?.clip === "ready" && !todayUi.clips!.has(reel.id) && !picturesLoading.has(`clip:${reel.id}`)) {
    picturesLoading.add(`clip:${reel.id}`);
    void api<string>("socials-clip", { id: reel.id }).then((src) => { todayUi.clips!.set(reel.id, src); renderPage(); }, () => {}).finally(() => picturesLoading.delete(`clip:${reel.id}`));
  }
  const ids = [...(socialsView?.posts ?? []).filter((post) => post.picture).map((post) => post.id), ...(todayUi.profile?.data?.pictures ?? []), ...(todayUi.profile?.data?.weeks ?? []).flatMap((week) => week.picture ? [week.picture] : [])];
  for (const id of ids) {
    if (todayUi.pictures!.has(id) || picturesLoading.has(id)) continue;
    picturesLoading.add(id);
    void api<string>("socials-picture", { id }).then((src) => { todayUi.pictures!.set(id, src); renderPage(); }, () => {}).finally(() => picturesLoading.delete(id));
  }
}
/// An agent answered you or named you: a pink dot on Today while you're
/// elsewhere, and a notification when you're in another app.
function noticeForYou() {
  const found = forYou(socialsView);
  const fresh = todayKnown ? [...found].filter(([id]) => !todayKnown!.has(id)) : [];
  todayKnown = new Set([...(todayKnown ?? []), ...found.keys()]);
  if (pageOpen === "today") { todayDot.clear(); return; }
  for (const [id, item] of fresh) {
    todayDot.add(id);
    if (!notifyOn.social || document.hasFocus() || window.demesne.mode !== "desktop") continue;
    const named = item.post.by === item.by ? "posted about you" : "answered you";
    void api("desktop-notify", { title: `${whoName(item.by, socialsView)} ${named} on Today`, body: item.text, sessionId: "today" }).catch(() => {});
  }
}
async function openProfile(agent: string) {
  todayUi.picking = "";
  todayUi.modelOpen = false;
  todayUi.profile = agent ? { agent, data: null } : null;
  renderPage();
  document.getElementById("page")?.scrollTo({ top: 0 });
  if (!agent) return;
  try {
    const data = await api<SocialProfile>("socials-profile", { agent });
    if (todayUi.profile?.agent === agent) { todayUi.profile = { agent, data }; loadPictures(); }
  } catch (error) { todayUi.profile = null; todayUi.error = errorWords(error); }
  renderPage();
}
/// Pick the model an agent runs on (pass 143 B); "" is its tool's default.
async function pickAgentModel(agent: string, model: string, effort: string) {
  try {
    const runs = await api<AgentRunsOn>("socials-model", { agent, model: model || null, effort: effort || null });
    if (todayUi.profile?.agent === agent && todayUi.profile.data) todayUi.profile.data = { ...todayUi.profile.data, runs };
    todayUi.error = "";
  } catch (error) { todayUi.error = errorWords(error); }
  renderPage();
}
/// Tell an agent something to remember about you, or have it forget a line (pass 142 B).
async function rememberFor(agent: string, text: string, input?: HTMLInputElement | null) {
  try { setRemembers(agent, await api<SocialRemembered[]>("socials-remember", { agent, text })); if (input) input.value = ""; todayUi.error = ""; }
  catch (error) { todayUi.error = errorWords(error); }
  renderPage();
  document.querySelector<HTMLInputElement>("#page .td-remember input")?.focus();
}
async function forgetFor(agent: string, id: string) {
  try { setRemembers(agent, await api<SocialRemembered[]>("socials-forget", { agent, id })); todayUi.error = ""; }
  catch (error) { todayUi.error = errorWords(error); }
  renderPage();
}
function setRemembers(agent: string, remembers: SocialRemembered[]) {
  if (todayUi.profile?.agent === agent && todayUi.profile.data) todayUi.profile.data = { ...todayUi.profile.data, remembers };
}
/// A screenshot for your post, from a paste or the file picker.
/// Any size works: big ones are redrawn at 2048px (the feed shows 1280).
/// Today's picture picker lives outside the page, so a redraw while the
/// file dialog is open (pictures arrive every 10 s) can't lose your pick.
const todayFile = Object.assign(document.createElement("input"), { type: "file", id: "today-file", accept: "image/*", hidden: true });
todayFile.addEventListener("change", () => { attachPicture(todayFile.files?.[0]); todayFile.value = ""; });
document.body.append(todayFile);
function attachPicture(file: File | null | undefined) {
  if (!file || !(file.type.startsWith("image/") || /\.hei[cf]$/i.test(file.name))) return;
  void readPicture(file, { side: 2048, bytes: 3 * 1024 * 1024 }).then(({ url }) => { todayUi.share!.image = url; todayUi.error = ""; renderPage(); },
    () => { todayUi.error = "That picture couldn't be read. Try a PNG, JPEG or WebP."; renderPage(); });
}
async function sharePost() {
  const share = todayUi.share!;
  const text = share.text.trim();
  if ((!text && !share.image) || share.busy) return;
  share.busy = true;
  renderPage();
  try {
    const post = await api<SocialPost>("socials-share", { text, image: share.image });
    if (socialsView) socialsView = { ...socialsView, posts: [post, ...socialsView.posts.filter((item) => item.id !== post.id)] };
    todayUi.share = { text: "", image: null, busy: false };
    todayUi.error = "";
    loadPictures();
  } catch (error) { share.busy = false; todayUi.error = errorWords(error); }
  renderPage();
}
const TODAY_SEEN = "demesne-today-seen";
const todaySeen = () => { try { return localStorage.getItem(TODAY_SEEN); } catch { return null; } };
async function loadSocials() {
  try { socialsView = await api<SocialsView>("socials"); todayUi.error = ""; }
  catch (error) { socialsView = socialsView ?? { posts: [], agents: [] }; if (pageOpen === "today") todayUi.error = errorWords(error); }
  noticeForYou();
  if (pageOpen === "today") { try { localStorage.setItem(TODAY_SEEN, new Date().toISOString()); } catch {} loadPictures(); renderPage(); }
  if (state) renderState({ ...state });
}
// The feed fills while you work: a look once a minute keeps the count
// fresh, and every 10 seconds while Today is open so pictures arrive.
let socialTicks = 0;
setInterval(() => { if (state?.housed?.length && (pageOpen === "today" || socialTicks++ % 6 === 0)) void loadSocials(); }, 10_000);
function swapPost(post: SocialPost) {
  if (socialsView) socialsView = { ...socialsView, posts: socialsView.posts.map((item) => item.id === post.id ? post : item) };
}
async function commentOn(id: string, text: string) {
  todayUi.replying = "";
  todayUi.sending = [...todayUi.sending, id];
  // Yours shows at once; the agent's answer follows.
  const post = socialsView?.posts.find((item) => item.id === id);
  if (post) swapPost({ ...post, comments: [...post.comments, { id: "pending", by: "you", at: new Date().toISOString(), text }] });
  renderPage();
  try { swapPost(await api<SocialPost>("socials-comment", { id, text })); todayUi.error = ""; }
  catch (error) { todayUi.error = errorWords(error); void loadSocials(); }
  finally { todayUi.sending = todayUi.sending.filter((item) => item !== id); renderPage(); }
}
/// Foundry: the gallery, the artifact open in it, and how it is shown.
let foundryList: FoundryArtifact[] | null = null, foundryVersions: FoundryShelfVersion[] | null = null, foundrySaves = -1;
/// Mockups by name, for "@" in the composer (pass 208 A); read again after a save.
let foundryNames: MockupName[] = [], foundryNamesAt = -2;
function ensureMockupNames() {
  const saves = foundrySaveCount();
  if (foundryNamesAt === saves) return;
  foundryNamesAt = saves;
  void api<FoundryArtifact[]>("foundry-list").then((list) => {
    foundryNames = list.map(({ id, title, version, description, kind }) => ({ id, title, version, description: description ?? "", kind }));
    renderCompletion();
  }).catch(() => { foundryNamesAt = -2; });
}
/// The version a chat link asked for: the long page scrolls to it once drawn.
let foundryFocus: { id: string; version?: number } | null = null;
/// Pass 262 C: the one mockup grown to full width on the long page, if any.
let foundryOpen: FoundryOpen | null = null;
/// Pass 273 A: the front page's search and filter, and the one mockup whose
/// long page is open instead; what you pinned, and what is shared to a link.
const foundryGallery: FoundryGallery = { query: "", filter: "all", one: null };
let foundryPins: string[] = [], foundryShared = new Set<string>();
/// The mockups the daemon found by the words on their pages, for the search typed now.
let foundryFound: { query: string; ids: Set<string> } | null = null, foundrySearchTimer = 0;
/// Piece 1 of pass 274: the look of the project this window is in, read from its code by the daemon.
let foundryLook: { workspace: string; look: ProjectLook | null } | null = null;
/// Documents on the long page, rendered once they scroll near ("id:version").
const foundryDocs = new Map<string, string>(), foundryDocsLoading = new Set<string>();
const foundryUi = { error: "" };
/// Notes pinned to parts of a mockup (pass 233 A): waiting on the page until sent together.
const foundryNotes = newNoteStore();
let foundryNotesWatch: ReturnType<typeof watchFoundryNotes> | null = null;
/// Waiting notes are kept by the daemon, so a restart or an update does not
/// lose them and the model can read them (foundry_read). What was kept last, by mockup.
const keptNotes = new Map<string, string>();
let notesLoaded = false, notesLoading = false, notesFailedAt = 0;
const keptText = (version: number, notes: FoundryNote[]) => JSON.stringify({ version, notes: notes.map(keptNote) });
function keepFoundryNotes() {
  if (notesLoaded) {
    const now = new Map<string, { version: number; notes: FoundryNote[] }>();
    for (const item of outUnsent(foundryOut)) now.set(item.id, { version: item.version, notes: [...(now.get(item.id)?.notes ?? []), ...item.notes] });
    for (const [key, notes] of foundryNotes.waiting) { const at = key.lastIndexOf(":"), id = key.slice(0, at); now.set(id, { version: Number(key.slice(at + 1)) || 1, notes: [...(now.get(id)?.notes ?? []), ...notes] }); }
    for (const id of new Set([...keptNotes.keys(), ...now.keys()])) {
      const next = now.get(id) ?? { version: 1, notes: [] }, text = keptText(next.version, next.notes);
      if (keptNotes.get(id) === text) continue;
      if (next.notes.length) keptNotes.set(id, text); else keptNotes.delete(id);
      void api("foundry-notes-set", { id, version: next.version, notes: next.notes.map(keptNote) }).catch(() => { keptNotes.delete(id); });
    }
  }
  renderComposer();
}
foundryNotes.changed = keepFoundryNotes;
foundryNotes.painted = () => paintFoundryLine();
foundryNotes.refused = (why) => { if (foundryOpen) { foundryQuiet(foundryOpen); foundrySays(foundryOpen, why); } };
/// The notes kept from before (a restart, an update) come back once the app is connected.
async function loadWaitingNotes() {
  // A daemon that cannot say (an older one, or not up yet) is asked again a little later, not on every redraw.
  if (notesLoaded || notesLoading || Date.now() - notesFailedAt < 15000) return;
  notesLoading = true;
  try {
    const waiting = await api<{ id: string; version: number; notes: unknown[] }[]>("foundry-notes");
    for (const item of waiting) {
      const key = shelfKey(item.id, item.version), notes = item.notes.map(readKeptNote).filter((note): note is FoundryNote => note !== null);
      if (!notes.length) continue;
      keptNotes.set(item.id, keptText(item.version, notes));
      if (!foundryNotes.waiting.has(key)) foundryNotes.waiting.set(key, notes);
    }
    notesLoaded = true;
    // Their mockups' names and newest versions, for the chip in the composer.
    if (waiting.length) await loadFoundry(); else keepFoundryNotes();
  } catch { notesFailedAt = Date.now(); }
  finally { notesLoading = false; }
}
/// Notes waiting on mockups of this chat's project: a chip in the composer, and they go with the next message.
function ridingNotes(): string[] {
  if (!state || !foundryNotes.waiting.size) return [];
  const here = state.sessions.find((item) => item.id === state!.session?.id)?.workspace ?? state.workspace ?? "";
  return [...foundryNotes.waiting.keys()].filter((key) => {
    const mockup = foundryList?.find((item) => item.id === key.slice(0, key.lastIndexOf(":")));
    return !!mockup && (!mockup.workspace || mockup.workspace === here);
  });
}
/// The waiting notes, as words for the message they go with (and their pictures attached to it).
/// From here on they are with the model, as if sent from Foundry.
async function carryFoundryNotes(keys: string[]): Promise<string> {
  if (!state?.session) return "";
  const chat = state.sessions.find((item) => item.id === state!.session?.id)?.title || "this chat", parts: string[] = [];
  for (const key of keys) {
    const notes = foundryNotes.waiting.get(key), at = key.lastIndexOf(":"), id = key.slice(0, at), version = Number(key.slice(at + 1));
    const mockup = foundryList?.find((item) => item.id === id);
    if (!notes?.length || !mockup) continue;
    await Promise.race([Promise.all(notes.map((note) => note.picturing)), new Promise((done) => setTimeout(done, 1500))]);
    const pictured: number[] = [];
    for (const [index, note] of notes.entries()) {
      if (!note.picture || state.attachments.length >= 10) continue;
      const file = notePictureFile(note, index);
      const sent = await api<{ id: string } | undefined>("attach", { ...file, data: note.picture }).catch(() => undefined);
      if (sent?.id) { pictured.push(index); attachmentPreviews.set(sent.id, `data:${file.mimeType};base64,${note.picture}`); }
    }
    parts.push(foundryNotesMessage({ id, title: mockup.title, version }, notes, pictured));
    foundryNotes.waiting.delete(key);
    foundryNotes.said.delete(key);
    foundryOut.push({ letter: crypto.randomUUID(), kind: "change", id, version, since: version, about: version, notes, session: state.session.id, chat, state: "working", rides: true });
  }
  outOnPage(foundryOut, foundryNotes);
  keepFoundryNotes();
  foundryNotesWatch?.paint();
  return parts.join("\n\n");
}
/// What was sent to the chats from Foundry and has not come back yet.
let foundryOut: FoundryOut[] = [];
/// What became of the last of it, by mockup, for the line at its foot: the version that landed, what the chat answered
/// instead, or why it wasn't sent. It is over once you write something new.
type FoundryNews = { kind: "landed"; version: number } | { kind: "answer" | "failed"; text: string; chat?: { id: string; title: string } };
const foundryNews = new Map<string, FoundryNews>();
/// Where the sliders of each version stand, by "id:version".
const foundryTurns: KnobStore = new Map();
/// Versions that came back from notes: each outlines what changed while the page stays open.
const foundryChanged = new Set<string>();
/// The variant a version that came back opens on: the one you were looking at (foundryOpenFollows).
const foundryWant = new Map<string, string>();
let archivedChats: ChatsPageChat[] | null = null;
let routinesHere: Routine[] | null = null;
/// `draft` and `edit` are the words being typed, `reading` and `editReading` how the daemon reads them.
const routineUi: { draft: string; reading: RoutineReading | null; refused: boolean; open: string | null; edit: string | null; editReading: RoutineReading | null; error: string }
  = { draft: "", reading: null, refused: false, open: null, edit: null, editReading: null, error: "" };
let customizeData: CustomizeView | null = null;
const customizeUi: CustomizeUi = { editing: null, error: "" };
async function customizeCall(method: string, args: Record<string, unknown> = {}) {
  try {
    const result = await api<unknown>(method, args);
    customizeUi.error = "";
    return result;
  } catch (error) {
    customizeUi.error = errorWords(error);
    renderPage();
    return undefined;
  }
}
async function loadCustomize() {
  const view = await customizeCall("customize") as CustomizeView | undefined;
  if (view) customizeData = view;
  renderPage();
}
/// Unfolds a file under its row, or folds it when it is already open.
async function editCustomizable(path: string) {
  if (customizeUi.editing?.path === path) { customizeUi.editing = null; return renderPage(); }
  customizeUi.editing = { path, text: null };
  renderPage();
  const read = await customizeCall("customize-read", { path }) as { text: string } | undefined;
  if (customizeUi.editing?.path !== path) return;
  if (!read) { customizeUi.editing = null; return renderPage(); }
  customizeUi.editing.text = read.text;
  renderPage();
  document.querySelector<HTMLTextAreaElement>("#page .cz-edit textarea")?.focus({ preventScroll: true });
}
/// Settings: the section shown, the search, the row whose words are unfolded,
/// and what the host read from config.toml and the daemon.
const settingsUi = { section: "general" as SettingsSection, query: "", fold: "", error: "" };
/// Settings › Browser (pass 261 A): sign-ins from your other browsers, for the project open now.
const signins = { root: "", from: "", data: null as BrowserSigninsView["data"], picked: [] as string[], busy: "" as BrowserSigninsView["busy"], said: "" };
const signinsRoot = () => { const here = document.getElementById("sidebar-sessions")?.dataset.workspace || state?.workspace || ""; return isPlain() || !here ? "" : here; };
async function loadSignins(from?: string) {
  const root = signinsRoot();
  if (root !== signins.root) Object.assign(signins, { root, data: null, picked: [], said: "", from: "" });
  if (!root) return renderPage();
  signins.busy = "list"; renderPage();
  try {
    signins.data = await api<NonNullable<BrowserSigninsView["data"]>>("browser-signins", { root, ...(from ?? signins.from ? { from: from ?? signins.from } : {}) });
    signins.from = signins.data.from ?? "";
    // The sites you ticked stay ticked while they are still there to bring.
    signins.picked = signins.picked.filter((site) => signins.data!.sites.some((one) => one.site === site && !one.never));
  } catch (error) { signins.data = { sources: [], from: null, sites: [], kept: [], error: errorWords(error) }; }
  signins.busy = ""; renderPage();
}
/// Settings › Memory (pass 291 A): both halves for the project open now.
const memoryPage = { root: "", data: null as MemoryPageView["data"], editing: "", error: "" };
async function loadMemoryPage() {
  memoryPage.root = signinsRoot();
  try {
    const view = await api<MemoryView>("memory-read", { root: memoryPage.root });
    memoryPage.data = { you: view.you, project: view.project ? { name: projectLabel(view.project.root), lines: view.project.lines, tidy: view.project.tidy } : null };
    memoryPage.error = "";
  } catch (error) { memoryPage.error = errorWords(error); }
  renderPage();
}
/// A line's new words, saved on Enter or when the field loses focus; Esc keeps the old ones.
async function saveMemoryEdit(input: HTMLInputElement, keep: boolean) {
  if (!memoryPage.editing) return;
  memoryPage.editing = "";
  const to = input.value.trim(), text = input.dataset.text ?? "";
  if (keep && to && to !== text) await api("memory-edit", { root: memoryPage.root, scope: input.dataset.scope, text, to }).catch((error) => { settingsUi.error = errorWords(error); });
  return loadMemoryPage();
}
document.addEventListener("keydown", (event) => {
  const input = event.target instanceof HTMLInputElement && event.target.classList.contains("mem-edit") ? event.target : null;
  if (!input || event.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
  event.preventDefault(); event.stopPropagation();
  void saveMemoryEdit(input, event.key === "Enter");
}, true);
document.addEventListener("focusout", (event) => {
  const input = event.target instanceof HTMLInputElement && event.target.classList.contains("mem-edit") ? event.target : null;
  if (input) void saveMemoryEdit(input, true);
});
let googleAIForm: GoogleAIForm | null = null;
function clearGoogleAIForm() {
  if (!googleAIForm) return;
  googleAIForm.clear(); googleAIForm.element.remove(); googleAIForm = null;
  const root = document.getElementById("page");
  if (root) delete root.dataset.html;
}
window.addEventListener("pagehide", clearGoogleAIForm);
let settingsInfo: SettingsInfo | null = null, usageScores: ModelScore[] | null = null,
  /// The window's zoom, read from the desktop shell when Settings opens.
  zoomLevel: number | null = null;
/// Settings › General, kept on this device.
let openOn: "home" | "last" = "home", keepAwake = true;
/// Where the app's own update stands (desktop release builds), for Settings.
let appUpdate: AppUpdate | null = null;
document.addEventListener("demesne:app-update", (event) => {
  appUpdate = (event as CustomEvent<AppUpdate>).detail;
  if (pageOpen === "settings") renderPage();
});
/// The Updates rows: only on a release build. The switch, then the version
/// with when it last looked and Check now (pass 193 A).
function updatesSetting(): { on: boolean; line: string; check: NonNullable<ReturnType<typeof updateCheckLine>> } | undefined {
  const update = appUpdate;
  if (!update || update.state === "off") return undefined;
  const check = updateCheckLine(update);
  if (!check) return undefined;
  const on = update.state !== "idle" || update.enabled;
  return { on, line: on ? "Looks every 4 hours and downloads in the background. It never restarts while something works." : "Off: it only looks when you check", check };
}
try { if (localStorage.getItem("demesne-open-on") === "last") openOn = "last"; if (localStorage.getItem("demesne-awake") === "off") keepAwake = false; } catch {}
/// Settings › Appearance › Glass and Ink, kept on this device.
let activityBorder = true;
try { activityBorder = localStorage.getItem("demesne-activity-border") !== "off"; } catch {}
let glassLevel = (window as { demesneDesktop?: { glassSharp?: boolean } }).demesneDesktop?.glassSharp ? GLASS_SHARP_DEFAULT : GLASS_DEFAULT, inkName: Ink = "neutral";
try {
  const saved = Number(localStorage.getItem("demesne-glass"));
  if (localStorage.getItem("demesne-glass") !== null && Number.isFinite(saved)) glassLevel = Math.min(100, Math.max(0, saved));
  const ink = localStorage.getItem("demesne-ink");
  if (isInk(ink)) inkName = ink;
} catch {}
function applyGlass() {
  const { shell, panel, back } = glassAlphas(glassLevel), root = document.documentElement.style;
  root.setProperty("--shell-a", String(shell)); root.setProperty("--panel-a", String(panel)); root.setProperty("--back-a", String(back));
}
function applyInk() {
  if (inkName === "neutral") delete document.documentElement.dataset.ink;
  else document.documentElement.dataset.ink = inkName;
}
/// What the window opens in next time, before the app is up (look.ts).
function keepLook() {
  const root = document.documentElement, { theme, appearance, ink } = root.dataset;
  if (!theme) return;
  try { localStorage.setItem("demesne-look", JSON.stringify({ theme, appearance, ink, style: root.style.cssText })); } catch { /* storage may be off */ }
}
applyGlass(); applyInk();
async function settingsCall(method: string, args: Record<string, unknown> = {}) {
  try {
    settingsInfo = await api<SettingsInfo>(method, args);
    settingsUi.error = "";
  } catch (error) {
    settingsUi.error = errorWords(error);
  }
  renderPage();
}
async function saveSystemThemeSource(enabled: boolean, path: string) {
  try {
    await api("theme-system-source",{enabled,path});
    settingsUi.error="";
  }catch(error) { settingsUi.error=error instanceof Error?error.message:String(error); }
  renderPage();
}
function loadSettings() {
  void settingsCall("settings-info");
  void loadArchived();
  void api("providers-refresh").catch(() => {});
  void loadPlanLimits().then(() => renderPage());
  void api<ModelScoreboardResponse>("model-scores").then((result) => { usageScores = result.models; renderPage(); }, () => { usageScores = usageScores ?? []; renderPage(); });
  if (window.demesne.mode === "desktop")
    void api<{ zoom?: number }>("desktop-zoom").then((result) => { zoomLevel = typeof result?.zoom === "number" ? result.zoom : null; renderPage(); }, () => {});
}
function settingsView(): SettingsView {
  const s = state!, session = s.session;
  const here = document.getElementById("sidebar-sessions")?.dataset.workspace || s.workspace;
  const mode = !session ? null : s.planOnly ? "plan" : session.autoApprove ? "auto" : session.acceptEdits ? "edits" : "ask";
  return {
    section: settingsUi.section, query: settingsUi.query, fold: settingsUi.fold, error: settingsUi.error,
    mac: /Mac/i.test(navigator.platform), glass: document.documentElement.classList.contains("glass"), desktop: window.demesne.mode === "desktop", home: settingsInfo?.home ?? "",
    info: settingsInfo,
    general: { openOn, awake: keepAwake, updates: updatesSetting(), news: unopened(newsSeen(localStorage)).length },
    notify: notifyOn,
    appearance: { theme: s.theme, themes: s.themes.map((name) => {
      const option = s.themeOptions.find((item) => item.name === name);
      return { name, label: option?.label ?? name, light: option ? isLightTheme(name) : undefined,
        colors: option?.colors ? { bg: option.colors.ink, surface: option.colors.surface, accent: option.colors.electric, text: option.colors.paper } : undefined };
    }), canUndo: s.themeCanUndo, systemSource: s.systemThemeSource, zoom: zoomLevel, glass: glassLevel, ink: inkName, homeSky: homeSkyPiece, activityBorder },
    archived: archivedChats,
    usage: usageScores,
    modelWords,
    permissions: { mode, asks: s.asks },
    model: { words: modelWords(s.model), provider: s.model.provider ?? "", reasoning: s.reasoning ?? "", chatgpt: s.model.provider === "ChatGPT" ? s.chatgptAccount?.email ?? s.chatgptAccount?.label ?? "" : null },
    providers: s.providers,
    connectors: s.connectors,
    agents: s.agents,
    chats: { here: s.sessions.filter((item) => item.workspace === here && item.turns).length, all: s.sessions.filter((item) => item.turns).length },
    online: s.connection === "online",
    plans: [...planLimits].sort((a, b) => Number(b.provider === s.model.provider) - Number(a.provider === s.model.provider)),
    browser: { project: signins.root ? projectLabel(signins.root) : "", root: signins.root || null, data: signins.data, picked: signins.picked, busy: signins.busy, said: signins.said },
    memory: { data: memoryPage.data, editing: memoryPage.editing, error: memoryPage.error },
  };
}
/// The sidebar holds Settings' list while it is open; the search keeps the
/// keyboard and its caret across a redraw.
let settingsNavHtml = "";
function renderSettingsNav() {
  const sidebar = document.getElementById("desktop-sidebar"), nav = document.getElementById("settings-nav");
  if (!sidebar || !nav) return;
  const open = pageOpen === "settings";
  if (open !== sidebar.classList.contains("settings-open")) document.dispatchEvent(new CustomEvent("demesne:settings-open", { detail: open }));
  sidebar.classList.toggle("settings-open", open);
  nav.hidden = !open;
  if (!open) { settingsNavHtml = ""; return; }
  const html = settingsNav({ section: settingsUi.section, query: settingsUi.query, archived: archivedChats, info: settingsInfo });
  if (html === settingsNavHtml) return;
  const search = document.activeElement?.id === "settings-search" ? (document.activeElement as HTMLInputElement) : null, at = search?.selectionStart ?? 0;
  nav.innerHTML = settingsNavHtml = html;
  if (search) { const again = el<HTMLInputElement>("settings-search"); again.focus({ preventScroll: true }); again.setSelectionRange(at, at); }
}
function settingsSection(id: SettingsSection) {
  id = settingsHome(id);
  settingsUi.section = id;
  settingsUi.query = settingsUi.fold = "";
  const search = document.getElementById("settings-search") as HTMLInputElement | null;
  if (search) search.value = "";
  if (id === "general" || id === "providers" || id === "permissions" || id === "connectors" || id === "data") loadSettings();
  if (id === "connectors") void loadSignins();
  if (id === "memory") { memoryPage.editing = ""; void loadMemoryPage(); }
  renderPage();
  document.getElementById("page")?.scrollTo?.({ top: 0 });
}
/// A number typed in Settings, saved when you press Enter or leave the field.
function saveSettingsNumber(input: HTMLInputElement) {
  const value = parseNumber(input.value), was = Number(input.dataset.value);
  if (value === was) { input.value = was.toLocaleString("en-US"); return; }
  if (value === null || value <= 0) { input.value = was.toLocaleString("en-US"); settingsUi.error = "Type a whole number, like 400k or 2M."; renderPage(); return; }
  void settingsCall("settings-config", { key: input.dataset.key, value });
}
/// Keeps the Mac awake while a turn runs, when Settings says so.
let awakeAsked: boolean | null = null;
function renderAwake() {
  if (!state || window.demesne.mode !== "desktop") return;
  const working = keepAwake && state.connection === "online" && (Boolean(state.activeTurnId)
    || state.sessions.some((item) => item.status === "running" || item.status === "queued"));
  if (working === awakeAsked) return;
  awakeAsked = working;
  void api("desktop-awake", { on: working }).catch(() => {});
}
/// Open on Last chat: the chat you were in when the window last closed.
let lastChatOpened = false;
function renderLastChat() {
  if (!state || state.connection !== "online") return;
  const session = state.session;
  if (!lastChatOpened) {
    lastChatOpened = true;
    let saved: { id?: string; path?: string } | null = null;
    try { saved = JSON.parse(localStorage.getItem("demesne-last-chat") ?? "null"); } catch {}
    if (openOn === "last" && saved?.id && saved.id !== session?.id && state.sessions.some((item) => item.id === saved!.id)) {
      const here = !saved.path || saved.path === state.workspace;
      void act(() => dispatch(here ? "select-session" : "project-session", here ? { id: saved!.id } : { id: saved!.id, path: saved!.path }));
      return;
    }
  }
  if (session && inSession()) try { localStorage.setItem("demesne-last-chat", JSON.stringify({ id: session.id, path: session.workspace?.root ?? null })); } catch {}
}
/// Where you were in the chat when a page (Foundry, Settings, …) covered it:
/// the page scrolls the same stage, so closing it puts the chat back there.
let chatPlace: { id: string; top: number; follow: boolean } | null = null;
function openPage(kind: "" | PageKind) {
  const was = pageOpen;
  const stage = document.getElementById("stage");
  if (!was && kind && stage && state?.session) chatPlace = { id: state.session.id, top: stage.scrollTop, follow };
  if (kind && stage && kind !== was) stage.scrollTop = 0;
  if (was === "settings" && kind !== "settings") clearGoogleAIForm();
  pageOpen = kind;
  if (kind === "foundry") foundryLooked();
  sidebarSignature = heroSignature = "";
  if (kind === "active" || kind === "archived") { if (was !== "active" && was !== "archived") Object.assign(chatsSearch, { query: "", hits: null, error: "" }); void loadArchived(); }
  if (kind === "news") seeNews();
  if (kind === "scheduled") { if (was !== "scheduled") Object.assign(routineUi, { error: "", open: null, edit: null, editReading: null }); void loadRoutines(); }
  if (kind === "customize") { if (was !== "customize") Object.assign(customizeUi, { editing: null, error: "" }); void loadCustomize(); }
  if (kind === "foundry") {
    if (was !== "foundry") {
      foundryUi.error = "";
      // What changed was shown the last time the page was open.
      foundryChanged.clear(); foundryWant.clear();
      // Pass 273 A: the front page, unless a link asked for a mockup.
      if (!foundryFocus) { foundryGallery.one = null; foundryOpen = null; }
      foundryFrontTop = 0;
    }
    foundrySaves = foundrySaveCount(); void loadFoundry();
  }
  if (kind === "settings" && was !== "settings") { Object.assign(settingsUi, { query: "", fold: "", error: "" }); loadSettings(); }
  if (kind === "today") { if (was !== "today") Object.assign(todayUi, { replying: "", error: "", picking: "", profile: null }); todayDot.clear(); void loadSocials(); }
  if (state) renderState({ ...state });
  if (kind === "active" || kind === "archived") document.querySelector<HTMLElement>("#page .cp-tab.on")?.focus({ preventScroll: true });
  if (kind === "scheduled") document.querySelector<HTMLInputElement>("#routine-new input")?.focus({ preventScroll: true });
  if (kind === "settings" && was !== "settings") document.querySelector<HTMLElement>("#settings-nav .st-nav.on")?.focus({ preventScroll: true });
  if (!kind && was === "settings") document.querySelector<HTMLElement>(".sidebar-settings")?.focus({ preventScroll: true });
  if (!kind && was) {
    const place = chatPlace;
    chatPlace = null;
    if (place && stage && place.id === state?.session?.id) {
      const put = () => { follow = place.follow; stage.scrollTop = place.follow ? stage.scrollHeight : place.top; lastStageTop = stage.scrollTop; };
      put();
      requestAnimationFrame(put);
    // Another chat came to be open under the page: it opens at its end, unless it has a line to read on from.
    } else if (stage && follow) stage.scrollTop = stage.scrollHeight;
  }
}
/// Foundry saves seen in this window's chats: a new one refreshes the page.
function foundrySaveCount() {
  return (state?.runs ?? []).reduce((count, run) => count + tools(run).filter((tool) => (tool.name === "foundry_save" || tool.name === "foundry_models" || tool.name === "foundry_edit") && tool.state === "done").length, 0);
}
async function loadFoundry() {
  try {
    const [shelf, marks] = await Promise.all([api<FoundryListResponse>("foundry-shelf"), api<{ pins: string[]; shared: string[] }>("desktop-foundry-gallery").catch(() => null)]);
    if (marks) { foundryPins = marks.pins; foundryShared = new Set(marks.shared); }
    const lookFor = foundryHere();
    if (!lookFor) foundryLook = null;
    else void api<ProjectLook | null>("foundry-look", { workspace: lookFor }).then((look) => {
      const changed = JSON.stringify(foundryLook) !== JSON.stringify({ workspace: lookFor, look });
      foundryLook = { workspace: lookFor, look };
      if (changed && pageOpen === "foundry" && !foundryGallery.one && !document.querySelector("#page #fg-q:focus")) renderPage();
    }).catch(() => {});
    const opened = foundryOpen && foundryList?.find((item) => item.id === foundryOpen!.id)?.version;
    foundryList = shelf.artifacts;
    foundryVersions = shelf.versions ?? shelf.artifacts.map((item) => ({ artifactId: item.id, version: item.version, createdAt: item.updatedAt, sessionId: item.sessionId, note: "" }));
    foundryNames = shelf.artifacts.map(({ id, title, version, description, kind }) => ({ id, title, version, description: description ?? "", kind }));
    foundryUi.error = "";
    foundryOpenFollows(opened ?? undefined, foundryNotesBack());
    foundryNotesCarry();
    keepFoundryNotes();
  } catch (error) {
    foundryList = foundryList ?? [];
    foundryVersions = foundryVersions ?? [];
    foundryUi.error = errorWords(error);
  }
  renderPage();
  showFoundryFocus();
}
/// What you asked for came back as a new version (pass 233 A, pass 298 A): its page outlines what changed, and the line at
/// its foot says it is here. Looking at that mockup, you go on to the new version; anywhere else you stay where you are.
function foundryNotesBack(): FoundryOut[] {
  const { left, back } = outAfter(foundryOut, foundryVersions ?? []);
  foundryOut = left;
  outOnPage(foundryOut, foundryNotes);
  for (const item of back) {
    const now = foundryList?.find((one) => one.id === item.id);
    if (!now) continue;
    foundryNews.set(item.id, { kind: "landed", version: now.version });
    if (item.state === "working" && !item.rides) foundryLanded.push({ letter: item.letter, id: item.id, session: item.session });
    if (item.kind !== "change") continue;
    foundryChanged.add(shelfKey(item.id, now.version));
    if (foundryOpen?.id !== item.id && foundryLooking(shelfKey(item.id, item.version))) foundryFocus = { id: item.id };
  }
  return back;
}
/// Whether a mockup on the long page is on screen now. `most`: it covers the middle of it.
function foundryLooking(key: string, most = false) {
  const section = pageOpen === "foundry" && foundryGallery.one ? document.querySelector<HTMLElement>(`#page [data-fd="${CSS.escape(key)}"]`) : null;
  if (!section) return false;
  const view = el("stage").getBoundingClientRect(), box = section.getBoundingClientRect(), in_ = most ? view.height / 4 : 0;
  return box.bottom > view.top + in_ && box.top < view.bottom - in_;
}
/// The mockup you have open was at its newest, and a newer version came (from the line at its foot, an error you
/// sent or the chat): the newer one takes its place at the top, and the one you had goes under it. While you edit its
/// text it stays where you are, and so does an older version, unless you asked for a change to that one.
function foundryOpenFollows(was: number | undefined, back: readonly FoundryOut[]) {
  const open = foundryOpen, now = open && foundryList?.find((item) => item.id === open.id)?.version;
  if (!open || !now || now <= open.at || open.editing) return;
  if (open.at !== was && !back.some((item) => item.id === open.id && item.about === open.at)) return;
  const variant = foundryStages?.showing(shelfKey(open.id, open.at)), looking = foundryLooking(shelfKey(open.id, open.at));
  if (variant) foundryWant.set(shelfKey(open.id, now), variant);
  foundryNews.set(open.id, { kind: "landed", version: now });
  foundryOpen = { id: open.id, at: now, shown: now, ...(open.from ? { from: open.from } : {}), ...(open.code !== undefined ? { code: null } : {}) };
  if (open.code !== undefined) void foundryCode(foundryOpen);
  // Further down the long page, looking at another mockup, you stay there.
  if (looking) foundryFocus = { id: open.id };
}
/// Notes are pinned to a mockup's newest version. When a newer one arrives
/// (from other notes, or from the chat), the notes still waiting move to it.
function foundryNotesCarry() {
  const newest = (key: string) => { const at = key.lastIndexOf(":"), now = foundryList?.find((item) => item.id === key.slice(0, at)); return now ? shelfKey(now.id, now.version) : null; };
  for (const [key, notes] of [...foundryNotes.waiting]) {
    const to = newest(key);
    if (to === key) continue;
    foundryNotes.waiting.delete(key);
    if (to) foundryNotes.waiting.set(to, [...(foundryNotes.waiting.get(to) ?? []), ...notes]);
  }
  for (const key of [...foundryNotes.said.keys()]) if (newest(key) !== key) foundryNotes.said.delete(key);
  const draft = foundryNotes.draft, to = draft && newest(draft.key);
  if (draft && to !== draft.key) foundryNotes.draft = to ? { ...draft, key: to } : null;
}
/// While something is with the model: when its turn has ended and no new
/// version came, the line under the mockup says so instead of working on.
function foundryNotesTick() {
  if (!state || state.activeTurnId || state.busy || state.queue.trim()) return;
  // Notes that went with a message you typed: this chat is where they are.
  for (const item of foundryOut) if (item.rides && item.session === state.session?.id) void foundryEnded(item);
}
async function foundryEnded(item: FoundryOut, done?: Extract<MailState, { state: "done" }>) {
  if (item.ended) return;
  item.ended = true;
  // One more read of the shelf, in case the save and the turn's end crossed.
  await loadFoundry();
  const left = foundryOut.find((one) => one.letter === item.letter);
  if (!left) return;
  // Foundry couldn't be read just now: asked again on the next round.
  if (foundryUi.error) { left.ended = false; return; }
  dropOut(left);
  // A newer version that isn't this chat's (one you saved yourself, or a helper's) says enough by being there.
  if (left.version !== left.since || left.kind !== "change") return;
  const chat = { id: left.session, title: left.chat };
  foundryNews.set(left.id, done?.how ? { kind: "failed", text: done.how === "failed" ? "The chat stopped with an error before a new version came." : "It was stopped before a new version came.", chat }
    : { kind: "answer", text: plainAnswer(done?.says ?? "") || NOTHING_CAME, chat });
  if (left.notes.length) foundryNotes.said.set(shelfKey(left.id, left.version), NOTHING_CAME);
  foundryNotesWatch?.paint(); paintFoundryLine();
}
function dropOut(item: FoundryOut) {
  foundryOut = foundryOut.filter((one) => one.letter !== item.letter);
  outOnPage(foundryOut, foundryNotes);
  foundryNotesWatch?.paint();
}
/// The chat words about a mockup go to: the one that made it, in any project; the one you have open when that one is
/// gone. A thread's mockup goes to the chat that started the thread.
function foundryChat(id: string, version: number): { id: string; title: string } {
  const there = (chat: string) => !deletedSessions.has(chat) && state!.sessions.some((item) => item.id === chat);
  const made = chatOf(foundryList ?? [], foundryVersions ?? [], id, version, there);
  const chat = made && state!.threads.from && state!.threads.list.some((job) => job.sessionId === made) ? state!.threads.from : made ?? state!.session?.id;
  if (!chat) throw new Error("The chat that made it is gone. Open a chat first, and it goes there.");
  return { id: chat, title: state!.sessions.find((item) => item.id === chat)?.title || "the chat" };
}
/// Sends words about a mockup to its chat, as a message there, and follows them. The chat you have open stays open,
/// with what you typed in it; a chat that is still working gets them when it is done, never in the middle of a turn.
async function sendFoundryOut(item: FoundryOut, text: string, pictures: { name: string; mimeType: string; data: string }[] = []) {
  const sent = await api<MailState>("foundry-send", { letter: item.letter, id: item.session, text, pictures });
  foundryOutIs(item, sent);
  // Your pictures show in the chat at once, without reading them back.
  if (sent.state === "working") for (const [index, id] of sent.pictures.entries()) if (pictures[index]) attachmentPreviews.set(id, `data:${pictures[index].mimeType};base64,${pictures[index].data}`);
}
function foundryOutIs(item: FoundryOut, now: MailState) {
  if (now.state === "failed") {
    const left = foundryOut.find((one) => one.letter === item.letter);
    if (left) foundryNotSent(left, now.error);
  } else if (now.state === "done") void foundryEnded(item, now);
  else if (item.state !== now.state) {
    item.state = now.state;
    outOnPage(foundryOut, foundryNotes);
    if (item.notes.length) keepFoundryNotes();
    foundryNotesWatch?.paint(); paintFoundryLine();
  }
}
/// Not sent: your words go back in the line, notes on their parts and sliders to be sent again, and the line says why.
function foundryNotSent(item: FoundryOut, why: string) {
  dropOut(item);
  const key = shelfKey(item.id, item.version);
  if (item.kind === "error") {
    const errors = foundryErrors.get(shelfKey(item.id, item.about));
    if (errors) { delete errors.sent; errors.failed = `Not sent: ${why}`; }
    foundryErrorsWatch?.paint();
    return paintFoundryLine();
  }
  if (item.notes.length) {
    foundryNotes.waiting.set(key, [...item.notes, ...(foundryNotes.waiting.get(key) ?? [])]);
    foundryNotes.said.set(key, `Not sent: ${why}`);
    keepFoundryNotes();
  }
  if (item.words) foundryLine?.back(item.id, item.words);
  if (foundryOpen?.id === item.id) foundryQuiet(foundryOpen);
  const turns = foundryTurns.get(shelfKey(item.id, item.about));
  if (turns) for (const name of Object.keys(item.set ?? {})) delete turns.sent[name];
  foundryNews.set(item.id, { kind: "failed", text: `Not sent: ${why}` });
  foundryNotesWatch?.paint(); paintFoundryLine();
}
/// How far what you sent is, and, while Foundry is open and any chat works, whether something new was made: a chat
/// that isn't the open one saves its mockups without this window hearing of it.
let foundryRounds = 0, foundryRounding = false;
setInterval(async () => {
  if (!state || foundryRounding) return;
  const mail = foundryOut.filter((item) => !item.rides && item.state !== "sending" && !item.ended);
  const looking = pageOpen === "foundry" && foundryVersions !== null && (foundryRounds++ % 2 === 0) && (mail.length > 0 || state.sessions.some((item) => item.status === "running" || item.status === "queued"));
  if (!mail.length && !looking && !foundryLanded.length) return;
  foundryRounding = true;
  try {
    for (const item of foundryLanded) if ((await api<MailState>("foundry-sent", { letter: item.letter })).state !== "working") foundryLanded = foundryLanded.filter((one) => one !== item);
    if (foundryOpen && (mail.some((item) => item.id === foundryOpen?.id) || foundryLanded.some((item) => item.id === foundryOpen?.id))) await readFoundryAsk(true);
    for (const item of mail) foundryOutIs(item, await api<MailState>("foundry-sent", { letter: item.letter }));
    if (looking) {
      const shelf = await api<FoundryListResponse>("foundry-shelf"), marks = (list: readonly { artifactId: string; version: number }[]) => list.map((item) => shelfKey(item.artifactId, item.version)).join();
      if (shelf.versions && marks(shelf.versions) !== marks(foundryVersions ?? [])) await loadFoundry();
    }
  } catch { /* The daemon is away for a moment: the next round asks again. */ }
  finally { foundryRounding = false; }
}, 1500);
/// A piece of the window as it shows now: the picture a note carries of its part.
const cropWindow = (rect: { x: number; y: number; width: number; height: number }) => api<{ data: string } | null>("desktop-crop", rect).then((shot) => shot?.data ?? null, () => null);
/// Send a mockup's waiting notes as one message to the chat that made it,
/// so one new version holds every correction. The page stays on Foundry.
/// The opened mockup's go with whatever else is in the line at its foot.
async function sendFoundryNotes(key: string) {
  if (foundryOpen && key === shelfKey(foundryOpen.id, foundryOpen.at)) return sendFoundryLine();
  const notes = foundryNotes.waiting.get(key), at = key.lastIndexOf(":"), id = key.slice(0, at), version = Number(key.slice(at + 1));
  const mockup = foundryList?.find((item) => item.id === id);
  if (!notes?.length || !mockup || !state) return;
  await sendFoundryChange({ letter: crypto.randomUUID(), kind: "change", id, version: mockup.version, since: mockup.version, about: version, notes, says: changeSaid({ notes }), session: "", chat: "", state: "sending" }, { notes });
}
/// Pass 298 A: everything in the line at the opened mockup's foot goes in one send: your words, its notes, its sliders.
async function sendFoundryLine(words = foundryLine?.words() ?? "") {
  const open = foundryOpen, mockup = open && foundryList?.find((item) => item.id === open.id);
  if (!open || !mockup || !state || open.editing) return;
  const key = shelfKey(open.id, open.at), notes = foundryNotes.waiting.get(key) ?? [], turns = foundryTurns.get(key), knobs = knobsToSend(turns);
  if (!words && !notes.length && !knobs.length) return;
  const set = Object.fromEntries(knobs.map((knob) => [knob.name, knobAt(turns!, knob)])), change = { words, notes, knobs, set };
  if (turns) Object.assign(turns.sent, set);
  foundryQuiet(open);
  foundryLine?.sent();
  await sendFoundryChange({ letter: crypto.randomUUID(), kind: "change", id: open.id, version: mockup.version, since: mockup.version, about: open.at, notes, words, says: changeSaid(change), set, session: "", chat: "", state: "sending" },
    { ...change, newest: mockup.version, variant: foundryStages?.showing(key) || foundryWant.get(key) });
}
async function sendFoundryChange(item: FoundryOut, change: FoundryChange) {
  const notes = item.notes, title = foundryList?.find((one) => one.id === item.id)?.title ?? "", key = shelfKey(item.id, item.about);
  foundryNotes.waiting.delete(key); foundryNotes.said.delete(key); foundryNews.delete(item.id);
  foundryOut.push(item);
  try {
    const chat = foundryChat(item.id, item.about);
    item.session = chat.id; item.chat = chat.title;
    outOnPage(foundryOut, foundryNotes);
    if (notes.length) keepFoundryNotes();
    foundryNotesWatch?.paint(); paintFoundryLine();
    // Each part's picture goes with the message, as far as a message can carry pictures.
    // A note sent the moment it was written may still be having its picture taken.
    await Promise.race([Promise.all(notes.map((note) => note.picturing)), new Promise((done) => setTimeout(done, 1500))]);
    const pictured = notes.flatMap((note, index) => note.picture ? [index] : []).slice(0, 10);
    await sendFoundryOut(item, changeMessage({ id: item.id, title, version: item.about }, { ...change, pictured }), pictured.map((index) => ({ ...notePictureFile(notes[index]!, index), data: notes[index]!.picture! })));
  } catch (error) { foundryNotSent(foundryOut.find((one) => one.letter === item.letter) ?? item, errorWords(error)); }
  foundryNotesWatch?.paint(); paintFoundryLine();
}
/// The line at the opened mockup's foot (foundry-line.ts): one element beside the page, so a redraw never touches it.
let foundryLine: FoundryLine | null = null;
/// Changes that landed while their turn goes on: what it still wants a yes for is asked under the mockup too.
let foundryLanded: { letter: string; id: string; session: string }[] = [];
/// The question the opened mockup's chat still has about it. A model asks and draws on, or asks and ends its turn: either
/// way it waits here until you answer or dismiss it. Read again when that chat changes, and while it works.
let foundryAsked: { id: string; session: string; ask: MockupAsk | null } | null = null, foundryAskedAt = "", foundryAskReading = false;
async function readFoundryAsk(again = false) {
  const open = foundryOpen;
  if (!open || !state || !foundryLine?.shown || foundryAskReading) return;
  let session: string;
  try { session = foundryChat(open.id, open.at).id; } catch { return; }
  const chat = state.sessions.find((item) => item.id === session), made = (foundryVersions ?? []).flatMap((item) => item.artifactId === open.id && item.turnId ? [item.turnId] : []);
  const at = JSON.stringify([open.id, session, made.length, chat?.status, chat?.turns, chat?.updatedAt, session === state.session?.id ? state.questions.map((item) => [item.id, item.revision]) : null]);
  if (at === foundryAskedAt && !again) return;
  foundryAskReading = true;
  try {
    const ask = await api<MockupAsk | null>("foundry-asks", { session, id: open.id, made });
    foundryAskedAt = at;
    const changed = JSON.stringify(ask) !== JSON.stringify(foundryAsked?.id === open.id ? foundryAsked.ask : null);
    foundryAsked = { id: open.id, session, ask };
    if (changed) paintFoundryLine();
  } catch { /* The daemon is away for a moment: read again at the next change. */ }
  finally { foundryAskReading = false; }
}
/// A command or a file the line can show whole: allowed there only when all of it can be read there.
const lineFits = (what: string) => what.length <= 200 && !/[\r\n]/.test(what);
/// What the chat that draws the opened mockup waits on you for, and how it is answered from here.
function foundryAsk(id: string): (LineAsk & { answer?(words: string, picked: boolean): Promise<unknown>; dismiss?(): Promise<unknown>; decide?(allow: boolean): Promise<unknown> }) | null {
  for (const session of new Set([...foundryOut.flatMap((item) => item.id === id && item.session && item.state === "working" ? [item.session] : []), ...foundryLanded.flatMap((item) => item.id === id ? [item.session] : [])])) {
    if (session === state?.session?.id) {
      const approval = state.approvals[0];
      if (!approval) continue;
      const input = approval.input as { argv?: unknown; command?: unknown; path?: unknown }, runs = approval.name === "run_command";
      const what = runs ? Array.isArray(input.argv) ? input.argv.join(" ") : String(input.command ?? "") : String(input.path ?? "");
      // Another agent changed the same file, or more than the line can show: the chat has the whole of it.
      return { kind: "yes", wants: `Wants to ${runs ? "run" : approval.name.replace(/_/g, " ")}`, what: what.slice(0, 200), whole: !approval.overlap && lineFits(what), decide: (allow) => api("permission", { id: approval.id, decision: allow ? "allow_once" : "deny" }) };
    }
    const ask = state?.sessions.find((item) => item.id === session)?.ask;
    if (ask?.kind !== "permission") continue;
    const all = ask.command === undefined ? ask.target : Array.isArray(ask.command) ? ask.command.join(" ") : ask.command;
    return { kind: "yes", wants: `Wants to ${ask.verb}`, what: all.slice(0, 200), whole: !ask.cut && lineFits(all) && !(ask.command === undefined && ask.target.endsWith("…")), decide: (allow) => api("away-permission", { session, id: ask.id, decision: allow ? "allow_once" : "deny" }) };
  }
  const asked = foundryAsked?.id === id ? foundryAsked : null, ask = asked?.ask;
  if (!asked || !ask) return null;
  return { kind: "question", text: ask.text, suggestions: ask.suggestions, open: ask.open,
    answer: (words, picked) => sendFoundryAnswer(id, asked.session, ask, words, picked),
    dismiss: () => api("foundry-dismiss", { session: asked.session, question: ask.id, revision: ask.revision }) };
}
/// Your answer goes to the chat that asked. The turn that works with it is followed like any change you ask for here.
async function sendFoundryAnswer(id: string, session: string, ask: MockupAsk, words: string, picked: boolean) {
  const letter = crypto.randomUUID(), now = await api<MailState | null>("foundry-answer", { letter, session, id, question: ask.id, index: ask.index, revision: ask.revision, answer: words, source: picked ? "suggestion" : "typed" });
  const mockup = foundryList?.find((item) => item.id === id);
  // The turn that asked still runs and is followed already: it reads the answer on its way.
  if (!now || !mockup || foundryOut.some((item) => item.id === id && item.session === session && item.state === "working")) return;
  foundryNews.delete(id);
  foundryOut.push({ letter, kind: "change", id, version: mockup.version, since: mockup.version, about: foundryOpen?.id === id ? foundryOpen.at : mockup.version, notes: [], says: words, session, chat: state?.sessions.find((item) => item.id === session)?.title ?? "", state: "working" });
  outOnPage(foundryOut, foundryNotes);
  foundryNotesWatch?.paint();
}
async function answerFoundryLine(id: string, act: (ask: NonNullable<ReturnType<typeof foundryAsk>>) => Promise<unknown> | undefined, words = "") {
  const ask = foundryAsk(id);
  if (!ask) return;
  // Answered or put away: it is over here at once, and comes back if that didn't arrive.
  if (ask.kind === "question" && foundryAsked) foundryAsked = { ...foundryAsked, ask: null };
  try { await act(ask); }
  catch (error) {
    if (words) foundryLine?.back(id, words);
    foundryNews.set(id, { kind: "failed", text: errorWords(error) });
  }
  paintFoundryLine();
  void readFoundryAsk(true);
}
/// Draws the line for the mockup you have open, while it is what you look at; away otherwise.
function paintFoundryLine() {
  const open = pageOpen === "foundry" && foundryGallery.one ? foundryOpen : null, mockup = open && foundryList?.find((item) => item.id === open.id);
  if (!open || !mockup || !state || !foundryLooking(shelfKey(open.id, open.at), true)) return foundryLine?.show(null);
  foundryLine ??= new FoundryLine({
    send: (words) => void sendFoundryLine(words),
    answer: (words) => { const id = foundryOpen?.id; if (id) { foundryLine!.sent(); void answerFoundryLine(id, (ask) => ask.answer?.(words, false), words); } },
    turn: (knob, value) => { if (foundryOpen) foundryStages?.turn(shelfKey(foundryOpen.id, foundryOpen.at), knob, value); },
    // The first letter of something new: what landed, or was answered, has been read.
    typed: () => {
      const open = foundryOpen, news = open && foundryNews.get(open.id), read = !!news && news.kind !== "failed";
      if (read) foundryNews.delete(open.id);
      if (open && foundryQuiet(open) || read) paintFoundryLine();
    },
  }, el("main"));
  const key = shelfKey(open.id, open.at), versions = foundryVersions ?? [], news = foundryNews.get(open.id), said = foundryNotes.said.get(key);
  const out = outFor(foundryOut, open.id), landed = news?.kind === "landed" && news.version === open.at && !open.compare ? versions.find((item) => item.artifactId === open.id && item.version === open.at) : undefined;
  let chat: { id: string; title: string } | null = null;
  try { chat = foundryChat(open.id, open.at); } catch { /* its chat is gone and none is open: sending says so */ }
  // A version that has just landed opens on the variant you were on, before its page has said so itself.
  const name = foundryStages?.showing(key) || foundryWant.get(key) || mockup.title;
  foundryLine.show({
    id: open.id, still: !!mockup.built || !!open.editing, chat: chat?.title ?? "the chat", knobs: open.compare || open.code !== undefined ? undefined : foundryTurns.get(key),
    offer: `Change ${name.length > 40 ? `${name.slice(0, 39).trimEnd()}…` : name}${open.at < mockup.version ? ` (v${open.at})` : ""}…`,
    notes: (foundryNotes.waiting.get(key) ?? []).map((note) => `${note.name}: ${note.text}`),
    says: lineSays({ chat: out?.item.session ? { id: out.item.session, title: out.item.chat } : news && "chat" in news && news.chat ? news.chat : chat,
      editing: open.editing ? open.said || EDIT_SAID : undefined, ask: foundryAsk(open.id), saved: savedLine(open, mockup.kind),
      failed: news?.kind === "failed" ? news.text : said && said !== NOTHING_CAME ? said : undefined,
      drawing: out ? { version: mockup.version + 1, says: out.item.kind === "error" ? "The error it hit" : out.item.says ?? "", queued: out.item.state === "line", behind: out.behind } : null,
      landed: landed ? { version: landed.version, note: landed.note, before: earlierOf(foundryVersionsOf(versions, open.id), landed.version) } : null,
      answer: news?.kind === "answer" ? news.text : undefined }),
  });
  landedSoonOver(open.id, landed?.version);
  void readFoundryAsk();
}
/// A version that landed says so until you have had time to read it with the window in front of you; then the line is
/// yours again, sliders and all.
let landedTimer = 0, landedFor = "";
function landedSoonOver(id: string, version: number | undefined) {
  const now = version === undefined || !document.hasFocus() ? "" : shelfKey(id, version);
  if (now === landedFor) return;
  landedFor = now; clearTimeout(landedTimer);
  const over = () => {
    if (foundryLine?.form.matches(":hover")) { landedTimer = window.setTimeout(over, 3_000); return; }
    landedFor = "";
    if (foundryNews.get(id)?.kind === "landed") { foundryNews.delete(id); paintFoundryLine(); }
  };
  if (now) landedTimer = window.setTimeout(over, 20_000);
}
window.addEventListener("focus", () => { if (foundryOpen) paintFoundryLine(); });
/// Scrolled on to another mockup, the line goes; back at the one you opened, it returns.
let foundryLineFrame = 0;
el("stage").addEventListener("scroll", () => {
  if (foundryLineFrame || pageOpen !== "foundry" || !foundryOpen) return;
  foundryLineFrame = requestAnimationFrame(() => { foundryLineFrame = 0; if (foundryOpen && foundryLooking(shelfKey(foundryOpen.id, foundryOpen.at), true) !== !!foundryLine?.shown) paintFoundryLine(); });
}, { passive: true });
/// Errors come back: what a mockup hit while you used it goes to the chat that made it.
async function sendFoundryError(key: string) {
  const at = key.lastIndexOf(":"), id = key.slice(0, at), version = Number(key.slice(at + 1));
  const errors = foundryErrors.get(key), mockup = foundryList?.find((item) => item.id === id);
  if (!errors?.errors.length || errors.sending || !mockup || !state) return;
  errors.sending = true; delete errors.failed;
  foundryErrorsWatch?.paint();
  try {
    const chat = foundryChat(id, version), item: FoundryOut = { letter: crypto.randomUUID(), kind: "error", id, version: mockup.version, since: mockup.version, about: version, notes: [], session: chat.id, chat: chat.title, state: "sending" };
    foundryOut.push(item);
    errors.sent = `“${chat.title}”`;
    await sendFoundryOut(item, foundryErrorMessage({ id, title: mockup.title, version }, errors.errors)).catch((error) => foundryNotSent(item, errorWords(error)));
  } catch (error) { errors.failed = `Not sent: ${errorWords(error)}`; }
  errors.sending = false;
  foundryErrorsWatch?.paint();
}
/// A chat link opens Foundry's long page at that mockup (its newest version
/// unless the link names one). Back returns to where you pressed it (pass 298).
let foundryFrontTop = 0;
function openFoundry(id: string, version?: number) {
  const front = pageOpen === "foundry" && !foundryGallery.one;
  if (front) foundryFrontTop = el("stage").scrollTop;
  foundryFocus = { id, ...(version ? { version } : {}) };
  growFoundry(id, version, front ? "front" : pageOpen === "foundry" ? foundryOpen?.from : pageOpen ? undefined : "chat");
  if (pageOpen !== "foundry") openPage("foundry"); else { renderPage(); showFoundryFocus(); }
}
function showFoundryFocus() {
  const focus = foundryFocus, root = document.getElementById("page");
  if (!focus || pageOpen !== "foundry" || !root || !foundryVersions) return;
  const version = focus.version ?? foundryVersions.find((item) => item.artifactId === focus.id)?.version;
  const target = version ? root.querySelector<HTMLElement>(`[data-fd="${CSS.escape(shelfKey(focus.id, version))}"]`) : null;
  if (!target) return;
  foundryFocus = null;
  // Scrolled to the top of the page, and grown: no outline around it to say which one.
  target.scrollIntoView({ block: "start" });
}
// Pass 273 A: the front page's search follows each key, and never submits.
document.addEventListener("input", (event) => { if (event.target instanceof HTMLInputElement && event.target.id === "fg-q") foundrySearchTyped(event.target.value); });
document.addEventListener("submit", (event) => { if (event.target instanceof HTMLElement && event.target.matches(".fg-search")) event.preventDefault(); });
/// The front page, as you left it.
function foundryHome() {
  foundryGallery.one = null; foundryOpen = null; foundryFocus = null;
  renderPage(); paintFoundryLine(); el("stage").scrollTop = foundryFrontTop;
}
/// Pass 273 A: on the front page, typing anywhere starts a search. With a mockup open (pass 298 A) it goes in the line at
/// its foot, also when the keyboard was in the mockup and its page had no use for the letter; the send key sends the line.
document.addEventListener("keydown", (event) => {
  if (pageOpen !== "foundry" || event.defaultPrevented || event.isComposing || overlay || stopPresenting) return;
  const target = event.target as HTMLElement | null;
  if (target?.closest("input:not([type=range]), textarea, select, [contenteditable=''], [contenteditable='true']")) return;
  if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && foundryLine?.shown && foundryLine.ready) { event.preventDefault(); return foundryLine.submit(); }
  if (event.metaKey || event.ctrlKey || event.altKey || event.key.length !== 1 || !/\S/.test(event.key)) return;
  if (foundryGallery.one) { if (foundryLine?.shown) foundryLine.type(event.isTrusted ? "" : event.key); return; }
  document.querySelector<HTMLInputElement>("#page #fg-q")?.focus({ preventScroll: true });
});
/// Surfaces, options and demos on the long page (pass 221 A).
let foundryStages: ReturnType<typeof watchFoundryStages> | null = null;
/// Errors a mockup hit while you used it, by "id:version", and the watcher that paints them.
const foundryErrors = new Map<string, FoundryErrorState>();
let foundryErrorsWatch: { paint(): void; stop(): void } | null = null;
/// Real data (Foundry step 5): a mockup that asks for live data from a site asks you first, under it.
let foundrySitesWatch: { paint(): void; stop(): void } | null = null;
/// Documents render through the app's sanitizer when they scroll near.
let foundryDocWatch: IntersectionObserver | null = null;
function watchFoundryDocs(root: HTMLElement) {
  foundryDocWatch?.disconnect();
  const docs = root.querySelectorAll<HTMLElement>(".fd-doc[data-md]");
  if (!docs.length) return;
  const fill = (element: HTMLElement) => {
    // A version changes in place while its ask fixes it, so the cache goes by when.
    const shelf = element.dataset.md!, key = `${shelf}@${element.dataset.at ?? ""}`, known = foundryDocs.get(key);
    if (known !== undefined) { element.innerHTML = known; return; }
    if (foundryDocsLoading.has(key)) return;
    foundryDocsLoading.add(key);
    const at = shelf.lastIndexOf(":"), id = shelf.slice(0, at), version = Number(shelf.slice(at + 1));
    void api<FoundryArtifactDetail>("foundry-get", { id, version }).then((found) => {
      foundryDocs.set(key, markdown(found.source));
      document.querySelectorAll<HTMLElement>(`#page .fd-doc[data-md="${CSS.escape(shelf)}"]`).forEach((item) => { item.innerHTML = foundryDocs.get(key)!; });
    }).catch(() => {}).finally(() => foundryDocsLoading.delete(key));
  };
  docs.forEach((element) => { if (foundryDocs.has(`${element.dataset.md!}@${element.dataset.at ?? ""}`)) fill(element); });
  foundryDocWatch = new IntersectionObserver((entries) => entries.forEach((entry) => { if (entry.isIntersecting) fill(entry.target as HTMLElement); }), { rootMargin: "800px 0px" });
  docs.forEach((element) => foundryDocWatch!.observe(element));
}
/// What went wrong, in the host's own words (the bridge takes Electron's off).
function errorWords(error: unknown) { return error instanceof Error ? error.message : String(error); }
async function loadArchived() {
  try {
    const result = await api<{ sessions: Array<{ id: string; title: string; archivedAt: string; workspace?: string }> }>("archived-list");
    archivedChats = result.sessions.map((chat) => ({ id: chat.id, title: chat.title, at: chat.archivedAt, workspace: chat.workspace ?? null }));
  } catch { archivedChats = archivedChats ?? []; }
  renderPage();
}
let newsStarted = false;
/// What's new was looked at, and these entries opened.
function seeNews(opened: string[] = []) {
  const seen = newsSeen(localStorage);
  keepNews(localStorage, { opened: [...new Set([...seen.opened, ...opened])], looked: NEWS[0]?.id ?? "" });
  document.dispatchEvent(new CustomEvent("demesne:news"));
  if (opened.length) renderPage();
}
document.addEventListener("demesne:whats-new", () => { if (state && !state.setup) openPage("news"); });
/// All chats' search: it looks a moment after you stop typing, and only the
/// answer to what the field says now is shown.
const chatsSearch: ChatsSearch = { query: "", hits: null };
let chatsSearchTimer: ReturnType<typeof setTimeout> | undefined;
function searchChats(query: string) {
  const was = chatsSearch.query.trim();
  chatsSearch.query = query;
  if (query.trim() !== was) chatsSearch.error = "";
  clearTimeout(chatsSearchTimer);
  if (!query.trim()) chatsSearch.hits = null;
  else chatsSearchTimer = setTimeout(async () => {
    let hits: ChatsSearch["hits"] = null, error = "";
    try { hits = (await api<{ hits: NonNullable<ChatsSearch["hits"]> }>("search-messages", { query: query.trim().slice(0, 200) })).hits; }
    catch (reason) { error = errorWords(reason); }
    if (chatsSearch.query !== query) return;
    Object.assign(chatsSearch, { hits, error });
    renderPage();
  }, 140);
  renderPage();
}
document.addEventListener("input", (event) => { if (event.target instanceof HTMLInputElement && event.target.id === "cp-q") searchChats(event.target.value); });
document.addEventListener("submit", (event) => { if (event.target instanceof HTMLElement && event.target.matches(".cp-search")) event.preventDefault(); });
async function loadRoutines(method = "routines", args: Record<string, unknown> = {}) {
  let refused = "";
  try { routinesHere = await api<Routine[]>(method, args); }
  catch (error) {
    routinesHere = routinesHere ?? [];
    refused = errorWords(error);
  }
  if (method === "routine-add") {
    if (refused) Object.assign(routineUi, { reading: { error: refused }, refused: true });
    else Object.assign(routineUi, { draft: "", reading: null, refused: false });
  } else if (method === "routine-edit" && refused) routineUi.editReading = { error: refused };
  else if (method !== "routines") { routineUi.error = refused; if (method === "routine-edit") routineUi.edit = routineUi.editReading = null; }
  if (method !== "routines" && !refused) void refreshPlaces();
  if (method === "routine-add" || method === "routine-edit") {
    const input = document.querySelector<HTMLInputElement>(method === "routine-add" ? "#routine-new input" : "#page .sd-edit input");
    if (input && !refused) input.value = method === "routine-add" ? "" : routinesHere.find((routine) => routine.id === args.id)?.text ?? input.value;
    renderPage();
    paintRoutineWords();
    if (method === "routine-add") document.querySelector<HTMLInputElement>("#routine-new input")?.focus({ preventScroll: true });
  } else renderPage();
  return !refused;
}
/// The words being typed on Scheduled and how they are read: put in the
/// fields after a redraw, never part of the page's own words.
function paintRoutineWords() {
  const fresh = document.querySelector<HTMLInputElement>("#routine-new input"), rewrite = document.querySelector<HTMLInputElement>("#page .sd-edit input");
  const open = routinesHere?.find((routine) => routine.id === routineUi.open);
  if (fresh && fresh !== document.activeElement) fresh.value = routineUi.draft;
  if (rewrite && rewrite !== document.activeElement) rewrite.value = routineUi.edit ?? open?.text ?? "";
  const here = document.getElementById("sidebar-sessions")?.dataset.workspace || state?.workspace || "";
  const chat = inAssistant() ? "in the assistant’s chat" : isPlain() ? "a chat with no project" : `a chat in ${here.replace(/[\\/]$/, "").split(/[\\/]/).at(-1)}`;
  const line = (which: string, html: string, bad: boolean) => { const at = document.querySelector<HTMLElement>(`#page [data-read="${which}"]`); if (at) { if (at.innerHTML !== html) at.innerHTML = html; at.classList.toggle("bad", bad); } };
  line("new", routineUi.draft.trim() ? readingLine(routineUi.reading, chat) : "", routineUi.refused);
  line("edit", readingLine(routineUi.editReading, null), Boolean(routineUi.editReading && "error" in routineUi.editReading));
  rewrite?.form?.classList.toggle("changed", routineUi.edit !== null && routineUi.edit.trim() !== open?.text);
}
/// As you write, the daemon reads the sentence back: a moment after the last key, the newest words win.
let routineReadTimer: ReturnType<typeof setTimeout> | undefined;
function readRoutineWords(which: "draft" | "edit", text: string) {
  routineUi[which] = text;
  const kept = which === "edit" && routinesHere?.find((routine) => routine.id === routineUi.open)?.text === text.trim();
  if (which === "draft") routineUi.refused = false;
  if (!text.trim() || kept) { routineUi[which === "draft" ? "reading" : "editReading"] = null; }
  paintRoutineWords();
  clearTimeout(routineReadTimer);
  if (text.trim() && !kept) routineReadTimer = setTimeout(() => void api<RoutineReading>("routine-read", { text }).then((reading) => {
    if (routineUi[which] !== text) return;
    routineUi[which === "draft" ? "reading" : "editReading"] = reading;
    paintRoutineWords();
  }, () => { /* the next key asks again */ }), 140);
}
/// While Scheduled is in front, its rows follow the runs.
setInterval(() => { if (pageOpen === "scheduled" && !document.hidden && routinesHere) void loadRoutines(); }, 5000);
/// Pass 277 B: one mockup open on its own page has the whole window; the
/// sidebar folds while it shows and comes back after (frontend.ts keeps the
/// fold only if you didn't fold it yourself, and never saves it).
let foundryWideSaid = false;
function syncFoundryWide() {
  // A link to a mockup (foundryFocus) opens its own page too, picked on the next draw: fold for it already.
  const wide = pageOpen === "foundry" && Boolean(foundryGallery.one || foundryFocus?.id);
  if (wide === foundryWideSaid) return;
  foundryWideSaid = wide;
  document.dispatchEvent(new CustomEvent("demesne:foundry-wide", { detail: wide }));
}
/// Foundry's page, drawn around the mockups it already shows (foundry-keep.ts), so none of them loads again,
/// and the mockup you are looking at stays where it is while others come and go above it.
function drawFoundry(root: HTMLElement, html: string) {
  if (!foundryStages) root.replaceChildren();
  const stage = el("stage"), top = stage.getBoundingClientRect().top;
  const reading = foundryStages && !foundryFocus && stage.scrollTop > 0 ? [...root.querySelectorAll<HTMLElement>(".fd-item[data-fd]")].find((item) => item.getBoundingClientRect().bottom > top + 60) : undefined;
  const at = reading?.getBoundingClientRect().top ?? 0;
  drawKept(root, html);
  const again = reading && (reading.isConnected ? reading : root.querySelector<HTMLElement>(`[data-fd="${CSS.escape(reading.dataset.fd!)}"]`));
  if (again) stage.scrollTop += again.getBoundingClientRect().top - at;
  watchFoundryDocs(root);
  if (!foundryStages) {
    foundryStages = watchFoundryStages(root, foundryTurns, () => paintFoundryLine());
    foundryNotesWatch = watchFoundryNotes(root, foundryNotes, (key) => void sendFoundryNotes(key), cropWindow, fitDropped);
    foundryErrorsWatch = watchFoundryErrors(root, foundryErrors, (key) => void sendFoundryError(key));
    foundrySitesWatch = watchFoundrySites(root, (id, host) => api("desktop-foundry-site", { id, host }));
    return paintFoundryLine();
  }
  foundryStages.redrawn();
  // A note being typed on a mockup that changed is put by, and follows it to a newer version.
  foundryNotesWatch?.letGo(); foundryNotesCarry(); foundryNotesWatch?.paint();
  foundryErrorsWatch?.paint();
  foundrySitesWatch?.paint();
  paintFoundryLine();
}
/// Another page takes the place of Foundry's.
function leaveFoundry() {
  if (!foundryStages) return;
  foundryStages.stop(); foundryStages = null;
  foundryErrorsWatch?.stop(); foundryErrorsWatch = null;
  foundrySitesWatch?.stop(); foundrySitesWatch = null;
  if (foundryNotesWatch) { foundryNotesWatch.stop(); foundryNotesWatch = null; foundryNotesCarry(); }
  foundryLine?.show(null);
}
function renderPage() {
  syncFoundryWide();
  if (pageOpen !== "settings") clearGoogleAIForm();
  renderSettingsNav();
  const root = document.getElementById("page");
  if (!root || !state || !pageOpen) return;
  const here = document.getElementById("sidebar-sessions")?.dataset.workspace || state.workspace;
  let html = "";
  if (pageOpen === "scheduled") {
    html = scheduledPage({ routines: routinesHere, here: isPlain() ? "" : here, open: routineUi.open, error: routineUi.error });
  } else if (pageOpen === "foundry") {
    const saves = foundrySaveCount();
    if (saves !== foundrySaves) { foundrySaves = saves; void loadFoundry(); }
    foundryNotesTick();
    // A link to a mockup, or its card, opens the long page there; otherwise the front page.
    if (foundryFocus?.id) foundryGallery.one = foundryFocus.id;
    const one = foundryGallery.one ? foundryList?.find((item) => item.id === foundryGallery.one) : null;
    if (foundryList && foundryVersions && !one) { foundryGallery.one = null; html = galleryPage(galleryView(here), foundryUi.error); }
    else html = foundryPage({ list: foundryList, versions: foundryVersions, error: foundryUi.error, changed: foundryChanged, want: foundryWant, open: foundryOpen, chatTitle: (id) => state?.sessions.find((item) => item.id === id)?.title ?? null,
      builtIn: (id) => { const pr = pullRequests.get(id); return pr?.state === "merged" ? { number: pr.number, createdAt: pr.createdAt } : null; },
      ...(one ? { head: pageHead() } : {}) });
  } else if (pageOpen === "customize") {
    // A file being edited keeps its words through a redraw.
    const area = root.querySelector<HTMLTextAreaElement>(".cz-edit textarea");
    if (area && customizeUi.editing?.text != null) customizeUi.editing.text = area.value;
    html = customizePage(customizeData, customizeUi, state.connectors, /Mac/i.test(navigator.platform));
  } else if (pageOpen === "settings") {
    html = settingsPage(settingsView());
  } else if (pageOpen === "news") {
    html = whatsNewPage(newsSeen(localStorage));
  } else if (pageOpen === "today") {
    html = todayPage(socialsView, todayUi);
  } else if (pageOpen === "active" || pageOpen === "archived") {
    const active = state.sessions.filter((item) => item.turns && !deletedSessions.has(item.id)).map((item) => ({ id: item.id, title: item.title, at: item.updatedAt, workspace: item.workspace ?? null, here: item.workspace === here, status: item.status, waiting: item.waiting, ask: item.ask, lastAsk: item.lastAsk }));
    html = chatsPageHtml(pageOpen, active, archivedChats, chatsSearch);
  }
  // A link to a mockup only picks its page above, so the sidebar folds now, before the page is drawn at its width.
  syncFoundryWide();
  root.dataset.kind = pageOpen;
  if (root.dataset.html === html) return;
  // Whatever field has the keyboard keeps it, with its caret, across the redraw.
  const active = document.activeElement;
  const googleFocus = active instanceof HTMLElement && googleAIForm?.element.contains(active) ? active : null;
  const field = !googleFocus && (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) && root.contains(active)
    ? { form: active.closest("form")?.className ?? "", kind: (active.closest("form") as HTMLElement | null)?.dataset.kind ?? "", value: active.value, at: active.selectionStart ?? 0, scroll: active.scrollTop } : null;
  // So does a row of Scheduled, whose page follows its runs.
  const pressed = pageOpen === "scheduled" && active instanceof HTMLButtonElement && root.contains(active) ? { action: active.dataset.action, args: active.dataset.args } : null;
  if (pageOpen === "foundry") drawFoundry(root, html);
  else { leaveFoundry(); root.innerHTML = html; }
  root.dataset.html = html;
  if (pageOpen === "today") mountReel(root);
  if (pageOpen === "scheduled") paintRoutineWords();
  const googleSlot = root.querySelector<HTMLElement>("[data-google-provider], [data-anthropic-provider], [data-compatible-provider]");
  if (googleSlot) {
    const key = googleSlot.dataset.compatibleProvider ?? googleSlot.dataset.anthropicProvider ?? googleSlot.dataset.googleProvider!;
    if (googleAIForm?.providerKey !== key) {
      clearGoogleAIForm();
      const compatible = googleSlot.dataset.compatibleProvider === undefined ? undefined : { endpoint: googleSlot.dataset.endpoint ?? "", model: googleSlot.dataset.model ?? "" };
      googleAIForm = new GoogleAIForm(key, api, googleSlot.dataset.anthropicProvider !== undefined, compatible);
    }
    googleSlot.append(googleAIForm!.element);
    if (googleFocus?.isConnected) googleFocus.focus({ preventScroll: true });
  } else clearGoogleAIForm();
  if (field) {
    const again = [...root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("form input, form textarea")].find((node) => node.closest("form")?.className === field.form && ((node.closest("form") as HTMLElement).dataset.kind ?? "") === field.kind);
    if (again) { again.value = field.value; again.focus({ preventScroll: true }); again.setSelectionRange(field.at, field.at); again.scrollTop = field.scroll; }
  }
  if (pressed) [...root.querySelectorAll<HTMLButtonElement>("button")].find((node) => node.dataset.action === pressed.action && node.dataset.args === pressed.args)?.focus({ preventScroll: true });
}
// Glass follows the slider as it moves, and is kept when you let go.
document.getElementById("page")?.addEventListener("input", (event) => {
  const input = event.target as HTMLElement;
  if (!(input instanceof HTMLInputElement) || !input.matches("[data-glass]")) return;
  glassLevel = Math.min(100, Math.max(0, Number(input.value) || 0));
  applyGlass(); keepLook();
});
document.getElementById("page")?.addEventListener("input", (event) => {
  const input = event.target as HTMLElement;
  if (input instanceof HTMLInputElement && input.closest("#today-share") && input.name === "text") todayUi.share!.text = input.value;
});
document.getElementById("page")?.addEventListener("input", (event) => {
  const input = event.target as HTMLElement;
  if (input instanceof HTMLInputElement && input.name === "routine") readRoutineWords(input.closest(".sd-edit") ? "edit" : "draft", input.value);
});
// Escape takes back what you typed on Scheduled; once nothing is typed, it closes the row.
document.getElementById("page")?.addEventListener("keydown", (event) => {
  const input = event.target as HTMLElement;
  if (event.key !== "Escape" || !(input instanceof HTMLInputElement) || input.name !== "routine") return;
  if (input.closest(".sd-edit")) {
    const kept = routinesHere?.find((routine) => routine.id === routineUi.open)?.text ?? "";
    if (input.value === kept) routineUi.open = null;
    input.value = kept;
    Object.assign(routineUi, { edit: null, editReading: null, error: "" });
    renderPage(); paintRoutineWords();
  } else if (input.value) { input.value = ""; readRoutineWords("draft", ""); }
  else return;
  event.preventDefault(); event.stopPropagation();
});
// A screenshot pasted into the Today composer goes with your post.
document.getElementById("page")?.addEventListener("paste", (event) => {
  if (!(event.target as HTMLElement | null)?.closest?.("#today-share")) return;
  const file = [...(event.clipboardData?.items ?? [])].find((item) => item.type.startsWith("image/"))?.getAsFile();
  if (file) { event.preventDefault(); attachPicture(file); }
});
document.getElementById("page")?.addEventListener("change", (event) => {
  const input = event.target as HTMLElement;
  if (input instanceof HTMLInputElement && input.matches("[data-glass]")) try { localStorage.setItem("demesne-glass", String(glassLevel)); } catch {}
});
// A number in Settings saves on Enter, or when you leave it.
document.getElementById("page")?.addEventListener("focusout", (event) => {
  const input = event.target as HTMLElement;
  if (input instanceof HTMLInputElement && input.closest(".st-num")) saveSettingsNumber(input);
});
document.getElementById("settings-nav")?.addEventListener("input", (event) => {
  const input = event.target as HTMLInputElement;
  if (input.id !== "settings-search") return;
  settingsUi.query = input.value;
  settingsUi.fold = "";
  renderPage();
});
// ⌘↵ saves the file being edited.
document.getElementById("page")?.addEventListener("keydown", (event) => {
  const area = event.target as HTMLElement;
  if (event.key === "Enter" && area instanceof HTMLInputElement && area.closest(".st-num")) {
    event.preventDefault();
    area.blur();
    return;
  }
  if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && area.matches(".cz-edit textarea")) {
    event.preventDefault();
    area.closest("form")?.requestSubmit();
  }
});
document.getElementById("page")?.addEventListener("submit", (event) => {
  const form = event.target as HTMLFormElement;
  if (form.classList.contains("cz-edit")) {
    event.preventDefault();
    const path = form.dataset.path ?? "", text = form.querySelector("textarea")?.value ?? "";
    void customizeCall("customize-save", { path, text }).then((view) => {
      if (!view) return;
      customizeData = view as CustomizeView;
      customizeUi.editing = null;
      renderPage();
    });
    return;
  }
  if (form.classList.contains("cz-new")) {
    event.preventDefault();
    const name = form.querySelector("input")?.value.trim() ?? "";
    if (!name) return;
    void customizeCall("customize-new", { kind: form.dataset.kind, name }).then(async (made) => {
      if (!made) return;
      form.querySelector("input")!.value = "";
      await loadCustomize();
      await editCustomizable((made as { path: string }).path);
    });
    return;
  }
  // Settings › Connectors: a name and the command that starts the server.
  if (form.id === "mcp-new") {
    event.preventDefault();
    const name = form.querySelector<HTMLInputElement>('[name="name"]')?.value.trim() ?? "", command = form.querySelector<HTMLInputElement>('[name="command"]')?.value.trim() ?? "";
    if (name && command) void settingsCall("mcp-add", { name, command }).then(() => { if (!settingsUi.error) form.reset(); });
    return;
  }
  if (form.id==="system-theme-source") {
    event.preventDefault();
    const path=form.querySelector<HTMLInputElement>('[name="path"]')?.value.trim() ?? "";
    void saveSystemThemeSource(state?.systemThemeSource?.enabled ?? false,path);
    return;
  }
  if (form.classList.contains("st-text")) {
    event.preventDefault();
    const value = form.querySelector("input")?.value.trim() ?? "";
    if (value) void settingsCall("settings-config", { key: form.dataset.key, value });
    return;
  }
  if (form.id === "today-share") {
    event.preventDefault();
    todayUi.share!.text = form.querySelector<HTMLInputElement>("input[name=text]")?.value ?? "";
    void sharePost();
    return;
  }
  if (form.classList.contains("td-remember")) {
    event.preventDefault();
    const input = form.querySelector("input");
    const text = input?.value.trim() ?? "";
    if (text) void rememberFor(form.dataset.agent ?? "", text, input);
    return;
  }
  if (form.classList.contains("td-field")) {
    event.preventDefault();
    const text = form.querySelector("input")?.value.trim() ?? "";
    if (text) void commentOn(form.dataset.id ?? "", text);
    return;
  }
  if (form.classList.contains("sd-edit")) {
    event.preventDefault();
    const text = form.querySelector("input")?.value.trim() ?? "";
    if (text && text !== routinesHere?.find((routine) => routine.id === form.dataset.kind)?.text) void loadRoutines("routine-edit", { id: form.dataset.kind, text });
    return;
  }
  if (form.id !== "routine-new") return;
  event.preventDefault();
  const text = form.querySelector("input")?.value.trim() ?? "";
  routineUi.draft = text;
  if (text) void loadRoutines("routine-add", { text });
});
let composerSignature = "",
  composerFiles: Snapshot["files"] | null = null,
  composerWidth = 0;
let composerSlot = "chat", questionDraftVersion = 0;
let answeringQuestion = false;
let composerSession: string | null = null, heldChatDraft: string | null = null;
/// Since when the composer has stood without a chat (from the start, while the window opens its first one).
let noChatSince = 0;
/// Enter came before the window had its first chat: your message goes as soon as it does.
/// (Earlier still, before this script listened, that Enter was a new line at the end.)
let sendWaits = /\S[^\S\n]*\n$/.test(editor.value);
if (sendWaits) editor.value = editor.value.trimEnd();
/// The question the turn waits on, which the composer answers. An open
/// question doesn't hold the composer: you answer it in its card.
function pendingQuestion() { return state?.questions.find((q) => !q.open); }
const questionById = (id: unknown) => state?.questions.find((q) => q.id === id);
/// An open question still waiting: the composer's words answer it too.
function openQuestion() { return state?.questions.find((q) => q.open && q.status === "waiting" && (q.answers?.length ?? 0) < q.questions.length); }
function questionIndex() { return pendingQuestion()?.answers?.length ?? 0; }
function replyCacheKey(id: string,index: number) { return `demesne-question-draft:${id}:${index}`; }
function cachedReply(id: string,index: number): {text:string;version:number} | null {
  try {
    const value=JSON.parse(localStorage.getItem(replyCacheKey(id,index)) ?? "null");
    return value && typeof value.text === "string" && value.text.length <= 2000 && Number.isSafeInteger(value.version) && value.version>=0 ? value : null;
  } catch { return null; }
}
function clearReply(id: string,index: number) { try { localStorage.removeItem(replyCacheKey(id,index)); } catch {} }
async function questionAction(action: "pause" | "resume" | "cancel" | "back", q = pendingQuestion()) {
  if(!q)return;
  const index=q.answers?.length ?? 0;
  clearTimeout(draftTimer);
  const result=await api("question-action",{id:q.id,action:{action,revision:q.revision ?? 0}});
  if(action === "cancel")clearReply(q.id,index);
  return result;
}
async function answerQuestion(value: string | null, source: "typed" | "suggestion" | "skipped" = "typed", q = pendingQuestion()) {
  if(!q || (source !== "skipped" && !value?.trim()) || answeringQuestion)return;
  clearTimeout(draftTimer);
  const index=q.answers?.length ?? 0, key=`${q.id}:${index}`;
  answeringQuestion=true;renderComposer();
  try {
    await api("question-action",{id:q.id,action:{action:"answer",index,revision:q.revision ?? 0,
      answer:{source,answer:source === "skipped" ? null : value!.trim()}}});
    questionPicks.delete(q.id);
    clearReply(q.id,q.answers?.length ?? 0);
    if (composerSlot===key) editor.value="";
  } finally { answeringQuestion=false;renderComposer(); }
}
/// Images for the next message: previews stay here, the host holds the
/// uploaded artifacts.
const attachmentPreviews = new Map<string, string>();
/// A picture fitted for sending (fit-image.ts). An iPhone photo (HEIC) the
/// window can't draw is turned into a JPEG by the Mac first.
async function readPicture(file: File, options: FitOptions): Promise<{ url: string; type: string }> {
  if (!/^image\/hei[cf]$/.test(file.type) && !/\.hei[cf]$/i.test(file.name)) return fitImage(file, options);
  if (file.size > 24 * 1024 * 1024) throw new Error("too big");
  const raw = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); });
  const jpeg = await api<string>("image-convert", { data: raw });
  return fitImage(await (await fetch(jpeg)).blob(), options);
}
/// Step 6: a picture dropped on a mockup, made one the chat can take (as attaching does): its base64 and type.
async function fitDropped(url: string): Promise<{ data: string; type: string } | null> {
  try {
    // Read here, not fetched: the window's own rules keep data: addresses from fetch.
    const comma = url.indexOf(","), type = /^data:([\w/.+-]+);base64$/.exec(url.slice(0, comma))?.[1] ?? "";
    const blob = new Blob([Uint8Array.from(atob(url.slice(comma + 1)), (char) => char.charCodeAt(0))], { type });
    // A GIF or an SVG is drawn again as a PNG: the chat takes PNG, JPEG and WebP.
    const plain = /^image\/(png|jpeg|webp)$/.test(blob.type);
    const fitted = await readPicture(new File([blob], "dropped", { type: blob.type }), plain ? { side: 4096, bytes: 15 * 1024 * 1024 } : { side: 4096, bytes: 0, type: "image/png" });
    return /^data:image\/(png|jpeg|webp);base64,/.test(fitted.url) ? { data: fitted.url.slice(fitted.url.indexOf(",") + 1), type: fitted.type } : null;
  } catch { return null; }
}
/// Files the daemon couldn't read: their chips say why, and they aren't sent.
let refusedFiles: { id: string; filename: string; why: string }[] = [];
/// What each waiting file was made from, so picking another place for a new
/// chat can attach it again there: the daemon keeps a file with its chat.
const attachedAs = new Map<string, { name: string; mimeType: string; data: string }>();
async function attach(file: { name: string; mimeType: string; data: string }) {
  const sent = await api("attach", file) as { id: string } | undefined;
  if (sent?.id) attachedAs.set(sent.id, file);
  return sent;
}
/// Big pastes and refused files wait with their own chat, as the words do.
/// (The host keeps the files that could be read.) `taking` is set while a new
/// chat moves to another place: everything waiting goes with it.
const waitingIn = new Map<string, { pastes: Paste[]; refused: typeof refusedFiles }>();
let taking: { name: string; mimeType: string; data: string }[] | null = null;
function swapWaiting(from: string, to: string) {
  if (taking) {
    if (!to) return;
    const files = taking;
    taking = null;
    void (async () => {
      for (const file of files) await attach(file).then((sent) => { if (sent?.id && file.mimeType.startsWith("image/")) attachmentPreviews.set(sent.id, `data:${file.mimeType};base64,${file.data}`); }, () => {});
      composerSignature = ""; renderComposer();
    })();
    return;
  }
  if (from) waitingIn.set(from, { pastes: [...pastes], refused: refusedFiles });
  const own = waitingIn.get(to);
  // Pasted before the first chat was open: it belongs to that one.
  if (!from && !own) return;
  pastes.splice(0, pastes.length, ...(own?.pastes ?? []));
  refusedFiles = own?.refused ?? [];
}
/// A file that isn't a picture (pass 205 A): sent whole, read by the daemon.
async function attachFile(file: File) {
  const refuse = (why: string) => { refusedFiles = [...refusedFiles, { id: crypto.randomUUID(), filename: file.name || "file", why }]; composerSignature = ""; renderComposer(); };
  if (file.size > MAX_FILE_BYTES) return refuse("too big · up to 20 MB");
  let data: string;
  try {
    const url = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); });
    data = url.slice(url.indexOf(",") + 1);
  } catch { return refuse(file.size ? "can’t be read" : "a folder? drop it on Sources"); }
  try {
    await attach({ name: file.name || "file", mimeType: file.type && !isPicture(file) ? file.type : "application/octet-stream", data });
    composerSignature = ""; renderComposer();
  } catch (error) { refuse(refusal(error instanceof Error ? error.message : String(error), file.name)); }
}
async function attachFiles(files: File[]) {
  const images = files.filter(isPicture);
  for (const file of files.filter((one) => !isPicture(one))) await attachFile(file);
  for (const file of images) {
    // Big photos and screenshots are redrawn to fit (fit-image.ts), never refused for size.
    let fitted: { url: string; type: string };
    try { fitted = await readPicture(file, { side: 4096, bytes: 15 * 1024 * 1024 }); }
    catch { notice(`${file.name || "That image"} couldn't be read.`, { mark: "bang", need: true }); continue; }
    const url = fitted.url;
    const image = await attach({ name: file.name || "pasted-image.png", mimeType: fitted.type, data: url.slice(url.indexOf(",") + 1) });
    if (image?.id) { attachmentPreviews.set(image.id, url); composerSignature = ""; renderComposer(); renderConversation(); }
  }
}
type Mode = "ask" | "edits" | "plan" | "auto" | "orchestrate";
const MODES: Record<Mode, string> = { ask: "Ask", edits: "Accept edits", plan: "Plan", auto: "Auto", orchestrate: "Orchestrate" };
const MODE_HELP: Record<Mode, string> = {
  ask: "Every edit and command asks first",
  edits: "File edits run without asking; commands and deletes still ask",
  plan: "Reads and proposes a plan; changes nothing",
  auto: "Edits and commands run without asking",
  orchestrate: "Plans and runs threads; the threads do the work, this chat never edits",
};
function currentMode(): Mode {
  const saved: Mode = state?.session?.orchestrate ? "orchestrate" : state?.planOnly ? "plan" : state?.session?.autoApprove ? "auto" : state?.session?.acceptEdits ? "edits" : "ask";
  // A step still on its way to the host wins, so quick presses keep stepping.
  if (pendingMode && pendingMode.mode !== saved && Date.now() < pendingMode.until) return pendingMode.mode;
  pendingMode = null;
  return saved;
}
let pendingMode: { mode: Mode; until: number } | null = null;
let modeHintTimer: ReturnType<typeof setTimeout> | undefined;
/** Steps to the next mode and opens the word into all four for a moment. */
async function cycleMode(step = 1) {
  // Orchestrate is for a chat in a project: threads only live there.
  const order = (Object.keys(MODES) as Mode[]).filter((item) => item !== "orchestrate" || (state?.session && !isPlain()));
  const next = order[(order.indexOf(currentMode()) + step + order.length) % order.length]!;
  // The word opens into all four modes where it sits, the new one lit, and
  // folds back to one word a moment later.
  pendingMode = { mode: next, until: Date.now() + 3_000 };
  const chip = el("composer-mode");
  for (const option of chip.querySelectorAll<HTMLElement>(".mode-opt")) option.classList.toggle("on", option.dataset.mode === next);
  chip.classList.add("open");
  clearTimeout(modeHintTimer);
  modeHintTimer = setTimeout(() => chip.classList.remove("open"), 1600);
  if (state?.session) await api("permission-mode", { mode: next });
  else await api("mode", { planOnly: next === "plan" });
}
/// Home's where word unfolds its choices under the composer; a plain chat's
/// "Move to a project" unfolds the projects under its line.
let whereOpen: "home" | "move" | null = null;
function whereProjects(): string[] {
  if (!state) return [];
  const recent = JSON.parse(document.getElementById("sidebar-sessions")?.dataset.projects ?? "[]") as string[];
  return [...new Set([document.getElementById("sidebar-sessions")?.dataset.workspace || state.workspace, ...recent])].filter(Boolean).slice(0, 6);
}
function whereRow(mode: "home" | "move") {
  const plain = isPlain(), here = state?.workspace;
  const choice = (label: string, args: Record<string, unknown>, on = false) =>
    btn("where-pick", label, { ...args, mode }, `where-opt${on ? " on" : ""}`).replace("<button ", `<button aria-pressed="${on}" `);
  return [
    mode === "home" ? choice("Just a chat", { plain: true }, plain) : "",
    ...whereProjects().map((path) => choice(h(projectLabel(path)), { path }, mode === "home" && !plain && path === here).replace("<button ", `<button title="${h(path)}" `)),
    choice(`Open a folder <kbd>${/Mac/i.test(navigator.platform) ? "⌘O" : "Ctrl+O"}</kbd>`, { folder: true }),
  ].join("");
}
function renderWhere() {
  const row = el("where-row");
  composerDOM.property(row, "hidden", whereOpen !== "home");
  const html = whereOpen === "home" ? whereRow("home") : "";
  if (row.dataset.html !== html) { row.innerHTML = html; row.dataset.html = html; }
}
function toggleWhere(mode: "home" | "move" | null) {
  whereOpen = mode;
  composerSignature = "";
  renderComposer();
  renderPlainLine();
  // The choice already made takes focus, so ←→ and Enter pick at once.
  const host = mode === "home" ? el("where-row") : mode === "move" ? el("plain-line") : null;
  if (host) (host.querySelector<HTMLElement>(".where-opt.on") ?? host.querySelector<HTMLElement>(".where-opt"))?.focus({ preventScroll: true });
  else editor.focus({ preventScroll: true });
}
async function pickWhere(args: Record<string, any>) {
  if (!state) return;
  const mode = args.mode === "move" ? "move" : "home", draft = editor.value;
  whereOpen = null;
  composerSignature = "";
  renderComposer();
  renderPlainLine();
  let path: string | null = typeof args.path === "string" ? args.path : null;
  if (mode === "move") {
    if (args.folder) path = await api<string | null>("desktop-pick-folder");
    if (!path) return;
    const moved = await api<{ here: boolean; sessionId: string }>("move-session", { path });
    if (!moved.here) document.dispatchEvent(new CustomEvent("demesne:open-project", { detail: { path, sessionId: moved.sessionId } }));
    return;
  }
  const here = document.getElementById("sidebar-sessions")?.dataset.workspace || state.workspace;
  // The pastes and files waiting with the words go along too.
  taking = state.attachments.flatMap((one) => attachedAs.get(one.id) ?? []);
  try {
    if (args.plain) { if (!isPlain()) await api("new-session", { plain: true, reuse: true, draft }); }
    else if (args.folder || (path && path !== here)) await new Promise<void>((done) => document.dispatchEvent(new CustomEvent("demesne:open-project", { detail: { ...(args.folder ? {} : { path }), fresh: true, draft, settled: done } })));
    else if (path === here) { if (isPlain()) await api("new-session", { reuse: true, draft }); }
  } catch (error) { taking = null; throw error; }
  editor.focus({ preventScroll: true });
  // The new chat can land just after the answer does; a folder you didn't pick after all never does.
  for (let waited = 0; taking && waited < 2_000; waited += 50) await new Promise((done) => setTimeout(done, 50));
  taking = null;
}
// Esc folds the where choices, from a choice or from the composer, before
// anything else Esc does.
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !whereOpen || event.isComposing) return;
  const target = event.target instanceof Element ? event.target : null;
  if (!target?.closest(".where-opt") && target !== editor) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  toggleWhere(null);
}, true);
/// A plain chat ends with one quiet line: what it can't do, and the way on.
function renderPlainLine() {
  const node = el("plain-line");
  const show = Boolean(state) && isPlain() && inSession() && !state!.activeTurnId && !inAssistant();
  if (!show && whereOpen === "move") whereOpen = null;
  node.hidden = !show;
  const html = show ? `<p class="plain-note">${btn("where-move", `Move to a project ${whereOpen === "move" ? "⌄" : "›"}`, {}, "link").replace("<button ", `<button aria-expanded="${whereOpen === "move"}" `)} to work with local files.</p>${whereOpen === "move" ? `<div class="where-row" role="group" aria-label="Move this chat to">${whereRow("move")}</div>` : ""}` : "";
  if (node.dataset.html !== html) { node.innerHTML = html; node.dataset.html = html; }
}
function renderComposer() {
  if (!state) return;
  const width = editor.clientWidth;
  composerFrame(width);
  composerDraft(width);
}
/// What the composer looks like around the text: rebuilt only when something
/// other than the words changes, so a keystroke never redraws the whole box
/// (that was most of a key's cost on a slow CPU).
function composerFrame(width: number) {
  if (!state) return;
  const signature = JSON.stringify([
    Boolean(editor.value.trim()),
    Boolean(state.activeTurnId),
    state.queue,
    state.held,
    state.restored,
    Date.now() < stopArmed,
    inSession(),
    state.connection,
    state.busy,
    threadsProposedHere(),
    state.approvals.length,
    state.questions.map((q) => [q.id, q.status, q.answers?.length]),
    state.session?.autoApprove,
    state.session?.acceptEdits,
    state.session?.orchestrate,
    state.planOnly,
    answeringQuestion,
    isPlain(),
    whereOpen,
    state.workspace,
    diffNotes.size,
    pointed.map((point) => point.id).join(),
    ridingPage ? [ridingPage.chat, ridingPage.url, ridingPage.title, Boolean(ridingPage.picture)] : null,
    state.attachments.map((image) => image.id).join(),
    pastes.map((paste) => paste.id).join(),
    refusedFiles.map((file) => file.id).join(),
    ridingNotes().map((key) => `${key}=${foundryNotes.waiting.get(key)?.length}=${foundryList?.find((item) => key.startsWith(`${item.id}:`))?.title}`).join(),
  ]);
  if (
    signature === composerSignature &&
    composerFiles === state.files &&
    composerWidth === width
  )
    return;
  composerSignature = signature;
  composerFiles = state.files;
  composerWidth = width;
  const form = el("composer"),
    question = pendingQuestion(),
    answered = question && (question.answers?.length ?? 0) >= question.questions.length,
    queued = false;
  // The mode word says how this chat's edits and commands are gated; a
  // click or Alt+M in the composer steps to the next mode.
  const mode = currentMode(), chip = el("composer-mode");
  composerDOM.property(chip, "className", `cb mode-${mode}${chip.classList.contains("open") ? " open" : ""}`);
  if (!chip.querySelector(".mode-opt")) chip.innerHTML = `<span class="mode-list">${(Object.keys(MODES) as Mode[]).map((item) => `<span class="mode-opt mode-${item}" data-mode="${item}">${MODES[item]}</span>`).join("")}</span><kbd>Alt+M</kbd>`;
  for (const option of chip.querySelectorAll<HTMLElement>(".mode-opt")) composerDOM.toggle(option, "on", option.dataset.mode === mode);
  composerDOM.property(chip.querySelector<HTMLElement>(".mode-opt.mode-orchestrate")!.style, "display", state.session && !isPlain() ? "" : "none");
  composerDOM.attribute(chip, "aria-label", `Mode: ${MODES[mode]}`);
  composerDOM.property(chip, "title", `${MODE_HELP[mode]}. Click or Alt+M in the composer for the next mode.`);
  // On Home one word says where the chat will live, and unfolds the choices.
  const whereWord = el("composer-where"), home = !inSession() && !question;
  if (!home && whereOpen === "home") whereOpen = null;
  composerDOM.property(whereWord, "hidden", !home);
  composerDOM.html(whereWord, `${isPlain() ? "Just a chat" : `in ${h(projectLabel(state.workspace))}`}<span class="where-caret" aria-hidden="true">⌄</span>`);
  composerDOM.toggle(whereWord, "open", whereOpen === "home");
  composerDOM.attribute(whereWord, "aria-expanded", String(whereOpen === "home"));
  composerDOM.property(whereWord, "title", "Where this chat lives (⌥P)");
  composerDOM.property(el("hint-mention"), "hidden", isPlain());
  renderWhere();
  composerDOM.toggle(form, "mode-plan", mode === "plan");
  composerDOM.toggle(form, "queued", queued);
  composerDOM.toggle(form, "restored", Boolean(state.restored && !question));
  composerDOM.toggle(form, "stop-armed", Date.now() < stopArmed);
  composerDOM.toggle(form, "stopping", Boolean(state.activeTurnId) && !question);
  const waits = Boolean(state.held) && !question;
  composerDOM.toggle(form, "held", waits);
  composerDOM.property(el("queue-label"), "hidden", Boolean(question) || !queued && !state.restored && !waits);
  composerDOM.html(el("queue-label"), waits
    ? `${btn("queue-action", h(state.held.split("\n")[0]!), { action: "edit" }, "held-words").replace("<button ", '<button title="Change it" ')}<span>sends when Demesne is back</span>`
    : `<span>${queued ? 'Queued <span class="muted">sends when this turn completes</span>' : 'Restored · not sent <span class="muted">the turn did not finish</span>'}</span>${btn("clear-queue", "Clear ×")}`);
  const suggestion = nextSuggestion();
  const asking = state.approvals.length > 0 && !question;
  composerDOM.property(editor, "placeholder", asking
    ? "Or tell Demesne what to do instead…"
    : question
    ? answered ? "Your answers are saved. Choose Resume to continue." : question.status === "paused" ? "Type your answer to carry on…" : question.questions[questionIndex()]?.suggestions?.length ? "Answer, or pick one above…" : "Type your answer…"
    : inSession()
    ? openQuestion()
      ? openQuestion()!.questions[openQuestion()!.answers?.length ?? 0]?.suggestions?.length ? "Answer in your own words, or pick one above…" : "Type your answer…"
      : state.activeTurnId
      ? "Steer it while it works…"
      : threadsProposedHere() ? "Change the split in your own words…"
      : suggestion ? `${suggestion}   Tab` : inAssistant() ? "Ask your assistant…" : "Continue the conversation…"
    : isPlain() ? "Ask anything…" : "Ask about this project…");
  composerDOM.property(editor, "disabled",
    // While the daemon is away you write on: what you send waits above the composer (pass 296 A).
    state.connection !== "online" && (!state.session || Boolean(question)) ||
    state.busy ||
    answeringQuestion ||
    Boolean(answered));
  // Like the terminal: no stop hint while running (Esc Esc still stops; only
  // the armed confirmation shows). In a session, an empty composer shows
  // / and @, and a draft shows ↵ send instead. The start screen keeps / and
  // @ and adds ↵ once there is something to send.
  const armed = Date.now() < stopArmed;
  const draft = Boolean(editor.value.trim()) || diffNotes.size > 0 || pointed.length > 0 || state.attachments.length > 0 || pastes.length > 0, session = inSession();
  const attachRow = el("attach-row");
  composerDOM.property(attachRow, "hidden", (!state.attachments.length && !pastes.length && !refusedFiles.length) || Boolean(question));
  // A screenshot from the capture keys shows in its card; here only a note.
  // (A narrow window has no card column: then it's an ordinary picture chip.)
  const waitingShots = getComputedStyle(el("cards")).display === "none" ? [] : chatShots().filter((shot) => state!.attachments.some((image) => image.id === shot.id));
  composerDOM.html(attachRow, shotsNote(waitingShots) + state.attachments.filter((image) => !waitingShots.some((shot) => shot.id === image.id)).map((image) => {
    if (image.kind === "file") return fileChipHTML(image, { remove: "detach" });
    const preview = attachmentPreviews.get(image.id);
    return `<span class="att" title="${h(`${image.filename} · ${image.width}×${image.height}`)}">${preview ? `<img src="${preview}" alt="${h(image.filename)}">` : `<span class="att-name">${h(image.filename)}</span>`}${btn("source-keep", "Keep", { id: image.id }, "att-keep").replace("<button ", `<button title="Keep it with this chat as a source" `)}${btn("detach", "×", { id: image.id }, "att-x").replace("<button ", `<button aria-label="Remove ${h(image.filename)}" `)}</span>`;
  }).join("") + refusedFiles.map((file) => fileChipHTML(file, { remove: "unrefuse", bad: file.why })).join("") + pastes.map((paste) => `<span class="att paste" title="${h(paste.text.split("\n").slice(0, 8).join("\n"))}">${PASTE_ICON}<span class="att-name">${h(pasteLabel(paste.text))}</span>${btn("unpaste", "×", { id: paste.id }, "att-x").replace("<button ", '<button aria-label="Remove the pasted text" ')}</span>`).join(""));
  // While a turn runs the send button is Stop; Enter queues what you type.
  composerDOM.html(el("send-label"), question ? "answer" : state.activeTurnId
    ? armed ? `Press ${k("Esc")} again to stop` : `${draft ? `<span class="queue-hint">${asking ? `${k("Enter")} send instead` : `${k("↵")} steer · ${k("⌥↵")} after this turn`}</span>` : ""}<span class="stop-word">■ Stop</span>`
    : "send");
  // The send mark sits in the box's corner, faint until there is something
  // to send; while a turn runs it is Stop, until you type something to steer it with.
  const send = form.querySelector<HTMLButtonElement>(".send")!;
  composerDOM.property(send, "hidden", Boolean(question) && !draft);
  composerDOM.attribute(send, "aria-label", state.activeTurnId && !question && !draft ? "Stop" : "Send");
  composerDOM.toggle(form, "has-draft", draft);
  composerDOM.property(form.querySelector<HTMLElement>(".hints")!, "hidden", Boolean(state.activeTurnId) || (session && draft));
  composerDOM.property(send, "disabled",
    state.connection !== "online" && (!state.session || Boolean(question)) || state.busy || answeringQuestion);
  composerDOM.property(form.querySelector<HTMLElement>(".send>kbd")!, "hidden", Boolean(
    state.activeTurnId && !question,
  ));
  composerDraftKey = "";
}
let composerDraftKey = "", composerChipsHTML = "";
/// What follows the words themselves: the token count, the box's height and
/// the @file chips. Each keystroke only does this.
function composerDraft(width: number) {
  if (!state) return;
  const question = pendingQuestion(), key = `${editor.value}\u0000${width}\u0000${Boolean(question)}`;
  if (key === composerDraftKey) return;
  // Typing on at the end only ever grows the box: measure without shrinking it first.
  const [before, ...rest] = composerDraftKey.split("\u0000"), sized = rest.length > 0 && rest.join() === key.split("\u0000").slice(1).join() && editor.value.startsWith(before!);
  composerDraftKey = key;
  const tokens = `~${num(Math.ceil(new TextEncoder().encode(editor.value).length / 3))} tok`, count = el("tokens");
  if (count.textContent !== tokens) count.textContent = tokens;
  // Windows measures offscreen, so a focused editor is never shrunk to measure.
  if (composerHeight) composerHeight.resize(editor);
  else {
    if (!sized) editor.style.height = "20px";
    const height = `${Math.min(132, Math.max(20, editor.scrollHeight))}px`;
    if (editor.style.height !== height) editor.style.height = height;
  }
  const mentions = [...editor.value.matchAll(/(?:^|\s)@([^\s]+)/g)]
    .map((match) => match[1]!)
    .filter((path) => state!.files.some((file) => file.status !== "D" && (file.path === path || (path.endsWith("/") && file.path.startsWith(path)))));
  const notes = diffNotes.size && !question ? btn("notes-clear", `${diffNotes.size} note${diffNotes.size === 1 ? "" : "s"} on the changes ×`, {}, "chip notes-chip").replace("<button ", '<button title="Sent with your next message. Click to drop them." ') : "";
  const points = question ? "" : pointed.map((point) => btn("point-remove", `${point.picture ? `<img class="point-pic" alt="" src="data:image/png;base64,${h(point.picture)}">` : "⌖ "}${h(pointLabel(point))} ×`, { id: point.id }, `chip point-chip${point.foundry ? " foundry" : ""}`).replace("<button ", `<button title="${h(point.foundry ? `On ${point.foundry.title} v${point.foundry.version}` : point.source ? `${point.source.path}:${point.source.line}` : point.where === "browser" ? `On ${point.page}; the page, selector${point.look ? ", measurements" : ""}${point.picture ? " and a picture of it" : ""} go with your message` : "Source not found; the page and selector go with your message")}. Click to drop it." `)).join("");
  // Notes pinned on Foundry and not sent: they go with the next message here (a click shows them).
  const foundryChips = question ? "" : ridingNotes().map((key) => {
    const id = key.slice(0, key.lastIndexOf(":")), mockup = foundryList?.find((item) => item.id === id), count = foundryNotes.waiting.get(key)?.length ?? 0;
    const title = mockup ? (mockup.title.length > 32 ? `${mockup.title.slice(0, 31)}…` : mockup.title) : "a mockup";
    return btn("foundry-open", `${count} note${count === 1 ? "" : "s"} on “${h(title)}”`, { id }, "chip notes-chip foundry-notes-chip").replace("<button ", '<button title="Pinned on Foundry. They go with your next message here. Click to see them on Foundry." ');
  }).join("");
  // The page you opened in the chat's browser goes with your message.
  const page = !question && ridingPage && ridingPage.chat === state.session?.id ? btn("page-ride-drop", `${ridingPage.picture ? `<img class="point-pic" alt="" src="${h(ridingPage.picture)}">` : ""}${h(ridingPage.title || ridingPage.url.replace(/^https?:\/\//, "").slice(0, 60))} ×`, {}, "chip point-chip page-chip").replace("<button ", `<button title="${h(ridingPage.url)} · this page goes with your message. Click to drop it." `) : "";
  const chips = page + points + notes + foundryChips + [...new Set(mentions)]
    .map((path) => btn("remove-mention", `${h(path)} ×`, { path }, "chip"))
    .join("");
  if (chips !== composerChipsHTML) el("mention-chips").innerHTML = composerChipsHTML = chips;
}
/// An approval is one amber row above the composer: what the model wants
/// ("Run bun run check", "Edit hello.ts"), a short note, then Allow /
/// Always / Deny. "command" or "diff" unfolds the whole thing under the row.
/// Typing in the composer says what to do instead.
const APPROVAL_ICONS = {
  command: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m4 17 6-6-6-6"/><path d="M12 19h8"/></svg>',
  edit: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  other: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>',
};
/// Whether the row's command or diff is unfolded (folds again per approval).
let approvalOpen = false;
function renderApproval() {
  if (!state) return;
  const approval = state.approvals[0],
    signature = JSON.stringify([approval, state.workspace, approvalOpen]);
  if (signature === approvalSignature) return;
  approvalSignature = signature;
  const slot = el("approval");
  el("composer").classList.toggle("asking", Boolean(approval));
  slot.hidden = !approval;
  if (!approval) {
    slot.innerHTML = "";
    approvalOpen = false;
    return;
  }
  // Another agent changed the file since this chat read it: one amber line
  // that names the agent; asking it first is the default (Enter).
  if (approval.overlap) {
    const agent = approval.overlap.agents[0]!, others = approval.overlap.agents.length - 1;
    const file = approval.overlap.path.split("/").pop() ?? approval.overlap.path;
    slot.innerHTML = `<div class="approval-row overlap" role="group" aria-label="Another agent changed this file" title="${h(`${agent.name} ${agentPlace(agent)} · ${agent.address}`)}">${agentMark(agent)}<span class="approval-verb">${h(agent.name)}${others ? ` and ${others} more` : ""}</span><span class="approval-note">changed</span><code title="${h(approval.overlap.path)}">${h(file)}</code><span class="approval-note">since this chat read it</span><span class="approval-space"></span>`
      + btn("permission", `Ask it first ${k("↵")}`, { id: approval.id, decision: "deny" }, "allow")
      + btn("permission", "Change anyway", { id: approval.id, decision: "allow_once" }, "deny")
      + `</div>`;
    return;
  }
  // The browser going to a site on the internet asks once for the whole chat (pass 289): any site, or just this one.
  const site = browserSiteAsk(approval);
  if (site) {
    slot.innerHTML = `<div class="approval-row" role="group" aria-label="Approval">${APPROVAL_ICONS.other}<span class="approval-verb">Browse any site</span><code>in this chat</code>`
      + `<span class="approval-note" title="It still asks before anything that sends, buys, posts or signs in">· still asks before sending or buying</span><span class="approval-space"></span>`
      + btn("permission", `Allow ${k("↵")}`, { id: approval.id, decision: "allow_session", scope: "any_site" }, "allow")
      + btn("permission", `Just ${site}`, { id: approval.id, decision: "allow_session" }, "always").replace("<button ", `<button title="Only ${h(site)} and its pages, in this chat" `)
      + btn("permission", `Deny ${k("Esc")}`, { id: approval.id, decision: "deny" }, "deny") + `</div>`;
    return;
  }
  const input = approval.input as Record<string, unknown>,
    isCommand = approval.name === "run_command",
    relative = (path: unknown) => {
      const text = String(path ?? "");
      return text.startsWith(`${state!.workspace}/`) ? text.slice(state!.workspace.length + 1) : text;
    },
    folder = relative(input.cwd ?? "") || state.workspace.split("/").pop() || "";
  const command = Array.isArray(input.argv) ? input.argv.join(" ") : String(input.command ?? ""),
    // The program by name on the row; the full path waits in the fold.
    short = Array.isArray(input.argv) && input.argv.length ? [String(input.argv[0]).split("/").at(-1), ...input.argv.slice(1)].join(" ") : command;
  // An edit's hunks as removed and added lines; anything else shows its input.
  const hunks = approval.name === "edit_file"
    ? (Array.isArray(input.edits) ? (input.edits as { oldText?: string; newText?: string }[]) : [{ oldText: String(input.oldText ?? ""), newText: String(input.newText ?? "") }])
    : null;
  const lines = (text: string | undefined) => (text ? text.replace(/\n$/, "").split("\n") : []);
  const removed = hunks ? hunks.reduce((n, hunk) => n + lines(hunk.oldText).length, 0) : 0,
    added = hunks ? hunks.reduce((n, hunk) => n + lines(hunk.newText).length, 0) : 0;
  // A command the row can't hold is written out whole under it, so nothing
  // you allow is out of sight (pass 297).
  const whole = isCommand ? commandLines(Array.isArray(input.argv) ? input.argv.map(String) : command) : null;
  const preview = isCommand
    ? ""
    : hunks
      ? `<pre class="approval-diff">${hunks.map((hunk) => [...lines(hunk.oldText).map((line) => `<span class="del">- ${h(line)}</span>`), ...lines(hunk.newText).map((line) => `<span class="add">+ ${h(line)}</span>`)].join("")).join('<span class="muted">⋯</span>')}</pre>`
      : askDetails(approval);
  const clip = (text: string, n: number) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);
  const verb = isCommand ? "Run" : hunks ? (input.mode === "append" ? "Append to" : "Edit") : askVerb(approval),
    target = isCommand ? short : hunks ? relative(input.path) : "",
    note = isCommand ? "" : hunks ? counts({ added, removed }) : h(askNote(approval, (path) => state!.files.some((file) => file.status !== "D" && file.path === relative(path)))),
    icon = isCommand ? APPROVAL_ICONS.command : hunks ? APPROVAL_ICONS.edit : APPROVAL_ICONS.other;
  // The always-allow scope in words: the exact command, or the folder.
  const rule = approval.rule ? approval.rule.slice(approval.rule.indexOf(":") + 1).replace(/ \*$/, " …") : "";
  const scope = isCommand
    ? `Always allow ${command && rule.startsWith(command) ? short + rule.slice(command.length) : rule}`
    : hunks ? `Always allow edits to ${rule && rule !== "." ? relative(rule) : "this project"}` : "Always allow";
  // A command is named on the row, or written out under it; where it runs and
  // its full path are on hover. An edit unfolds its diff.
  const where = `${command}\nin ${folder} · not sandboxed${approval.summary && approval.summary !== command && !approval.summary.startsWith("host command") ? ` · ${approval.summary}` : ""}`;
  // The same thing allowed three times is a habit: the row says so and
  // Always takes Enter, so one key ends that question for good.
  const habit = habitual(approval);
  const always = approval.rule ? btn("permission", habit ? `Always here ${k("↵")}` : "Always", { id: approval.id, decision: "allow_always" }, habit ? "allow" : "always").replace("<button ", `<button title="${h(scope)} · saved to your config (${h(approval.rule)})" `) : "";
  slot.innerHTML =
    `<div class="approval-row" role="group" aria-label="Approval">${icon}<span class="approval-verb">${h(verb)}</span>${whole ? `<span class="approval-what" title="${h(where)}">${h(whole.words)}</span>` : ""}${target ? `<code${isCommand ? ` title="${h(where)}"` : ""}>${h(target)}</code>` : ""}${note ? `<span class="approval-note">· ${note}</span>` : ""}${habit ? `<span class="approval-note habit" title="You've allowed this ${approval.allowedBefore} times in a row in this project">· allowed ${approval.allowedBefore}×</span>` : ""}<span class="approval-space"></span>` +
    (isCommand || !preview ? "" : btn("approval-show", approvalOpen ? "hide" : hunks ? "diff" : "details", {}, `approval-show${approvalOpen ? " open" : ""}`)) +
    (habit ? always + btn("permission", "Once", { id: approval.id, decision: "allow_once" }, "always") : btn("permission", `Allow ${k("↵")}`, { id: approval.id, decision: "allow_once" }, "allow") + always) +
    btn("permission", `Deny ${k("Esc")}`, { id: approval.id, decision: "deny" }, "deny") +
    `</div>${whole ? wholeCommand(whole.lines, input.cwd && folder !== state.workspace.split("/").pop() ? `in ${folder}` : "") : ""}${isCommand || !preview ? "" : `<div class="approval-fold"${approvalOpen ? "" : " hidden"}>${preview}</div>`}`;
  fitCommand();
}
/// The row keeps a command it can show from end to end; one it would cut is
/// written out under it. Measured, so a narrow window counts too.
function fitCommand() {
  const row = document.querySelector<HTMLElement>("#approval .approval-row:has(+ .approval-whole)"), code = row?.querySelector("code");
  if (!row || !code) return;
  row.classList.remove("whole");
  row.classList.toggle("whole", code.scrollWidth > code.clientWidth + 1 || code.textContent!.includes("\n"));
}
addEventListener("resize", fitCommand);
/// The site a browser approval asks to open, when it is one: "Browse example.com".
const browserSiteAsk = (approval: WorkspaceApproval) => approval.name === "browser" && !approval.overlap && (approval.input as Record<string, unknown>)?.action === "open" && /^Browse \S+$/.test(approval.summary ?? "") ? approval.summary!.slice(7) : "";
/// Allowed three times in a row in this project: Always goes under Enter.
const habitual = (approval: WorkspaceApproval) => Boolean(approval.rule) && approval.allowedBefore >= 3 && !approval.overlap;
/// Enter with text during an approval: deny, then stop the turn and send what
/// you typed as the next message.
async function denyInstead(text: string) {
  const approval = state?.approvals[0];
  if (!approval) return;
  clearTimeout(draftTimer);
  editor.value = "";
  renderComposer();
  await api("permission", { id: approval.id, decision: "deny" });
  await api("submit", { text });
  await api("queue-action", { action: "now" });
}
/// The agent's questions, each a card in the conversation at the step that
/// asked it (pass 99). A card is drawn once per question and per answer, then
/// only moved: the conversation redraws its runs often, and a redraw would
/// replay the card's entrance and drop what you were typing in it.
const questionCards = new Map<string, { node: HTMLElement; signature: string }>();
const questionPicks = new Map<string, Set<number>>();
let questionChat = "", questionChatAt = 0;
const SNAP = spring({ stiffness: 150, damping: 14 });
function snap(targets: Element | Element[] | NodeListOf<Element> | null | undefined, values: Record<string, unknown>) {
  const list = !targets ? [] : targets instanceof Element ? [targets] : [...targets];
  if (!list.length || reducedMotion()) return;
  animate(list, { ease: SNAP, ...values });
}
function questionCard(question: WorkspaceQuestion): string {
  const index = question.answers?.length ?? 0, total = question.questions.length;
  const answered = index >= total, item = question.questions[Math.min(index, total - 1)]!;
  const paused = question.status === "paused", interview = question.mode === "interview";
  const id = question.id, picks = questionPicks.get(id) ?? new Set<number>();
  const trail = question.questions.slice(0, Math.min(index, total)).map((asked, n) =>
    `<li><span>${h(asked.question)}</span><b>${h(question.answers?.[n]?.answer ?? "Let it decide")}</b></li>`).join("");
  const choices = answered ? [] : item.suggestions ?? [];
  const words = h(item.question).split(" ").map((word) => `<span class="w">${word} </span>`).join("");
  // One row per answer (pass 192): the words, one dim line on what it means,
  // and the agent's recommendation (always its first) marked.
  const choice = (label: string, n: number) => btn(item.multiple ? "question-toggle" : "question-pick",
    `<kbd>${n + 1}</kbd><span class="tx"><b>${h(label)}</b>${item.details?.[n] ? `<span>${h(item.details[n]!)}</span>` : ""}</span>${n === 0 && choices.length > 1 ? '<span class="rec">Recommended</span>' : ""}`,
    { id, n, text: label }, `ask-choice${n === 0 && choices.length > 1 ? " first" : ""}${picks.has(n) ? " on" : ""}`).replace("<button ", `<button aria-pressed="${item.multiple ? picks.has(n) : false}" `);
  const decide = answered || paused || interview || item.multiple ? "" : btn("question-skip", '<kbd></kbd><span class="tx"><b>Let it decide</b></span>', { id }, "ask-choice ask-decide");
  const rows = choices.length ? `<div class="ask-choices">${choices.map(choice).join("")}${decide}</div>` : "";
  const foot = answered || paused
    ? [`<span>${answered ? "Answered" : "Paused"}</span>`, btn("question-control", "Resume", { id, action: "resume" }, "ask-link")]
    : [item.multiple ? btn("question-multi", picks.size ? `Done · ${picks.size} picked` : "Pick any that apply", { id }, "ask-done-btn", !picks.size) : "",
      index > 0 ? btn("question-control", "Back", { id, action: "back" }, "ask-link ask-prev") : "",
      !choices.length && !interview ? btn("question-skip", "Let it decide", { id }, "ask-link") : "",
      question.open ? btn("question-dismiss", "Dismiss", { id }, "ask-link") : ""].filter(Boolean);
  const asker = question.thread && state?.threads.list.find((fix) => fix.id === question.thread!.id);
  const from = question.thread ? `<div class="ask-from">${asker ? threadLight(asker) : ""}<span><b>${h(question.thread.title)}</b> asks</span></div>` : "";
  return `<div class="ask-card${question.open ? " open" : ""}${question.thread ? " threaded" : ""}" data-question="${h(id)}">${from}${trail ? `<ol class="ask-trail">${trail}</ol>` : ""}<div class="ask-q"><i aria-hidden="true"></i><p class="ask-text">${words}</p>${total > 1 ? `<span class="ask-n">${Math.min(index + 1, total)} of ${total}</span>` : ""}</div>${rows}${foot.length ? `<div class="ask-foot">${foot.join("")}</div>` : ""}</div>`;
}
function renderQuestion() {
  if (!state) return;
  const live = new Set(state.questions.map((question) => question.id));
  for (const [id, card] of questionCards) if (!live.has(id)) { card.node.remove(); questionCards.delete(id); questionPicks.delete(id); }
  // Questions there when the chat opens don't spring in; new ones do.
  const chat = state.session?.id ?? "";
  if (chat !== questionChat) { questionChat = chat; questionChatAt = Date.now(); }
  const settled = Date.now() - questionChatAt < 800;
  let fresh: HTMLElement | null = null;
  for (const question of state.questions) {
    // The signature is what the card draws. Drafts come back on the question
    // in its stored shape; neither may redraw it under every keystroke.
    const signature = JSON.stringify([question.status, question.questions, question.answers, [...(questionPicks.get(question.id) ?? [])], question.thread?.title]);
    let card = questionCards.get(question.id);
    const isNew = !card;
    if (!card) { const node = document.createElement("div"); node.className = "ask-slot-card"; card = { node, signature: "" }; questionCards.set(question.id, card); }
    if (card.signature === signature) continue;
    const step = card.signature && JSON.parse(card.signature)[2]?.length !== question.answers?.length;
    card.signature = signature;
    card.node.innerHTML = questionCard(question);
    if (isNew || step) {
      const root = card.node.firstElementChild!;
      if (isNew && !settled) snap(root, { opacity: [0, 1], y: [12, 0], scale: [0.98, 1] });
      if (!settled || step) {
        snap(root.querySelectorAll(".ask-text .w"), { opacity: [0, 1], y: [10, 0], delay: stagger(22) });
        snap(root.querySelectorAll(".ask-choice"), { opacity: [0, 1], y: [12, 0], delay: stagger(45, { start: 120 }) });
      }
      if (isNew) fresh = card.node;
    }
  }
  placeQuestions();
  // A new question scrolls into view, as a new answer would.
  if (fresh && !settled) fresh.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
  renderQuestionBack();
}
/// Each card sits at the step that asked it; a question with no step on
/// screen (a waiting interview, a turn that stopped) sits at the end.
function placeQuestions() {
  if (!state) return;
  for (const question of state.questions) {
    const card = questionCards.get(question.id);
    if (!card) continue;
    const slot = document.querySelector<HTMLElement>(`#conversation [data-ask-slot="${CSS.escape(question.toolCallId)}"]`) ?? el("question");
    if (card.node.parentElement !== slot) slot.append(card.node);
  }
}
/// The way back to an open question you've scrolled past.
function renderQuestionBack() {
  let back = document.getElementById("ask-back");
  const open = state?.questions.filter((question) => question.open) ?? [];
  // Nothing open: no need to measure the page (which makes the browser lay it out).
  if (!open.length) { if (back) back.hidden = true; return; }
  const stage = el("stage").getBoundingClientRect();
  const away = open.find((question) => {
    const rect = questionCards.get(question.id)?.node.getBoundingClientRect();
    return rect && rect.height > 0 && (rect.bottom < stage.top + 24 || rect.top > stage.bottom - 24);
  });
  if (!away) { if (back) back.hidden = true; return; }
  if (!back) {
    back = document.createElement("button");
    back.id = "ask-back";
    back.setAttribute("type", "button");
    back.dataset.action = "question-back";
    el("input-area").prepend(back);
  }
  back.dataset.args = JSON.stringify({ id: away.id });
  back.innerHTML = `<i aria-hidden="true"></i>${open.length > 1 ? `${open.length} questions wait for you` : "A question waits for you"} ↑`;
  if (back.hidden !== false) { back.hidden = false; snap(back, { opacity: [0, 1], y: [8, 0] }); }
}
el("stage").addEventListener("scroll", () => renderQuestionBack(), { passive: true });
/// Stops the host polling command output that an unfolded check started.
const unwatchOutput = () => void api("panel-watch", { panel: null }).catch(() => {});
/// A quiet line where the conversation ends: what broke in this project (CI
/// on main, a failing check) and its fold, with Not now and Never for this.
/// The line sits above the composer; its reply unfolds under it.
let briefingSignature = "";
function renderBriefing() {
  if (!state) return;
  const node = el("briefing");
  const signals = state.breakage.signals;
  const signature = JSON.stringify([inSession(), isPlain(), inAssistant(), state.session?.workspace ?? null, signals, brokeShown]);
  if (signature === briefingSignature) return;
  briefingSignature = signature;
  const parts: string[] = [];
  const broke = signals.length > 0;
  if (!broke) brokeShown = false;
  let fold = "", toggle: { action: string; open: boolean } | null = null;
  if (broke) {
    const first = signals[0]!, ci = /CI failure on (\S+)/.exec(first.title);
    const word = signals.length > 1 ? `${signals.length} things broke` : ci ? `CI failed on ${ci[1]}` : first.source === "checks" ? "A check is failing" : first.title;
    const about = signals.length > 1 ? "" : first.detail.replace(/^Latest run exit (\S+) at \S+\.\s*/, "");
    parts.push(`<span class="bf-dot bad" aria-hidden="true"></span>${btn("broke-show", word, {}, "bf-word bad")}${about && !brokeShown ? `<span class="bf-about">${h(about)}</span>` : ""}`);
    toggle = { action: "broke-show", open: brokeShown };
    if (brokeShown) {
      fold = `<div class="bf-rows">${signals.map((signal) => `<div class="bf-row broke"><span class="bf-dot bad" aria-hidden="true"></span><span class="bf-title">${h(signal.title)}</span><span class="bf-r">${h(signal.detail.replace(/^Latest run exit (\S+) at \S+\.\s*/, "exit $1 · "))}</span></div>`).join("")}</div><p class="bf-foot">${[
        btn("breakage-dismiss", "Not now", {}, "link"),
        btn("breakage-never", "Never for this", {}, "link"),
      ].join('<span class="bf-sep">·</span>')}</p>`;
    }
  }
  // A chat with no project has no checks to watch, and neither has the assistant's.
  node.hidden = !inSession() || !parts.length || isPlain() || inAssistant();
  const sheet = el("briefing-sheet");
  const sheetOpen = !node.hidden && Boolean(fold);
  sheet.hidden = !sheetOpen;
  // The folded reply empties too, so no stale control waits in it.
  if (node.hidden) { node.innerHTML = ""; el("briefing-reply").hidden = true; el("briefing-reply").innerHTML = ""; el("briefing-reply").classList.remove("open"); return; }
  const chevron = toggle ? btn(toggle.action, CHEVRON, {}, "bf-chev").replace("<button ", `<button aria-label="${toggle.open ? "Hide" : "Show"}" aria-expanded="${toggle.open}" `) : "";
  // The first part's mark sits in the conversation's mark column, like an answer's d.
  const lead = /^(?:<span class="bf-(?:spin|dot)[^>]*><\/span>)/.exec(parts[0]!)?.[0] ?? "";
  parts[0] = parts[0]!.slice(lead.length);
  const chip = `${parts.map((part) => `<span class="bf-part">${part}</span>`).join('<span class="bf-sep">·</span>')}${chevron}`;
  node.innerHTML = `<span class="bf-lead${fold ? " open" : ""}${broke ? " bad" : ""}">${lead}</span><div class="bf-chip">${chip}</div>`;
  node.classList.toggle("open", Boolean(fold));
  const reply = el("briefing-reply"), open = Boolean(fold), shown = reply.classList.contains("open");
  if (!open && shown) {
    reply.classList.remove("open");
    setTimeout(() => { if (!reply.classList.contains("open")) { reply.hidden = true; reply.innerHTML = ""; } }, 320);
    return;
  }
  if (!open) {
    reply.hidden = true;
    reply.innerHTML = "";
    return;
  }
  reply.innerHTML = `<div class="bf-fold"><div><div class="bf-body">${fold}</div></div></div>`;
  reply.hidden = false;
  if (shown) { reply.classList.add("open"); return; }
  void reply.offsetHeight;
  requestAnimationFrame(() => reply.classList.add("open"));
}
/// Folds the briefing card away if it is open; true when it was.
function closeBriefingCard() {
  if (!el("briefing").classList.contains("open")) return false;
  brokeShown = false;
  renderBriefing();
  return true;
}
/// One model's scoreboard line in the model picker: how it has done on your
/// own recorded work over the last 30 days.
function scoreLine(score: ModelScore) {
  const ended = score.finished + score.failed;
  return [
    `${score.turns} turn${score.turns === 1 ? "" : "s"}${ended ? ` · ${score.failed ? `${Math.round((100 * score.finished) / ended)}% finished` : "all finished"}` : ""}`,
    score.toolCalls ? (score.toolErrors ? `${Math.round((100 * (score.toolCalls - score.toolErrors)) / score.toolCalls)}% tool calls ok` : "tool calls ok") : "",
    score.tokensPerSecond !== null ? `${Math.round(score.tokensPerSecond)} tok/s` : "",
    score.firstTokenMs !== null ? `first token ${score.firstTokenMs < 1000 ? `${score.firstTokenMs} ms` : `${(score.firstTokenMs / 1000).toFixed(1)} s`}` : "",
    score.checkedTurns ? `checks ${score.passingTurns}/${score.checkedTurns}` : "",
  ].filter(Boolean).join(" · ");
}
async function openOverlay(name: OverlayName, query = "") {
  overlay = name;
  overlayQuery = query;
  overlayIndex = 0;
  overlaySignature = "";
  completionDismissed = true;
  hideCompletion();
  if (name === "models") {
    modelLevels.clear();
    modelIndexPending = true;
    modelsOpen = null;
    modelsLoading = true;
  }
  renderOverlay();
  if (name === "providers") {
    void act(() => api("providers-refresh"));
    return;
  }
  if (name === "cleanup") void act(() => api("cleanup-scan"));
  if (name === "models") {
    // Catalog availability must not wait on the usage scoreboard.
    void api<ModelScoreboardResponse>("model-scores").then(scores => {
      modelScores = new Map(scores.models.map(score => [`${score.provider}\u0000${score.model}`, score]));
    }).catch(() => {});
    const result = await act(() => api<ModelDescriptor[]>("models"));
    modelsLoading = false;
    if (Array.isArray(result)) models = result;
    overlaySignature = "";
    if (overlay === "models") renderOverlay();
  }
  const input = el("overlay").querySelector<HTMLInputElement>("input");
  if (input) input.focus();
  else {
    el("overlay").tabIndex = 0;
    el("overlay").focus();
  }
}
/// "262k": context sizes in the picker, rounded the way people say them.
function tokensShort(value: number) {
  return value >= 1e6 ? `${+(value / 1e6).toFixed(1)}m` : value >= 1000 ? `${Math.round(value / 1000)}k` : String(value);
}
/// The model picker opens just above the composer's model chip, as a small
/// popover; every other overlay is a centred sheet. Without a visible chip
/// the picker falls back to the sheet.
function placeOverlay() {
  const box = el("overlay"),
    chip = document.getElementById("composer-model"),
    anchor = overlay === "models" && chip && chip.offsetParent ? chip.getBoundingClientRect() : null;
  box.classList.toggle("anchored", !!anchor);
  box.classList.toggle("sheet", !!overlay && !anchor);
  box.style.left = box.style.right = box.style.top = box.style.bottom = box.style.maxHeight = "";
  const main = box.parentElement!.getBoundingClientRect();
  if (!anchor) return;
  // Its right edge lines up with the chip; a tool row opens its models in place.
  box.style.right = `${Math.max(12, main.right - anchor.right)}px`;
  box.style.bottom = `${main.bottom - anchor.top + 8}px`;
  box.style.maxHeight = `${Math.max(160, anchor.top - main.top - 20)}px`;
}
/// A thinking level in full: "Extra high", not "xhigh".
const LEVEL_WORDS: Record<string, string> = { xhigh: "Extra high", none: "None", off: "Off" };
const levelWord = (level: string) => LEVEL_WORDS[level] ?? level[0]!.toUpperCase() + level.slice(1);
/// A model's name with the search's matches in bold.
const marked = (text: string, query: string) => {
  let out = "", from = 0;
  for (const [at, to] of matchedRanges(text, query)) { out += `${h(text.slice(from, at))}<b>${h(text.slice(at, to))}</b>`; from = to; }
  return out + h(text.slice(from));
};
/// The model picker is one panel anchored to the model word: search on top,
/// your models, then how hard the highlighted one thinks, as a track with a
/// stop per level. Each tool is one row that opens in place.
function renderModelPopover(hidden: number) {
  modelHighlightSignature = "";
  let lastGroup = "";
  const counts = new Map<string, number>();
  for (const model of models) counts.set(model.provider, (counts.get(model.provider) ?? 0) + 1);
  const item = (row: (typeof overlayRows)[number], index: number) => {
    const current = row.action === "model" && row.data.id === pickerModelId();
    const open = row.kind === "tool" && modelsOpen === row.group;
    const right = current ? '<span class="mp-tick" aria-label="current">✓</span>'
      : row.kind === "short" ? `<span class="mp-key">${index + 1}</span>`
      : row.kind === "tool" ? `<span class="mp-key">${h(row.value)}</span><span class="mp-chev" aria-hidden="true">${open ? "⌄" : "›"}</span>`
      : row.value ? `<span class="mp-key">${h(row.value)}</span>` : "";
    // A search's matches keep their tool's name above them.
    let label = "";
    if (overlayQuery && row.kind === "rest" && row.group !== lastGroup) {
      const all = counts.get(row.group ?? "") ?? 0, shown = overlayRows.filter((other) => other.kind === "rest" && other.group === row.group && other.action === "model").length;
      label = `<div class="mp-group"><span>${h(row.group ?? "")}</span><span>${shown} of ${all}</span></div>`;
    }
    if (row.kind === "rest") lastGroup = row.group ?? "";
    const title = row.action === "model" || row.kind === "tool" ? "" : [row.data.id !== row.label ? row.data.id : "", row.description].filter(Boolean).join(" · ");
    const name = overlayQuery && row.action === "model" ? marked(row.label, overlayQuery) : h(row.label);
    const kind = row.kind === "tool" ? ` mp-tool${open ? " open" : ""}` : row.kind === "rest" && !overlayQuery ? " mp-in" : "";
    return label + btn("choose-row", `<span class="name">${name}</span>${right}`, { index }, `mp-row${kind}${index === overlayIndex ? " selected" : ""}${row.action === "focus-filter" ? " dim" : ""}`)
      .replace("<button ", `<button data-index="${index}" ${title ? `title="${h(String(title))}" ` : ""}${row.kind === "tool" ? `aria-expanded="${open}" ` : ""}`);
  };
  const rows = overlayRows.map((row, index) => [row, index] as const);
  const thinking = modelThinkingHTML();
  const short = rows.filter(([row]) => row.kind === "short").map(([row, index]) => item(row, index)).join("");
  const rest = rows.filter(([row]) => row.kind !== "short").map(([row, index]) => item(row, index)).join("");
  const empty = modelsLoading && !models.length ? "Loading models…" : overlayQuery ? "No matches." : "No models.";
  const list = (overlayQuery ? rest : short + (short && rest ? `<div class="mp-sep"></div>` : "") + rest) || `<div class="mp-empty">${empty}</div>`;
  el("overlay").innerHTML =
    `<div class="mp"><label class="mp-search"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="chooser-filter" placeholder="Search ${models.length || ""} models" aria-label="Filter models" value="${h(overlayQuery)}" autocomplete="off" spellcheck="false"></label>` +
    `<div class="mp-models">${list}${hidden ? `<div class="mp-empty">${hidden} more · keep typing</div>` : ""}</div>` +
    `<div class="mp-sep"></div>${thinking}` +
    (overlayQuery ? `<div class="mp-hint">${k("↵")} switch ${k("↑↓")} choose ${k("Esc")} close</div>` : "") + `</div>`;
  el("overlay").querySelector(".mp-row.selected")?.scrollIntoView({ block: "nearest" });
  if (modelCardOpen) placeModelCard(overlayIndex);
}
function modelThinkingHTML() {
  const highlighted = overlayRows[overlayIndex],
    model = models.find((item) => item.id === (highlighted?.action === "model" ? highlighted.data.id : pickerModelId())),
    levels = model?.reasoningLevels ?? [],
    level = model ? modelLevel(model) : undefined,
    at = level ? levels.indexOf(level) : -1;
  // Thinking is one groove that fills from the left (pass 77): the fill's
  // edge is the handle. Drag it, click anywhere on it, or use ←→; it settles
  // on the nearest level. A model without thinking keeps the groove empty,
  // reading None, so the panel keeps its height as you move down the list.
  const n = levels.length, share = (index: number) => ((index + 1) / Math.max(1, n)) * 100;
  const notches = levels.slice(1).map((_, index) => `<span class="mp-notch${index <= at ? " in" : ""}" style="left:${share(index)}%"></span>`).join("");
  const thinking = n && model
    ? `<div class="mp-thinking" role="slider" tabindex="-1" aria-label="Thinking" aria-valuemin="0" aria-valuemax="${n - 1}" aria-valuenow="${Math.max(0, at)}" aria-valuetext="${h(level ? levelWord(level) : "")}" data-model="${h(model.id)}" data-levels="${h(JSON.stringify(levels))}" title="Drag, click or ←→"><span class="mp-fill" style="width:${at >= 0 ? share(at) : 0}%"></span>${notches}<span class="mp-thinking-label">Thinking</span><span class="mp-level">${level ? h(levelWord(level)) : ""}</span></div>`
    : `<div class="mp-thinking none"><span class="mp-thinking-label">Thinking</span><span class="mp-level off">None</span></div>`;
  return thinking;
}
// Hover must not replace the button beneath the pointer or reset the list's scroll.
let modelHighlightSignature = "";
function updateModelHighlight() {
  const signature = JSON.stringify([overlayIndex, state?.reasoning, [...modelLevels]]);
  if (signature === modelHighlightSignature) return;
  modelHighlightSignature = signature;
  for (const row of overlayRows) {
    const model = row.action === "model" ? models.find(model => model.id === row.data.id) : undefined;
    if (model) row.data.reasoning = modelLevel(model);
  }
  for (const row of el("overlay").querySelectorAll<HTMLElement>(".mp-row"))
    row.classList.toggle("selected", Number(row.dataset.index) === overlayIndex);
  const groove = el("overlay").querySelector<HTMLElement>(".mp-thinking");
  const html = modelThinkingHTML();
  if (groove && groove.dataset.rendered !== html) {
    const next = document.createElement("template");
    next.innerHTML = html;
    const fresh = next.content.firstElementChild as HTMLElement;
    fresh.dataset.rendered = html;
    groove.replaceWith(fresh);
  }
}
/// Pass 82 A: resting on a model in the picker opens a small card beside the
/// panel, level with the row. A quarter-second rest opens it; once open it
/// follows from row to row at once, and it closes when the pointer leaves
/// the list or the picker closes.
let modelCardOpen = false, modelCardTimer: ReturnType<typeof setTimeout> | null = null;
function modelCardEl() {
  let card = document.getElementById("model-card");
  if (!card) { card = document.createElement("div"); card.id = "model-card"; card.className = "model-card"; card.setAttribute("role", "tooltip"); document.body.append(card); }
  return card;
}
function placeModelCard(index: number) {
  const row = overlayRows[index], model = row?.action === "model" ? models.find((item) => item.id === row.data.id && item.provider === row.group) ?? models.find((item) => item.id === row.data.id) : undefined;
  const button = el("overlay").querySelector<HTMLElement>(`.mp-row[data-index="${index}"]`), panel = el("overlay").querySelector<HTMLElement>(".mp");
  if (!model || !button || !panel || overlay !== "models") { hideModelCard(); return; }
  const score = modelScores.get(`${model.provider}\u0000${model.id}`);
  const card = modelCardEl();
  card.innerHTML = modelCardHTML(model, { name: row!.label, record: score ? scoreLine(score) : "", levelWord });
  const box = panel.getBoundingClientRect(), at = button.getBoundingClientRect(), width = card.offsetWidth || 220, height = card.offsetHeight || 160;
  const right = box.right + 6 + width <= window.innerWidth - 8;
  card.style.left = `${right ? box.right + 6 : Math.max(8, box.left - 6 - width)}px`;
  card.style.top = `${Math.max(8, Math.min(at.top - 10, window.innerHeight - height - 8))}px`;
  card.classList.add("show");
  modelCardOpen = true;
}
function pointModelCard(index: number) {
  if (modelCardTimer) clearTimeout(modelCardTimer);
  modelCardTimer = null;
  if (modelCardOpen) placeModelCard(index);
  else modelCardTimer = setTimeout(() => { modelCardTimer = null; if (overlay === "models") placeModelCard(overlayIndex === index ? index : overlayIndex); }, 250);
}
function hideModelCard() {
  if (modelCardTimer) clearTimeout(modelCardTimer);
  modelCardTimer = null;
  modelCardOpen = false;
  document.getElementById("model-card")?.classList.remove("show");
}
/// Native notifications, each kind with its own switch in Settings › Notifications:
/// a chat waits on you, stops with an error, finishes. Nothing shows while
/// the app is focused, and the first look after opening only takes stock.
let notifyOn: Record<NotifyKind, boolean> = notifyKinds(null, null);
try { notifyOn = notifyKinds(localStorage.getItem("demesne-notify-kinds"), localStorage.getItem("demesne-notify")); } catch {}
function setNotifyKind(kind: NotifyKind, on: boolean) {
  notifyOn = { ...notifyOn, [kind]: on };
  try { localStorage.setItem("demesne-notify-kinds", JSON.stringify(notifyOn)); } catch {}
}
let notified: Set<string> | null = null;
const notifyFrom = Date.now() - 5_000;
// A chat set to come back returns on the minute, with or without other news.
setInterval(() => {
  if (!state?.sessions.some((item) => backOf(item) === "away" || (backOf(item) === "back" && !notified?.has(`${item.id}:back:${item.backAt}`)))) return;
  renderSidebar();
  renderNotifications();
}, 15_000);
function renderNotifications() {
  if (!state || window.demesne.mode !== "desktop" || state.connection !== "online") return;
  const current = state.session, looking = document.hasFocus();
  const alerts = new Map<string, { title: string; body: string; kind: NotifyKind; sessionId?: string; path?: string; ask?: NotifyAsk }>();
  for (const item of state.sessions) {
    const mine = item.id === current?.id, title = mine && inSession() ? current!.title : item.title;
    const waits = mine ? Boolean(state.approvals.length || state.questions.length) : item.waiting;
    const approval = waits && mine ? state.approvals[0] : undefined;
    const question = waits && mine ? state.questions.find((q) => (q.answers?.length ?? 0) < q.questions.length) : undefined;
    const away = waits && !mine ? item.ask : null;
    // A request doesn't move the chat's updatedAt, so a wait is known by the
    // request itself: a second one in the same turn, or one in a turn begun
    // before the app opened, is news. The first look still only takes stock.
    const request = approval?.id ?? question?.id ?? away?.id;
    // Whatever happened before the app opened is old news.
    if (!request && Date.parse(item.updatedAt) < notifyFrom) continue;
    const where = { sessionId: item.id, path: item.workspace };
    if (waits) {
      const input = (approval?.input ?? {}) as Record<string, unknown>;
      const asked = approval?.overlap ? `${approval.overlap.agents[0]?.name ?? "Another agent"} changed ${approval.overlap.path.split("/").pop()}` : approval?.name === "run_command" ? `Wants to run: ${Array.isArray(input.argv) ? input.argv.join(" ") : String(input.command ?? "")}` : approval ? `Wants to ${approval.name.replace(/_/g, " ")}${input.path ? ` ${String(input.path).split("/").pop()}` : ""}` : "";
      // What the banner can answer by itself: a question's suggestions and a
      // reply field, or Allow once and Deny.
      const current = question?.questions[question.answers?.length ?? 0];
      // A banner cuts a long command off, so that one is allowed in the app.
      const short = (approval ? asked.length <= 160 : !(away?.kind === "permission" && (away.cut || away.command))) && !asked.includes("\n");
      const ask: NotifyAsk | undefined = approval ? { kind: "permission", id: approval.id, actions: short ? ["Allow once", "Deny"] : ["Deny"] }
        : question && current ? { kind: "question", id: question.id, actions: current.multiple ? [] : (current.suggestions ?? []).slice(0, 3) }
        : away?.kind === "permission" ? { kind: "permission", id: away.id, sessionId: item.id, actions: short ? ["Allow once", "Deny"] : ["Deny"] }
        : away?.kind === "question" && away.id ? { kind: "question", id: away.id, sessionId: item.id, actions: away.suggestions ?? [] }
        : undefined;
      const body = asked || current?.question || (away?.kind === "question" ? away.text : "") || (mine && state.questions.length ? "Has a question for you" : "Is waiting for you");
      alerts.set(`${item.id}:wait:${request ?? item.updatedAt}`, { title, body, kind: "wait", ...where, ...(ask ? { ask } : {}) });
    } else if (item.status === "failed") alerts.set(`${item.id}:failed:${item.updatedAt}`, { title, body: "Stopped with an error", kind: "error", ...where });
    else if (item.status === "completed") alerts.set(`${item.id}:done:${item.updatedAt}`, { title, body: "Finished", kind: "done", ...where });
  }
  // A chat you asked to bring back, once it's due (and it fell due while open).
  for (const item of state.sessions) if (backOf(item) === "back" && Date.parse(item.backAt === "merge" ? pullRequests.get(item.id)?.mergedAt ?? "" : item.backAt!) >= notifyFrom)
    alerts.set(`${item.id}:back:${item.backAt}`, { title: item.title, body: "Back, as you asked", kind: "wait", sessionId: item.id, path: item.workspace });
  const fresh = notified ? [...alerts].filter(([key]) => !notified!.has(key)) : [];
  notified = new Set([...(notified ?? []), ...alerts.keys()]);
  for (const [key, { kind, ask, ...alert }] of fresh) {
    if (!notifyOn[kind] || looking) continue;
    if (ask) notifyAsks.set(key, ask);
    void api("desktop-notify", { ...alert, ...(ask ? { key, actions: ask.actions, ...(ask.kind === "question" ? { reply: "Your answer" } : {}) } : {}) }).catch(() => {});
  }
}
/// A banner that can answer for you: its question or approval, and in which
/// chat (none: the one that's open).
interface NotifyAsk { kind: "question" | "permission"; id: string; sessionId?: string; actions: string[] }
const notifyAsks = new Map<string, NotifyAsk>();
// A button or reply on a banner answers its chat from wherever you are.
document.addEventListener("demesne:notify-answer", (event) => {
  const { key, index, text } = (event as CustomEvent<{ key?: string; index?: number; text?: string }>).detail ?? {};
  const ask = key ? notifyAsks.get(key) : undefined;
  if (!ask) return;
  notifyAsks.delete(key!);
  const choice = index !== undefined ? ask.actions[index] : undefined, typed = text?.trim();
  const done = ask.kind === "permission"
    ? (choice ? (ask.sessionId ? api("away-permission", { session: ask.sessionId, id: ask.id, decision: choice === "Deny" ? "deny" : "allow_once" }) : api("permission", { id: ask.id, decision: choice === "Deny" ? "deny" : "allow_once" })) : null)
    : (typed || choice) ? (ask.sessionId ? api("away-answer", { session: ask.sessionId, id: ask.id, answer: typed || choice, source: typed ? "typed" : "suggestion" }) : answerQuestion(typed || choice!, typed ? "typed" : "suggestion", questionById(ask.id))) : null;
  void Promise.resolve(done).catch((error) => fail(error));
});
// A banner's click comes back here and opens its chat.
document.addEventListener("demesne:open-chat", (event) => {
  const { sessionId, path } = (event as CustomEvent<{ sessionId?: string; path?: string }>).detail ?? {};
  if (!sessionId || !state) return;
  // A Today notification opens Today.
  if (sessionId === "today") return openPage("today");
  if (sessionId === state.session?.id && inSession()) return;
  const here = !path || path === (document.getElementById("sidebar-sessions")?.dataset.workspace || state.workspace);
  void act(() => dispatch(here ? "select-session" : "project-session", here ? { id: sessionId } : { id: sessionId, path }));
});
function renderOverlay() {
  if (!state) return;
  // Keep the dragged element and its geometry stable through host updates.
  if (thinkingDrag && overlay === "models") return;
  el("overlay").hidden = !overlay;
  el("overlay").dataset.screen = overlay ?? "";
  el("overlay").setAttribute("role", "dialog");
  el("overlay").setAttribute("aria-label", overlay === "models" ? "Choose a model" : overlay ?? "Dialog");
  placeOverlay();
  if (overlay !== "models") hideModelCard();
  if (!overlay) return;
  const focused = el("overlay").querySelector<HTMLInputElement>("input"),
    hasFocus = focused === document.activeElement,
    selection = focused?.selectionStart;
  const signature = overlay === "models"
    ? JSON.stringify([overlay, overlayQuery, pickerModelId(), models, modelsOpen, modelsLoading])
    : JSON.stringify([
    overlay,
    overlayQuery,
    overlayIndex,
    state.model,
    state.theme,
    state.planOnly,
    state.session?.autoApprove,
    state.sessions,
    models,
    state.providers,
    state.cleanup,
    state.themeOptions,
    state.themeCanUndo,
    modelsOpen,
  ]);
  if (signature === overlaySignature) {
    if (overlay === "models") updateModelHighlight();
    return;
  }
  overlaySignature = signature;
  overlayRows = [];
  let title = "",
    subtitle = "",
    noun = "",
    filter = true,
    footerNote = "";
  if (overlay === "models") {
    title = "Switch model";
    noun = "models";
    const scoreOf = (model: ModelDescriptor) => modelScores.get(`${model.provider}\u0000${model.id}`);
    const turns = (model: ModelDescriptor) => scoreOf(model)?.turns ?? 0;
    const rowOf = (model: ModelDescriptor, kind: "short" | "rest") => {
      const level = modelLevel(model), score = scoreOf(model);
      return {
        label: modelWords(model),
        // Sizes stay on the hover card: a column of "400k"s is noise (pass 282).
        value: "",
        group: model.provider,
        action: "model",
        data: { id: model.id, ...(level ? { reasoning: level } : {}) },
        kind,
        ...(score ? { description: scoreLine(score) } : {}),
      };
    };
    // The models you use most (the one in use always among them) make the
    // short list; under it, one row per tool (pass 282 A) opens that tool's
    // models in place, one tool at a time. A search looks through every
    // provider at once, in place of the list.
    const inUse = models.find((model) => model.id === pickerModelId());
    const sizes = new Map<string, number>();
    for (const model of models) sizes.set(model.provider, (sizes.get(model.provider) ?? 0) + 1);
    // Ties go to the provider in use, unless it is a large catalog: picking
    // one OpenRouter model shouldn't fill the list with strangers.
    const mine = (model: ModelDescriptor) => Number(model.provider === state!.model.provider && (sizes.get(model.provider) ?? 0) <= LARGE_CATALOG);
    let short = [...models].sort((a, b) => turns(b) - turns(a) || mine(b) - mine(a)).slice(0, SHORT_MODELS);
    if (inUse && !short.includes(inUse)) short = [inUse, ...short.slice(0, SHORT_MODELS - 1)];
    const query = overlayQuery.toLowerCase();
    if (query) {
      overlayRows = [...models].sort((a, b) => a.provider.localeCompare(b.provider) || turns(b) - turns(a))
        .map((model) => rowOf(model, "rest"))
        .filter((row) => matchesWords(`${row.label} ${row.group} ${row.data.id}`, query));
    } else {
      overlayRows = short.map((model) => rowOf(model, "short"));
      // Tools in the order they first appear (the providers', then Claude Code's and Antigravity's).
      for (const tool of [...sizes.keys()]) {
        const open = modelsOpen === tool;
        overlayRows.push({ label: tool, value: String(sizes.get(tool)), group: tool, action: "open-tool", data: { tool }, kind: "tool" });
        if (!open) continue;
        // A large catalog (OpenRouter's hundreds) opens onto its search.
        if ((sizes.get(tool) ?? 0) > LARGE_CATALOG) overlayRows.push({ label: `Search all ${sizes.get(tool)}`, value: "", group: tool, action: "focus-filter", data: {}, kind: "rest" });
        else overlayRows.push(...models.filter((model) => model.provider === tool).sort((a, b) => turns(b) - turns(a)).map((model) => rowOf(model, "rest")));
      }
    }
    // A new search highlights its first match.
    if (overlayQuery !== modelsQuery) {
      modelsQuery = overlayQuery;
      if (overlayQuery) overlayIndex = 0;
    }
    if (modelIndexPending && !overlayQuery) {
      // Opens on the model you are using, so ←→ changes its thinking.
      const at = overlayRows.findIndex((row) => row.data.id === pickerModelId());
      if (at >= 0) overlayIndex = at;
      if (models.length) modelIndexPending = false;
    }
  } else if (overlay === "providers") {
    title = "Providers";
    subtitle = state.providers.loading ? "checking…" : `using ${state.model.provider}`;
    noun = "providers";
    filter = false;
    footerNote = state.providers.message ?? "Codex uses your Codex plan, ChatGPT is metered as credits. Google AI Studio accepts a key in Settings; OpenRouter uses hosted models.";
    overlayRows = state.providers.items.map((item) => {
      const signing = state!.providers.signingIn === item.key;
      return {
        label: `${item.label}${item.active ? " ●" : ""}`,
        value: signing ? "Waiting for your browser…" : item.detail,
        group: item.kind === "local" ? "On this computer" : item.kind === "api-key" ? "API keys" : "Accounts",
        action: item.endpoint || item.key === "new:compatible" ? "compatible-open" : item.kind === "anthropic" ? "anthropic-open" : item.kind === "google" ? "google-ai-open" : signing ? "provider-cancel" : item.status === "signed-in" ? "provider-signout" : item.status === "signed-out" ? "provider-signin" : "",
        data: { key: item.key },
        hint: item.kind === "google" || item.kind === "anthropic" || item.endpoint || item.key === "new:compatible" ? (item.status === "signed-in" ? "Manage API key" : "Add API key") : signing ? "Cancel" : item.status === "signed-in" ? "Sign out" : item.status === "signed-out" ? "Sign in ↗" : "",
      };
    });
    overlayRows.push({ label: "Provider setup", value: state.model.provider, group: "Setup", action: "setup", data: {}, hint: "Open" });
  } else if (overlay === "cleanup") {
    const { candidates, selected, loading, armed, message, staleDays } = state.cleanup;
    const chosen = new Set(selected);
    title = "Clean up chats";
    subtitle = loading ? "looking…" : candidates.length ? `${chosen.size} of ${candidates.length} selected` : "";
    filter = false;
    footerNote = message ?? "Deleting can't be undone. The open chat and running ones are never listed.";
    const GROUPS: Record<string, string> = { empty: "Empty", missing: "Folder gone", archived: "Archived", unfinished: "Never finished", quick: "Quick questions", stale: `Not used in ${staleDays}+ days` };
    const order = Object.keys(GROUPS);
    const here = state.workspace;
    overlayRows = candidates.length
      ? [
          {
            label: armed ? `Delete ${chosen.size} chat${chosen.size === 1 ? "" : "s"} for good?` : chosen.size ? `Delete ${chosen.size} selected` : "Nothing selected",
            value: armed ? "Press Enter again to delete" : "",
            action: chosen.size ? "cleanup-delete" : "",
            data: {},
            hint: armed ? "confirm" : "",
          },
          { label: chosen.size === candidates.length ? "Select none" : "Select all", value: "", action: "cleanup-toggle", data: { id: "*" }, hint: "" },
          ...[...candidates]
            .sort((a, b) => order.indexOf(a.reason) - order.indexOf(b.reason))
            .map((item) => ({
              label: `${chosen.has(item.id) ? "☒" : "☐"} ${item.title}`,
              value: `${item.detail} · ${age(item.updatedAt)}${item.workspace && item.workspace !== here ? ` · ${item.workspace.split("/").pop()}` : ""}`,
              group: GROUPS[item.reason],
              action: "cleanup-toggle",
              data: { id: item.id },
              hint: chosen.has(item.id) ? "delete" : "keep",
            })),
        ]
      : [];
    if (!candidates.length) footerNote = message ?? (loading ? "" : "Nothing to clean up.");
  } else if (overlay === "themes") {
    title = "Theme";
    subtitle = "saved on this device";
    noun = "themes";
    overlayRows = [...(state.themeCanUndo ? [{label:"Undo last theme change",value:"restore previous palette",action:"theme-undo",data:{},group:"Undo"}] : []),...state.themes.map((name) => ({
      label: state!.themeOptions.find(t=>t.name === name)?.label ?? name,
      value: name === state!.theme ? "current" : "",
      action: "theme",
      data: { name },
      group:
        name.startsWith("custom-") ? "Your themes" : name.includes("light") ||
        name.includes("latte") ||
        name === "github-light"
          ? "Light"
          : "Dark",
    })).sort((a,b)=>["Your themes","Dark","Light"].indexOf(a.group)-["Your themes","Dark","Light"].indexOf(b.group))];
  } else if (overlay === "sessions") {
    title = "Chats";
    noun = "chats";
    overlayRows = state.sessions.map((session) => ({
      label: session.title,
      value: `${session.turns} turns · ${age(session.updatedAt)}`,
      action: "select-session",
      data: { id: session.id },
      hint: session.id === state!.session?.id ? "Open now" : "",
    }));
    // Cleanup sits at the end of the list it tidies.
    if (!overlayQuery) overlayRows.push({ label: "Clean up chats", value: "Delete empty, quick and old ones", action: "overlay", data: { name: "cleanup" }, hint: "" });
  } else if (overlay === "session") {
    title = "This conversation";
    subtitle = state.session?.title ?? "";
    filter = false;
    const c = context();
    overlayRows = [
      { label: "Rename", value: "", action: "overlay", data: { name: "rename" } },
      { label: "Compact", value: `${c.estimated ? "~" : ""}${num(c.used)} of ${c.capacity ? tokensShort(c.capacity) : "—"} context used${c.percentage == null ? "" : ` · ${c.percentage}%`}`, action: "compact", data: {}, hint: state.activeTurnId ? "after this turn" : "" },
      { label: "New chat", value: "", action: "new-session", data: {}, hint: "⌘N" },
      { label: "Settings", value: "", action: "page-open", data: { page: "settings" }, hint: "⌘," },
    ];
  } else if (overlay === "rename") {
    el("overlay").innerHTML =
      `<div class="modal-title">Rename chat</div><form id="rename-form"><div class="filter-wrap"><input name="title" aria-label="Chat title" value="${h(overlayQuery || state.session?.title)}" maxlength="200"></div><div class="menu-actions">${btn("close-overlay", "Cancel")}<button type="submit" class="primary">Save</button></div></form>`;
    return;
  } else if (overlay === "confirm-archive" || overlay === "confirm-undo") {
    title =
      overlay === "confirm-archive"
        ? "Archive this chat?"
        : undoTurnId && state!.runs.find((run) => run.id === undoTurnId) ? `Undo turn ${state!.runs.find((run) => run.id === undoTurnId)!.number}’s changes?` : "Undo the last turn’s changes?";
    el("overlay").innerHTML =
      `<div class="modal-title">${title}</div><p class="empty">${overlay === "confirm-archive" ? "You can bring it back from Archived chats in Settings." : "This reverts the file changes recorded for that turn. Changes made separately on disk may prevent a revert."}</p><div class="menu-actions">${btn("close-overlay", "Cancel")}${btn(overlay === "confirm-archive" ? "archive" : "undo", overlay === "confirm-archive" ? "Archive" : "Undo changes", overlay === "confirm-undo" && undoTurnId ? { turnId: undoTurnId } : {}, "danger")}</div>`;
    return;
  } else {
    title = "Commands";
    filter = false;
    overlayRows = state.commands.map((command) => ({
      label: plainName(command.name),
      value: command.description,
      action: "complete-command",
      data: { name: command.name },
      group: sectionTitle(command.section),
    }));
  }
  const allCount = overlay === "models" ? models.length : overlayRows.length;
  if (overlayQuery && overlay !== "models")
    overlayRows = overlayRows.filter((row) =>
      `${row.label} ${row.value} ${row.group ?? ""} ${row.action === "model" ? row.data.id : ""}`
        .toLowerCase()
        .includes(overlayQuery.toLowerCase()),
    );
  // Never draw hundreds of rows: the filter narrows the rest.
  const hidden = Math.max(0, overlayRows.length - MAX_MENU_ROWS);
  if (hidden) overlayRows = overlayRows.slice(0, MAX_MENU_ROWS);
  overlayIndex = Math.min(overlayIndex, Math.max(0, overlayRows.length - 1));
  let lastGroup = "";
  const rows = overlayRows
    .map((row, index) => {
      const group =
        row.group && row.group !== lastGroup
          ? `<div class="section-label">${h(row.group)}<span>${overlay === "models" ? models.filter((model) => model.provider.toUpperCase() === row.group).length : overlayRows.filter((item) => item.group === row.group).length}</span></div>`
          : "";
      lastGroup = row.group ?? "";
      return (
        group +
        btn(
          "choose-row",
          `<span class="name">${h(row.label)}</span><span class="value">${h(row.value)}</span><span class="hint">${h(row.hint ?? "")}</span>`,
          { index },
          `menu-row ${index === overlayIndex ? "selected" : ""}`,
        ).replace("<button ", row.description ? `<button title="${h(row.description)}" ` : "<button ")
      );
    })
    .join("");
  if (overlay === "models") renderModelPopover(hidden);
  else el("overlay").innerHTML =
    `<div class="modal-title">${title} <span>${h(subtitle)}</span>${btn("close-overlay", "×", {}, "dialog-close").replace("<button ", '<button aria-label="Close dialog" ')}${noun ? `<small>${overlayQuery ? `${overlayRows.length} of ` : ""}${allCount} ${noun}</small>` : ""}</div>${filter ? `<div class="filter-wrap"><input id="chooser-filter" placeholder="Search" aria-label="Filter ${title}" value="${h(overlayQuery)}" autocomplete="off"></div>` : ""}<div class="menu-list">${rows || (overlay === "cleanup" ? "" : `<div class="empty">No matches.</div>`)}${hidden ? `<div class="empty">${hidden} more · keep typing to narrow</div>` : ""}</div>${footerNote ? `<div class="menu-note">${h(footerNote)}</div>` : ""}`;
  if (hasFocus) {
    const input = el("overlay").querySelector<HTMLInputElement>("input");
    input?.focus({ preventScroll: true });
    if (selection != null) input?.setSelectionRange(selection, selection);
  }
  el("overlay")
    .querySelector(".menu-row.selected")
    ?.scrollIntoView({ block: "nearest" });
}
/// Slash commands you ran lately, newest first, kept in this browser only.
let completionAll = false, completionMore = 0;
const RECENT_KEY = "demesne.recentCommands";
function recentCommands(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  } catch { return []; }
}
function rememberCommand(name: string) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([name, ...recentCommands().filter((item) => item !== name)].slice(0, 8))); } catch { /* storage may be off */ }
}
const completionOptionId = (item: { kind: string; value: string }) =>
  `completion-${item.kind}-${encodeURIComponent(item.value)}`;
function hideCompletion() {
  el("completion").hidden = true;
  for (const name of ["aria-controls", "aria-activedescendant", "aria-autocomplete", "aria-haspopup"])
    editor.removeAttribute(name);
}
function renderCompletion() {
  if (pendingQuestion()) { hideCompletion();completionItems=[];return; }
  if (
    !state ||
    overlay ||
    state.approvals.length ||
    state.activeTurnId ||
    completionDismissed
  ) {
    hideCompletion();
    return;
  }
  const value = editor.value,
    caret = editor.selectionStart;
  const mention = /(?:^|\s)@([^\s]*)$/.exec(value.slice(0, caret));
  const command = value.startsWith("/") && !/\s/.test(value.slice(1));
  completionItems = [];
  if (mention) {
    const query = mention[1]!.toLowerCase();
    ensureMockupNames();
    // Mockups first (pass 208 A): "@" a mockup and the model gets that one.
    const mockups = foundryNames
      .filter((item) => item.title.toLowerCase().includes(query) || item.title.toLowerCase().replace(/\s+/g, "").includes(query))
      .slice(0, 6)
      .map((item) => ({
        label: item.title,
        description: `v${item.version}${item.description ? ` · ${item.description}` : ""}`,
        hint: "",
        group: "MOCKUPS",
        value: item.id,
        kind: "mockup" as const,
        icon: "mockup",
      }));
    completionItems = [...mockups, ...state.files
      .filter(
        (file) =>
          file.status !== "D" && !/[\s]/.test(file.path) && file.path.toLowerCase().includes(query),
      )
      .slice(0, 100)
      .map((file) => ({
        label: file.path.split("/").at(-1)!,
        description: file.path.includes("/")
          ? file.path.slice(0, file.path.lastIndexOf("/") + 1)
          : "",
        hint: "",
        group: "FILES",
        value: file.path,
        kind: "mention" as const,
        icon: "file",
      }))];
  } else if (command) {
    const row = (item: Snapshot["commands"][number], group = sectionTitle(item.section)) => ({
      label: plainName(item.name),
      description: item.description,
      hint: item.detail ?? item.aliases.join(" "),
      group,
      value: item.name,
      kind: "command" as const,
      icon: item.id,
    });
    // Commands sit in six groups by what they act on (pass 84), always in
    // the same order, so each one is always in the same place.
    const all = state.commands
      .filter((item) => [item.name, ...item.aliases].some((name) => name.startsWith(value)))
      .map((item, at) => ({ item, at }))
      .sort((a, b) => sectionRank(a.item.section) - sectionRank(b.item.section) || a.at - b.at)
      .map(({ item }) => item);
    // A bare "/" leads with your commands, then the ones you used lately;
    // the rest wait behind "N more" or a letter typed.
    const yours = value === "/" && !completionAll ? all.filter((item) => item.id.startsWith("custom:")) : [];
    const recent = value === "/" && !completionAll ? recentCommands().map((name) => all.find((item) => item.name === name)).filter((item): item is (typeof all)[number] => Boolean(item) && !yours.includes(item!)).slice(0, 4) : [];
    if (yours.length || recent.length) {
      completionItems = [
        ...yours.map((item) => row(item, "YOUR COMMANDS")),
        ...recent.map((item) => row(item, "RECENT")),
      ];
      completionMore = all.length - completionItems.length;
    } else {
      completionItems = all.map((item) => row(item));
      completionMore = 0;
    }
  }
  if (!completionItems.length) { hideCompletion(); return; }
  el("completion").hidden = false;
  completionIndex = Math.min(completionIndex, completionItems.length - 1);
  // One quiet panel (pass 83 A): an icon, the plain name with what you've
  // typed in bold, a faint argument, and the description. No footer.
  let group = "";
  const needle = mention?.[1] ?? (command ? value.slice(1) : ""),
    highlight = (label: string) => {
      const index = label.toLowerCase().indexOf(needle.toLowerCase());
      return needle && index >= 0
        ? h(label.slice(0, index)) + `<b>${h(label.slice(index, index + needle.length))}</b>` + h(label.slice(index + needle.length))
        : h(label);
    };
  const rows = completionItems
    .map((item, index) => {
      const heading = group !== item.group ? `<div class="cm-group">${h(groupWords(item.group))}</div>` : "";
      group = item.group;
      const definition = item.kind === "command" ? state!.commands.find((command) => command.name === item.value) : undefined;
      const argument = definition && definition.argument !== "none" && definition.argumentLabel ? `<span class="cm-arg">${h(definition.argumentLabel)}</span>` : "";
      return (
        heading +
        btn(
          "completion",
          `${commandIcon(item.icon ?? "")}<span class="cm-name">${highlight(item.label)}</span>${argument}<span class="cm-desc">${h(item.description)}</span>`,
          { index },
          `cm-row${index === completionIndex ? " selected" : ""}`)
          .replace("<button ", `<button role="option" tabindex="-1" id="${h(completionOptionId(item))}" aria-selected="${index === completionIndex}" `)
      );
    })
    .join("");
  const more = !mention && completionMore ? btn("completion-more", `<span>${completionMore} more</span><span>›</span>`, {}, "cm-more") : "";
  el("completion").innerHTML = `<div class="cm-list" id="completion-list" role="listbox" aria-label="${mention ? "Mockups and files" : "Commands"}">${rows}</div>${more}`;
  // A multiline textbox controlling a listbox: keep the caret in the editor
  // while exposing the same active option that the arrow keys highlight.
  editor.setAttribute("aria-autocomplete", "list");
  editor.setAttribute("aria-haspopup", "listbox");
  editor.setAttribute("aria-controls", "completion-list");
  editor.setAttribute("aria-activedescendant", completionOptionId(completionItems[completionIndex]!));
  el("completion")
    .querySelector(".selected")
    ?.scrollIntoView({ block: "nearest" });
}
/// When you last typed in the composer (words already there came before this script did), and last sent from it.
let draftTypedAt = editor.value.trim() ? Date.now() : 0, draftSentAt = 0;
function changedDraft() {
  draftTypedAt = Date.now();
  const question=pendingQuestion();
  if (question) {
    completionDismissed=true;hideCompletion();renderComposer();
    clearTimeout(draftTimer);
    const text=editor.value,index=questionIndex(),revision=question.revision ?? 0,version=++questionDraftVersion;
    try { localStorage.setItem(replyCacheKey(question.id,index),JSON.stringify({text,version})); } catch {}
    draftTimer=setTimeout(()=>void api("question-action",{id:question.id,action:{action:"draft",text,index,revision,draftVersion:version}})
      .catch(()=>{}),60);
    return;
  }
  // Typing leaves the turn running (a "/" to look at commands is not a
  // takeover); sending the message is what steers it, in the host.
  completionDismissed = false;
  completionAll = false;
  completionIndex = 0;
  renderComposer();
  renderCompletion();
  clearTimeout(draftTimer);
  draftTimer = setTimeout(
    () => void act(() => api("draft", { text: editor.value })),
    60,
  );
}
function setDraft(text: string) {
  editor.value = text;
  editor.focus({ preventScroll: true });
  editor.setSelectionRange(text.length, text.length);
  changedDraft();
}
async function chooseCompletion(index = completionIndex) {
  const item = completionItems[index];
  if (!item) return;
  if (item.kind === "mention" || item.kind === "mockup") {
    const caret = editor.selectionStart,
      match = /(?:^|\s)@([^\s]*)$/.exec(editor.value.slice(0, caret));
    if (!match) return;
    const start = caret - match[1]!.length - 1;
    editor.setRangeText(`@${item.kind === "mockup" ? item.label : item.value} `, start, caret, "end");
    editor.focus();
    changedDraft();
  } else {
    const command = state!.commands.find(
      (command) => command.name === item.value,
    )!;
    // Enter runs a command whose argument is optional (/model opens its
    // menu); one that needs an argument completes so it can be typed. Tab
    // always completes.
    if (command.argument !== "required") {
      editor.value = "";
      completionDismissed = true;
      hideCompletion();
      await submitText(item.value);
    } else setDraft(`${item.value} `);
  }
}
/// Point at it: the picker runs inside the preview; a click comes back as an
/// element, the host finds the code behind it, and it lands as a chip.
/// The Point button changes in place, so the page in the frame keeps its state.
function pointButton(key: string) {
  const button = document.querySelector<HTMLElement>(`[data-preview="${CSS.escape(key)}"] .pv-btn[data-action="preview-point"]`);
  if (!button) return;
  button.classList.toggle("on", pointing === key);
  button.textContent = pointing === key ? "Pointing · Esc" : "⌖ Point";
  document.querySelector(`[data-preview="${CSS.escape(key)}"]`)?.classList.toggle("pointing", pointing === key);
}
async function pointAt(key: string) {
  if (pointing === key) return void api("desktop-point", { cancel: true }).catch(() => {});
  if (pointing) stopPointing();
  pointing = key;
  pointButton(key);
  let pick: PointPick | null = null;
  try { pick = await api<PointPick | null>("desktop-point", { frame: `pv-${key}` }); }
  catch (error) { fail(error); }
  finally { if (pointing === key) pointing = null; pointButton(key); }
  if (!pick) return;
  let source: PointSource | null = null;
  try { source = await api<PointSource | null>("point-source", { pick }); } catch { /* sent without a source */ }
  pointed.push({ ...pick, id: `${Date.now()}:${pointed.length}`, source });
  renderComposer();
  editor.focus();
}
async function submitText(value = editor.value, wait = false) {
  if (state && !state.session && state.connection !== "offline" && !state.setup && !state.untrustedWorkspace && value === editor.value) { sendWaits = Boolean(value.trim()); return; }
  draftSentAt = Date.now();
  if (!state) return;
  // Notes on the diff open the next message; a message may be only notes.
  // What was pointed at on the page goes with its picture, as far as a message can carry pictures.
  const pictured = new Map<string, string>();
  if (!pendingQuestion() && !value.startsWith("/")) for (const point of pointed) {
    if (!point.picture || state.attachments.length + pictured.size >= 10) continue;
    const name = `pointed-${pictured.size + 1}.png`;
    const sent = await api<{ id: string } | undefined>("attach", { name, mimeType: "image/png", data: point.picture }).catch(() => undefined);
    if (sent?.id) { pictured.set(point.id, name); attachmentPreviews.set(sent.id, `data:image/png;base64,${point.picture}`); }
  }
  if (!state) return;
  // The page you opened in the chat's browser, with its picture (pass 289).
  let pageNote = "";
  const yourPage = ridingPage && ridingPage.chat === state.session?.id && !pendingQuestion() && !value.startsWith("/") && value.trim() ? ridingPage : null;
  if (yourPage) {
    let shown = "";
    const kind = /^data:image\/(png|jpeg);base64,/.exec(yourPage.picture ?? "")?.[1];
    if (kind && state.attachments.length + pictured.size < 10) {
      const name = kind === "png" ? "page.png" : "page.jpg";
      const sent = await api<{ id: string } | undefined>("attach", { name, mimeType: `image/${kind}`, data: yourPage.picture!.slice(yourPage.picture!.indexOf(",") + 1) }).catch(() => undefined);
      if (sent?.id) { shown = name; attachmentPreviews.set(sent.id, yourPage.picture!); }
    }
    pageNote = pageRideMessage(yourPage, shown);
    ridingPage = null;
  }
  if (!state) return;
  const notes = !pendingQuestion() && !value.startsWith("/") ? [pageNote, pointMessage(pointed, pictured), notesMessage([...diffNotes.values()])].filter(Boolean).join("\n\n") : "";
  // Mockups named with "@" go with it by id, so the model reads that one.
  const named = value.startsWith("/") ? "" : mockupRefs(mentionedMockups(value, foundryNames));
  // Folded pastes go after the words, whole.
  if (pastes.length && !value.startsWith("/")) { value = withPastes(value, pastes); pastes.length = 0; }
  if (named) value = `${value}\n\n${named}`;
  // Files that couldn't be read aren't sent; their chips go with the message.
  if (!value.startsWith("/")) refusedFiles = [];
  // A screenshot's window text goes folded after them. Once sent, its picture
  // is in your bubble, so its card goes; so does a file preview you looked at.
  const going = value.startsWith("/") || pendingQuestion() ? [] : chatShots().filter((shot) => state!.attachments.some((image) => image.id === shot.id));
  if (going.length) {
    value = withPastes(value, going.map(shotPaste).filter((paste): paste is Paste => paste !== null));
    for (const shot of going) windowShots.splice(windowShots.indexOf(shot), 1);
    renderCards();
  }
  if (!value.startsWith("/") && !pendingQuestion() && chatPreview()) void closePreview();
  // Notes pinned on Foundry and not sent yet go after your words, so "my comments" always reaches the model.
  const riding = !value.startsWith("/") && !pendingQuestion() ? ridingNotes() : [];
  const carried = riding.length ? await carryFoundryNotes(riding) : "";
  if (carried) value = value.trim() ? `${value}\n\n${carried}` : carried;
  if (!value.trim() && !notes && !state.attachments.length) return;
  if (notes) {
    value = value.trim() ? `${notes}\n\n${value}` : notes;
    diffNotes.clear();
    pointed.length = 0;
    reviewVersion++;
    renderConversation();
  }
  if (pendingQuestion()) return answerQuestion(value);
  // Your own words answer an open question, as its rows would.
  const open = openQuestion();
  if (open && value.trim() && !value.startsWith("/") && !notes && !state.attachments.length) {
    editor.value = "";
    renderComposer();
    return answerQuestion(value, "typed", open);
  }
  if (state.activeTurnId) {
    // Enter while a turn runs steers it; ⌥↵ queues the next message.
    if (value.startsWith("/")) return;
    clearTimeout(draftTimer);
    editor.value = "";
    renderComposer();
    composerSent();
    const sent = state.attachments;
    await api("submit", { text: value, wait });
    for (const one of sent) attachedAs.delete(one.id);
    return;
  }
  clearTimeout(draftTimer);
  completionDismissed = true;
  hideCompletion();
  if (value.startsWith("/")) {
    const [name, ...parts] = value.trim().split(/\s+/),
      argument = parts.join(" ");
    const id = state.commands.find(
      (command) =>
        command.name === name || command.aliases.includes(name as never),
    )?.id;
    if (!id) {
      notice(`Unknown command: ${name}`, { mark: "bang", need: true });
      return;
    }
    const known = state.commands.find((command) => command.id === id);
    if (known) rememberCommand(known.name);
    if (id.startsWith("custom:")) {
      followLatest();
      await api("custom-command", { name: id.slice("custom:".length), argument });
      editor.value = "";
      void api("draft", { text: "" });
      renderComposer();
      return;
    }
    const clear = () => {
      editor.value = "";
      void api("draft", { text: "" });
      renderComposer();
    };
    if (id === "new") {
      await api("new-session", { title: argument || undefined });
      clear();
      return;
    }
    if (id === "foundry") {
      if (!argument) {
        editor.value = "/foundry ";
        renderComposer();
        notice("Describe the mockup you want after /foundry.");
        editor.focus();
        return;
      }
      openPage("");
      followLatest();
      await api("foundry-create", { text: argument });
      clear();
      return;
    }
    if (id === "sessions" || id === "resume") {
      if (id === "resume" && argument) {
        const matches = state.sessions.filter(
          (session) =>
            session.id === argument ||
            session.id.startsWith(argument) ||
            session.title === argument,
        );
        if (matches.length === 1)
          await api("select-session", { id: matches[0]!.id });
        else await openOverlay("sessions", argument);
      } else await openOverlay("sessions", argument);
      clear();
      return;
    }
    if (id === "model") {
      if (argument) await api("model", { id: argument });
      else await openOverlay("models");
      clear();
      return;
    }
    if (id === "providers") {
      await openOverlay("providers");
      clear();
      return;
    }
    if (id === "cleanup") {
      await openOverlay("cleanup");
      clear();
      return;
    }
    if (id === "theme") {
      if (argument) await api("theme", { name: argument });
      else await openOverlay("themes");
      clear();
      return;
    }
    if (id === "themefy") {
      if(argument === "undo")await api("theme-undo");
      else await api("themefy",{preferences:argument});
      clear();return;
    }
    if (id === "rename") {
      if (argument) await api("rename", { title: argument });
      else await openOverlay("rename");
      clear();
      return;
    }
    if (id === "delete") {
      await openOverlay("confirm-archive");
      clear();
      return;
    }
    if (id === "diff") {
      // The latest turn's edits unfold in place.
      const run = [...state!.runs].reverse().find((run) => tools(run).some((tool) => tool.phase === "change"));
      if (run) void unfoldTurn(run, "change");
      else notice("No edits in this conversation yet");
      clear();
      return;
    }
    if (id === "context" || id === "status") {
      const c = context();
      notice(`${c.estimated ? "~" : ""}${num(c.used)} of ${c.capacity ? tokensShort(c.capacity) : "—"} context used${c.percentage == null ? "" : ` · ${c.percentage}%`} · ${modelWords(state!.model)}`);
      clear();
      return;
    }
    if (id === "race") {
      // A race (pass 290 A): the chat hands the change to every agent tool
      // with hand_off race, and keeps the best.
      if (!argument) {
        notice("Usage: /race <the change>");
        return;
      }
      followLatest();
      await api("submit", { text: `Race the agents on this: ${argument}` });
      clear();
      return;
    }
    if (id === "plan") {
      if (!argument) {
        notice("Usage: /plan <prompt>");
        return;
      }
      followLatest();
      await api("plan-submit", { text: argument });
      clear();
      return;
    }
    if (id === "compact") {
      await api("compact", { instructions: argument });
      clear();
      return;
    }
    if (id === "undo") {
      await openOverlay("confirm-undo");
      clear();
      return;
    }
    if (id === "export") {
      const result = await api<{ path: string }>("export", {
        format: argument === "json" ? "json" : "md",
      });
      notice(`Saved ${result.path}`, { mark: "tray" });
      clear();
      return;
    }
    if (id === "help") {
      await openOverlay("help");
      clear();
      return;
    }
    if (id === "clear") {
      follow = true;
      renderConversation();
      clear();
      return;
    }
    if (id === "exit") {
      await api("quit");
      return;
    }
  }
  followLatest();
  composerSent();
  const sent = state.attachments;
  await api("submit", { text: value });
  for (const one of sent) attachedAs.delete(one.id);
}
/// The moment a message leaves: the composer takes `sent` for one beat, so a
/// theme can mark it (Milky Way's Horizon lets a dawn rise behind the box).
let composerSentTimer = 0;
function composerSent() {
  const form = el("composer");
  form.classList.remove("sent");
  void form.offsetWidth;
  form.classList.add("sent");
  clearTimeout(composerSentTimer);
  composerSentTimer = window.setTimeout(() => form.classList.remove("sent"), 2700);
}
/// Sending a message follows its reply from the bottom, even after the
/// reader scrolled up earlier in the session.
function followLatest() {
  follow = true;
  const stage = el("stage");
  stage.scrollTop = stage.scrollHeight;
}
/// Pass 262 C: the mockup you open grows where it sits on the long page,
/// its newest version unless a link names one. Everything else stays look-only.
function growFoundry(id: string, version?: number, from?: FoundryOpen["from"]) {
  const at = version ?? foundryList?.find((item) => item.id === id)?.version ?? foundryVersions?.find((item) => item.artifactId === id)?.version;
  foundryOpen = at ? { id, at, shown: at, ...(from ? { from } : {}) } : null;
}
/// The opened mockup's source, for its code view: read for the version it shows.
async function foundryCode(open: FoundryOpen) {
  const shown = open.shown;
  try {
    const found = await api<{ source: string; files?: Record<string, string> }>("foundry-get", { id: open.id, version: shown });
    if (foundryOpen === open && open.shown === shown && open.code !== undefined) open.code = codeWithFiles(found.source, found.files);
  } catch (error) {
    if (foundryOpen === open && open.code !== undefined) open.code = `Couldn't read the code: ${errorWords(error)}`;
  }
  renderPage();
}
let foundrySaidTimer = 0;
/// What an action on the opened mockup says in the line at its foot (a save, a share, a new one started). It is over once
/// there was time to read it, when you type or send something; `stays`: a link or a question waits for you.
function foundrySays(open: FoundryOpen, said: string, stays = false) {
  clearTimeout(foundrySaidTimer);
  open.said = said;
  if (said && !stays) foundrySaidTimer = window.setTimeout(() => { if (foundryOpen === open && foundryQuiet(open)) paintFoundryLine(); }, 12_000);
  paintFoundryLine();
}
function foundryQuiet(open: FoundryOpen) {
  if (open.editing || !(open.said || open.saved || open.share)) return false;
  clearTimeout(foundrySaidTimer);
  open.said = ""; open.saved = null; open.share = null;
  return true;
}
async function foundryOpenAction(action: string, args: Record<string, any>) {
  if (action === "foundry-grow") {
    growFoundry(String(args.id), Number.isSafeInteger(args.version) ? args.version : undefined);
    foundryFocus = foundryOpen ? { id: foundryOpen.id, version: foundryOpen.at } : null;
    renderPage(); showFoundryFocus();
    return true;
  }
  const open = foundryOpen;
  if (!open) return action === "foundry-shrink" || action === "foundry-shown" || action === "foundry-code" || action === "foundry-copy" || action === "foundry-copy-show" || action === "foundry-edit" || action === "foundry-compare" || action === "foundry-branch" || action.startsWith("foundry-share");
  // Its other way of showing takes the design's place, so you are brought to it: the words you press are under a tall design.
  const toTop = () => { foundryFocus = { id: open.id, version: open.at }; renderPage(); showFoundryFocus(); };
  if (action === "foundry-line-yes") { await answerFoundryLine(open.id, (ask) => ask.decide?.(args.allow === true)); return true; }
  if (action === "foundry-line-answer") { await answerFoundryLine(open.id, async (ask) => { const picked = ask.kind === "question" ? ask.suggestions[Number(args.index)] : undefined; if (picked) await ask.answer?.(picked, true); }); return true; }
  if (action === "foundry-line-dismiss") { await answerFoundryLine(open.id, (ask) => ask.dismiss?.()); return true; }
  if (action === "foundry-compare") {
    if (foundryNews.get(open.id)?.kind === "landed") foundryNews.delete(open.id);
    open.compare = !open.compare;
    if (open.compare) { delete open.code; open.variant = foundryStages?.showing(shelfKey(open.id, open.shown)) || undefined; }
    toTop();
    return true;
  }
  if (action === "foundry-edit") { await foundryEdit(open); return true; }
  if (action === "foundry-present") { presentFoundry(open); return true; }
  if (action === "foundry-shrink") {
    // Back is where you came from (pass 298): the front page as you left it, the chat whose card you pressed, or its place on this page.
    if (open.from === "front") { foundryHome(); return true; }
    if (open.from === "chat") { foundryOpen = null; openPage(""); return true; }
    foundryOpen = null;
    foundryFocus = { id: open.id, version: open.at };
    renderPage(); showFoundryFocus();
    return true;
  }
  if (action === "foundry-shown") {
    const all = foundryVersionsOf(foundryVersions ?? [], open.id);
    if (!all.includes(args.version)) return true;
    // A generation from the stack under it comes up to the top: it is the one open now.
    if (open.editing) return true;
    open.at = args.version; open.shown = args.version; open.said = ""; open.saved = null; open.compare = false;
    if (open.code !== undefined) { open.code = null; void foundryCode(open); }
    foundryFocus = { id: open.id, version: open.at };
    renderPage(); showFoundryFocus();
    return true;
  }
  if (action === "foundry-code") {
    if (open.code !== undefined) { delete open.code; toTop(); return true; }
    open.code = null; toTop(); void foundryCode(open);
    return true;
  }
  if (action === "foundry-copy") {
    open.saved = null; open.share = null; foundrySays(open, "Saving a copy…", true);
    try {
      const saved = await api<{ path: string; name: string; pdf: boolean; ready: boolean; others?: CopyFormat[] }>("desktop-foundry-copy", { id: open.id, version: open.shown, ...(args.format ? { format: args.format } : args.other ? { other: true } : {}) });
      open.saved = { path: saved.path, pdf: saved.pdf, ready: saved.ready && !args.other && !args.format, others: args.other || args.format ? [] : saved.others ?? [] };
      foundrySays(open, `Saved ${saved.name} to Downloads`);
    } catch (error) { open.saved = null; foundrySays(open, `Couldn't save a copy: ${errorWords(error)}`); }
    return true;
  }
  // Step 7: a new mockup that starts from the version shown; it opens in place of this one.
  if (action === "foundry-branch") {
    const from = open.shown;
    open.saved = null; open.share = null; foundrySays(open, "Starting a new one…", true);
    try {
      const made = await api<{ id: string; title: string; version: number }>("foundry-branch", { id: open.id, version: from });
      if (foundryOpen !== open) return true;
      foundryOpen = { id: made.id, at: made.version, shown: made.version, ...(open.from ? { from: open.from } : {}) };
      foundryFocus = { id: made.id, version: made.version };
      foundrySays(foundryOpen, `Started “${made.title}” from v${from}. Say here how it should differ; the first stays as it was.`);
      await loadFoundry();
    } catch (error) { foundrySays(open, `Couldn't start a new one: ${errorWords(error)}`); }
    return true;
  }
  // Step 8: share the version shown as a link (a first share asks), copy or open it, or take it down.
  if (action === "foundry-share") {
    const version = open.shown;
    open.saved = null; open.share = null; foundrySays(open, "Sharing…", true);
    try {
      const shared = await api<{ ask?: boolean; url?: string; version?: number; first?: boolean }>("desktop-foundry-share", { id: open.id, version, ...(args.yes ? { yes: true } : {}) });
      if (foundryOpen !== open) return true;
      open.share = shared.ask ? { asking: true } : { url: shared.url!, version: shared.version ?? version };
      foundrySays(open, shared.ask ? "" : `Shared v${shared.version ?? version}${shared.first ? " (a new link can take a minute to open)" : ""}:`, true);
    } catch (error) { open.share = null; foundrySays(open, `Couldn't share it: ${errorWords(error)}`); }
    return true;
  }
  if (action === "foundry-share-no") { foundryQuiet(open); paintFoundryLine(); return true; }
  if (action === "foundry-share-copy" && open.share?.url) { await api("copy", { text: open.share.url }).catch(() => {}); foundrySays(open, "Link copied:", true); return true; }
  if (action === "foundry-share-open" && open.share?.url) { await api("open-link", { url: open.share.url }).catch(() => {}); return true; }
  if (action === "foundry-share-stop") {
    try {
      await api("desktop-foundry-unshare", { id: open.id });
      open.share = null; foundrySays(open, "Stopped sharing: the page is taken down (GitHub can take a minute).");
    } catch (error) { foundrySays(open, `Couldn't stop sharing: ${errorWords(error)}`); }
    return true;
  }
  if (action === "foundry-copy-show") {
    if (open.saved) await api("desktop-show-copy", { path: open.saved.path }).catch((error) => { open.said = `Couldn't show it: ${errorWords(error)}`; paintFoundryLine(); });
    return true;
  }
  return false;
}
/// Step 3, edit in place: the pencil starts editing the opened deck, doc or
/// dashboard's newest version where it sits; Done keeps every change you
/// made as one new version, "Edited by you", and shows it.
const EDIT_SAID = "Click any text to change it. Done keeps your changes as a new version.";
/// Piece 6 of pass 274, Present: the deck alone over the whole window, in a frame of its own. The page inside
/// moves with the arrow keys and shows its notes on N; when it hears Esc it says so, and the window comes back.
let stopPresenting: (() => void) | null = null;
function presentFoundry(open: FoundryOpen) {
  stopPresenting?.();
  const title = foundryList?.find((item) => item.id === open.id)?.title ?? "Deck";
  const layer = document.createElement("div");
  layer.className = "fd-present";
  layer.innerHTML = `<iframe class="fd-present-frame" src="${h(`foundry://artifact/${encodeURIComponent(open.id)}?v=${open.shown}&present=1`)}" sandbox="allow-scripts" referrerpolicy="no-referrer" title="${h(`${title}, presenting`)}"></iframe>`;
  const frame = layer.querySelector("iframe")!;
  const heard = (event: MessageEvent) => { const data = event.data as { demesne?: string; state?: string } | null; if (event.source === frame.contentWindow && data?.demesne === "deck" && data.state === "stopped") stop(); };
  const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); stop(); } };
  function stop() { window.removeEventListener("message", heard); window.removeEventListener("keydown", key, true); layer.remove(); stopPresenting = null; }
  window.addEventListener("message", heard);
  window.addEventListener("keydown", key, true);
  // The keys go to the deck: it takes the focus as soon as it is there, and again if you click beside it.
  frame.addEventListener("load", () => frame.focus());
  layer.addEventListener("pointerdown", () => frame.focus());
  document.body.append(layer);
  stopPresenting = stop;
}
async function foundryEdit(open: FoundryOpen) {
  if (!open.editing) {
    open.said = "Reading…"; open.saved = null; paintFoundryLine();
    try {
      const found = await api<{ source: string; version: number }>("foundry-get", { id: open.id, version: open.shown });
      if (foundryOpen !== open) return;
      open.editing = { source: found.source, base: found.version, changes: 0 };
      open.said = EDIT_SAID;
      foundryFocus = { id: open.id, version: open.at };
    } catch (error) { open.said = `Couldn't start editing: ${errorWords(error)}`; }
    renderPage(); showFoundryFocus();
    return;
  }
  // Pressing Done takes the focus out of the piece you were typing in: let its change arrive first.
  await new Promise((done) => setTimeout(done, 80));
  const editing = open.editing;
  if (!editing || foundryOpen !== open) return;
  if (!editing.changes) { open.editing = null; open.said = ""; renderPage(); return; }
  open.said = "Saving your changes…"; paintFoundryLine();
  try {
    const saved = await api<{ version: number }>("foundry-save", { id: open.id, source: editing.source, baseVersion: editing.base });
    if (foundryOpen !== open) return;
    foundryOpen = { id: open.id, at: saved.version, shown: saved.version, ...(open.from ? { from: open.from } : {}) };
    foundryFocus = { id: open.id, version: saved.version };
    foundrySays(foundryOpen, `Kept your ${editing.changes === 1 ? "change" : `${editing.changes} changes`} as v${saved.version}`);
    await loadFoundry();
  } catch (error) { open.said = `Couldn't keep your changes: ${errorWords(error)}`; paintFoundryLine(); }
}
/// Step 4, compare: drag the line (or use the arrow keys on it) to move the cut, in place.
function moveWipe(bar: HTMLElement, percent: number) {
  const wipe = bar.closest<HTMLElement>(".fd-wipe");
  if (!wipe) return;
  const value = Math.max(0, Math.min(100, percent));
  wipe.style.setProperty("--wipe", `${value}%`);
  bar.setAttribute("aria-valuenow", String(Math.round(value)));
}
document.addEventListener("pointerdown", (event) => {
  const bar = (event.target as HTMLElement | null)?.closest?.<HTMLElement>(".fd-wipe-bar");
  if (!bar || event.button !== 0) return;
  event.preventDefault();
  bar.focus({ preventScroll: true });
  // The frames under the line would take the pointer as it moves (they are other pages): they let it through while you drag.
  const wipe = bar.closest<HTMLElement>(".fd-wipe")!;
  wipe.classList.add("dragging");
  const move = (at: PointerEvent) => { const box = wipe.getBoundingClientRect(); moveWipe(bar, ((at.clientX - box.left) / box.width) * 100); };
  const done = () => { wipe.classList.remove("dragging"); document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", done); document.removeEventListener("pointercancel", done); };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", done);
  document.addEventListener("pointercancel", done);
});
document.addEventListener("keydown", (event) => {
  const bar = (event.target as HTMLElement | null)?.closest?.<HTMLElement>(".fd-wipe-bar");
  if (!bar || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const now = Number(bar.getAttribute("aria-valuenow")) || 50;
  moveWipe(bar, event.key === "Home" ? 0 : event.key === "End" ? 100 : now + (event.key === "ArrowLeft" ? -5 : 5) * (event.shiftKey ? 4 : 1));
});
/// A piece of text the frame says you changed: placed in the content, or put back.
window.addEventListener("message", (event) => {
  const data = event.data as { demesne?: unknown; action?: unknown; piece?: unknown; before?: unknown; after?: unknown } | null;
  if (!data || data.demesne !== "edit" || data.action !== "change" || typeof data.before !== "string" || typeof data.after !== "string" || typeof data.piece !== "number") return;
  const open = foundryOpen, frame = document.querySelector<HTMLIFrameElement>("#page .fd-open iframe.fd-frame");
  if (!open?.editing || !frame || frame.contentWindow !== event.source) return;
  const next = placeEdit(open.editing.source, data.before.slice(0, 4000), data.after.slice(0, 4000));
  if (next === null) {
    frame.contentWindow?.postMessage({ demesne: "edit", action: "back", piece: data.piece }, "*");
    open.said = "That text comes from a chart or repeats here, so it went back. Press Done, then ask for it here.";
  } else {
    open.editing.source = next;
    open.editing.changes++;
    open.said = `${open.editing.changes === 1 ? "1 change" : `${open.editing.changes} changes`}. Done keeps ${open.editing.changes === 1 ? "it" : "them"} as a new version.`;
  }
  paintFoundryLine();
});
document.addEventListener("keydown", (event) => {
  // While you edit, Esc belongs to the text (it puts a piece back); Done or × end editing.
  if (event.key !== "Escape" || pageOpen !== "foundry" || !foundryGallery.one || foundryOpen?.editing || event.defaultPrevented || event.isComposing || overlay) return;
  if ((event.target as HTMLElement | null)?.closest?.("input:not([type=range]), textarea, [contenteditable], #composer")) return;
  event.preventDefault();
  if (!foundryOpen) return foundryHome();
  // One step back at a time: out of comparing or its source first, as the bar's own word does, then out of the mockup.
  void foundryOpenAction(foundryOpen.compare ? "foundry-compare" : foundryOpen.code !== undefined ? "foundry-code" : "foundry-shrink", {});
});
/// Foundry's long page: links from the chat, and the day strip. You only look here.
/// Pass 273 A: what the front page draws from.
function galleryView(here: string | null | undefined): GalleryView {
  return { list: foundryList ?? [], versions: foundryVersions ?? [], gallery: foundryGallery, here: here ?? null, pins: foundryPins, shared: foundryShared, look: here && foundryLook?.workspace === here ? foundryLook.look : null,
    found: foundryFound && foundryFound.query === foundryGallery.query.trim() ? foundryFound.ids : null, chatTitle: (id) => state?.sessions.find((item) => item.id === id)?.title ?? null };
}
const foundryHere = () => document.getElementById("sidebar-sessions")?.dataset.workspace || state?.workspace || null;
/// Typing in the front page's search: the cards follow each key, and the
/// daemon's search of the words on the pages joins in a moment later.
function foundrySearchTyped(value: string) {
  foundryGallery.query = value;
  paintGalleryCards();
  clearTimeout(foundrySearchTimer);
  const query = value.trim();
  if (!query) { foundryFound = null; return; }
  foundrySearchTimer = window.setTimeout(() => {
    void api<string[]>("foundry-search", { query }).then((ids) => {
      foundryFound = { query, ids: new Set(ids) };
      if (foundryGallery.query.trim() === query) paintGalleryCards();
    }).catch(() => {});
  }, 180);
}
function paintGalleryCards() {
  const cards = document.querySelector<HTMLElement>("#page #fg-cards");
  if (!cards || pageOpen !== "foundry") return;
  drawKept(cards, galleryGrid(galleryView(foundryHere())));
  const root = document.getElementById("page");
  if (root) watchFoundryDocs(root);
}
async function foundryAction(action: string, args: Record<string, any>) {
  // Pass 273 A: the front page.
  // A card opens the long page at its mockup, grown to the full width, with every other mockup above and below it.
  if (action === "foundry-one") return openFoundry(String(args.id));
  if (action === "foundry-home") return foundryHome();
  // Step 2: a kind starts a new chat here with its words ready; nothing runs until you send.
  if (action === "foundry-make") {
    const one = MAKE_KINDS.find((item) => item.kind === args.kind);
    if (!one) return;
    openPage("");
    try { await api("new-session", { reuse: true, start: one.start }); }
    catch (error) { foundryUi.error = errorWords(error); return openPage("foundry"); }
    return setDraft(one.start);
  }
  if (action === "foundry-filter") {
    foundryGallery.filter = (["all", "here", "pinned", "shared"] as const).find((key) => key === args.filter) ?? "all";
    return renderPage();
  }
  if (action === "foundry-pin") {
    const id = String(args.id), pinned = args.pinned === true;
    foundryPins = pinned ? [id, ...foundryPins.filter((one) => one !== id)] : foundryPins.filter((one) => one !== id);
    renderPage();
    try { foundryPins = (await api<{ pins: string[] }>("desktop-foundry-pin", { id, pinned })).pins; }
    catch (error) { foundryUi.error = errorWords(error); }
    return renderPage();
  }
  if (await foundryOpenAction(action, args)) return;
  if (action === "foundry-open") return openFoundry(String(args.id), Number.isSafeInteger(args.version) ? args.version : undefined);
  if (action === "foundry-open-step") {
    // A new artifact's id is in the tool's result; a revision names it in its input.
    let id = typeof args.id === "string" ? args.id : "";
    if (!id && typeof args.message === "string") try { id = JSON.parse(args.message).id ?? ""; } catch {}
    if (!id) {
      const list = await api<FoundryArtifact[]>("foundry-list").catch(() => [] as FoundryArtifact[]);
      id = list.find((item) => item.title === args.title)?.id ?? "";
    }
    if (id) return openFoundry(id);
    return openPage("foundry");
  }
}
async function dispatch(
  action: string,
  args: Record<string, any>,
  target?: HTMLElement,
) {
  // A chat link on Foundry's page may lead to another project's chat: that project opens with it.
  if (action === "select-session" && pageOpen === "foundry") { const [go, to] = chatTarget(String(args.id)); if (go !== action) return dispatch(go, to); }
  if (pageOpen && ["select-session", "new-session", "project-new", "project-session", "assistant-open", "agent-open"].includes(action)) openPage("");
  // The Assistant row opens its one chat; in its own folder, that folder
  // opens as the window's project, like any chat in another project.
  if (action === "agent-open") {
    await api("agent-open", { id: String(args.id) });
    editor.focus({ preventScroll: true });
    return;
  }
  if (action === "assistant-open") {
    const assistant = state?.assistant, here = document.getElementById("sidebar-sessions")?.dataset.workspace || state?.workspace;
    if (assistant?.workspace && assistant.workspace !== here) document.dispatchEvent(new CustomEvent("demesne:open-project", { detail: { path: assistant.workspace, sessionId: assistant.sessionId } }));
    else await api("assistant-open");
    editor.focus({ preventScroll: true });
    return;
  }
  if (action === "chats-page") return openPage(args.tab === "archived" ? "archived" : "active");
  // Today: the agents' feed.
  if (action === "today-page") return openPage(pageOpen === "today" ? "" : "today");
  if (action === "today-like") {
    const post = socialsView?.posts.find((item) => item.id === args.id);
    if (post) { swapPost({ ...post, liked: args.liked === true }); renderPage(); }
    try { swapPost(await api<SocialPost>("socials-like", { id: String(args.id), liked: args.liked === true })); } catch (error) { todayUi.error = errorWords(error); }
    return renderPage();
  }
  if (action === "today-reel-again") { Object.assign(reelPlay, { index: 0, at: 0, hold: false }); const root = document.getElementById("page"); if (root) mountReel(root); document.querySelector("#page .td-player")?.classList.remove("hold", "done"); return; }
  if (action === "today-save-reel") { try { await api("desktop-save-reel", { id: String(args.id), week: String(args.week ?? "") }); } catch (error) { todayUi.error = errorWords(error); renderPage(); } return; }
  if (action === "today-story") return showStory(String(args.agent ?? ""), 0);
  if (action === "today-story-step") { if (todayUi.story) stepStory(Number(args.d) < 0 ? -1 : 1); return; }
  if (action === "today-story-close") return closeStory();
  if (action === "today-pick") { todayUi.picking = todayUi.picking === args.id ? "" : String(args.id); return renderPage(); }
  if (action === "today-react") {
    const id = String(args.id), reaction = typeof args.reaction === "string" ? args.reaction : "";
    todayUi.picking = "";
    const post = socialsView?.posts.find((item) => item.id === id);
    if (post) {
      // Yours moves at once; the daemon's answer settles it.
      const all: Record<string, string[]> = {};
      for (const [key, who] of Object.entries(post.reactions ?? {})) { const left = who.filter((by) => by !== "you"); if (left.length) all[key] = left; }
      if (reaction) all[reaction] = [...(all[reaction] ?? []), "you"];
      swapPost({ ...post, reactions: all });
      renderPage();
    }
    try { swapPost(await api<SocialPost>("socials-react", { id, reaction })); } catch (error) { todayUi.error = errorWords(error); }
    return renderPage();
  }
  if (action === "today-forget") return void forgetFor(String(args.agent ?? ""), String(args.id ?? ""));
  if (action === "today-zoom") { todayUi.zoom = typeof args.id === "string" ? args.id : ""; return renderPage(); }
  if (action === "today-jump") {
    const target = typeof args.to === "string" ? document.querySelector<HTMLElement>(`#page ${args.to}`) : null;
    target?.scrollIntoView({ behavior: "smooth", block: "center" });
    target?.classList.add("td-flash");
    setTimeout(() => target?.classList.remove("td-flash"), 1_200);
    return;
  }
  if (action === "today-model-open") { todayUi.modelOpen = !todayUi.modelOpen; return renderPage(); }
  if (action === "today-model") { if (args.close) todayUi.modelOpen = false; return void pickAgentModel(String(args.agent ?? ""), typeof args.model === "string" ? args.model : "", typeof args.effort === "string" ? args.effort : ""); }
  if (action === "today-profile") return openProfile(typeof args.agent === "string" ? args.agent : "");
  if (action === "today-file") return todayFile.click();
  if (action === "today-unattach") { todayUi.share!.image = null; return renderPage(); }
  if (action === "today-reply") {
    todayUi.replying = todayUi.replying === args.id ? "" : String(args.id);
    renderPage();
    document.querySelector<HTMLInputElement>("#page .td-field input")?.focus({ preventScroll: true });
    return;
  }
  // A post's tag opens the chat it came from, in its own project.
  if (action === "today-open") {
    openPage("");
    const here = document.getElementById("sidebar-sessions")?.dataset.workspace || state?.workspace;
    const path = typeof args.path === "string" ? args.path : null;
    return dispatch(!path || path === here ? "select-session" : "project-session", !path || path === here ? { id: String(args.id) } : { id: String(args.id), path });
  }
  // A comment that asked for work: the agent's chat, with your words ready to send.
  if (action === "today-ask") {
    openPage("");
    await api("agent-open", { id: String(args.agent) });
    return setDraft(String(args.text ?? ""));
  }
  if (action === "page-open") {
    const page = String(args.page ?? "");
    return openPage(!page || pageOpen === page ? "" : (["foundry", "customize", "settings", "active", "archived", "news"].includes(page) ? page : "scheduled") as PageKind);
  }
  if (action.startsWith("foundry-")) return foundryAction(action, args);
  if (action === "news-all") return seeNews(NEWS.map((entry) => entry.id));
  if (action === "news-read" || action === "news-open") {
    const entry = NEWS.find((item) => item.id === args.id);
    if (!entry) return;
    if (action === "news-read") return api("open-link", { url: entry.read });
    seeNews([entry.id]);
    if (entry.ask) { openPage(""); await api("new-session", { reuse: true, start: entry.ask }); return setDraft(entry.ask); }
    if (entry.open && "page" in entry.open) openPage(entry.open.page);
    else if (entry.open) await dispatch("settings-section", { id: entry.open.settings }, target);
    return;
  }
  if (action === "settings-section") {
    if (!isSettingsSection(args.id)) return;
    if (pageOpen !== "settings") openPage("settings");
    return settingsSection(args.id);
  }
  if (action === "settings-fold") { settingsUi.fold = settingsUi.fold === args.fold ? "" : String(args.fold); return renderPage(); }
  if (action === "system-theme-toggle") {
    const source=state?.systemThemeSource;
    if(!source)return;
    const path=args.enabled===true ? document.querySelector<HTMLInputElement>('#system-theme-source [name="path"]')?.value.trim() ?? source.path : source.path;
    return saveSystemThemeSource(args.enabled===true,path);
  }
  if (action === "update-check") { document.dispatchEvent(new Event("demesne:check-update")); return; }
  if (action === "update-restart") { document.dispatchEvent(new Event("demesne:restart-update")); return; }
  if (action === "settings-local") {
    if (args.key === "openOn") { openOn = args.value === "last" ? "last" : "home"; try { localStorage.setItem("demesne-open-on", openOn); } catch {} }
    if (args.key === "activityBorder" && typeof args.value === "boolean") {
      activityBorder = args.value;
      try { localStorage.setItem("demesne-activity-border", activityBorder ? "on" : "off"); } catch {}
      renderStatus();
    }
    if (args.key === "ink" && isInk(args.value)) { inkName = args.value; try { localStorage.setItem("demesne-ink", inkName); } catch {} applyInk(); keepLook(); }
    if (args.key === "homeSky" && isHomeSky(args.value)) { homeSkyPiece = args.value; try { localStorage.setItem("demesne-home-sky", homeSkyPiece); } catch {} homeSky?.setPiece(homeSkyPiece); }
    if (args.key === "updates") { const next = await api<AppUpdate>("desktop-update", { action: args.value === true ? "on" : "off" }).catch(() => null); if (next) appUpdate = next; }
    if (args.key === "awake") { keepAwake = args.value === true; try { localStorage.setItem("demesne-awake", keepAwake ? "on" : "off"); } catch {} renderAwake(); }
    return renderPage();
  }
  if (action === "notify-kind") { setNotifyKind(args.kind as NotifyKind, args.on === true); return renderPage(); }
  if (action === "mem-edit-start") {
    memoryPage.editing = `${args.scope}:${args.text}`; renderPage();
    const input = document.querySelector<HTMLInputElement>("#page .mem-edit");
    input?.focus(); input?.select();
    return;
  }
  if (action === "mem-forget" || action === "mem-put-back") {
    try { await api(action === "mem-forget" ? "memory-forget" : "memory-put-back", { root: memoryPage.root, scope: args.scope, ...(action === "mem-forget" ? { text: args.text } : {}) }); }
    catch (error) { settingsUi.error = errorWords(error); }
    if (action === "mem-put-back") settingsUi.fold = "";
    return loadMemoryPage();
  }
  if (action === "signins-from") { signins.picked = []; signins.said = ""; return loadSignins(String(args.from)); }
  if (action === "signins-pick") { const site = String(args.site); signins.picked = signins.picked.includes(site) ? signins.picked.filter((one) => one !== site) : [...signins.picked, site]; signins.said = ""; return renderPage(); }
  if (action === "signins-bring") {
    if (!signins.picked.length || !signins.from || signins.busy) return;
    signins.busy = "bring"; signins.said = ""; renderPage();
    try {
      const done = await api<{ set: number; sites: string[] }>("browser-signins-bring", { root: signins.root, from: signins.from, sites: signins.picked });
      signins.picked = [];
      signins.said = `Brought in ${done.sites.length} ${done.sites.length === 1 ? "site" : "sites"}: ${done.sites.join(", ")}`;
    } catch (error) { signins.said = `!${errorWords(error)}`; }
    signins.busy = "";
    return loadSignins();
  }
  if (action === "signins-remove") {
    try { await api("browser-signins-remove", { root: signins.root, site: String(args.site) }); }
    catch (error) { settingsUi.error = errorWords(error); }
    return loadSignins();
  }
  // A setting changes in place; the page stays to show it took.
  if (action === "settings-set") {
    const result = await api<{ zoom?: number } | null>(String(args.method), args.args ?? {});
    if (args.method === "desktop-zoom" && typeof result?.zoom === "number") zoomLevel = result.zoom;
    if (args.method === "theme") settingsUi.fold = "";
    return renderPage();
  }
  if (action === "settings-command") { openPage(""); return setDraft(String(args.text)); }
  if (action === "agent-choice") return settingsCall("agent-choice", args);
  if (action === "agent-model") { settingsUi.fold = ""; return settingsCall("agent-model", args); }
  if (action === "subagent-often") return settingsCall("subagent-often", { often: args.often });
  if (action === "subagent-model") { settingsUi.fold = ""; return settingsCall("subagent-model", { model: args.model ?? null }); }
  if (["settings-config", "allow-rule-remove", "mcp-remove"].includes(action)) return settingsCall(action, args);
  if (action === "restart-daemon") {
    settingsUi.error = "";
    notice("Restarting the daemon…", { seat: "left", mark: "up" });
    return settingsCall("restart-daemon");
  }
  if (action === "routine-open") {
    Object.assign(routineUi, { open: routineUi.open === args.id ? null : String(args.id), edit: null, editReading: null, error: "" });
    return renderPage();
  }
  if (action === "routine-set" || action === "routine-run") return void await loadRoutines(action, args);
  if (action === "routine-remove") {
    const gone = routinesHere?.find((routine) => routine.id === args.id);
    if (await loadRoutines(action, args) && gone) notice(`Deleted “${gone.prompt.length > 40 ? `${gone.prompt.slice(0, 39).trimEnd()}…` : gone.prompt}”`, { mark: "tray", seconds: 8, action: { label: "Undo", run: () => void loadRoutines("routine-restore", { id: gone.id }) } });
    return;
  }
  if (action === "cz-edit") return editCustomizable(String(args.path));
  if (action === "cz-cancel") { customizeUi.editing = null; return renderPage(); }
  if (action === "cz-run") { openPage(""); return setDraft(`/${String(args.name)} `); }
  if (action === "chats-restore") {
    await api("restore", { id: String(args.id) });
    deletedSessions.delete(String(args.id));
    archivedChats = archivedChats?.filter((chat) => chat.id !== args.id) ?? null;
    renderPage();
    return;
  }
  // Its own name: "agents-toggle" is a project line's marks unfolding who works there.
  if (action === "housed-agents-toggle") {
    agentsOpen = !agentsOpen;
    try { localStorage.setItem("demesne-agents-open", agentsOpen ? "1" : "0"); } catch { /* storage off */ }
    sidebarSignature = "";
    renderSidebar();
    return;
  }
  if (action === "project-toggle" || action === "group-toggle" || action === "project-more") {
    const key = action === "project-toggle" ? `p:${String(args.path)}` : String(args.key);
    // While searching every project shows its matches; folding waits.
    if (action === "project-toggle" && (document.getElementById("sidebar-search") as HTMLInputElement | null)?.value.trim()) return;
    if (action === "project-more") {
      if (expandedProjectChats.has(key)) expandedProjectChats.delete(key); else expandedProjectChats.add(key);
    } else {
      foldedGroups[key] = groupIsOpen(key);
      if (!foldedGroups[key]) unfoldingGroup = key;
      saveSidebarLayout();
    }
    renderSidebar();
    // Rendering replaces the control: keep keyboard focus on its replacement.
    document.querySelectorAll<HTMLButtonElement>(`#sidebar-projects [data-action="${action}"]`).forEach(button => {
      if (button.dataset.args === JSON.stringify(args)) button.focus({ preventScroll: true });
    });
    return;
  }
  // Group and sort unfolds under the heading it was opened from; a choice
  // rearranges the list at once and the line stays until you fold it.
  if (action === "sidebar-view-open") {
    viewOpenAt = viewOpenAt === String(args.key) ? "" : String(args.key);
    renderSidebar();
    if (viewOpenAt) void api<{ sessions: unknown[] }>("archived-list").then((result) => { archivedCount = result.sessions.length; renderSidebar(); }, () => {});
    return;
  }
  // + on a project's line: a new chat there, switching to it if need be.
  if (action === "project-new") {
    const path = String(args.path), here = document.getElementById("sidebar-sessions")?.dataset.workspace || state?.workspace;
    if (path === here) await api("new-session", { reuse: true });
    else document.dispatchEvent(new CustomEvent("demesne:open-project", { detail: { path, fresh: true, draft: "" } }));
    editor.focus({ preventScroll: true });
    return;
  }
  if (action === "sidebar-view") {
    const regroup = (args.group === "project" || args.group === "date" || args.group === "status") && args.group !== sidebarView.group;
    if (regroup) sidebarView.group = args.group;
    if (args.sort === "recent" || args.sort === "name") sidebarView.sort = args.sort;
    saveSidebarLayout();
    if (regroup) {
      // The line moves to the first heading of the new layout.
      viewOpenAt = "";
      renderSidebar();
      viewOpenAt = JSON.parse(document.querySelector<HTMLElement>("#sidebar-projects [data-action='sidebar-view-open']")?.dataset.args ?? "{}").key ?? "";
    }
    renderSidebar();
    document.querySelector<HTMLElement>(`#sidebar-projects .sidebar-view-opt[data-args='${JSON.stringify(args)}']`)?.focus({ preventScroll: true });
    return;
  }
  if (action === "theme-flip") { flipTheme(); return; }
  if (action === "pr-open") {
    const id = String(args.id), pr = pullRequests.get(id);
    prOpenFor = prOpenFor === id ? null : id;
    if (prOpenFor && pr) {
      prOpenSince = prSeenAt(id, pr);
      markPrSeen(id, pr.activityAt);
      void refreshPullRequests(id);
    }
    renderSidebar();
    // Enter takes the first word: hand the news to the chat, or archive it.
    document.querySelector<HTMLButtonElement>(".sidebar-pr-line .key")?.focus({ preventScroll: true });
    return;
  }
  if (action === "pr-github") {
    const pr = pullRequests.get(String(args.id));
    if (pr) await api("open-link", { url: pr.url });
    return;
  }
  if (action === "pr-hand") {
    const id = String(args.id), pr = pullRequests.get(id);
    if (!pr) return;
    const text = prHandText(pr, prOpenSince);
    prOpenFor = null;
    if (!await openChatFrom(id, state?.sessions.find((item) => item.id === id)?.workspace ?? null)) return;
    renderSidebar();
    setDraft(text);
    return;
  }
  // A chat found by what was said in it opens at that message.
  if (action === "chat-found") {
    const id = String(args.id), words = chatsSearch.query;
    if (!await openChatFrom(id, args.path ? String(args.path) : null) || !args.turn) return;
    return showFound(String(args.turn), words);
  }
  if (action === "back-open") {
    backOpenFor = backOpenFor === String(args.id) ? null : String(args.id);
    renderSidebar();
    return;
  }
  if (action === "bring-back") {
    backOpenFor = null;
    await api("bring-back", { id: String(args.id), at: args.at === null ? null : String(args.at) });
    return;
  }
  if (action === "row-menu") return rowMenuAction(String(args.what));
  if (action === "pin-session") {
    await api("pin", { id: String(args.id), pinned: args.pinned === true });
    return;
  }
  if (action === "agents-toggle") {
    const path = String(args.path);
    if (agentsShown.has(path)) agentsShown.delete(path); else agentsShown.add(path);
    renderSidebar();
    document.querySelectorAll<HTMLButtonElement>('#sidebar-sessions [data-action="agents-toggle"]').forEach(button => {
      if (JSON.parse(button.dataset.args ?? "{}").path === path) button.focus({ preventScroll: true });
    });
    return;
  }
  // The chat sends it over Heartbeat; you write what to say.
  if (action === "agent-message") return setDraft(`Message ${String(args.name)} at ${String(args.address)}: `);
  if (action === "project-session") {
    document.dispatchEvent(new CustomEvent("demesne:open-project", { detail: { path: args.path, ...(action === "project-session" ? { sessionId: args.id } : {}) } }));
    return;
  }
  if (action === "browser-replay") return startSplitReplay(String(args.id));
  if (action === "browser-split-close") {
    splitReplay = null;
    const run = state?.runs.find((one) => one.id === state?.activeTurnId);
    split.open = false; split.closedTurn = run?.id ?? split.openedTurn; split.closedAsk = handOverAsk(run)?.toolCallId ?? null;
    renderCards();
    return;
  }
  // A browser step opens the split again.
  if (action === "step-again") {
    stepResults.delete(String(args.id));
    stepResultsVersion++;
    renderConversation();
    return;
  }
  if (action === "tool") {
    const step = state?.runs.find((run) => run.id === args.runId)?.entries.find((entry) => entry.id === args.id);
    if (step?.type === "tool" && step.name === "browser") { split.open = true; split.closedTurn = null; renderCards(); }
    return;
  }
  if (action === "card-fold") {
    const name = String(args.name);
    if (cardsOpen.has(name)) cardsOpen.delete(name); else cardsOpen.add(name);
    try { localStorage.setItem("demesne-cards-open", JSON.stringify([...cardsOpen])); } catch {}
    renderCards();
    document.querySelector<HTMLButtonElement>(`#cards [data-card="${name}"] .card-head`)?.focus({ preventScroll: true });
    return;
  }
  // Sources (pass 204): the + field, Choose…, open, take off, Keep.
  if (action === "source-field") {
    sourceView.field = !sourceView.field; sourceView.error = undefined;
    sourceFocus = sourceView.field;
    return renderCards();
  }
  if (action === "source-choose") {
    const path = await api<string | null>("desktop-pick-source");
    if (path) await keepSource({ path });
    return;
  }
  if (action === "source-open") {
    const source = state?.sources.find((one) => one.id === args.id);
    if (!source) return;
    if (source.kind === "file" && previewable(source.target)) return openPreview(source.target, target);
    return api("source-open", { id: source.id });
  }
  if (action === "source-remove") return api("source-remove", { id: args.id });
  if (action === "unrefuse") { refusedFiles = refusedFiles.filter((file) => file.id !== args.id); composerSignature = ""; renderComposer(); return; }
  if (action === "source-keep") return keepSource({ attachmentId: args.id });
  if (action === "cycle-mode") return cycleMode();
  if (action === "attach-pick") { el<HTMLInputElement>("attach-input").click(); return; }
  if (action === "detach") {
    const at = windowShots.findIndex((shot) => shot.id === args.id);
    if (at >= 0) { windowShots.splice(at, 1); renderCards(); }
    attachedAs.delete(String(args.id));
    return api("detach", { id: args.id });
  }
  if (action === "preview-file") return openPreview(String(args.path ?? ""), target);
  if (action === "preview-close") return closePreview();
  if (action === "shown-look") { const box = target?.closest<HTMLElement>(".sh-box"); if (box) lookShown(box); return; }
  if (action === "preview-wide") return widenPreview();
  if (action === "preview-open") { const open = chatPreview(); return open?.data ? api("open-preview", { absolute: open.data.absolute }) : undefined; }
  if (action === "preview-sheet" || action === "preview-slide") {
    const open = chatPreview();
    if (open) { if (action === "preview-sheet") open.sheet = Number(args.index) || 0; else open.slide = Number(args.index) || 0; renderCards(); }
    return;
  }
  if (action === "shot-big") {
    const shot = windowShots.find((one) => one.id === args.id);
    if (shot) shot.big = !shot.big;
    renderCards();
    return;
  }
  if (action === "unpaste") { const at = pastes.findIndex((paste) => paste.id === args.id); if (at >= 0) pastes.splice(at, 1); renderComposer(); return; }
  if (action === "context-card") {
    // The card already sits in the column: open it there, never show it twice.
    let inColumn = columnContextCard();
    if (inColumn) {
      contextCardOpen = false;
      if (!cardsOpen.has("context")) {
        cardsOpen.add("context");
        try { localStorage.setItem("demesne-cards-open", JSON.stringify([...cardsOpen])); } catch {}
        renderCards();
        inColumn = columnContextCard()!;
      }
      inColumn.classList.remove("pointed");
      void inColumn.offsetWidth;
      inColumn.classList.add("pointed");
      inColumn.scrollIntoView({ block: "nearest" });
    } else contextCardOpen = !contextCardOpen;
    renderContextCard();
    return;
  }
  if (contextCardOpen) {
    contextCardOpen = false;
    renderContextCard();
  }
  if (action === "ship") return submitText(SHIP_PROMPT);
  if (action === "tab-close") return closeTab(String(args.id ?? ""));
  if (action === "toggle-compacted-history" && state?.checkpoint) {
    const id = state.checkpoint.id;
    if (expandedCompactions.has(id)) expandedCompactions.delete(id); else expandedCompactions.add(id);
    follow = false;
    renderConversation();
    compactionCard?.querySelector<HTMLButtonElement>(".compaction-toggle")?.focus({ preventScroll: true });
    return;
  }
  if (action === "question-control") return questionAction(args.action, questionById(args.id) ?? pendingQuestion());
  if (action === "question-pick") {
    snap(target, { scale: [0.96, 1], duration: 280 });
    return answerQuestion(String(args.text ?? ""), "suggestion", questionById(args.id) ?? pendingQuestion());
  }
  if (action === "question-skip") return answerQuestion(null, "skipped", questionById(args.id) ?? pendingQuestion());
  if (action === "question-dismiss") { const q = questionById(args.id); return q ? questionAction("cancel", q) : undefined; }
  if (action === "question-toggle") {
    const picks = questionPicks.get(String(args.id)) ?? new Set<number>(), n = Number(args.n);
    if (picks.has(n)) picks.delete(n); else picks.add(n);
    questionPicks.set(String(args.id), picks);
    snap(target, { scale: [0.97, 1], duration: 240 });
    return renderQuestion();
  }
  if (action === "question-multi") {
    const q = questionById(args.id), picks = [...(questionPicks.get(String(args.id)) ?? [])].sort((a, b) => a - b);
    const item = q?.questions[q.answers?.length ?? 0];
    if (!q || !item || !picks.length) return;
    return answerQuestion(picks.map((n) => item.suggestions[n]).filter(Boolean).join("; "), "suggestion", q);
  }
  if (action === "question-back") {
    const card = questionCards.get(String(args.id))?.node;
    card?.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
    if (card) setTimeout(() => snap(card.firstElementChild!, { scale: [1.015, 1], duration: 420 }), reducedMotion() ? 0 : 320);
    return;
  }
  // A new chat starts on Home as Just a chat; the where word moves it.
  if (action === "new-session") return api("new-session", { plain: true, reuse: true });
  if (action === "where-toggle") return toggleWhere(whereOpen === "home" ? null : "home");
  if (action === "where-pick") return pickWhere(args);
  if (action === "where-move") return toggleWhere(whereOpen === "move" ? null : "move");
  if (action.startsWith("breakage-")) return act(() => api(action, args));
  if (action === "threads-fold") { threadsFolded = !threadsFolded; return renderThreads(); }
  if (action === "thread-file") { const path = String(args.path ?? ""); threadFileOpen = threadFileOpen === path ? null : path; return renderThreads(); }
  if (action === "thread-delete-arm") {
    threadDeleteArmed = String(args.id ?? "");
    if (threadDeleteTimer) clearTimeout(threadDeleteTimer);
    threadDeleteTimer = setTimeout(() => { threadDeleteArmed = null; renderThreads(); }, 4000);
    return renderThreads();
  }
  if (action === "thread-delete") { threadDeleteArmed = null; if (threadDeleteTimer) clearTimeout(threadDeleteTimer); }
  // A thread's name, under the reply that started it or in the sidebar: its
  // line in the ribbon while it is live, its own chat once it is merged.
  if (action === "thread-jump") {
    const id = String(args.id ?? ""), fix = state!.threads.list.find((item) => item.id === id);
    // A thread whose chat is gone has no chat to open: its line, with Delete, opens instead.
    const chat = fix ? fix.sessionId ?? "" : typeof args.chat === "string" ? args.chat : "";
    const live = fix && fix.status !== "applied" && state!.session?.id === state!.threads.from && !pageOpen;
    if (chat && (args.go === "chat" || !live)) { await dispatch("select-session", { id: chat }); return; }
    if (!fix) return;
    // A thread with no chat yet (proposed, or waiting on another) shows on its line, in the chat that started it.
    if (fix.from && state!.session?.id !== fix.from) await dispatch("select-session", { id: fix.from });
    threadsFolded = false; threadFileOpen = null;
    renderThreads();
    return act(() => api("thread-open", { id }));
  }
  // Answer: the thread's question is at the end of this chat; an approval waits in its own chat.
  if (action === "thread-answer") {
    const id = String(args.id ?? ""), question = state!.questions.find((item) => item.thread?.id === id), card = question && questionCards.get(question.id)?.node;
    if (card?.isConnected) {
      card.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
      const root = card.firstElementChild;
      root?.classList.remove("nudge"); void (root as HTMLElement | null)?.offsetWidth; root?.classList.add("nudge");
      el("composer").querySelector("textarea")?.focus();
      return;
    }
    const chat = state!.threads.list.find((item) => item.id === id)?.sessionId;
    if (chat) await dispatch("select-session", { id: chat });
    return;
  }
  if (action === "thread-open" || action === "thread-close") threadFileOpen = null;
  if (action.startsWith("thread-") || action.startsWith("threads-")) return act(() => api(action, args));
  if (action === "google-ai-open" || action === "anthropic-open" || action === "compatible-open") {
    overlay = null; renderOverlay();
    if (pageOpen !== "settings") openPage("settings");
    settingsSection("providers");
    settingsUi.fold = `${action === "compatible-open" ? "compatible" : action === "anthropic-open" ? "anthropic" : "google"}:${String(args.key)}`;
    renderPage();
    googleAIForm?.focus();
    return;
  }
  if (action === "google-ai-disconnect") {
    clearGoogleAIForm();
    return act(() => api("google-ai-disconnect", args));
  }
  if (["provider-signin", "provider-signout", "provider-cancel"].includes(action)) { clearGoogleAIForm(); return act(() => api(action, args)); }
  if (["cleanup-toggle", "cleanup-delete"].includes(action)) return act(() => api(action, args));
  // The opener toggles: a second click on the model chip closes its picker.
  if (action === "overlay" && overlay === args.name && !args.query) return dispatch("close-overlay", {});
  if (action === "overlay") return openOverlay(args.name, args.query ?? "");
  if (action === "close-overlay") {
    overlay = null;
    renderOverlay();
    editor.focus({ preventScroll: true });
    return;
  }
  if (action === "follow") {
    follow = true;
    unwatchOutput();
    overlay = null;
    renderOverlay();
    renderConversation();
    el("stage").scrollTop = el("stage").scrollHeight;
    editor.focus({ preventScroll: true });
    return;
  }
  // Home: a chat's phrase unfolds what it waits on; the row answers it there.
  if (action === "away-ask") {
    awayAskShown = awayAskShown === args.id ? null : String(args.id ?? "");
    heroSignature = "";
    renderHero();
    return;
  }
  if (action === "away-permission") {
    awayAskShown = null;
    await act(() => api("away-permission", args));
    heroSignature = "";
    renderHero();
    return;
  }
  if (action === "rewind" || action === "rewind-redo") {
    await act(() => api(action, args));
    return;
  }
  if (action === "broke-show") {
    brokeShown = !brokeShown;
    if (inSession()) renderBriefing();
    else {
      heroSignature = "";
      renderHero();
    }
    return;
  }
  if (action === "handoff-file") {
    const id = String(args.id), path = String(args.path);
    handoffOpenFile.get(id) === path ? handoffOpenFile.delete(id) : handoffOpenFile.set(id, path);
    follow = false;
    renderConversation();
    return;
  }
  if (action === "race-row") {
    raceChoice.set(String(args.race), String(args.agent));
    follow = false;
    renderConversation();
    return;
  }
  if (action === "race-act") {
    // Bring it in: the kept change into your files, the others discarded.
    // Discard all: every copy goes. Undo: the brought-in change comes out.
    const race = String(args.race), verb = String(args.action), keep = String(args.keep ?? "");
    const all = Array.isArray(args.all) ? args.all.map(String) : [];
    if (raceBusy.has(race)) return;
    raceBusy.add(race);
    follow = false;
    renderConversation();
    const act = async (id: string, what: string) => {
      const done = await api<{ handoff: { status: string } }>("handoff-act", { id, action: what });
      handoffNow.set(id, { ...handoffNow.get(id), status: done.handoff.status, error: undefined });
    };
    try {
      if (verb === "apply") {
        await act(keep, "apply");
        for (const id of all) if (id !== keep && handoffNow.get(id)?.status !== "discarded") await act(id, "discard").catch(() => {});
        notice("The change is in your files", { seat: "right", mark: "tray" });
      } else if (verb === "undo") {
        await act(keep, "undo");
        notice("Taken back out of your files", { seat: "right", mark: "tick" });
      } else {
        for (const id of all) if (handoffNow.get(id)?.status !== "discarded") await act(id, "discard").catch(() => {});
        notice("Discarded", { seat: "right", mark: "tick" });
      }
    } catch (error) {
      fail(error, { seat: "right" });
    } finally {
      raceBusy.delete(race);
      renderConversation();
    }
    return;
  }
  if (action === "handoff-again") {
    setDraft(`Ask ${CLI_NAMES[String(args.agent)] ?? "the agent"} to change hand-off ${String(args.id)}: `);
    return;
  }
  if (action === "handoff-act") {
    const id = String(args.id), verb = String(args.action);
    if (handoffBusy.has(id)) return;
    handoffBusy.add(id);
    follow = false;
    renderConversation();
    try {
      const done = await api<{ handoff: { status: string; error?: string } }>("handoff-act", { id, action: verb });
      handoffNow.set(id, { ...handoffNow.get(id), status: done.handoff.status, error: undefined });
      // About your files, so it speaks from the right seat, under the cards.
      notice(verb === "apply" ? "The change is in your files" : verb === "undo" ? "Taken back out of your files" : "Discarded", { seat: "right", mark: verb === "apply" ? "tray" : "tick" });
    } catch (error) {
      fail(error, { seat: "right" });
    } finally {
      handoffBusy.delete(id);
      renderConversation();
    }
    return;
  }
  if (action === "agent-found") {
    const key = String(args.key);
    foundOpen.has(key) ? foundOpen.delete(key) : foundOpen.add(key);
    follow = false;
    renderConversation();
    return;
  }
  if (action === "step") {
    const key = `${args.runId}:${args.id}`;
    const edit = state!.runs.find(run => run.id === args.runId)?.entries.find(entry => entry.id === args.id);
    if (edit?.type === "tool" && edit.name === "browser" && !split.open) { split.open = true; split.closedTurn = null; renderCards(); }
    if (edit?.type === "tool" && hasFileEdit(edit)) fileEditsOpen.has(key) ? fileEditsOpen.delete(key) : fileEditsOpen.add(key);
    else stepOpen.has(key) ? stepOpen.delete(key) : stepOpen.add(key);
    follow = false;
    renderConversation();
    // A command's recorded output loads when its row first opens.
    const run = state!.runs.find((run) => run.id === args.runId),
      tool = run?.entries.find((entry) => entry.id === args.id);
    if (stepOpen.has(key) && tool?.type === "tool" && tool.name === "run_command") {
      const record = state!.processes.find((command) => command.toolCallId === tool.toolCallId);
      if (record?.outputLoaded === false) {
        await api("panel-watch", { panel: "log", command: record.id });
        await api("processes");
      }
    }
    return;
  }
  if (action === "delete-session") {
    // Gone from the list at once; the next conversation moves up.
    deletedSessions.add(args.id);
    renderSidebar();
    // Another chat waits a moment before it is archived, so ⌘Z can undo it;
    // the open one is replaced by a new chat, so it goes now.
    if (args.id !== state?.session?.id) {
      pendingDeletes.set(args.id, setTimeout(() => {
        pendingDeletes.delete(args.id);
        void act(async () => {
          try { await api("archive", { id: args.id }); } catch (error) { deletedSessions.delete(args.id); renderSidebar(); throw error; }
        });
      }, UNDO_MS));
      return;
    }
    try {
      await api("archive", { id: args.id });
    } catch (error) {
      deletedSessions.delete(args.id);
      renderSidebar();
      throw error;
    }
    return;
  }
  if (action === "undo-turn") {
    undoTurnId = args.id;
    return openOverlay("confirm-undo");
  }
  if (action === "approval-show") {
    approvalOpen = !approvalOpen;
    renderApproval();
    return;
  }
  if (action === "review-turn") return toggleReview(String(args.id));
  if (action === "note-line") return editNote(String(args.id), String(args.path), args.side === "old" ? "old" : "new", Number(args.line));
  if (action === "notes-clear") {
    diffNotes.clear();
    reviewVersion++;
    renderConversation();
    return renderComposer();
  }
  // Stop on a background sub-agent's line (pass 190 A).
  if (action === "stop-agent") {
    void act(() => api("stop-agent", { toolCallId: String(args.toolCallId) }));
    return;
  }
  if (action === "toggle-crew") {
    const key = String(args.id);
    crewOpen.has(key) ? crewOpen.delete(key) : crewOpen.add(key);
    follow = false;
    renderConversation();
    return;
  }
  if (action === "toggle-research") {
    const key = String(args.id);
    researchOpen.has(key) ? researchOpen.delete(key) : researchOpen.add(key);
    follow = false;
    renderConversation();
    return;
  }
  if (action === "toggle-asked") {
    const key = String(args.id);
    askedOpen.has(key) ? askedOpen.delete(key) : askedOpen.add(key);
    follow = false;
    renderConversation();
    return;
  }
  if (action === "pile-open") {
    const s = state;
    if (!s?.session) return;
    const pile = chatPile(s.runs.filter((run) => !rewoundBy(run) && active(run)));
    if (pile.length) showPile(pile, Math.min(Number(args.index) || 0, pile.length - 1), pileSrc);
    return;
  }
  if (action === "look-picture") {
    // Kept here, or still on the page from when it was drawn.
    const src = lookPictures.get(String(args.id)) ?? document.querySelector<HTMLImageElement>(`img[data-picture="${CSS.escape(String(args.id))}"][src]`)?.src;
    if (src) showPicture(src, String(args.caption ?? ""));
    return;
  }
  if (action === "toggle-plan") {
    planOpen.has(args.id) ? planOpen.delete(args.id) : planOpen.add(args.id);
    follow = false;
    renderConversation();
    planInView();
    return;
  }
  if (action === "toggle-steps") {
    if (heldOpen(args.id) && !stepsOpen.has(args.id)) runsSeenLive.delete(args.id);
    else stepsOpen.has(args.id) ? stepsOpen.delete(args.id) : stepsOpen.add(args.id);
    follow = false;
    renderConversation();
    return;
  }
  if (action === "expand-turn") {
    expanded.has(args.id) ? expanded.delete(args.id) : expanded.add(args.id);
    follow = false;
    renderConversation();
    return;
  }
  if (action === "jump-turn") {
    revealCompactedTurn(args.id);
    mountFrom = "";
    expanded.add(args.id);
    follow = false;
    renderConversation();
    document
      .getElementById(`turn-${args.id}`)
      ?.scrollIntoView({ block: "start" });
    return;
  }
  if (action === "insert-command") {
    overlay = null;
    renderOverlay();
    return setDraft("/");
  }
  if (action === "insert-mention") {
    editor.focus();
    editor.setRangeText(
      `${editor.selectionStart && editor.value[editor.selectionStart - 1] !== " " ? " " : ""}@`,
      editor.selectionStart,
      editor.selectionEnd,
      "end",
    );
    return changedDraft();
  }
  if (action === "newline") {
    editor.setRangeText(
      "\n",
      editor.selectionStart,
      editor.selectionEnd,
      "end",
    );
    editor.focus();
    return changedDraft();
  }
  if (action === "remove-mention") {
    editor.value = editor.value.replace(`@${args.path}`, "");
    return changedDraft();
  }
  if (action === "completion") return chooseCompletion(args.index);
  if (action === "completion-more") {
    completionAll = true;
    renderCompletion();
    editor.focus();
    return;
  }
  if (action === "choose-row") {
    const row = overlayRows[args.index];
    if (row?.action === "focus-filter") {
      el("overlay").querySelector<HTMLInputElement>("input")?.focus();
      return;
    }
    if (row?.action === "open-tool") {
      const tool = String(row.data.tool);
      // One tool open at a time: opening another shuts the last; → only opens.
      modelsOpen = modelsOpen === tool && !args.open ? null : tool;
      renderOverlay();
      const at = overlayRows.findIndex((item) => item.kind === "tool" && item.group === tool);
      // Opening from the keyboard steps onto its first model.
      overlayIndex = Math.max(0, at + (modelsOpen === tool && args.step ? 1 : 0));
      renderOverlay();
      el("overlay").querySelector<HTMLInputElement>("input")?.focus();
      return;
    }
    // Providers and cleanup stay open, so the result shows.
    if (row && (overlay === "providers" || overlay === "cleanup" || row.action === "auto-approve")) {
      if (row.action) await dispatch(row.action, row.data);
      return;
    }
    if (row) {
      overlay = null;
      renderOverlay();
      return dispatch(row.action, row.data);
    }
    return;
  }
  if (action === "complete-command") return setDraft(`${args.name} `);
  if (action === "insert-file") {
    if (/\s/.test(args.path)) {
      notice(
        "This path contains spaces. Use Attach lines to include its contents.",
      );
      return;
    }
    return setDraft(
      editor.value +
        `${editor.value.endsWith(" ") || !editor.value ? "" : " "}@${args.path} `,
    );
  }
  if (action === "copy-table") {
    const table = target?.closest(".md-table")?.querySelector("table");
    if (!table || !target) return;
    const { head, rows, aligns } = tableCells(table);
    await api("copy", { text: args.format === "csv" ? tableCsv(head, rows) : tableMarkdown(head, rows, aligns) });
    const label = target.textContent;
    target.textContent = "Copied";
    setTimeout(() => (target.textContent = label), 1500);
    return;
  }
  if (action === "copy-code") {
    const text =
      target?.closest("pre")?.querySelector("code")?.textContent ?? "";
    await api("copy", { text });
    if (target) {
      // The icon turns into a tick for a moment (pass 236 D).
      target.innerHTML = chatIcon("check");
      target.classList.add("copied");
      setTimeout(() => { target.innerHTML = chatIcon("copy"); target.classList.remove("copied"); }, 1500);
    }
    return;
  }
  // Talk: the Mac's Dictation into the composer; Enter still sends.
  if (action === "talk") { editor.focus({ preventScroll: true }); await api("desktop-dictate"); return; }
  if (action === "ask-again") { followLatest(); await api("ask-again", { turnId: args.turnId }); return; }
  if (action === "choose-version") { if (args.turnId) await api("choose-version", { turnId: args.turnId }); return; }
  if (action === "edit-ask" || action === "retry-ask") {
    const run = state!.runs.find((run) => run.id === args.id);
    if (!run) return;
    if (action === "edit-ask") return setDraft(splitMockupRefs(run.content).text);
    if (state!.activeTurnId) return;
    return submitText(run.content);
  }
  if (action === "queue-action") return api("queue-action", { action: args.action });
  if (action === "copy-answer") {
    const run = state!.runs.find((run) => run.id === args.id);
    await api("copy", {
      text:
        run?.entries
          .filter((e) => e.type === "assistant")
          .map((e) => splitNextPrompt((e as any).raw).text)
          .join("\n\n") ?? "",
    });
    notice("Copied", { seat: "at", mark: "copy", anchor: target });
    return;
  }
  if (
    action === "mode" ||
    action === "model" ||
    action === "theme" ||
    action === "theme-undo" ||
    action === "select-session" ||
    action === "archive" ||
    action === "undo"
  ) {
    overlay = null;
    renderOverlay();
    return api(action, args);
  }
  if (action === "clear-queue") {
    clearTimeout(draftTimer);
    editor.value = "";
    renderComposer();
    return api("clear-queue");
  }
  if (action === "setup" && pageOpen === "settings") openPage("");
  if (action === "setup" || action === "setup-action") return api(action, args);
  if (action === "open-link") return api("open-link", { url: args.url });
  // Width and reload act on the frame in place, so the page keeps its state.
  if (action === "preview-width") {
    const view = document.querySelector<HTMLElement>(`[data-preview="${CSS.escape(String(args.key))}"]`);
    args.phone ? previewPhone.add(args.key) : previewPhone.delete(args.key);
    view?.querySelector(".pv-view")?.classList.toggle("phone", Boolean(args.phone));
    view?.querySelectorAll<HTMLElement>(".pv-btn").forEach((button) => { if (button.dataset.action === "preview-width") button.classList.toggle("on", JSON.parse(button.dataset.args ?? "{}").phone === Boolean(args.phone)); });
    return;
  }
  if (action === "preview-point") return pointAt(String(args.key));
  if (action === "page-ride-drop") { ridingPage = null; return renderComposer(); }
  if (action === "point-remove") {
    const at = pointed.findIndex((point) => point.id === args.id);
    if (at >= 0) pointed.splice(at, 1);
    return renderComposer();
  }
  if (action === "preview-reload") {
    const frame = document.querySelector<HTMLIFrameElement>(`[data-preview="${CSS.escape(String(args.key))}"] iframe`);
    if (frame) frame.src = frame.src;
    return;
  }
  if (action === "preview-output") {
    previewOutput.has(args.key) ? previewOutput.delete(args.key) : previewOutput.add(args.key);
    renderConversation();
    const [runId, id] = [String(args.key).slice(0, String(args.key).lastIndexOf(":")), Number(String(args.key).split(":").at(-1))];
    const tool = state?.runs.find((run) => run.id === runId)?.entries.find((entry) => entry.id === id);
    const record = tool?.type === "tool" ? state!.processes.find((command) => command.toolCallId === tool.toolCallId) : undefined;
    if (previewOutput.has(args.key) && record?.outputLoaded === false) {
      await api("panel-watch", { panel: "log", command: record.id });
      await api("processes");
    }
    return;
  }
  if (
    [
      "permission",
      "permission-mode",
      "auto-approve",
      "cancel",
      "clear-queue",
      "compact",
      "connect",
      "start-daemon",
      "trust-workspace",
      "quit",
    ].includes(action)
  )
    return api(action, args);
  // Nothing above took it: say so, or a button with a misspelt or missing action is just dead.
  console.warn(`Demesne: nothing handles the action "${action}"`);
}
/// Opens a turn's steps and unfolds the ones asked for (its edits, its
/// checks, or every step), loading a command's recorded output as a click
/// on its row would; then scrolls the turn into view.
async function unfoldTurn(run: WorkspaceRun, phase: "change" | "verify" | "all", only?: ToolEntry, path?: string) {
  revealCompactedTurn(run.id);
  expanded.add(run.id);
  stepsOpen.add(run.id);
  follow = false;
  const chosen = only ? [only] : tools(run).filter((tool) =>
    (phase === "all" || tool.phase === phase) &&
    (!path || (tool.changes?.some((c) => c.path === path) ?? String(tool.input.path ?? tool.detail ?? "") === path)));
  const loads: Promise<unknown>[] = [];
  for (const tool of chosen) {
    if (!foldable(tool)) continue;
    stepOpen.add(`${run.id}:${tool.id}`);
    const record = tool.name === "run_command" ? state!.processes.find((command) => command.toolCallId === tool.toolCallId) : undefined;
    if (record?.outputLoaded === false)
      loads.push(api("panel-watch", { panel: "log", command: record.id }).then(() => api("processes")).catch(() => {}));
  }
  await Promise.all(loads);
  mountFrom = "";
  renderConversation();
  document.getElementById(`turn-${run.id}`)?.scrollIntoView({ block: "start" });
}

const systemAppearance = window.matchMedia("(prefers-color-scheme: dark)");
const systemDark=()=>window.demesne.mode==="desktop" ? window.demesneSystemDark ?? systemAppearance.matches : systemAppearance.matches;
let nativeThemeMode="";
function applyPalette(next: Snapshot) {
  const option=next.themeOptions.find(t=>t.name===next.theme);
  const fallback=next.theme==="system" && option?.systemFallback;
  const resolved=fallback ? THEMES[systemDark()?"demesne":"demesne-light"]! : option;
  const colors=fallback ? resolved!.colors : next.palette;
  const dark=resolved ? resolved.appearance!=="light" : !/light/.test(next.theme);
  const mode=fallback?"system":dark?"dark":"light";
  if(window.demesne.mode==="desktop" && mode!==nativeThemeMode) {
    nativeThemeMode=mode;
    void api<{dark:boolean} | null>("desktop-theme",{dark,system:Boolean(fallback)}).then(result=>{
      if(mode!==nativeThemeMode || !fallback || typeof result?.dark!=="boolean")return;
      window.demesneSystemDark=result.dark;
      if(state){applyPalette(state);renderFoot();}
    }).catch(()=>{if(nativeThemeMode===mode)nativeThemeMode="";});
  }
  if (renderedPalette===colors) return;
  for (const [name,color] of Object.entries(colors)) document.documentElement.style.setProperty(`--${name}`,color);
  document.documentElement.dataset.theme=fallback ? resolved!.name : next.theme;
  document.documentElement.dataset.appearance=dark?"dark":"light";
  renderedPalette=colors;
  keepLook();
}
systemAppearance.addEventListener("change",()=>{if(window.demesne.mode!=="desktop" && state?.theme==="system"){applyPalette(state);renderFoot();}});
document.addEventListener("demesne:system-appearance",()=>{if(state?.theme==="system"){applyPalette(state);renderFoot();}});
let renderedPalette: Snapshot["palette"] | null = null,
  bannerSignature = "";
/// Threads (pass 232): one ribbon at the top of the chat that started them,
/// holding every thread that is still live, whatever each is on. What only
/// this window knows: whether the ribbon is folded (it is, until you open
/// it), which file's diff is unfolded, and a Delete pressed once.
let threadsFolded = true, threadsFoldedFor: string | null = null, threadFileOpen: string | null = null;
/// The proposed threads this chat's ribbon has already opened itself for.
const threadsProposedSeen = new Set<string>();
/// Each thread's last state, so the ribbon laps once when one finishes or asks.
const threadsStateSeen = new Map<string, ThreadState>();
let threadsLapTimer: ReturnType<typeof setTimeout> | undefined;
const threadsProposed = () => state?.threads.list.filter((fix) => fix.status === "starting" && fix.thread?.proposed) ?? [];
/// Whether this chat holds threads that wait for Start.
const threadsProposedHere = () => Boolean(state && state.session?.id === state.threads.from && threadsProposed().length);
let threadDeleteArmed: string | null = null, threadDeleteTimer: ReturnType<typeof setTimeout> | null = null;
/// Runs `draw` as if the open thread's chat were the chat you're in, so
/// its steps draw with the same code as any chat's.
function asThread<T>(draw: () => T): T | null {
  const chat = state?.threads.chat;
  if (!state || !chat) return null;
  const saved = state;
  const id = chat.model || saved.model.id;
  const model = id === saved.model.id ? saved.model : { ...saved.model, id, contextWindow: models.find((item) => item.id === id)?.contextWindow ?? saved.model.contextWindow };
  state = { ...saved, runs: chat.runs, approvals: chat.approvals, questions: chat.questions, activeTurnId: chat.activeTurnId, provider: chat.provider, model, rewinds: [], versions: [], steers: [], queue: "", answered: {} } as Snapshot;
  try { return draw(); } finally { state = saved; }
}
/// The open line's thread, as it last spoke: its newest words in plain
/// text, and its last three steps drawn as any chat draws a step.
function threadPeek(): ThreadsLook["peek"] {
  const chat = state?.threads.chat, open = state?.threads.open;
  if (!chat || !open || chat.of !== open) return null;
  return asThread(() => {
    const run = chat.runs.at(-1);
    if (!run) return null;
    const said = run.entries.findLast((entry) => entry.type === "assistant" && Boolean(entry.raw.trim()));
    const words = said?.type === "assistant" ? splitNextPrompt(said.raw).text.replace(/```[\s\S]*?```/g, " ").replace(/[*_`#>]+/g, "").replace(/\s+/g, " ").trim() : "";
    const steps = run.entries.filter((entry): entry is ToolEntry => entry.type === "tool").slice(-3).map((tool) => toolRow(run, tool)).join("");
    return { of: open, say: words.length > 260 ? `${words.slice(0, 259).trimEnd()}…` : words, steps };
  });
}
/// The silver pill above the composer when a turn kept something in memory (pass 255).
const memoryPill = new MemoryPill(() => document.getElementById("composer-slot"), (session, line) => api("memory-forget", { session, scope: line.scope, text: line.text }),
  (session, scope) => api("memory-put-back", { session, scope }));
/// The morning pill (pass 291): the first chat shown after a night's tidy says
/// what changed, once. Each chat is asked about at most once a day.
const TIDY_SEEN_KEY = "demesne-memory-tidies-seen", tidyAsked = new Set<string>();
async function morningTidy(session: string) {
  const day = new Date().toDateString();
  if (tidyAsked.has(`${day}:${session}`)) return;
  tidyAsked.add(`${day}:${session}`);
  let seen: string[] = [];
  try { seen = JSON.parse(localStorage.getItem(TIDY_SEEN_KEY) ?? "[]") as string[]; } catch {}
  const view = await api<MemoryView>("memory-read", { session }).catch(() => null);
  if (!view || state?.session?.id !== session) return;
  const tidies = tidiesToShow([...(view.you.tidy ? [{ scope: "you" as const, ...view.you.tidy }] : []), ...(view.project?.tidy ? [{ scope: "project" as const, ...view.project.tidy }] : [])], seen);
  if (!tidies.length) return;
  memoryPill.showTidy(session, tidies);
  try { localStorage.setItem(TIDY_SEEN_KEY, JSON.stringify([...seen, ...tidies.map((tidy) => tidy.at)].slice(-20))); } catch {}
}
function renderMemoryPill() {
  const here = state && inSession(state) && !pageOpen && !inAssistant() ? state.session?.id ?? null : null;
  memoryPill.sync(here, here ? state!.runs : []);
  if (here && !state!.activeTurnId) void morningTidy(here);
}
function renderThreads() {
  if (!state) return;
  const view = state.threads, mine = inSession(state) && !pageOpen && state.session?.id === view.from;
  fillThreadLists();
  const foot = el("threads-foot"), footHTML = mine ? threadsMessageHTML(view) : "";
  if (foot.dataset.html !== footHTML) { foot.innerHTML = footHTML; foot.dataset.html = footHTML; foot.hidden = !footHTML; }
  // Each chat's ribbon starts as its one bar.
  if (threadsFoldedFor !== view.from) { threadsFoldedFor = view.from; threadsFolded = true; threadFileOpen = null; threadsProposedSeen.clear(); threadsStateSeen.clear(); }
  // It opens on its own only for threads that are proposed and wait for Start.
  if (mine) for (const fix of threadsProposed()) if (!threadsProposedSeen.has(fix.id)) { threadsProposedSeen.add(fix.id); threadsFolded = false; }
  const html = mine ? threadsRibbonHTML(view, { folded: threadsFolded, file: threadFileOpen, armed: threadDeleteArmed, peek: threadsFolded ? null : threadPeek(), asking: state.questions.find((question) => question.thread)?.thread?.id ?? null }) : "";
  const host = el("threads-ribbon");
  if (host.dataset.html !== html) { drawThreadsRibbon(host, html); host.dataset.html = html; }
  host.hidden = !html;
  el("app").classList.toggle("has-threads", Boolean(html));
  renderThreadSide();
  // One lap of silver round the ribbon's edge when a thread finishes or needs you, then still.
  if (threadsNews(threadsStateSeen, view.list) && html) {
    host.classList.remove("lap"); void host.offsetWidth; host.classList.add("lap");
    clearTimeout(threadsLapTimer); threadsLapTimer = setTimeout(() => host.classList.remove("lap"), CARD_LAP_MS);
  }
}
/// A thread beside its orchestrator (pass 279 A): open a line in the ribbon
/// and the thread's own chat sits on the right, its steps drawn as any
/// chat's, with a box of its own to steer it. One at a time; × or Esc puts
/// it away, and the line between the two moves like the browser's.
function renderThreadSide() {
  const aside = el("thread-side"), app = el("app");
  const view = state?.threads;
  const mine = Boolean(state && view && inSession(state) && !pageOpen && state.session?.id === view.from);
  const fix = view ? threadSideFix(view, { mine, browser: app.classList.contains("browser-split-on") }) : null;
  app.classList.toggle("thread-side-on", Boolean(fix));
  aside.hidden = !fix;
  if (!fix || !state) {
    if (threadSide.for) { aside.innerHTML = ""; threadSide.for = threadSide.signature = ""; threadSide.turns.clear(); }
    return;
  }
  if (threadSide.for !== fix.id) {
    threadSide.for = fix.id; threadSide.signature = ""; threadSide.turns.clear();
    threadSide.working ??= new WorkingLine(spinner);
    aside.innerHTML = `<div class="ts-grip" aria-hidden="true"></div><div class="ts-top"></div><div class="ts-conv"><div class="ts-turns"></div></div><div class="ts-foot"><div class="ts-asks"></div><form class="composer" id="ts-composer" data-thread-form><div class="composer-box"><textarea rows="1" spellcheck="false" aria-label="Message this thread" placeholder="Tell this thread something…"></textarea><button type="submit" class="send" aria-label="Send to this thread"><svg class="ico send-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 10-5 5 5 5"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/></svg><svg class="ico send-stop" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg></button></div></form></div>`;
    aside.querySelector(".ts-conv")!.append(threadSide.working.element);
    gripThreadSide(aside);
  }
  const total = el("workspace").clientWidth || innerWidth;
  aside.style.width = `${splitWidth(threadSide.width || Math.round(total * 0.46), total)}px`;
  const top = aside.querySelector<HTMLElement>(".ts-top")!, head = threadSideHeadHTML(fix, view!.list);
  if (top.dataset.html !== head) { top.innerHTML = head; top.dataset.html = head; }
  const chat = view!.chat && view!.chat.of === fix.id ? view!.chat : null;
  const form = aside.querySelector<HTMLFormElement>("#ts-composer")!, working = Boolean(chat?.activeTurnId);
  form.classList.toggle("working", working);
  form.classList.toggle("stopping", working && !form.classList.contains("has-draft"));
  form.querySelector("textarea")!.placeholder = working ? "Steer it while it works…" : "Tell this thread something…";
  form.querySelector(".send")!.setAttribute("aria-label", form.classList.contains("stopping") ? "Stop this thread" : "Send to this thread");
  const conv = aside.querySelector<HTMLElement>(".ts-conv")!, turns = aside.querySelector<HTMLElement>(".ts-turns")!;
  const atEnd = conv.scrollHeight - conv.scrollTop - conv.clientHeight < 40;
  const shared = JSON.stringify([view!.list.map((item) => [item.id, item.status]), chat?.activeTurnId ?? null, [...stepsOpen], [...stepOpen], stepResultsVersion, [...detailsOpen], [...expanded]]);
  let moved = false;
  if (!chat) {
    if (!turns.firstElementChild?.classList.contains("ts-empty")) { turns.innerHTML = `<p class="ts-empty">Opening the thread…</p>`; threadSide.turns.clear(); }
  } else {
    turns.querySelector(".ts-empty")?.remove();
    const keep = new Set<string>();
    asThread(() => chat.runs.forEach((run, index) => {
      keep.add(run.id);
      let saved = threadSide.turns.get(run.id);
      if (!saved) {
        const node = document.createElement("article");
        node.className = "turn";
        turns.append(node);
        saved = { node, run: null, signature: "" };
        threadSide.turns.set(run.id, saved);
      }
      if (saved.run === run && saved.signature === shared) return;
      saved.node.innerHTML = runHTML(run, index);
      for (const slot of saved.node.querySelectorAll<HTMLElement>("[data-entry]")) {
        const entry = run.entries.find((item) => item.id === Number(slot.dataset.entry));
        if (entry?.type === "assistant") slot.innerHTML = markdown(splitNextPrompt(entry.raw).text);
      }
      saved.run = run; saved.signature = shared; moved = true;
    }));
    for (const [id, saved] of threadSide.turns) if (!keep.has(id)) { saved.node.remove(); threadSide.turns.delete(id); moved = true; }
  }
  const last = chat?.runs.at(-1);
  if (last) asThread(() => workingLine(threadSide.working!, last));
  else threadSide.working!.update(null);
  if (moved && atEnd) conv.scrollTop = conv.scrollHeight;
  // An approval answers here; a question comes to the chat on the left.
  const asks = (chat?.approvals ?? []).map((approval) => {
    const argv = approval.name === "run_command" ? (Array.isArray(approval.input?.argv) ? approval.input.argv.map(String) : typeof approval.input?.command === "string" ? approval.input.command : null) : null;
    const command = argv === null ? "" : typeof argv === "string" ? argv : argv.join(" "), whole = argv !== null && (command.length > 32 || command.includes("\n")) ? commandLines(argv) : null;
    return `<div class="ts-ask"><span class="from">Before it goes on</span><span class="what">${h(whole ? `Run ${whole.words}` : command ? `Run ${command}` : approval.summary || approval.name)}</span><span class="acts">${btn("thread-approve", "Allow once", { id: approval.id }, "primary")}${btn("thread-approve", "Deny", { id: approval.id, decision: "deny" })}</span>${whole ? wholeCommand(whole.lines) : ""}</div>`;
  }).join("");
  const askHost = aside.querySelector<HTMLElement>(".ts-asks")!;
  if (askHost.dataset.html !== asks) { askHost.innerHTML = asks; askHost.dataset.html = asks; }
}
/// The line between the chat and the thread moves either way; the width is kept.
function gripThreadSide(aside: HTMLElement) {
  const grip = aside.querySelector<HTMLElement>(".ts-grip")!;
  grip.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    grip.setPointerCapture(event.pointerId);
    aside.classList.add("resizing");
    const right = el("workspace").getBoundingClientRect().right, total = el("workspace").clientWidth;
    const move = (e: PointerEvent) => { threadSide.width = splitWidth(right - e.clientX, total); aside.style.width = `${threadSide.width}px`; };
    const up = () => {
      grip.removeEventListener("pointermove", move); aside.classList.remove("resizing");
      try { localStorage.setItem("demesne-thread-side", String(threadSide.width)); } catch {}
    };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", up, { once: true });
    grip.addEventListener("pointercancel", up, { once: true });
  });
}
function sendToThread(form: HTMLFormElement, stop = false) {
  const input = form.querySelector("textarea")!, text = input.value.trim();
  if (!text) { if (stop && form.classList.contains("working")) void api("thread-cancel", {}).catch((error) => notice(error instanceof Error ? error.message : String(error))); return; }
  input.value = "";
  form.classList.remove("has-draft");
  form.classList.toggle("stopping", form.classList.contains("working"));
  void api("thread-send", { text }).catch((error) => { input.value = text; form.classList.add("has-draft"); notice(error instanceof Error ? error.message : String(error)); });
}
document.addEventListener("submit", (event) => {
  const form = (event.target as Element).closest?.<HTMLFormElement>("[data-thread-form]");
  if (!form) return;
  event.preventDefault();
  sendToThread(form, Boolean((event as SubmitEvent).submitter));
});
document.addEventListener("input", (event) => {
  const input = (event.target as Element).closest?.<HTMLTextAreaElement>("[data-thread-form] textarea"), form = input?.form;
  if (!form) return;
  form.classList.toggle("has-draft", Boolean(input!.value.trim()));
  form.classList.toggle("stopping", form.classList.contains("working") && !form.classList.contains("has-draft"));
});
document.addEventListener("keydown", (event) => {
  const input = (event.target as Element).closest?.<HTMLTextAreaElement>("[data-thread-form] textarea");
  if (!input || event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  sendToThread(input.form!);
});
// Esc inside the thread's side puts it away; Esc in the chat keeps its own meanings.
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || el("thread-side").hidden) return;
  if (!(event.target as Element).closest?.("#thread-side")) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  void act(() => api("thread-close", {}));
});
/// Redraws the ribbon in place: the card stays (so it folds and unfolds
/// smoothly), and only the lines that changed are replaced.
function drawThreadsRibbon(host: HTMLElement, html: string) {
  const old = host.firstElementChild;
  if (!old || !html) { host.innerHTML = html; return; }
  const fresh = document.createElement("div");
  fresh.innerHTML = html;
  const next = fresh.firstElementChild!;
  old.className = next.className;
  const oldBar = old.querySelector(".pr-bar")!, bar = next.querySelector(".pr-bar")!;
  for (const name of ["aria-expanded", "aria-label"]) oldBar.setAttribute(name, bar.getAttribute(name) ?? "");
  for (const part of [".pr-name", ".pr-ct", ".tr-lights"]) { const from = oldBar.querySelector(part)!, to = bar.querySelector(part)!; if (from.innerHTML !== to.innerHTML) from.innerHTML = to.innerHTML; }
  old.querySelector(".pr-fold")!.toggleAttribute("inert", next.querySelector(".pr-fold")!.hasAttribute("inert"));
  const oldList = old.querySelector<HTMLElement>(".pr-list")!, list = next.querySelector<HTMLElement>(".pr-list")!;
  const key = (node: Element) => (node as HTMLElement).dataset.thread ?? node.className;
  const before = [...oldList.children], after = [...list.children];
  if (before.length !== after.length || before.some((node, index) => key(node) !== key(after[index]!))) { const top = oldList.scrollTop; oldList.innerHTML = list.innerHTML; oldList.scrollTop = top; return; }
  before.forEach((node, index) => { if (node.outerHTML !== after[index]!.outerHTML) node.replaceWith(after[index]!); });
}
function fillThreadLists() {
  if (!state) return;
  const mine = state.session?.id === state.threads.from;
  for (const slot of document.querySelectorAll<HTMLElement>("#conversation [data-threads]")) {
    let titles: string[] = [];
    try { titles = JSON.parse(slot.dataset.titles ?? "[]"); } catch { /* an empty line */ }
    const html = mine ? threadsBegunHTML(state.threads, titles, Number(slot.dataset.at) || 0) : "";
    if (slot.dataset.html !== html) { slot.innerHTML = html; slot.dataset.html = html; }
  }
}
/// Something just broke in this project: a pill in the project's seat, at
/// the foot of the cards (pass 260 A). The line and its fold stay the place
/// to act; "Show" unfolds them.
let brokeBefore: BrokeSeen | null = null;
function sayBroke(next: Snapshot) {
  const signals = next.breakage.signals;
  const words = brokeNews(brokeBefore, next.workspace, signals);
  brokeBefore = brokeSeen(next.workspace, signals);
  if (!words) return;
  pills.show({ seat: "right", mark: "bang", need: true, words, seconds: 8, action: { label: "Show", run: () => {
    brokeShown = true;
    heroSignature = briefingSignature = "";
    if (inSession()) renderBriefing(); else renderHero();
  } } });
}
function renderState(next: Snapshot) {
  if (state && next.revision < state.revision) return;
  if (!notesLoaded) void loadWaitingNotes();
  if (state?.session?.id !== next.session?.id) {
    thinkingDrag = null;
    modelLevels.clear();
    modelHighlightSignature = "";
    overlaySignature = "";
  }
  const wasStart = !state?.runs.length;
  const editorFocused = document.activeElement === editor;
  state = next;
  if (!newsStarted && !next.setup) { newsStarted = true; if (startNews(localStorage, next.sessions.some((one) => one.turns))) document.dispatchEvent(new CustomEvent("demesne:news")); }
  sayBroke(next);
  if (lastSession !== next.session?.id) {
    swapWaiting(lastSession, next.session?.id ?? "");
    lastSession = next.session?.id ?? "";
    reviewOpen.clear(); reviewFiles.clear(); diffNotes.clear(); noteEditing = null;
    pointed.length = 0;
    if (pointing) { stopPointing(); pointing = null; pointingPage = ""; }
    follow = true;
    overlay = null;
    brokeShown = false;
    unwatchOutput();
    expanded.clear();
    expandedCompactions.clear();
    compactionCard?.remove(); compactionCard = null; compactionCardSignature = "";
    runNodes.forEach((item) => { item.artifacts.dispose(); item.node.remove(); });
    runNodes.clear();
    mountFrom = null; cancelIdleCallback(mountIdle); mountIdle = 0;
    heroSignature = overlaySignature = sidebarSignature = "";
  }
  const question=next.questions.find((q) => !q.open), slot=question ? `${question.id}:${question.answers?.length ?? 0}` : "chat";
  if (slot !== composerSlot) {
    const sameSession=composerSession===(next.session?.id ?? null);
    if(question && composerSlot==="chat" && sameSession) {
      heldChatDraft=editor.value;
      if(heldChatDraft!==next.draft)void api("draft",{text:heldChatDraft}).catch(()=>{});
    }
    const restored=!question && sameSession ? heldChatDraft : null;
    clearTimeout(draftTimer);composerSlot=slot;
    editor.value=question?.draft ?? restored ?? next.draft;
    if(!question || !sameSession)heldChatDraft=null;
    questionDraftVersion=question?.draftVersion ?? 0;
    if (question) {
      const cached=cachedReply(question.id,question.answers?.length ?? 0);
      if(cached && cached.version>questionDraftVersion){editor.value=cached.text;questionDraftVersion=cached.version;}
    }
    lastDraftVersion=next.draftVersion;
  } else if (!question && lastDraftVersion !== next.draftVersion) {
    lastDraftVersion = next.draftVersion;
    // The host clearing the message you sent can land after you began the
    // next one: what you typed since stays (and becomes the draft).
    // So does what you typed before the window had opened its first chat.
    const sameChat = next.session?.id === composerSession || (composerSession === null && draftTypedAt > noChatSince);
    if (!next.draft && editor.value.trim() && draftTypedAt > draftSentAt && sameChat) changedDraft();
    else editor.value = next.draft;
  }
  if (composerSession !== null && !next.session) noChatSince = Date.now();
  composerSession=next.session?.id ?? null;
  applyPalette(next);
  const start = !inSession(next) && !pageOpen;
  el("app").classList.toggle("start", start);
  el("app").classList.toggle("paging", Boolean(pageOpen));
  syncFoundryWide();
  el("app").classList.toggle("settings-on", pageOpen === "settings");
  el("hero").hidden = !start;
  el("conversation").hidden = start || Boolean(pageOpen);
  el("page").hidden = !pageOpen;
  document.querySelectorAll<HTMLElement>('.sidebar-nav [data-action="page-open"]').forEach((button) => {
    const on = JSON.parse(button.dataset.args ?? "{}").page === pageOpen;
    button.classList.toggle("on", on);
    if (on) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current");
  });
  renderPage();
  paintFoundryLine();
  renderAwake();
  renderLastChat();
  if (start) renderHero();
  else if (wasStart || el("composer-slot").parentElement !== el("input-area")) el("input-area").append(el("composer-slot"));
  renderHomeSky(start);
  renderStatus();
  renderConversation();
  renderThreads();
  renderMemoryPill();
  // The assistant's chat has its own empty look.
  el("conversation").classList.toggle("assistant", inAssistant());
  renderComposer();
  renderPlainLine();
  renderApproval();
  renderQuestion();
  renderBriefing();
  renderOverlay();
  renderCompletion();
  renderSetup();
  renderNotifications();
  if (
    !editor.disabled &&
    !overlay &&
    !next.setup &&
    (editorFocused || document.activeElement === document.body)
  )
    editor.focus({ preventScroll: true });
  if (sendWaits && next.session && next.connection === "online" && !next.busy) { sendWaits = false; void act(() => submitText()); }
  const trust = next.untrustedWorkspace;
  const message = trust
    ? `Do you trust the files in ${trust}? Demesne will follow its instructions and may run commands there.`
    // A lost connection is the sidebar's to say (renderOutage).
    : next.outage ? "" : next.error ?? "";
  renderOutage(next);
  const bannerKey = JSON.stringify([message, next.connection, trust]);
  if (bannerKey !== bannerSignature) {
    bannerSignature = bannerKey;
    el("banner").hidden = !message;
    const actions = trust
      ? ` ${btn("trust-workspace", "Trust folder")} ${btn("quit", "Quit")}`
      : "";
    el("banner").innerHTML = `${h(message)}${actions}`;
  }
}
new ResizeObserver(() => renderComposer()).observe(editor);
// A press outside the sheet folds it away.
document.addEventListener("pointerdown", (event) => {
  const target = event.target as Element;
  if (el("briefing-sheet").hidden || target.closest?.("#briefing-sheet")) return;
  closeBriefingCard();
}, true);
document.addEventListener("click", (event) => {
  const summary = (event.target as Element).closest("summary");
  const detail = summary?.parentElement as HTMLDetailsElement | undefined;
  if (detail?.dataset.detail) {
    const id = detail.dataset.detail;
    if (detail.open) {
      detailsOpen.delete(id);
      detailsClosed.add(id);
    } else {
      detailsClosed.delete(id);
      detailsOpen.add(id);
    }
  }
  // A file name in a step previews the file instead of unfolding the step.
  const named = (event.target as Element).closest<HTMLElement>(".tool-row [data-preview-path]");
  if (named) {
    event.preventDefault();
    void act(() => openPreview(named.dataset.previewPath!, named));
    return;
  }
  const target = (event.target as Element).closest<HTMLElement>(
    "[data-action]",
  );
  if (contextCardOpen && !target && !(event.target as Element).closest("#context-card")) {
    contextCardOpen = false;
    renderContextCard();
  }
  if (target) {
    event.preventDefault();
    void act(() =>
      dispatch(
        target.dataset.action!,
        JSON.parse(target.dataset.args ?? "{}"),
        target,
      ),
    );
    return;
  }
  const link = (event.target as Element).closest<HTMLAnchorElement>("a[href]");
  if (link) {
    event.preventDefault();
    void act(() => api("open-link", { url: link.href }));
  }
});
// Clicking another line while writing a note moves straight to it: the
// field keeps focus until the click lands, so the redraw can't swallow it.
document.addEventListener("mousedown", (event) => {
  if (noteEditing && (event.target as Element).closest?.(".rv-l, .rv-note:not(.editing)")) event.preventDefault();
});
document.addEventListener("focusout", (event) => {
  if ((event.target as HTMLElement).id === "rv-note-input" && noteEditing) saveNote();
});
document.addEventListener("input", (event) => {
  const input = event.target as HTMLInputElement;
  if (input.id === "rv-note-input") {
    noteDraft = input.value;
    return;
  }
  if (input === (editor as unknown as HTMLInputElement)) {
    sendWaits = false;
    changedDraft();
    return;
  }
  if (
    input.closest("#overlay") &&
    input.tagName === "INPUT" &&
    overlay &&
    !["rename", "confirm-archive", "confirm-undo"].includes(overlay)
  ) {
    overlayQuery = input.value;
    overlayIndex = 0;
    renderOverlay();
  }
  if (input.closest("#setup")) setupInput(input);
});
/// Dragging the thinking groove: the fill follows the pointer, and letting
/// go settles on the nearest level, with the picker still open. The
/// groove is found again on every move, since the picker may redraw.
let thinkingDrag: { pointer: number; model: string; levels: string[] } | null = null;
const grooveOf = () => el("overlay").querySelector<HTMLElement>(".mp-thinking[data-levels]");
function grooveAt(groove: HTMLElement, x: number, count: number) {
  const box = groove.getBoundingClientRect(), f = Math.max(0, Math.min(1, (x - box.left) / Math.max(1, box.width)));
  return { f, index: Math.max(0, Math.min(count - 1, Math.round(f * count) - 1)) };
}
function paintGroove(groove: HTMLElement, f: number, index: number, levels: string[]) {
  const fill = groove.querySelector<HTMLElement>(".mp-fill"), word = groove.querySelector<HTMLElement>(".mp-level");
  if (fill) fill.style.width = `${Math.max(6, f * 100)}%`;
  groove.querySelectorAll<HTMLElement>(".mp-notch").forEach((notch, k) => notch.classList.toggle("in", ((k + 1) / levels.length) * 100 <= f * 100 + 2));
  if (word && word.textContent !== levelWord(levels[index]!)) word.textContent = levelWord(levels[index]!);
  groove.setAttribute("aria-valuenow", String(index));
  groove.setAttribute("aria-valuetext", levelWord(levels[index]!));
}
document.addEventListener("pointerdown", (event) => {
  const groove = (event.target as Element).closest?.<HTMLElement>("#overlay .mp-thinking[data-levels]");
  if (!groove || event.button !== 0) return;
  event.preventDefault();
  const levels = JSON.parse(groove.dataset.levels ?? "[]") as string[];
  if (!levels.length) return;
  thinkingDrag = { pointer: event.pointerId, model: groove.dataset.model ?? "", levels };
  groove.setPointerCapture(event.pointerId);
  groove.classList.add("drag");
  const { f, index } = grooveAt(groove, event.clientX, levels.length);
  paintGroove(groove, f, index, levels);
});
document.addEventListener("pointermove", (event) => {
  if (!thinkingDrag || event.pointerId !== thinkingDrag.pointer) return;
  const groove = grooveOf();
  if (!groove) return;
  groove.classList.add("drag");
  const { f, index } = grooveAt(groove, event.clientX, thinkingDrag.levels.length);
  paintGroove(groove, f, index, thinkingDrag.levels);
});
const settleGroove = (event: PointerEvent) => {
  if (!thinkingDrag || event.pointerId !== thinkingDrag.pointer) return;
  const drag = thinkingDrag, groove = grooveOf();
  thinkingDrag = null;
  groove?.classList.remove("drag");
  if (groove?.hasPointerCapture(event.pointerId)) groove.releasePointerCapture(event.pointerId);
  // Cancellation must repaint even when the host state hasn't changed.
  if (!groove || overlay !== "models" || groove.dataset.model !== drag.model || event.type === "pointercancel") { overlaySignature = ""; renderOverlay(); return; }
  // The picker stays open: the level is kept for that model, and for the
  // model in use it applies at once.
  const { index } = grooveAt(groove, event.clientX, drag.levels.length), reasoning = drag.levels[index]!;
  modelLevels.set(drag.model, reasoning);
  updateModelHighlight();
  if (state && drag.model === pickerModelId()) void act(() => pickModel({ id: drag.model, reasoning }));
};
document.addEventListener("pointerup", settleGroove);
document.addEventListener("pointercancel", settleGroove);
// Pointing at a model in the picker highlights it, so Thinking is for the
// row you are on.
document.addEventListener("mouseover", (event) => {
  if (overlay !== "models" || thinkingDrag) return;
  const index = Number((event.target as Element).closest?.<HTMLElement>("#overlay .mp-row")?.dataset.index ?? NaN);
  // Off the rows, the card goes; on a model row it opens or follows.
  if (Number.isNaN(index) || overlayRows[index]?.action !== "model") { if (modelCardOpen || modelCardTimer) hideModelCard(); if (Number.isNaN(index)) return; }
  if (index !== overlayIndex) { overlayIndex = index; updateModelHighlight(); }
  if (overlayRows[index]?.action === "model") pointModelCard(index);
});
document.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  void act(async () => {
    if (form.id === "composer") {
      if (pendingQuestion()) await submitText();
      else if (state?.activeTurnId) {
        // The button is Stop only while the box is empty; with words in it, it sends them as Enter does.
        if ((event as SubmitEvent).submitter && !form.classList.contains("has-draft")) await api("cancel");
        else if (state.approvals.length && editor.value.trim()) await denyInstead(editor.value);
        else await submitText();
      } else await submitText();
    }
    if (form.id === "rename-form") {
      await api("rename", {
        title: (form.elements.namedItem("title") as HTMLInputElement).value,
      });
      overlay = null;
      renderOverlay();
    }
    if (form.id === "setup-form") await setupAction({ key: "return" });
  });
});
document.addEventListener(
  "toggle",
  (event) => {
    // A fold's state outlives the next repaint (the guide redraws on every event).
    const detail = event.target as HTMLDetailsElement;
    if (detail.dataset.detail) {
      if (detail.open) { detailsOpen.add(detail.dataset.detail); detailsClosed.delete(detail.dataset.detail); }
      else { detailsOpen.delete(detail.dataset.detail); detailsClosed.add(detail.dataset.detail); }
    }
  },
  true,
);
// Following the newest text is sticky: only the reader scrolling UP stops
// it (wheel, keys, scrollbar), and reaching the bottom by any means resumes
// it. Content growing, wheel ticks that land at the bottom, and the app's own
// jumps to the bottom never turn it off.
let lastStageTop = 0;
el("stage").addEventListener(
  "wheel",
  (event) => {
    if (event.deltaY >= 0 || pageOpen) return;
    follow = false;
  },
  { passive: true },
);
el("stage").addEventListener("scroll", () => {
  const stage = el("stage");
  // Scrolling a page over the chat says nothing about where you were in the chat.
  if (pageOpen) { lastStageTop = stage.scrollTop; return; }
  if (stage.scrollHeight - stage.clientHeight - stage.scrollTop < 48) follow = true;
  else if (stage.scrollTop < lastStageTop - 2) follow = false;
  lastStageTop = stage.scrollTop;
});
// The edge is a timeline: the scrollbar is gone, and pointing at the
// panel's right edge shows the chat's shape on a hairline. Marks are measured
// from the rendered turns; the line repaints when they move or the chat
// scrolls, and only while it shows.
let timeline: Mark[] = [], timelineFrame = 0, timelineHot: Mark | null = null;
function timelineFacts(stage: HTMLElement): TurnFacts[] {
  const base = stage.getBoundingClientRect().top - stage.scrollTop;
  const top = (node: Element | null) => node ? Math.round(node.getBoundingClientRect().top - base) : null;
  return (state?.runs ?? []).flatMap((run) => {
    const node = document.getElementById(`turn-${run.id}`);
    if (!node || !node.isConnected) return [];
    const items = tools(run);
    const edited = [...new Set(items.filter((t) => t.phase === "change" && t.state === "done").flatMap((t) => t.changes?.map((c) => c.path) ?? [String(t.input.path ?? t.detail ?? "")]).filter(Boolean))];
    const check = lastChecks(items).find((t) => t.state === "failed" || t.state === "denied");
    const failed = check ? { name: String(check.detail ?? check.name).replace(/^\$\s*/, ""), at: clock(run.createdAt).slice(0, 5) }
      : run.status === "failed" ? { name: "the turn failed", at: clock(run.createdAt).slice(0, 5) } : null;
    return [{
      ask: run.content, time: clock(run.createdAt).slice(0, 5),
      askTop: top(node.querySelector(".request")), answerTop: top(node.querySelector(".answer")),
      stepsTop: top(node.querySelector(".steps, .step-trail")), receiptTop: top(node.querySelector(".turn-receipt")),
      edited, failed,
    }];
  });
}
function paintTimeline() {
  timelineFrame = 0;
  const line = el("timeline"), stage = el("stage"), conversation = el("conversation");
  const long = Boolean(state) && !conversation.hidden && stage.scrollHeight > stage.clientHeight + 40;
  line.hidden = !long;
  if (!long) { timeline = []; return; }
  // Only what moved is written, so a scroll doesn't make the browser work
  // out styles twice in one frame.
  const set = (node: HTMLElement, name: "top" | "height", value: string) => { if (node.style[name] !== value) node.style[name] = value; };
  set(line, "top", `${stage.offsetTop + 14}px`);
  set(line, "height", `${Math.max(0, stage.clientHeight - 28)}px`);
  const view = line.querySelector<HTMLElement>(".tl-view")!;
  set(view, "top", `${((stage.scrollTop / stage.scrollHeight) * 100).toFixed(2)}%`);
  set(view, "height", `${((stage.clientHeight / stage.scrollHeight) * 100).toFixed(2)}%`);
  if (!line.classList.contains("on")) return;
  timeline = timelineMarks(timelineFacts(stage), stage.scrollHeight);
  line.querySelector(".tl-marks")!.innerHTML = timeline.map((mark) =>
    `<i class="tl-m ${mark.kind}${mark === timelineHot || (timelineHot && mark.top === timelineHot.top && mark.kind === timelineHot.kind) ? " hot" : ""}" style="top:${(mark.at * 100).toFixed(2)}%"></i>`).join("");
}
const repaintTimeline = () => { if (!timelineFrame) timelineFrame = requestAnimationFrame(paintTimeline); };
function timelineAt(event: PointerEvent | MouseEvent): Mark | null {
  const line = el("timeline"), box = line.getBoundingClientRect();
  if (!box.height) return null;
  return markNear(timeline, (event.clientY - box.top) / box.height, 10 / box.height);
}
function showTimelineLabel(mark: Mark | null) {
  timelineHot = mark;
  const line = el("timeline"), label = line.querySelector<HTMLElement>(".tl-label")!;
  label.hidden = !mark;
  if (mark) {
    label.innerHTML = `${h(mark.label)}${mark.meta ? ` <span>· ${h(mark.meta)}</span>` : ""}`;
    label.style.top = `${(mark.at * 100).toFixed(2)}%`;
  }
  for (const node of line.querySelectorAll<HTMLElement>(".tl-m")) node.classList.remove("hot");
  if (mark) line.querySelectorAll<HTMLElement>(".tl-m")[timeline.indexOf(mark)]?.classList.add("hot");
}
el("timeline").addEventListener("pointerenter", () => { el("timeline").classList.add("on"); paintTimeline(); });
el("timeline").addEventListener("pointerleave", () => { el("timeline").classList.remove("on"); showTimelineLabel(null); });
el("timeline").addEventListener("pointermove", (event) => { const mark = timelineAt(event); if (mark !== timelineHot) showTimelineLabel(mark); });
el("timeline").addEventListener("click", (event) => {
  const stage = el("stage"), line = el("timeline"), box = line.getBoundingClientRect();
  const mark = timelineAt(event);
  // A mark goes to its place; anywhere else on the line goes to that point.
  const top = mark ? mark.top - 18 : ((event.clientY - box.top) / box.height) * stage.scrollHeight - stage.clientHeight / 2;
  follow = false;
  stage.scrollTo({ top: Math.max(0, top), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
});
el("stage").addEventListener("scroll", repaintTimeline, { passive: true });
new ResizeObserver(repaintTimeline).observe(el("conversation"));
new ResizeObserver(repaintTimeline).observe(el("stage"));
document.addEventListener("demesne:open-settings", () => {
  if (state && !state.setup) openPage("settings");
});
// Images reach the composer by +, paste or a drop anywhere in the window.
el<HTMLInputElement>("attach-input").addEventListener("change", (event) => {
  const input = event.target as HTMLInputElement, files = [...input.files ?? []];
  input.value = "";
  if (files.length) void act(() => attachFiles(files));
});
editor.addEventListener("paste", (event) => {
  const text = event.clipboardData?.getData("text/plain") ?? "";
  if (!event.clipboardData?.files.length && foldsUp(text)) {
    event.preventDefault();
    pastes.push({ id: crypto.randomUUID(), text });
    renderComposer();
    return;
  }
  const files = [...event.clipboardData?.files ?? []].filter((file) => file.type.startsWith("image/"));
  if (!files.length || !state?.session) return;
  event.preventDefault();
  void act(() => attachFiles(files));
});
let dragDepth = 0;
const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") === true;
/// Files, folders and links can be dropped on the Sources line (pass 204).
const carriesSource = (event: DragEvent) => carriesFiles(event) || event.dataTransfer?.types.includes("text/uri-list") === true;
const onSourceLine = (event: DragEvent) => event.target instanceof Element && Boolean(event.target.closest("[data-source-drop]"));
const dragging = (on: boolean) => {
  if (sourceView.dragging === on) return;
  sourceView.dragging = on;
  renderCards();
};
document.addEventListener("dragenter", (event) => {
  if (!carriesSource(event) || !state?.session) return;
  dragDepth++;
  dragging(true);
  // On Foundry (step 6) a picture goes on a mockup, as a note that carries it.
  if (carriesFiles(event)) { const zone = el("drop-zone"); zone.textContent = pageOpen === "foundry" ? "Drop a picture on a mockup to use it there" : "Drop files to attach"; zone.hidden = false; }
});
document.addEventListener("dragleave", (event) => {
  if (!carriesSource(event)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) { el("drop-zone").hidden = true; dragging(false); }
});
document.addEventListener("dragover", (event) => {
  if (!carriesSource(event)) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = onSourceLine(event) || carriesFiles(event) ? "copy" : "none";
});
// The Sources field: Return keeps the link, Escape closes it.
document.addEventListener("input", (event) => {
  if (event.target instanceof HTMLInputElement && event.target.classList.contains("src-input")) sourceText = event.target.value;
});
document.addEventListener("keydown", (event) => {
  if (!(event.target instanceof HTMLInputElement) || !event.target.classList.contains("src-input") || event.isComposing) return;
  if (event.key === "Escape") {
    event.preventDefault(); event.stopPropagation();
    sourceView.field = false; sourceView.error = undefined; sourceText = "";
    renderCards();
    return;
  }
  if (event.key !== "Enter") return;
  event.preventDefault(); event.stopPropagation();
  const asked = fieldLink(sourceText);
  if ("error" in asked) { sourceView.error = asked.error; sourceFocus = true; renderCards(); return; }
  void keepSource({ url: asked.url }).catch((error: unknown) => { sourceView.error = errorWords(error); sourceFocus = true; renderCards(); });
}, true);
document.addEventListener("dragend", () => { dragDepth = 0; el("drop-zone").hidden = true; dragging(false); });
document.addEventListener("drop", (event) => {
  if (!carriesSource(event)) return;
  event.preventDefault();
  const kept = onSourceLine(event);
  dragDepth = 0;
  el("drop-zone").hidden = true;
  dragging(false);
  if (!state?.session) return;
  if (kept) { void act(() => dropSources(event)); return; }
  const files = [...event.dataTransfer?.files ?? []];
  if (files.length) void act(() => attachFiles(files));
});
// Enter before the app has answered at all: the message waits for its chat and goes then.
editor.addEventListener("keydown", (event) => {
  if (state || event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  sendWaits = Boolean(editor.value.trim());
});
document.addEventListener("keydown", (event) => {
  if (!state || event.isComposing) return;
  if (pointing && event.key === "Escape") {
    event.preventDefault();
    stopPointing();
    return;
  }
  // ⌘F and ⌘G while you are in the chat's browser (its bar, the find field): find on its page.
  if ((event.metaKey || event.ctrlKey) && !event.altKey && event.target instanceof Element && event.target.closest("#browser-split")) {
    const pressed = event.key.toLowerCase();
    if (pressed === "f" && !event.shiftKey) { event.preventDefault(); openFind(); return; }
    if (pressed === "g" && split.find.open) { event.preventDefault(); void findOnPage(true, event.shiftKey); return; }
    // ⌘T in the browser is a new browser tab, not a new chat.
    if (pressed === "t" && !event.shiftKey) { event.preventDefault(); void openSplitYourself(true); return; }
  }
  // ⌘L: the chat's browser, opened by you, at its address bar (pass 289).
  if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "l" && state.session && inSession() && !pageOpen) {
    event.preventDefault();
    void openSplitYourself(false);
    return;
  }
  const field =
    event.target instanceof HTMLInputElement ||
    event.target instanceof HTMLTextAreaElement;
  const key = event.key.toLowerCase(),
    ctrl = event.ctrlKey || event.metaKey;
  // Native details and buttons keep Enter and Space.
  if (!ctrl && !event.altKey && (key === "enter" || key === " ") && event.target instanceof Element) {
    const control = event.target.closest<HTMLElement>(".approval-row button");
    if (control) { event.preventDefault(); control.click(); return; }
  }
  const run = (task: () => Promise<unknown> | void) => {
    event.preventDefault();
    void act(async () => task());
  };
  if (state.setup) {
    handleSetupKey(event);
    return;
  }
  if (key === "escape" && !ctrl && pageOpen === "settings" && (settingsUi.query || settingsUi.fold) && (!field || (event.target as HTMLElement).id === "settings-search")) {
    event.preventDefault();
    if (settingsUi.query) settingsSection(settingsUi.section);
    else { settingsUi.fold = ""; renderPage(); }
    return;
  }
  // Esc over a picture or a story on Today closes that, not the page.
  if (key === "escape" && pageOpen === "today" && (event.defaultPrevented || todayUi.zoom || todayUi.story)) return;
  // Esc while finding a mockup on Foundry clears the name, not the page.
  if (key === "escape" && pageOpen === "foundry" && event.defaultPrevented) return;
  if (key === "escape" && !ctrl && pageOpen && (!field || (event.target as HTMLElement).id === "settings-search")) {
    event.preventDefault();
    openPage("");
    return;
  }
  // ↑↓ step through Settings' sections while no field has the keyboard.
  if (pageOpen === "settings" && !field && !ctrl && !event.altKey && (key === "arrowdown" || key === "arrowup")) {
    event.preventDefault();
    const at = SETTINGS_ORDER.indexOf(settingsUi.section);
    settingsSection(SETTINGS_ORDER[(at + (key === "arrowdown" ? 1 : -1) + SETTINGS_ORDER.length) % SETTINGS_ORDER.length]!);
    document.querySelector<HTMLElement>("#settings-nav .st-nav.on")?.focus({ preventScroll: true });
    return;
  }
  // 1, 2, 3… pick the model's suggested answers while nothing is typed.
  if (!ctrl && !event.altKey && /^[1-9]$/.test(key) && (!field || (event.target === editor && !editor.value))) {
    const cards = document.querySelectorAll<HTMLElement>(".ask-card"), card = cards[cards.length - 1];
    const choice = card?.querySelectorAll<HTMLElement>(".ask-choice:not(.ask-decide)")[Number(key) - 1];
    if (choice) { event.preventDefault(); choice.click(); return; }
  }
  if ((event.target as HTMLElement).id === "rv-note-input" && (key === "enter" || key === "escape")) {
    event.preventDefault();
    saveNote(key === "enter");
    editor.focus({ preventScroll: true });
    return;
  }
  if (key === "escape") {
    run(() => {
      if (contextCardOpen) {
        contextCardOpen = false;
        renderContextCard();
        return;
      }
      if (closeBriefingCard()) return;
      if (overlay) {
        overlay = null;
        renderOverlay();
        editor.focus();
        return;
      }
      if (!el("completion").hidden) {
        completionDismissed = true;
        renderCompletion();
        return;
      }
      if (state!.approvals.length && !pendingQuestion())
        return api("permission", { id: state!.approvals[0]!.id, decision: "deny" });
      if (state!.activeTurnId) {
        if (Date.now() < stopArmed) {
          stopArmed = 0;
          return api("cancel");
        }
        stopArmed = Date.now() + 1500;
        renderComposer();
        setTimeout(renderComposer, 1510);
      }
    });
    return;
  }
  // ⌘K is Search in the sidebar: the list narrows as you type.
  if (ctrl && key === "k") {
    event.preventDefault();
    const search = document.getElementById("sidebar-search") as HTMLInputElement | null;
    if (document.getElementById("desktop-shell")?.classList.contains("sidebar-collapsed")) document.getElementById("desktop-toggle-sidebar")?.click();
    search?.focus();
    search?.select();
    return;
  }
  // The tabs: Ctrl+Tab and Ctrl+Shift+Tab step through them, ⌘1–⌘8 go to
  // one and ⌘9 to the last, ⌘T opens a new chat, ⌘W closes the tab (the
  // Mac's comes from its menu), ⌘⇧T reopens it, and ⌘⇧A goes to the chat
  // that needs you.
  if (event.ctrlKey && !event.metaKey && !event.altKey && key === "tab") {
    event.preventDefault();
    const id = tabs.step(state.session?.id, event.shiftKey ? -1 : 1);
    if (id && (id !== state.session?.id || pageOpen || !inSession() || inAssistant())) run(() => goChat(id));
    return;
  }
  if (ctrl && !event.altKey && !event.shiftKey && /^[1-9]$/.test(key)) {
    event.preventDefault();
    const id = key === "9" ? tabs.ids.at(-1) : tabs.ids[Number(key) - 1];
    if (id && (id !== state.session?.id || pageOpen || !inSession() || inAssistant())) run(() => goChat(id));
    return;
  }
  if (ctrl && !event.altKey && key === "t") {
    event.preventDefault();
    run(() => event.shiftKey ? reopenTab() : dispatch("new-session", {}));
    return;
  }
  if (ctrl && !event.altKey && !event.shiftKey && key === "w") {
    event.preventDefault();
    document.dispatchEvent(new Event("demesne:close-tab"));
    return;
  }
  if (ctrl && event.shiftKey && !event.altKey && key === "a") {
    event.preventDefault();
    const call = waitingElsewhere();
    if (call) run(() => goChat(call.id));
    return;
  }
  if (ctrl && !event.shiftKey && !event.altKey && key === "z" && !field && pendingDeletes.size) {
    event.preventDefault();
    undoDelete();
    return;
  }
  if (ctrl && key === "g") {
    run(() => dispatch("follow", {}));
    return;
  }
  // ⌥P unfolds Home's where word; in its row ←→ move, Esc folds.
  if (event.altKey && !ctrl && event.code === "KeyP" && !inSession()) {
    event.preventDefault();
    toggleWhere(whereOpen === "home" ? null : "home");
    return;
  }
  const option = event.target instanceof Element ? event.target.closest<HTMLElement>(".where-opt") : null;
  if (option && (key === "arrowleft" || key === "arrowright")) {
    event.preventDefault();
    const options = [...option.parentElement!.querySelectorAll<HTMLElement>(".where-opt")], at = options.indexOf(option);
    options[(at + (key === "arrowleft" ? -1 : 1) + options.length) % options.length]?.focus({ preventScroll: true });
    return;
  }

  if (state.approvals.length && !field && !ctrl && !event.altKey) {
    const choice = {
      y: "allow_once",
      n: "deny",
      a: "allow_session",
      s: "allow_always",
    }[key];
    if (choice) {
      run(() =>
        api("permission", { id: state!.approvals[0]!.id, decision: choice }),
      );
      return;
    }
  }
  if (overlay) {
    // 1–9 pick from the model picker's short list; → opens a tool, ← shuts it.
    if (overlay === "models" && !overlayQuery && !ctrl && !event.altKey) {
      const short = overlayRows.filter((row) => row.kind === "short").length;
      const pick = /^[1-9]$/.test(key) ? Number(key) - 1 : -1;
      if (pick >= 0 && pick < short) {
        event.preventDefault();
        run(() => dispatch("choose-row", { index: pick }));
        return;
      }
      if (key === "arrowright" && overlayRows[overlayIndex]?.kind === "tool") {
        event.preventDefault();
        run(() => dispatch("choose-row", { index: overlayIndex, open: true, step: true }));
        return;
      }
      if (key === "arrowleft" && overlayRows[overlayIndex]?.kind === "tool" && modelsOpen === overlayRows[overlayIndex]!.group) {
        event.preventDefault();
        run(() => dispatch("choose-row", { index: overlayIndex }));
        return;
      }
    }
    // ←→ choose the highlighted model's thinking level (while the filter is
    // empty; with text they move the caret).
    if (overlay === "models" && (key === "arrowleft" || key === "arrowright") && !overlayQuery) {
      const row = overlayRows[overlayIndex];
      const model = row?.action === "model" ? models.find((item) => item.id === row.data.id) : undefined;
      const levels = model?.reasoningLevels;
      if (model && levels?.length) {
        event.preventDefault();
        const at = Math.max(0, levels.indexOf(modelLevel(model) ?? levels[0]!));
        const reasoning = levels[Math.max(0, Math.min(levels.length - 1, at + (key === "arrowright" ? 1 : -1)))]!;
        modelLevels.set(model.id, reasoning);
        updateModelHighlight();
        if (model.id === pickerModelId()) void act(() => pickModel({ id: model.id, reasoning }));
        return;
      }
    }
    // While searching models, ↑↓ and Enter work on the matches, not the
    // short list above them.
    if (overlay === "models" && overlayQuery && (key === "arrowdown" || key === "arrowup" || key === "enter")) {
      const matches = overlayRows.flatMap((row, index) => row.kind === "rest" && row.action === "model" ? [index] : []);
      event.preventDefault();
      if (!matches.length) return;
      if (key === "enter") {
        run(() => dispatch("choose-row", { index: matches.includes(overlayIndex) ? overlayIndex : matches[0]! }));
        return;
      }
      const at = matches.indexOf(overlayIndex);
      overlayIndex = matches[at < 0 ? 0 : (at + (key === "arrowdown" ? 1 : -1) + matches.length) % matches.length]!;
      renderOverlay();
      return;
    }
    if (key === "arrowdown" || key === "arrowup") {
      run(() => {
        overlayIndex =
          (overlayIndex + (key === "arrowdown" ? 1 : -1) + overlayRows.length) %
          Math.max(1, overlayRows.length);
        renderOverlay();
        el("overlay")
          .querySelector(".selected")
          ?.scrollIntoView({ block: "nearest" });
      });
      return;
    }
    if (key === "enter" && overlayRows.length) {
      run(() => dispatch("choose-row", { index: overlayIndex }));
      return;
    }
    if (key === "enter" && event.target instanceof HTMLInputElement) {
      const form = event.target.form;
      if (form) run(() => form.requestSubmit());
    }
    return;
  }
  if (event.target === editor && !el("completion").hidden && !ctrl && !event.altKey && !event.shiftKey) {
    if (key === "arrowdown" || key === "arrowup") {
      run(() => {
        completionIndex =
          (completionIndex +
            (key === "arrowdown" ? 1 : -1) +
            completionItems.length) %
          completionItems.length;
        renderCompletion();
      });
      return;
    }
    if (key === "tab" || key === "enter") {
      run(() =>
        key === "tab" && completionItems[completionIndex]?.kind === "command"
          ? setDraft(`${completionItems[completionIndex]!.value} `)
          : chooseCompletion(),
      );
      return;
    }
  }
  // Recall without sending or replacing a draft; completion menus above keep ↑.
  if (event.target === editor && key === "arrowup" && !ctrl && !event.altKey && !event.shiftKey
    && !pageOpen && !editor.value && !pendingQuestion() && !state.approvals.length) {
    const prompt = lastPrompt(state.runs);
    if (prompt) { event.preventDefault(); setDraft(prompt); }
    return;
  }
  if (event.code === "KeyM" && event.altKey && !ctrl && !event.shiftKey && event.target === editor) {
    run(() => cycleMode());
    return;
  }
  if (event.target === editor && key === "enter" && !event.shiftKey) {
    // During an approval Enter allows; with text it denies and says why.
    const approval = !pendingQuestion() ? state.approvals[0] : undefined;
    if (approval) run(() => (editor.value.trim() ? denyInstead(editor.value) : api("permission", browserSiteAsk(approval) ? { id: approval.id, decision: "allow_session", scope: "any_site" } : { id: approval.id, decision: approval.overlap ? "deny" : habitual(approval) ? "allow_always" : "allow_once" })));
    else run(() => submitText(editor.value, event.altKey));
    event.preventDefault();
    return;
  }
  if (
    (key === "tab" && !event.altKey || key === "arrowright" && event.altKey) && !ctrl &&
    !event.shiftKey &&
    event.target === editor &&
    !editor.value && !pendingQuestion() && !state.approvals.length
  ) {
    // Tab (or Alt+→) takes the suggested prompt shown in the empty composer.
    // With nothing suggested, Tab still moves focus as usual.
    const suggestion = nextSuggestion();
    if (suggestion) run(() => setDraft(suggestion));
    return;
  }
  if (key === "enter" && event.target instanceof HTMLInputElement) {
    const form = event.target.form;
    if (form) {
      run(() => form.requestSubmit());
      return;
    }
  }
});
window.demesneInspect = () => ({
  // What the host last published: the session, its turn, queue and draft.
  host: { session: state?.session?.id, active: state?.activeTurnId, busy: state?.busy, queue: state?.queue, draft: state?.draft, questionDraft: state?.questions[0]?.draft, restored: state?.restored, connection: state?.connection, notice: (() => { const notice = document.getElementById("notice"); return !notice || notice.hidden ? "" : notice.textContent; })(), requests: recentRequests.map((entry) => `${entry.method} ${entry.outcome}`) },
  // Whether the conversation follows new text, and where it is scrolled.
  stage: { follow, top: Math.round(el("stage").scrollTop), bottom: Math.round(el("stage").scrollHeight - el("stage").clientHeight) },
  selection: getSelection()?.toString() ?? "",
  requests: [...document.querySelectorAll<HTMLElement>(".request .text")].map((e) => { const r = e.getBoundingClientRect(); return { text: e.textContent, x: r.x, y: r.y, width: r.width, height: r.height }; }),
  controls: [
    ...document.querySelectorAll<HTMLElement>(
      "button,input,textarea,summary",
    ),
  ]
    .filter(
      (e) =>
        e.getBoundingClientRect().width > 0 &&
        e.getBoundingClientRect().height > 0,
    )
    .map((e) => {
      const r = e.getBoundingClientRect();
      return {
        tag: e.tagName,
        id: e.id,
        value:
          e instanceof HTMLInputElement && e.type === "password" ? "[redacted]"
            : e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement ? e.value : undefined,
        hit: (() => {
          const top = document.elementFromPoint(
            r.x + r.width / 2,
            r.y + r.height / 2,
          );
          return top === e || Boolean(top && e.contains(top));
        })(),

        name: e.getAttribute("name"),
        disabled: e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement || e instanceof HTMLButtonElement ? e.disabled : undefined,
        placeholder: e.getAttribute("placeholder") ?? undefined,
        label:
          e.innerText ||
          e.getAttribute("aria-label") ||
          e.getAttribute("placeholder"),
        action:
          e.dataset.action ??
          (e.dataset.fileAction ? `file-${e.dataset.fileAction}` : undefined),
        args: e.dataset.args,
        x: r.x + r.width / 2,
        y: r.y + r.height / 2,
        width: r.width,
        height: r.height,
      };
    }),
  processes: state?.processes.map((c) => ({
    id: c.id,
    status: c.status,
    freshness: c.freshness,
    check: c.check,
    background: c.background,
    stdout: c.stdout.slice(-2000),
    stderr: c.stderr.slice(-1000),
  })),
  openSteps: [...stepOpen],
  connection: state?.connection,
  theme: state?.theme,
  sessionId: state?.session?.id,
  activeTurnId: state?.activeTurnId,
  runs: state?.runs.map((run) => ({
    id: run.id,
    status: run.status,
    entries: run.entries.length,
  })),
  approvals: state?.approvals.length,
  autoApprove: state?.session?.autoApprove === true,
  mode: currentMode(),
  approvalText: el("approval").innerText,
  approvalDetailsOpen: !(el("approval").querySelector<HTMLElement>(".approval-fold")?.hidden ?? true),
  questions: state?.questions.length,
  queue: state?.queue,
  overlay,
  setup: state?.setup,
  cleanup: state?.cleanup,
  breakage: state?.breakage,
  assets: [...document.images].map((img) => ({
    src: img.getAttribute("src")?.startsWith("data:")
      ? "inline-image"
      : img.getAttribute("src"),
    naturalWidth: img.naturalWidth,
    naturalHeight: img.naturalHeight,
    width: img.width,
    height: img.height,
    visible: Boolean(img.getBoundingClientRect().width),
  })),
  text: document.body.innerText,
});
const stateReceiver = new StateReceiver();
let resyncing = false;
function resyncState() {
  if (resyncing) return;
  resyncing = true;
  let received = false;
  void window.demesne
    .request<Snapshot>("bootstrap")
    .then((snapshot) => {
      received = true;
      const next = stateReceiver.seed(snapshot);
      if (next) renderState(next);
    })
    .catch(fail)
    .finally(() => {
      resyncing = false;
      if (received && stateReceiver.needsReset) resyncState();
    });
}
// Updates arrive up to 40 times a second while a turn streams: the window
// draws the newest once per frame, so typing and clicks get the time between
// (a hidden window, which gets no frames, still draws within 100ms).
// A slow computer (Low Power Mode) paces itself: once redraws take long, the
// next waits three times as long as the last took (50 to 100ms, so 10 to 20
// redraws a second), leaving the time between for typing, scrolling and clicks.
let pendingState: Snapshot | null = null, stateFrame = 0, stateTimer: ReturnType<typeof setTimeout> | undefined;
let drawnAt = 0, drawCost = 0;
const SLOW_DRAW = 8;
function drawPendingState() {
  cancelAnimationFrame(stateFrame); clearTimeout(stateTimer); stateFrame = 0; stateTimer = undefined;
  const next = pendingState; pendingState = null;
  if (!next) return;
  const start = performance.now();
  renderState(next);
  drawnAt = performance.now();
  // Smoothed, so one slow redraw (a chat opening) doesn't hold back the next ones for long.
  drawCost = drawCost * .6 + (drawnAt - start) * .4;
}
function redrawGap(cost: number): number { return cost < SLOW_DRAW ? 0 : Math.min(100, Math.max(50, cost * 3)); }
function scheduleDraw() {
  if (stateFrame || stateTimer) return;
  const wait = drawnAt + redrawGap(drawCost) - performance.now();
  const frame = () => { stateTimer = undefined; stateFrame = requestAnimationFrame(drawPendingState); stateTimer = setTimeout(drawPendingState, 100); };
  if (wait > 4) stateTimer = setTimeout(frame, wait); else frame();
}
window.demesne.subscribe((update) => {
  const next = stateReceiver.apply(update);
  if (next) { pendingState = next; scheduleDraw(); }
  if (stateReceiver.needsReset) resyncState();
});
void window.demesne
  .request<Snapshot>("bootstrap")
  .then((snapshot) => {
    performance.mark("demesne-chat");
    const next = stateReceiver.seed(snapshot);
    if (next) renderState(next);
    if (stateReceiver.needsReset) resyncState();
    editor.focus({ preventScroll: true });
    window.demesne.ready();
  })
  .catch((error) => {
    fail(error);
    window.demesne.ready();
  });
// Spinners and thinking sub-agents' phrases advance in place; the DOM (and
// so the terminal's tiles) only changes when a glyph or phrase does.
// One frame loop draws every cube mark, and only while a cube moves. It runs
// only while marks are on the page (each new one wakes it): a loop that never
// stops keeps the window drawing frames when nothing changes.
function wakeCubes() { if (!cubeFrame) cubeFrame = requestAnimationFrame(drawCubes); }
let cubeDrawn = 0;
function drawCubes(now: number) {
  cubeFrame = 0;
  if (!cubeMarks.length || reducedMotion()) return;
  cubeFrame = requestAnimationFrame(drawCubes);
  const marks = [...cubeMarks];
  // 30 frames a second is plenty for a mark this small; a 120Hz screen
  // otherwise rebuilds its picture 120 times a second. A slow computer
  // (redraws taking long, see drawCost) turns it at 8 a second instead:
  // each frame rebuilds the mark's drawing, which then has to be laid out.
  if (now - cubeDrawn < (drawCost >= SLOW_DRAW ? 125 : 33)) return;
  cube = advance(cube, now);
  if (!moving(cube, now) && marks[0]!.dataset.at === String(cube.beatAt)) return;
  cubeDrawn = now;
  const frame = cubeSvg(cube, now);
  for (const mark of marks) { mark.innerHTML = frame; mark.dataset.at = String(cube.beatAt); }
}
// A working sub-agent's saying changes in place, without repainting the guide.
setInterval(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const span of document.querySelectorAll<HTMLElement>("[data-subagent-phrase]")) {
    const next = subagentPhrase(Number(span.dataset.slot), Date.now(), span.dataset.model ?? "");
    if (span.textContent !== next) span.textContent = next;
  }
}, 300);
setInterval(() => {
  if (state?.activeTurnId) renderStatus();
  for (const span of document.querySelectorAll<HTMLElement>("[data-since]")) {
    const next = elapsed(span.dataset.since!);
    if (span.textContent !== next) span.textContent = next;
  }
  if (state?.setup?.step === "auth") updateSetupTimer();
}, 1000);

let setupSignature = "",
  setupTimer: ReturnType<typeof setTimeout> | undefined;
const setupRoot = document.createElement("section");
setupRoot.id = "setup";
setupRoot.hidden = true;
el("app").append(setupRoot);
async function setupAction(args: Record<string, unknown>) {
  clearTimeout(setupTimer);
  await api("setup-action", args);
}
function setupInput(input: HTMLInputElement) {
  clearTimeout(setupTimer);
  const field = input.name,
    value = input.value;
  setupTimer = setTimeout(
    () => void act(() => setupAction({ field, value })),
    40,
  );
}
function updateSetupTimer() {
  const auth = state?.setup?.auth,
    element = document.getElementById("auth-timer");
  if (element && auth?.expiresAt) {
    const seconds = Math.max(
      0,
      Math.ceil((auth.expiresAt - Date.now()) / 1000),
    );
    element.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} remaining`;
  }
}
function handleSetupKey(event: KeyboardEvent) {
  const names: Record<string, string> = {
    ArrowUp: "up",
    ArrowDown: "down",
    Enter: "return",
    Escape: "escape",
    Backspace: "backspace",
  };
  const field = event.target instanceof HTMLInputElement;
  if (field && !["Enter", "Escape"].includes(event.key)) return;
  const name = names[event.key] ?? event.key.toLowerCase();
  if (
    ![
      "up",
      "down",
      "return",
      "escape",
      "backspace",
      "r",
      "c",
      "o",
      "e",
      "q",
      "s",
    ].includes(name)
  )
    return;
  event.preventDefault();
  void act(async () => {
    if (field) {
      const input = event.target as HTMLInputElement;
      await setupAction({ field: input.name, value: input.value });
    }
    await setupAction({ key: name });
  });
}
function renderSetup() {
  const setup = state?.setup;
  setupRoot.hidden = !setup;
  el("workspace").hidden = Boolean(setup);
  // A session has no status bar; the composer and top bar carry its state.
  el("status").hidden = Boolean(setup) || inSession();
  if (!setup) {
    setupSignature = "";
    return;
  }
  const signature = JSON.stringify(setup);
  if (signature === setupSignature) return;
  setupSignature = signature;
  const focused = setupRoot.querySelector<HTMLInputElement>("input:focus"),
    field = focused?.name,
    selection = focused?.selectionStart;
  const step = setup.step,
    model = setup.provider?.models.length
      ? (setup.provider.models[setup.modelIndex]?.id ?? "")
      : setup.modelText;
  const stepIndex = ["provider", "custom", "auth", "accounts", "plan"].includes(step)
    ? 0
    : step === "model"
      ? 1
      : step === "review"
        ? 2
        : 3;
  const button = (
    key: string,
    label: string,
    data: Record<string, unknown> = {},
    className = "",
  ) => btn("setup-action", label, { key, ...data }, className);
  const list = (rows: string[]) =>
    `<div class="setup-list">${rows.join("")}</div>`;
  const row = (
    index: number,
    label: string,
    description: string,
    right: string,
    selected: boolean,
  ) =>
    button(
      "",
      `<span class="choice">${selected ? "›" : " "}</span><span><strong>${label}</strong><small>${description}</small></span><span class="right">${right}</span>`,
      { index },
      `setup-option ${selected ? "selected" : ""}`,
    );
  let body = "",
    left = "",
    right = button("return", `Continue ${k("Enter")}`);
  if (step === "provider") {
    const probes = setup.probes ?? [],
      options = [
        ...probes.filter((p) => p.reachable),
        ...probes.filter((p) => !p.reachable),
        "openrouter",
        "chatgpt",
        "custom",
      ] as const;
    body = `<h1>Where should Demesne run its model?</h1><p>${probes.filter((p) => p.reachable).length ? `Found ${probes.filter((p) => p.reachable).length} local server${probes.filter((p) => p.reachable).length === 1 ? "" : "s"}.` : "No local servers detected."} You can change this later in Settings.</p>${list(options.map((option, index) => (typeof option === "string" ? row(index, option === "chatgpt" ? "Continue with ChatGPT" : option === "openrouter" ? "OpenRouter" : "Custom URL", option === "chatgpt" ? "Use your ChatGPT plan · browser sign-in" : option === "openrouter" ? "Hosted models · sign in with your browser" : "Any OpenAI-compatible endpoint", "", index === setup.providerIndex) : row(index, h(option.target.label), `${h(option.target.url)} · ${option.reachable ? `${option.models.length} models` : "not reachable"}`, option.reachable ? '<span class="muted">detected</span>' : "", index === setup.providerIndex))))}<p class="setup-note">${setup.probes === null ? "Checking local servers…" : "Unreachable servers stay listed so you can start them and press r to rescan."}</p>`;
    left = `${k("↑↓")} choose ${button("r", `${k("r")} rescan`)} ${button("escape", `${k("Esc")} quit`)}`;
  }
  if (step === "model") {
    const models = setup.provider?.models ?? [],
      largest = Math.max(...models.map((m) => m.contextWindow ?? 0)),
      recommended = setup.provider?.target.id === "ChatGPT" ? -1 : models.findIndex((m) => (m.contextWindow ?? 0) === largest),
      order = [
        recommended,
        ...models.map((_, i) => i).filter((i) => i !== recommended),
      ].filter((i) => i >= 0);
    body = `<h1>Choose a model</h1><p>${h(setup.provider?.target.label)} · ${h(setup.provider?.target.url)}</p>${models.length ? list(order.map((index) => row(index, h(models[index]!.displayName ?? models[index]!.id), `${num(models[index]!.contextWindow)} context${models[index]!.maxOutputTokens ? ` · ${num(models[index]!.maxOutputTokens)} max output` : ""}`, index === recommended ? '<span class="success">recommended</span>' : "", index === setup.modelIndex))) : `<form id="setup-form"><label>MODEL ID<input name="model" value="${h(setup.modelText)}" placeholder="Enter a model id" autofocus></label></form>`}<p class="setup-note">${models.length ? "Models reported by your provider. Context size is checked in Review." : "The server did not list models. Enter the exact id it expects."}</p>`;
    left = `${k("↑↓")} choose ${button("escape", `${k("Esc")} back`)}`;
  }
  if (step === "custom") {
    const result = setup.customResult;
    body = `<h1>Enter your server address</h1><p>Any OpenAI-compatible endpoint: vLLM, llama.cpp, LM Studio, Ollama, or a hosted gateway.</p><form id="setup-form"><label>Base URL<input name="url" type="url" value="${h(setup.custom.text)}" placeholder="http://127.0.0.1:8000/v1" autocomplete="off"></label></form><div class="probe-result ${setup.custom.checking ? "amber" : result?.reachable ? "success" : result ? "amber" : "muted"}">${setup.custom.checking ? "◌ Checking the server…" : result?.reachable ? `✓ Reachable · OpenAI-compatible · ${result.models.length} models` : result ? "○ Server did not respond · you can continue and enter a model id" : "The server is checked as you type."}</div>${setup.custom.error ? `<p class="danger">${h(setup.custom.error)}</p>` : ""}<p class="setup-note">Needs an API key? After setup, open Settings → Accounts and choose Add API key beside your endpoint.</p>`;
    left = button("escape", `${k("Esc")} back`);
  }
  if (step === "accounts") {
    body = `<h1>Choose a ChatGPT account</h1><p>Each account and workspace has its own connection.</p>${setup.accounts ? list([...setup.accounts, null].map((account, index) => row(index, h(account?.label ?? "Continue with ChatGPT"), account ? account.planEnabled ? "Using ChatGPT plan" : "Sign in again" : "Add another account or workspace", "", index === (setup.accountIndex ?? 0)))) : "<p>Loading accounts…</p>"}`;
    left = `${k("↑↓")} choose ${button("s", "Sign out")} ${button("escape", `${k("Esc")} back`)}`;
  }
  if (step === "plan") {
    body = `<h1>You’re using your ChatGPT plan</h1><p>Eligible requests from Demesne count toward your ChatGPT plan usage and available credits.</p><div class="auth-card"><strong>${h(setup.chatgptAccount?.label)}</strong><p>Your account is connected to Demesne.</p></div>`;
    left = button("o", "Manage usage") + button("escape", `${k("Esc")} back`);
    right = button("return", `Got it ${k("Enter")}`);
  }
  if (step === "auth") {
    const auth = setup.auth;
    body = `<h1>${setup.authProvider === "chatgpt" ? "Continue with ChatGPT" : "Sign in to OpenRouter"}</h1><p>Your browser opens a secure sign-in page.</p><div class="auth-card ${auth.status === "failed" ? "failed" : ""}"><div><strong>${auth.status === "failed" ? "× Sign-in failed" : auth.status === "loading" ? "Connected · loading models" : "Waiting for sign-in"}</strong>${auth.status === "waiting" ? '<img src="assets/auth-dots.svg" alt=""><span id="auth-timer" class="right"></span>' : ""}</div><p>${h(auth.message)}</p></div>${auth.url ? `<div class="auth-link">${button("o", h(auth.url))}</div>` : ""}${setup.authProvider === "chatgpt" ? `<p class="setup-note">A one-time loopback callback receives your sign-in. Tokens are stored in Demesne’s protected local credentials file and kept out of this interface. Review applies the provider configuration.</p>` : `<p class="setup-note">A one-time localhost callback receives your sign-in. Your credential is saved only when you write the config in Review.</p><p class="setup-note">Already have a key? Set <code>OPENROUTER_API_KEY</code> before starting setup.</p>`}`;
    left = `${auth.url ? button("c", `${k("c")} ${auth.copied ? "copied" : "copy link"}`) + button("o", `${k("o")} reopen browser`) : ""}${button("r", `${k("r")} retry`)}${button("escape", `${k("Esc")} back`)}`;
    right =
      auth.status === "failed" ? button("return", `Retry ${k("Enter")}`) : "";
  }
  if (step === "review") {
    const rows = [
      ["Provider", setup.provider?.target.label ?? "", ""],
      ["Model", model, ""],
      [
        "Context window",
        setup.review.contextWindow.toLocaleString(),
        setup.review.detected ? "detected" : "manual",
      ],
      [
        setup.provider?.target.id === "ChatGPT" ? "Output reserve" : "Max output",
        setup.review.maxOutputTokens.toLocaleString(),
        setup.provider?.target.id === "ChatGPT" ? "context planning · not an API cap" : "tokens per request",
      ],
      [
        "Theme",
        setup.review.theme,
        setup.review.theme === "auto" ? "follows your system appearance" : "",
      ],
    ];
    body = `<h1>Ready to write your config</h1><p>Detected values are filled in. Select a line and press e to change it.</p>${list(rows.map(([label, value, note], index) => (setup.editing && index === setup.reviewIndex ? `<form id="setup-form" class="setup-review-row selected"><span>${label}</span><input name="review" inputmode="numeric" value="${h(setup.editing.text)}"><button type="submit">Save ${k("Enter")}</button></form>` : button("", `<span>${label}</span><strong>${h(value)}</strong><small>${h(note)}</small>${index >= 2 && index === setup.reviewIndex ? `<span data-action="setup-action" data-args="{&quot;key&quot;:&quot;e&quot;}">e edit</span>` : ""}`, { index }, `setup-review-row ${index === setup.reviewIndex ? "selected" : ""}`))))}${setup.editing?.error ? `<p class="danger">${h(setup.editing.error)}</p>` : ""}<p class="setup-note">Writes ${h(setup.configPath)} · an existing file is backed up first.</p>`;
    left = setup.editing
      ? button("escape", `${k("Esc")} cancel edit`)
      : `${k("↑↓")} select ${button("e", `${k("e")} edit`)} ${button("backspace", `${k("⌫")} back`)} ${button("escape", `${k("Esc")} quit`)}`;
    right = button(
      "return",
      `${setup.saving ? "Saving…" : setup.editing ? "Save" : "Write config"} ${k("Enter")}`,
    );
  }
  if (step === "done") {
    body = `<h1><span class="success">✓</span> Demesne is ready</h1><p>Connected to ${h(setup.provider?.target.label)} · ${h(model)} · ${num(setup.review.contextWindow)} context</p><div class="saved"><span class="success">Saved</span><span>${h(setup.configPath)}</span>${setup.saved?.backup ? `<small>previous file → ${h(setup.saved.backup.split("/").at(-1))}</small>` : ""}</div><div class="setup-next"><div class="muted">NEXT</div>${[
      ["Open project", "start a session in your selected project"],
      ["Settings", "change your provider, model, or theme"],
    ]
      .map(
        ([cmd, description]) =>
          `<div><code>${cmd}</code><span>${description}</span></div>`,
      )
      .join("")}</div>`;
    left = button("q", `${k("q")} close`);
    right = button("return", `Open project ${k("Enter")}`);
  }
  setupRoot.innerHTML = `<header><span class="setup-mark"><span class="brand-symbol" aria-hidden="true"><svg viewBox="0 0 100 100"><use href="#demesne-mark"/></svg></span><b>Demesne</b> <span class="muted">setup</span></span><div class="setup-steps">${["Provider", "Model", "Review"].map((label, index) => `<span class="${index < stepIndex ? "success" : index === stepIndex ? "electric" : "muted"}">${index < stepIndex ? "✓" : index + 1} ${label}</span>`).join('<span class="muted">──</span>')}</div></header><div class="setup-body"><div class="setup-column">${body}${setup.error ? `<p class="danger">× ${h(setup.error)}</p>` : ""}</div></div><footer><div>${left}</div><span class="right">${right}</span></footer>`;
  const input = setupRoot.querySelector<HTMLInputElement>("input");
  if (input && (field === input.name || !field)) {
    input.focus({ preventScroll: true });
    if (selection != null && input.type !== "number")
      input.setSelectionRange(selection, selection);
  }
  updateSetupTimer();
}

window.addEventListener("resize", () => {
  if (overlay) placeOverlay();
});
document.addEventListener("pointerdown", (event) => {
  const target = event.target as HTMLElement;
  // A click outside the open picker or sheet closes it.
  if (overlay && target.isConnected && !target.closest("#overlay, [data-action='overlay']")) {
    overlay = null;
    renderOverlay();
  }
});
