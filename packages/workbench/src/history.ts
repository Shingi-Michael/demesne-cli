import type { EventEnvelope, ReplayEvent, SessionReplayPage, SessionStateResponse } from "@demesne/protocol";
import { ApiRequestError } from "@demesne/client";
import { classifyTurnPhase } from "./turn-activity.ts";
import { applyToolProgress, type AssistantEntry, type ContextReceipt, type ReasoningEntry, type ResponseReceipt, type ToolEntry, type WorkbenchEntry } from "./entries.ts";
import { toolCompletion } from "./tool-result.ts";
import { TurnThroughputTracker } from "./turn-throughput.ts";
import { applyToolDraft, FILE_CHANGE_TOOLS, proposedDiff } from "./tool-preview.ts";

export function toolArguments(value: unknown): Record<string, unknown> {
  if (typeof value === "string") { try { return toolArguments(JSON.parse(value)); } catch { return {}; } }
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
export function toolTarget(name: string, input: Record<string, unknown>): string | undefined {
  if (name === "subagent" || name === "hand_off") return typeof input.description === "string" ? input.description : undefined;
  // heartbeat: the address a message goes to, or the machine a pairing answers.
  if (name === "heartbeat") return [input.to, input.node_id].find((part): part is string => typeof part === "string" && part.length > 0) ?? (typeof input.action === "string" ? input.action : undefined);
  // session_tools: "run find_definition", "define ts_search".
  if (name === "session_tools") return [input.action, input.name].filter((part) => typeof part === "string" && part).join(" ") || undefined;
  // browser: the page it opened, the control it used (by name; a bare number says nothing), what it typed or waited for.
  if (name === "browser") {
    const text = (value: unknown, max = 60) => typeof value === "string" && value.trim() ? (value.length > max ? `${value.slice(0, max - 1)}…` : value) : undefined;
    const named = typeof input.ref === "string" && !/^\d+$/.test(input.ref) ? `“${text(input.ref, 40)}”` : undefined;
    if (input.action === "open") return text(input.url, 80)?.replace(/^https?:\/\//, "");
    if (input.action === "type") return [text(input.text, 40) ? `“${text(input.text, 40)}”` : undefined, named ? `into ${named}` : undefined].filter(Boolean).join(" ") || undefined;
    if (input.action === "choose") { const value = typeof input.value === "boolean" || typeof input.value === "number" ? String(input.value) : text(input.value, 40); return [value ? `“${value}”` : undefined, named ? `in ${named}` : undefined].filter(Boolean).join(" ") || undefined; }
    if (input.action === "save") return `as ${input.as === "picture" ? "a picture" : "a PDF"}`;
    if (input.action === "extract") return [named, text(input.save, 60) ? `to ${text(input.save, 60)}` : undefined].filter(Boolean).join(" ") || undefined;
    if (input.action === "key") return text(input.key);
    if (input.action === "wait") return text(input.for, 40) ? `for “${text(input.for, 40)}”` : undefined;
    if (input.action === "hand_over") return text(input.reason, 80);
    return named;
  }
  // message_thread: who was told, and what for.
  if (name === "message_thread") return [input.thread, input.purpose].filter((part): part is string => typeof part === "string" && part.length > 0).join(" · ") || undefined;
  if (name === "move_path" && typeof input.from === "string" && typeof input.to === "string") return `${input.from} → ${input.to}`;
  // search_files: what it looked for, then where.
  if (name === "search_files" && typeof input.query === "string")
    return `"${input.query}"${typeof input.path === "string" && !/^\.?\/?$/.test(input.path) ? ` in ${input.path}` : ""}`;
  // run_tests: the files it ran, and the test names it asked for; nothing for the whole suite.
  if (name === "run_tests") {
    const files = Array.isArray(input.files) ? input.files.filter((file): file is string => typeof file === "string") : [];
    return [files.length > 1 ? `${files.length} files` : files[0], typeof input.name === "string" && input.name ? `“${input.name}”` : undefined].filter(Boolean).join(" ") || undefined;
  }
  // What a phone note said, what a picture is of, which app's window it looked at.
  const told = name === "notify_phone" ? input.title || input.text : name === "generate_image" ? input.prompt : name === "capture_window" ? input.application || input.title : undefined;
  if (typeof told === "string" && told.trim()) return told.trim().length > 80 ? `${told.trim().slice(0, 79)}…` : told.trim();
  if (typeof input.path === "string") return input.path;
  if (Array.isArray(input.paths) && input.paths.every((value) => typeof value === "string")) return input.paths.length === 1 ? input.paths[0] : `${input.paths.length} files`;
  // read_files: the one file, or how many.
  if (Array.isArray(input.files) && input.files.length) { const paths = input.files.map((file) => typeof file === "object" && file && typeof (file as { path?: unknown }).path === "string" ? (file as { path: string }).path : ""); return paths.length === 1 && paths[0] ? paths[0] : `${paths.length} files`; }
  // A command reads as `bun test`, not `/opt/homebrew/Cellar/bun/1.4.0/bin/bun
  // test`: the program's own path is shortened to its name. Its arguments,
  // and the full argv in the tool's details, stay as they are.
  if (Array.isArray(input.argv) && input.argv.every((value) => typeof value === "string"))
    return `$ ${[String(input.argv[0] ?? "").split("/").pop(), ...input.argv.slice(1)].join(" ")}`;
  if (typeof input.query === "string") return `"${input.query}"`;
  // web_fetch: the page's address, without the scheme.
  if (typeof input.url === "string") return input.url.replace(/^https?:\/\//, "");
  return undefined;
}

/// Replay is bounded by the snapshot cursor. Original messages and evidence
/// retain event order; session summary text is a fallback for older journals.
export function restoreSessionEntries(state: SessionStateResponse, events: readonly ReplayEvent[]): WorkbenchEntry[] {
  const entries: WorkbenchEntry[] = [];
  let id = 1;
  const seen = new Set<number>();
  const journal = events.filter((event) => {
    if (event.sessionId !== state.session.id || (event.throughEventId ?? event.eventId) > state.lastEventId || seen.has(event.eventId)) return false;
    seen.add(event.eventId); return true;
  }).sort((a, b) => a.eventId - b.eventId);
  // Long reasoning streams contain hundreds of thousands of tiny events.
  // Index once rather than rescanning the entire journal for every saved turn.
  const byTurn = new Map<string, ReplayEvent[]>();
  for (const event of journal) {
    if (!event.turnId) continue;
    let recorded = byTurn.get(event.turnId);
    if (!recorded) { recorded = []; byTurn.set(event.turnId, recorded); }
    recorded.push(event);
  }
  for (const turn of [...state.session.turns].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const recorded = byTurn.get(turn.id) ?? [];
    const model = recorded.find((event) => event.type === "model.request_started" && typeof event.payload.model === "string")?.payload.model;
    const request = { turnId:turn.id, id: id++, type: "user" as const, text: turn.content, at: new Date(turn.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), startedAt: Date.parse(turn.createdAt), model: typeof model === "string" ? model : "Model not recorded", planOnly: turn.planOnly ?? false, compaction: turn.kind === "compaction" };
    entries.push(request);
    const throughput = new TurnThroughputTracker();
    const tools = new Map<string, ToolEntry>();
    const permissions = new Map<string, string>();
    let assistant: AssistantEntry | undefined;
    let reasoning: ReasoningEntry | undefined;
    let wroteProse = false;
    let context: ContextReceipt | undefined;
    for (const event of recorded) {
      throughput.apply(event);
      const payload = event.payload;
      if (reasoning && reasoning.durationMs === null && ["message.delta", "tool.call_draft", "tool.call_requested", "model.request_completed", "model.request_started"].includes(event.type)) {
        const elapsed = Date.parse(event.occurredAt) - reasoning.startedAt;
        if (Number.isFinite(elapsed) && elapsed >= 0) reasoning.durationMs = elapsed;
      }
      if (event.type === "model.request_started") {
        assistant = undefined; reasoning = undefined;
        const plan = payload.contextPlan as { estimatedInputTokens?: number; capacityTokens?: number } | undefined;
        context = { used: typeof plan?.estimatedInputTokens === "number" ? plan.estimatedInputTokens : null,
          capacity: typeof plan?.capacityTokens === "number" ? plan.capacityTokens : null, estimated: typeof plan?.estimatedInputTokens === "number" };
      }
      if (event.type === "model.provider_switched") {
        const from = payload.from as { provider?: string } | undefined, to = payload.to as { provider?: string; model?: string } | undefined;
        entries.push({ id: id++, type: "notice", tone: "info", quiet: true,
          text: `${from?.provider ?? "The provider"} dropped the connection · continued on ${[to?.provider, to?.model].filter(Boolean).join(" ")}` });
      }
      if (event.type === "turn.steered" && typeof payload.text === "string") {
        assistant = undefined;
        // An open question's answer shows on its folded "Asked" step instead.
        if (!String(payload.steerId ?? "").startsWith("answer:"))
          entries.push({ id: id++, type: "notice", tone: "info", quiet: true, steer: true, text: payload.text });
      }
      if (event.type === "model.usage" && context && !context.estimated) {
        context.used = typeof payload.totalTokens === "number" ? payload.totalTokens
          : typeof payload.inputTokens === "number" && typeof payload.outputTokens === "number" ? payload.inputTokens + payload.outputTokens : null;
      }
      if (event.type === "session.compacted") {
        const checkpoint = payload.checkpoint as { afterTokens?: number; contextPlan?: { capacityTokens?: number } } | undefined;
        if (typeof checkpoint?.afterTokens === "number") context = { used: checkpoint.afterTokens,
          capacity: checkpoint.contextPlan?.capacityTokens ?? null, estimated: true };
      }
      if (event.type === "message.delta" && typeof payload.delta === "string" && payload.delta) {
        if (!assistant) { assistant = { id: id++, type: "assistant", raw: "", streaming: false, revision: 0, at: event.occurredAt }; entries.push(assistant); }
        assistant.raw += payload.delta; assistant.revision += event.deltaCount ?? 1; wroteProse = true;
      }
      if (event.type === "reasoning.delta" && typeof payload.delta === "string") {
        if (!reasoning) { reasoning = { id: id++, type: "reasoning", raw: "", streaming: false, startedAt: Date.parse(event.occurredAt), durationMs: null }; entries.push(reasoning); }
        reasoning.raw += payload.delta;
      }
      if (event.type === "tool.call_draft") {
        assistant = undefined;
        const tool = applyToolDraft(entries, payload, () => id++, Date.parse(event.occurredAt));
        if (tool && !FILE_CHANGE_TOOLS.includes(tool.name)) {
          tool.detail = toolTarget(tool.name, tool.input);
          tool.phase = classifyTurnPhase(tool.name, tool.input, [...tools.values()].some((item) => item.phase === "change"));
        }
      }
      if (event.type === "tool.call_requested") {
        assistant = undefined;
        const name = String(payload.name ?? "tool");
        const input = toolArguments(payload.arguments);
        const draft = typeof payload.draftId === "string" ? entries.findLast((entry): entry is ToolEntry => entry.type === "tool" && entry.draftId === payload.draftId) : undefined;
        const tool: ToolEntry = { id: draft?.id ?? id++, type: "tool", toolCallId: String(payload.toolCallId ?? ""), name, input,
          detail: toolTarget(name, input), phase: classifyTurnPhase(name, input, [...tools.values()].some((tool) => tool.phase === "change")), state: "running", startedAt: Date.parse(event.occurredAt),
          diff: proposedDiff(name, input),
          ...(draft ? { draftId: draft.draftId, drafting: false, draftArguments: undefined, startedAt: draft.startedAt } : {}) };
        if (draft) Object.assign(draft, tool); else entries.push(tool);
        tools.set(tool.toolCallId, draft ?? tool);
      }
      if (event.type === "tool.call_progress") {
        const tool = tools.get(String(payload.toolCallId ?? ""));
        if (tool) applyToolProgress(tool, payload);
      }
      if (/^tool\.call_(completed|failed|denied|cancelled|interrupted)$/.test(event.type)) {
        const tool = tools.get(String(payload.toolCallId ?? ""));
        if (tool) Object.assign(tool, toolCompletion(event), { waiting: false, durationMs: typeof payload.durationMs === "number" ? payload.durationMs : Math.max(0, Date.parse(event.occurredAt) - tool.startedAt) });
      }
      if (event.type === "permission.requested") {
        const tool = tools.get(String(payload.toolCallId ?? ""));
        if (tool) { tool.waiting = true; permissions.set(String(payload.permissionId ?? ""), tool.toolCallId); }
      }
      // A question waits on the user while its tool call is already running.
      if (event.type === "question.requested" || event.type === "question.resolved") {
        const tool = tools.get(String(payload.toolCallId ?? ""));
        if (tool) tool.waiting = event.type === "question.requested";
      }
      if (event.type === "permission.resolved" || event.type === "tool.call_started") {
        const tool = tools.get(String(payload.toolCallId ?? permissions.get(String(payload.permissionId ?? "")) ?? ""));
        if (tool) tool.waiting = false;
      }
    }
    if (!wroteProse && turn.responseText) entries.push({ id: id++, type: "assistant", raw: turn.responseText, streaming: false, revision: 1,
      at: turn.completedAt ?? recorded.findLast((event) => event.type === "message.completed" || /^turn\.(completed|failed|cancelled|interrupted)$/.test(event.type))?.occurredAt });
    if (turn.status !== "running" && turn.status !== "queued") {
      for (const tool of entries.filter((entry): entry is ToolEntry => entry.id > request.id && entry.type === "tool")) {
        // A call still running, or still being drafted, when the turn ended
        // did not finish: it shows as stopped, never as working.
        if (tool.state === "running" || tool.drafting) {
          const stopped = turn.status === "cancelled" || turn.status === "interrupted";
          tool.state = stopped ? "stopped" : "failed"; tool.waiting = false; tool.drafting = false;
          tool.message = stopped ? "Stopped before a result was recorded." : "The run ended before a result was recorded.";
        }
      }
      const close = recorded.findLast((event) => /^turn\.(completed|failed|cancelled|interrupted)$/.test(event.type));
      const answer = entries.findLast((entry) => entry.type === "assistant");
      const startedAt = Date.parse(turn.createdAt);
      const endedAt = Date.parse(turn.completedAt ?? close?.occurredAt ?? "");
      const measured = throughput.snapshot();
      const responseModel = recorded.findLast((event) => event.type === "model.request_started" && typeof event.payload.model === "string")?.payload.model;
      const receipt: ResponseReceipt = { mode: turn.kind === "compaction" ? "Compact" : turn.kind === "themefy" ? "Themefy" : turn.planOnly ? "Plan" : "Build", model: typeof responseModel === "string" ? responseModel : request.model,
        durationMs: Number.isFinite(startedAt) && Number.isFinite(endedAt) && endedAt >= startedAt ? endedAt - startedAt : null,
        tokensPerSecond: measured.decodeTokensPerSecond ?? measured.tokensPerSecond, ...(context ? { context } : {}) };
      if (answer && answer.id > ([...tools.values()].at(-1)?.id ?? request.id)) answer.receipt = receipt;
      entries.push({ id: id++, type: "notice", text: typeof close?.payload.message === "string" ? close.payload.message : turn.status,
        tone: turn.status === "completed" ? "success" : turn.status === "failed" ? "error" : "info", closesTurn: true, receipt });
    }
  }
  return entries;
}

export async function replaySession(
  state: SessionStateResponse,
  stream: (sessionId: string, after: number, signal: AbortSignal) => AsyncIterable<EventEnvelope>,
  page?: (sessionId: string, after: number, through: number, signal: AbortSignal) => Promise<SessionReplayPage>,
  /// History already read for this session (oldest first). Only what came
  /// after it is fetched; history is append-only, so the copy stays exact.
  known: readonly ReplayEvent[] = [],
): Promise<ReplayEvent[]> {
  if (state.lastEventId === 0 || state.session.turns.length === 0) return [];
  const last = known.at(-1), knownCursor = last ? last.throughEventId ?? last.eventId : 0;
  if (last && (knownCursor > state.lastEventId || known.some((event) => event.sessionId !== state.session.id))) known = [];
  const start = known.length ? knownCursor : 0;
  if (start && start === state.lastEventId) return [...known];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  const events: ReplayEvent[] = [...known];
  try {
    if (page) {
      let after = start;
      try {
        while (after < state.lastEventId) {
          const result = await page(state.session.id, after, state.lastEventId, controller.signal);
          if (result.throughEventId !== state.lastEventId || !Array.isArray(result.events) || !result.events.length) throw new Error("Invalid saved history page");
          let cursor = after;
          for (const event of result.events) {
            const end = event.throughEventId ?? event.eventId;
            if (event.sessionId !== state.session.id || !Number.isSafeInteger(event.eventId) || event.eventId <= cursor
              || !Number.isSafeInteger(end) || end < event.eventId || end > state.lastEventId
              || event.deltaCount !== undefined && (!Number.isSafeInteger(event.deltaCount) || event.deltaCount < 1)) throw new Error("Invalid saved history range");
            cursor = end;
            events.push(event);
          }
          if (result.nextCursor === null) {
            if (cursor !== state.lastEventId) throw new Error("Session history replay ended before the saved cursor.");
            return events;
          }
          if (result.nextCursor !== cursor || cursor === state.lastEventId) throw new Error("Invalid saved history cursor");
          after = cursor;
        }
      } catch (error) {
        // Older daemons retain their SSE replay path. Never conceal a malformed
        // response or an interrupted transfer by silently dropping history.
        if (after !== start || !(error instanceof ApiRequestError) || ![404, 405].includes(error.status)) throw error;
        events.length = known.length;
      }
    }
    for await (const event of stream(state.session.id, start, controller.signal)) {
      if (event.sessionId !== state.session.id || event.eventId <= start) continue;
      if (event.eventId <= state.lastEventId) events.push(event);
      if (event.eventId >= state.lastEventId) return events;
    }
    throw new Error("Session history replay ended before the saved cursor.");
  } finally { clearTimeout(timeout); controller.abort(); }
}
