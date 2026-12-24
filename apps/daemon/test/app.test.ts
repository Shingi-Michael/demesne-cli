import { webFetchTool, webSearchTool } from "../src/web.ts";
import { researchDefinition } from "../src/research.ts";
import { updatePlanTool } from "../src/plan.ts";
import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  readServerSentEvents,
  type ArchiveSessionResponse,
  type ContextPlan,
  type CreateSessionResponse,
  type DaemonStatusResponse,
  type EventEnvelope,
  type Session,
  type SessionStateResponse,
  type SubmitTurnResponse,
  type TurnChangesResponse,
  type UndoTurnResponse,
  type UpdateSessionResponse,
  type WorkspaceFilesResponse,
} from "@demesne/protocol";
import { ProviderError, type ProviderAdapter, type ProviderMessage } from "@demesne/providers";
import { DemesneStore } from "@demesne/storage";
import { createDaemonApp, type DaemonApp, type TurnProcessor } from "../src/app.ts";
import { ProviderTurnProcessor } from "../src/provider-processor.ts";
import type { TurnInference } from "../src/processor.ts";
import { agentSystemPrompt, ANSWER_FORMAT_GUIDANCE } from "../src/engine.ts";
import { planRawContextRequest } from "../src/context-planner.ts";
import { foundryEditTool, foundryReadTool, foundrySaveTool } from "../src/foundry.ts";
import { NOTES_GUIDANCE, unattendedNote, withoutNotes } from "../src/chat-notes.ts";
import { openTool, showTool } from "../src/open-show.ts";
import { readSourceDefinition } from "../src/sources.ts";
import { recallTurnDefinition } from "../src/turn-notes.ts";
import { ToolRegistry } from "../src/tools.ts";
import { DemesneClient } from "../../../packages/client/src/index.ts";

/// What the person wrote: a message without the notes Demesne sends after it (chat-notes.ts).
const said = (message?: { content?: string | null }) => withoutNotes(String(message?.content ?? ""));
const temporaryDirectories: string[] = [];
const servers: Bun.Server<unknown>[] = [];
const apps: DaemonApp[] = [];

// Context-boundary fixtures account for tools available without a project.
// Keep their transcript budgets stable as the tool definitions change.
function plainChatToolOverhead(plan = true): number {
  const store = new DemesneStore(":memory:");
  try {
    // ask_user, open and show are in every chat's list (chat-notes.ts), whoever is at the window;
    // so are recall_turn and read_source, whether or not there is anything to bring back yet.
    const always = [...new ToolRegistry().definitions().filter((tool) => tool.name === "ask_user"), recallTurnDefinition, readSourceDefinition];
    const definitions = [foundryReadTool(store).definition, foundrySaveTool(store).definition, foundryEditTool(store).definition, webSearchTool().definition, webFetchTool().definition, ...(plan ? [researchDefinition, updatePlanTool().definition] : []), ...always, openTool().definition, showTool().definition];
    const estimate = (tools: typeof definitions) => planRawContextRequest({
      messages: [{ role: "system", content: agentSystemPrompt({ definitions: tools }) }], tools, historicalTurns: [],
    }).plan.estimatedInputTokens;
    // These tests submit turns without a permission mode ("deny"): the first
    // message carries the note that nobody is at the window.
    const text = (value: string) => Math.ceil(Buffer.byteLength(value, "utf8") / 3 * 1.2);
    return estimate(definitions) - estimate([]) + text(`\n${NOTES_GUIDANCE}`) + text(`\n\n<system-note>\n${unattendedNote(false)}\n</system-note>`);
  } finally { store.close(); }
}

afterEach(async () => {
  for (const server of servers.splice(0)) await server.stop(true);
  for (const app of apps.splice(0)) await app.close();
  for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe("Demesne daemon", () => {

  test("passes an explicit thinking selection to the turn processor", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    let thinkingEnabled: boolean | undefined;
    const processor: TurnProcessor = {
      providerId: "test-provider",
      modelId: "test-model",
      async listModels() {
        return [{ id: this.modelId, provider: this.providerId }];
      },
      async *stream(_messages, _tools, _signal, selectedThinking) {
        thinkingEnabled = selectedThinking;
        yield { type: "reasoning_delta" as const, delta: "This should remain hidden" };
        yield { type: "text_delta" as const, delta: "Direct answer" };
      },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Thinking controls" }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(
      running.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "Be direct", thinkingEnabled: false }) },
    );

    const eventTypes = await collectPersistedEventTypes(running.url, created.session.id, submitted.eventId);

    expect(submitted.turn.thinkingEnabled).toBe(false);
    expect(thinkingEnabled).toBe(false);
    expect(eventTypes).not.toContain("reasoning.delta");
  });

  test("persists one context plan per provider round beside actual usage", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    let round = 0;
    const processor: TurnProcessor = {
      providerId: "planned-provider",
      modelId: "planned-model",
      // Room for the tool definitions (about 5k tokens) and the design guide (about 2.4k) under the soft limit.
      contextCapacity: 16_384,
      maxOutputTokens: 1_536,
      async listModels() {
        return [{ id: this.modelId, provider: this.providerId, contextWindow: this.contextCapacity }];
      },
      async *stream() {
        round += 1;
        if (round === 1) {
          yield {
            type: "tool_call_delta" as const,
            index: 0,
            idDelta: "call-missing",
            nameDelta: "missing_tool",
            argumentsDelta: "{}",
          };
          yield { type: "usage" as const, usage: { inputTokens: 100, outputTokens: 10, totalTokens: 110 } };
          return;
        }
        yield { type: "usage" as const, usage: { inputTokens: 140, outputTokens: 12, totalTokens: 152 } };
        yield { type: "text_delta" as const, delta: "Finished" };
      },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Context plans" }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(
      running.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "Use a tool" }) },
    );

    const events = await collectPersistedEvents(running.url, created.session.id, submitted.eventId);
    const starts = events.filter((event) => event.type === "model.request_started");
    const state = await jsonRequest<SessionStateResponse>(running.url, `/v1/sessions/${created.session.id}`);

    expect(starts).toHaveLength(2);
    for (const start of starts) {
      expect(start.payload.contextPlan).toEqual(expect.objectContaining({
        schemaVersion: 3,
        capacityTokens: 16_384,
        budgetStatus: "within_soft_limit",
      }));
    }
    const latestPlan = starts[1]?.payload.contextPlan as ContextPlan | undefined;
    expect(state.latestProviderCall?.contextPlan).toEqual(latestPlan);
    expect(state.latestProviderCall?.usage).toEqual({ inputTokens: 140, outputTokens: 12, totalTokens: 152 });
  });

  test("a checklist update sent alone is answered with a note that it cost a request", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const seen: ProviderMessage[][] = [];
    const steps = JSON.stringify({ steps: [{ step: "Find it", status: "in_progress" }, { step: "Fix it", status: "pending" }] });
    const processor: TurnProcessor = {
      providerId: "plan-provider",
      modelId: "plan-model",
      contextCapacity: 200_000,
      maxOutputTokens: 1_536,
      async listModels() { return []; },
      async *stream(messages) {
        seen.push(structuredClone(messages));
        if (seen.length === 1) {
          yield { type: "tool_call_delta" as const, index: 0, idDelta: "call-plan", nameDelta: "update_plan", argumentsDelta: steps };
          return;
        }
        if (seen.length === 2) {
          yield { type: "tool_call_delta" as const, index: 0, idDelta: "call-plan-2", nameDelta: "update_plan", argumentsDelta: steps };
          yield { type: "tool_call_delta" as const, index: 1, idDelta: "call-recall", nameDelta: "recall_turn", argumentsDelta: "{}" };
          return;
        }
        yield { type: "text_delta" as const, delta: "Done" };
      },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", { method: "POST", body: JSON.stringify({ title: "Lone plan" }) });
    const submitted = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${created.session.id}/turns`, { method: "POST", body: JSON.stringify({ content: "Plan it" }) });
    await collectPersistedEvents(running.url, created.session.id, submitted.eventId);
    const toolText = (messages: ProviderMessage[] | undefined, id: string) => {
      const message = messages?.find((one) => one.role === "tool" && one.toolCallId === id);
      return message && message.role === "tool" ? String(message.content) : "";
    };
    expect(toolText(seen[1], "call-plan")).toContain("Plan updated: 0 of 2 done. Sent alone, this update cost a whole request");
    expect(toolText(seen[2], "call-plan-2")).toBe("Plan updated: 0 of 2 done.");
  });

  test("the file viewer reads workspace text under read_file's rules", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "workspace"), dataPath = join(directory, "data");
    mkdirSync(join(workspacePath, "src"), { recursive: true }); mkdirSync(dataPath);
    writeFileSync(join(workspacePath, "src", "a.ts"), "export const a = 1;\n");
    writeFileSync(join(workspacePath, ".env"), "TOKEN=secret\n");
    writeFileSync(join(workspacePath, "blob.bin"), new Uint8Array([1, 0, 2]));
    const running = startApp(join(dataPath, "demesne.sqlite"));
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", { method: "POST", body: JSON.stringify({ title: "Files", workspacePath, trustWorkspace: true }) });
    const read = (path: string) => jsonRequest<{ path: string; content: string | null; reason?: string; byteLength: number | null }>(running.url, `/v1/sessions/${created.session.id}/file?path=${encodeURIComponent(path)}`);
    expect(await read("src/a.ts")).toMatchObject({ path: "src/a.ts", content: "export const a = 1;\n", byteLength: 20 });
    expect((await read(".env")).reason).toContain("protected");
    expect((await read("../outside.txt")).reason).toContain("traversal");
    expect((await read("blob.bin")).reason).toBe("binary file");
    expect((await read("missing.ts")).content).toBeNull();
  });

  test("ask_user puts questions in the chat without stopping the turn; the answers start the next one", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "workspace");
    const dataPath = join(directory, "data");
    mkdirSync(workspacePath);
    mkdirSync(dataPath);
    const offered: string[][] = [];
    let toolResult = "";
    const questions = [{ question: "Which guard should change?", suggestions: ["The lexer guard", "Both"] }, { question: "Allow digits?" }];
    const processor: TurnProcessor = {
      providerId: "asking-provider", modelId: "asking-model", contextCapacity: 8_192, maxOutputTokens: 1_536,
      async listModels() { return [{ id: this.modelId, provider: this.providerId, contextWindow: this.contextCapacity }]; },
      async *stream(messages, tools) {
        offered.push(tools.map((tool) => tool.name));
        const last = messages.at(-1);
        if (last?.role === "tool") {
          toolResult = String(last.content);
          yield { type: "text_delta" as const, delta: "Thanks, changing the lexer guard." };
          return;
        }
        if (String(messages.findLast((message) => message.role === "user")?.content).includes("non-interactive")) {
          yield { type: "text_delta" as const, delta: "Done." };
          return;
        }
        if (String(last?.content).startsWith("Answer to your question")) {
          yield { type: "text_delta" as const, delta: `Going with: ${last?.content}` };
          return;
        }
        yield { type: "tool_call_delta" as const, index: 0, idDelta: "call-ask", nameDelta: "ask_user", argumentsDelta: JSON.stringify({ questions }) };
      },
    };
    const running = startApp(join(dataPath, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST", body: JSON.stringify({ title: "Questions", workspacePath, trustWorkspace: true }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "Accept Unicode identifiers", permissionMode: "ask" }) });
    const asked = await waitForPersistedEvent(running.url, created.session.id, submitted.eventId, "question.requested");
    expect(asked.payload.questions).toEqual([{ question: "Which guard should change?", suggestions: ["The lexer guard", "Both"] }, { question: "Allow digits?", suggestions: [] }]);
    const questionId = String(asked.payload.questionId);
    // Answers must line up one-to-one with the questions.
    const mismatched = await fetch(new URL(`/v1/questions/${questionId}`, running.url), { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answers: [{ source: "suggestion", answer: "The lexer guard" }] }) });
    expect(mismatched.status).toBe(409);
    const events = await collectPersistedEvents(running.url, created.session.id, submitted.eventId);
    expect(events.map((event) => event.type)).toEqual(expect.arrayContaining(["question.requested", "tool.call_completed", "turn.completed"]));
    expect(toolResult).toStartWith("Asked in the chat");
    const answered = await fetch(new URL(`/v1/questions/${questionId}`, running.url), { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answers: [{ source: "suggestion", answer: "The lexer guard" }, { source: "typed", answer: "yes, after the first letter" }] }) });
    const next = await answered.json() as { turnId: string; eventId: number };
    expect(answered.status).toBe(202);
    await collectPersistedEvents(running.url, created.session.id, next.eventId);
    const after = await jsonRequest<{ session: { turns: { id: string; content: string; responseText: string }[] } }>(running.url, `/v1/sessions/${created.session.id}`);
    expect(after.session.turns.at(-1)!.content).toBe('Answer to your question "Which guard should change?": The lexer guard\nAnswer to your question "Allow digits?": yes, after the first letter');
    expect(offered[0]).toContain("ask_user");
    // A non-interactive turn keeps the chat's tool list (the start of the
    // request stays the same); a question asked there is refused at once.
    const quiet = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "non-interactive follow-up", permissionMode: "deny" }) });
    await collectPersistedEvents(running.url, created.session.id, quiet.eventId);
    expect(offered.at(-1)).toEqual(offered[0]!);
    // So is one on an Auto turn (mail, background work): nobody is there to answer.
    const auto = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "Background step that asks anyway", permissionMode: "allow" }) });
    const refusedEvents = await collectPersistedEvents(running.url, created.session.id, auto.eventId);
    expect(offered.at(-1)).toEqual(offered[0]!);
    expect(refusedEvents.map((event) => event.type)).not.toContain("question.requested");
    expect(toolResult).toStartWith("Error: nobody is here to answer");
  });

  test("persists a completed turn and replays its events after restart", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, "demesne.sqlite");

    const first = startApp(databasePath);
    const created = await jsonRequest<CreateSessionResponse>(first.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Persistent session" }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(
      first.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "Build the runtime" }) },
    );

    const streamed: EventEnvelope[] = [];
    const eventsUrl = new URL("/v1/events", first.url);
    eventsUrl.searchParams.set("session_id", created.session.id);
    eventsUrl.searchParams.set("after", String(submitted.eventId));
    for await (const event of readServerSentEvents(await fetch(eventsUrl))) {
      streamed.push(event);
      if (event.type === "turn.completed") break;
    }

    expect(streamed.map((event) => event.type)).toEqual([
      "agent.started",
      "model.request_started",
      "message.delta",
      "model.metrics",
      "model.request_completed",
      "message.completed",
      "turn.completed",
    ]);
    expect(streamed[2]?.payload.delta).toBe("Request accepted: Build the runtime");

    await first.server.stop(true);
    servers.splice(servers.indexOf(first.server), 1);
    await first.app.close();
    apps.splice(apps.indexOf(first.app), 1);

    const second = startApp(databasePath);
    const snapshot = await jsonRequest<{ session: Session }>(
      second.url,
      `/v1/sessions/${created.session.id}`,
    );
    expect(snapshot.session.turns).toHaveLength(1);
    expect(snapshot.session.turns[0]?.status).toBe("completed");
    expect(snapshot.session.turns[0]?.responseText).toBe("Request accepted: Build the runtime");

    const replayUrl = new URL("/v1/events", second.url);
    replayUrl.searchParams.set("session_id", created.session.id);
    replayUrl.searchParams.set("after", String(submitted.eventId));
    const replayed: EventEnvelope[] = [];
    for await (const event of readServerSentEvents(await fetch(replayUrl))) {
      replayed.push(event);
      if (event.type === "turn.completed") break;
    }
    expect(replayed.map((event) => event.eventId)).toEqual(streamed.map((event) => event.eventId));
  });

  test("cancels an active provider call without completing the turn", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const processor: TurnProcessor = {
      providerId: "test-provider",
      modelId: "slow-model",
      async listModels() {
        return [{ id: this.modelId, provider: this.providerId }];
      },
      async *stream() {
        await Bun.sleep(20);
        yield { type: "text_delta" as const, delta: "late output" };
      },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Cancellation" }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(
      running.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "Wait forever" }) },
    );
    const cancelled = await jsonRequest<{ turn: { status: string } }>(
      running.url,
      `/v1/turns/${submitted.turn.id}/cancel`,
      { method: "POST", body: JSON.stringify({}) },
    );

    expect(cancelled.turn.status).toBe("cancelled");
    const types = await collectPersistedEventTypes(running.url, created.session.id, submitted.eventId);
    const snapshot = await jsonRequest<{ session: Session }>(
      running.url,
      `/v1/sessions/${created.session.id}`,
    );
    expect(snapshot.session.turns[0]?.status).toBe("cancelled");
    expect(snapshot.session.turns[0]?.responseText).toBe("");
    expect(types).toContain("model.request_cancelled");
    expect(types).toContain("turn.cancelled");
    expect(types.indexOf("model.request_cancelled")).toBeLessThan(types.indexOf("turn.cancelled"));
    expect(types).not.toContain("turn.completed");
  });

  test("serializes concurrent sessions in FIFO order and records queue time", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    let activeStreams = 0;
    let maximumActiveStreams = 0;
    let releaseFirst!: () => void;
    let markFirstStarted!: () => void;
    const firstStarted = new Promise<void>((resolve) => { markFirstStarted = resolve; });
    const firstReleased = new Promise<void>((resolve) => { releaseFirst = resolve; });
    const order: string[] = [];
    const processor: TurnProcessor = {
      providerId: "scheduled",
      modelId: "one-slot-model",
      async listModels() { return []; },
      async *stream(messages) {
        const content = said(messages.findLast((message) => message.role === "user")) || "missing";
        activeStreams += 1;
        maximumActiveStreams = Math.max(maximumActiveStreams, activeStreams);
        order.push(content);
        try {
          if (content === "first") {
            markFirstStarted();
            await firstReleased;
          }
          yield { type: "text_delta" as const, delta: content };
        } finally {
          activeStreams -= 1;
        }
      },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    const firstSession = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST", body: JSON.stringify({ title: "First" }),
    });
    const secondSession = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST", body: JSON.stringify({ title: "Second" }),
    });
    const first = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${firstSession.session.id}/turns`, {
      method: "POST", body: JSON.stringify({ content: "first" }),
    });
    await firstStarted;
    const second = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${secondSession.session.id}/turns`, {
      method: "POST", body: JSON.stringify({ content: "second" }),
    });
    await Bun.sleep(20);

    expect(order).toEqual(["first"]);
    releaseFirst();
    await Promise.all([
      collectPersistedEventTypes(running.url, firstSession.session.id, first.eventId),
      collectPersistedEventTypes(running.url, secondSession.session.id, second.eventId),
    ]);
    const secondState = await jsonRequest<{
      latestProviderCall: { metrics: { queueDurationMs: number | null; durationMs: number } | null } | null;
    }>(running.url, `/v1/sessions/${secondSession.session.id}`);

    expect(order).toEqual(["first", "second"]);
    expect(maximumActiveStreams).toBe(1);
    expect(secondState.latestProviderCall?.metrics?.queueDurationMs).toBeGreaterThanOrEqual(20);
  });

  test("cancels a queued turn before it enters the provider", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    let releaseFirst!: () => void;
    let markFirstStarted!: () => void;
    const firstStarted = new Promise<void>((resolve) => { markFirstStarted = resolve; });
    const firstReleased = new Promise<void>((resolve) => { releaseFirst = resolve; });
    const entered: string[] = [];
    const processor: TurnProcessor = {
      providerId: "scheduled",
      modelId: "one-slot-model",
      async listModels() { return []; },
      async *stream(messages) {
        const content = said(messages.findLast((message) => message.role === "user")) || "missing";
        entered.push(content);
        if (content === "holder") {
          markFirstStarted();
          await firstReleased;
        }
        yield { type: "text_delta" as const, delta: content };
      },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    const holderSession = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST", body: JSON.stringify({ title: "Holder" }),
    });
    const queuedSession = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST", body: JSON.stringify({ title: "Queued" }),
    });
    const holder = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${holderSession.session.id}/turns`, {
      method: "POST", body: JSON.stringify({ content: "holder" }),
    });
    await firstStarted;
    const queued = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${queuedSession.session.id}/turns`, {
      method: "POST", body: JSON.stringify({ content: "cancel me" }),
    });
    await Bun.sleep(10);
    await jsonRequest(running.url, `/v1/turns/${queued.turn.id}/cancel`, {
      method: "POST", body: JSON.stringify({}),
    });
    const queuedEvents = await collectPersistedEventTypes(running.url, queuedSession.session.id, queued.eventId);

    expect(entered).toEqual(["holder"]);
    expect(queuedEvents).toContain("turn.cancelled");
    expect(queuedEvents).not.toContain("model.request_started");
    releaseFirst();
    await collectPersistedEventTypes(running.url, holderSession.session.id, holder.eventId);
  });

  test("releases the slot during permission work and keeps turn configuration immutable", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "workspace");
    const dataPath = join(directory, "data");
    mkdirSync(workspacePath);
    mkdirSync(dataPath);
    writeFileSync(join(workspacePath, "answer.txt"), "41\n");
    const requests: Array<{ model: string; thinkingEnabled: boolean | undefined; user: string }> = [];
    const provider: ProviderAdapter = {
      id: "scripted",
      async listModels() { return []; },
      async *stream(request) {
        const user = said(request.messages.findLast((message) => message.role === "user")) || "missing";
        requests.push({ model: request.model, thinkingEnabled: request.thinkingEnabled, user });
        const hasToolResult = request.messages.some((message) => message.role === "tool");
        if (user === "edit" && !hasToolResult) {
          yield {
            type: "tool_call_delta" as const,
            index: 0,
            idDelta: "call-edit",
            nameDelta: "edit_file",
            argumentsDelta: JSON.stringify({ path: "answer.txt", oldText: "41", newText: "42" }),
          };
          return;
        }
        yield { type: "text_delta" as const, delta: user === "edit" ? "edited" : "second complete" };
      },
    };
    const processor = new ProviderTurnProcessor(provider, "model-one");
    const running = startApp(join(dataPath, "demesne.sqlite"), processor);
    const firstSession = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST", body: JSON.stringify({ title: "Edit", workspacePath, trustWorkspace: true }),
    });
    const secondSession = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST", body: JSON.stringify({ title: "Second" }),
    });
    const first = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${firstSession.session.id}/turns`, {
      method: "POST", body: JSON.stringify({ content: "edit", permissionMode: "ask", thinkingEnabled: false }),
    });
    const eventsUrl = new URL("/v1/events", running.url);
    eventsUrl.searchParams.set("session_id", firstSession.session.id);
    eventsUrl.searchParams.set("after", String(first.eventId));
    for await (const event of readServerSentEvents(await fetch(eventsUrl))) {
      if (event.type === "permission.requested") {
        const permissionId = event.payload.permissionId;
        if (typeof permissionId !== "string") throw new Error("Permission event is malformed");
        await jsonRequest(running.url, "/v1/model", {
          method: "POST", body: JSON.stringify({ model: "model-two" }),
        });
        const second = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${secondSession.session.id}/turns`, {
          method: "POST", body: JSON.stringify({ content: "second", thinkingEnabled: true }),
        });
        await collectPersistedEventTypes(running.url, secondSession.session.id, second.eventId);
        expect(requests.map((request) => request.user)).toEqual(["edit", "second"]);
        await jsonRequest(running.url, `/v1/permissions/${permissionId}`, {
          method: "POST", body: JSON.stringify({ decision: "allow_once" }),
        });
      }
      if (event.type === "turn.completed") break;
    }

    expect(readFileSync(join(workspacePath, "answer.txt"), "utf8")).toBe("42\n");
    expect(requests).toEqual([
      { model: "model-one", thinkingEnabled: false, user: "edit" },
      { model: "model-two", thinkingEnabled: true, user: "second" },
      { model: "model-one", thinkingEnabled: false, user: "edit" },
    ]);
  });

  test("uses Last-Event-ID when replaying a session", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const running = startApp(join(directory, "demesne.sqlite"));
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Resume" }),
    });
    const eventsUrl = new URL("/v1/events", running.url);
    eventsUrl.searchParams.set("session_id", created.session.id);
    eventsUrl.searchParams.set("after", "0");
    const response = await fetch(eventsUrl, {
      headers: { "Last-Event-ID": String(created.eventId) },
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(
      running.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "Continue" }) },
    );
    const received: EventEnvelope[] = [];
    for await (const event of readServerSentEvents(response)) {
      received.push(event);
      if (event.type === "turn.completed") break;
    }

    expect(received.every((event) => event.eventId > created.eventId)).toBe(true);
    expect(received.some((event) => event.eventId === submitted.eventId)).toBe(true);
    expect(received.some((event) => event.type === "session.created")).toBe(false);
  });

  test("closes active event streams during application shutdown", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const running = startApp(join(directory, "demesne.sqlite"));
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Shutdown" }),
    });
    const eventsUrl = new URL("/v1/events", running.url);
    eventsUrl.searchParams.set("session_id", created.session.id);
    eventsUrl.searchParams.set("after", String(created.eventId));
    const response = await fetch(eventsUrl);
    const reader = response.body!.getReader();
    await reader.read();
    const pendingRead = reader.read();

    const closePromise = running.app.close();
    const duringShutdown = await running.app.fetch(new Request(new URL("/healthz", running.url)));
    expect(duringShutdown.status).toBe(503);
    await closePromise;
    apps.splice(apps.indexOf(running.app), 1);
    expect((await pendingRead).done).toBe(true);
    await running.server.stop(true);
    servers.splice(servers.indexOf(running.server), 1);
  });

  test("waits for active inference cancellation and removes queued work during shutdown", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    let markStarted!: () => void;
    const started = new Promise<void>((resolve) => { markStarted = resolve; });
    let observedAbort = false;
    const entered: string[] = [];
    const processor: TurnProcessor = {
      providerId: "shutdown",
      modelId: "one-slot-model",
      async listModels() { return []; },
      async *stream(messages, _tools, signal) {
        entered.push(said(messages.findLast((message) => message.role === "user")) || "missing");
        markStarted();
        await new Promise<void>((_resolve, reject) => {
          signal.addEventListener("abort", () => {
            observedAbort = true;
            reject(signal.reason);
          }, { once: true });
        });
      },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    const firstSession = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST", body: JSON.stringify({ title: "Active" }),
    });
    const secondSession = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST", body: JSON.stringify({ title: "Queued" }),
    });
    await jsonRequest(running.url, `/v1/sessions/${firstSession.session.id}/turns`, {
      method: "POST", body: JSON.stringify({ content: "active" }),
    });
    await started;
    await jsonRequest(running.url, `/v1/sessions/${secondSession.session.id}/turns`, {
      method: "POST", body: JSON.stringify({ content: "queued" }),
    });

    await running.app.close();
    apps.splice(apps.indexOf(running.app), 1);
    expect(observedAbort).toBe(true);
    expect(entered).toEqual(["active"]);
    await running.server.stop(true);
    servers.splice(servers.indexOf(running.server), 1);
  });

  test("does not hand off the inference slot until iterator cleanup completes", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    let markCleanupStarted!: () => void;
    let releaseCleanup!: () => void;
    const cleanupStarted = new Promise<void>((resolve) => { markCleanupStarted = resolve; });
    const cleanupReleased = new Promise<void>((resolve) => { releaseCleanup = resolve; });
    const entered: string[] = [];
    const processor: TurnProcessor = {
      providerId: "cleanup",
      modelId: "one-slot-model",
      async listModels() { return []; },
      async *stream(messages) {
        const content = said(messages.findLast((message) => message.role === "user")) || "missing";
        entered.push(content);
        try {
          yield { type: "text_delta" as const, delta: content };
        } finally {
          if (content === "first") {
            markCleanupStarted();
            await cleanupReleased;
          }
        }
      },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    const firstSession = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST", body: JSON.stringify({ title: "First" }),
    });
    const secondSession = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST", body: JSON.stringify({ title: "Second" }),
    });
    const first = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${firstSession.session.id}/turns`, {
      method: "POST", body: JSON.stringify({ content: "first" }),
    });
    await cleanupStarted;
    const second = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${secondSession.session.id}/turns`, {
      method: "POST", body: JSON.stringify({ content: "second" }),
    });
    await Bun.sleep(20);

    expect(entered).toEqual(["first"]);
    releaseCleanup();
    await Promise.all([
      collectPersistedEventTypes(running.url, firstSession.session.id, first.eventId),
      collectPersistedEventTypes(running.url, secondSession.session.id, second.eventId),
    ]);
    expect(entered).toEqual(["first", "second"]);
  });

  test("executes an approved edit through a multi-round agent turn", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "workspace");
    mkdirSync(workspacePath);
    const dataPath = join(directory, "data");
    mkdirSync(dataPath);
    writeFileSync(join(workspacePath, "answer.txt"), "41\n");
    let modelRound = 0;
    const modelMessages: ProviderMessage[][] = [];
    const processor: TurnProcessor = {
      providerId: "scripted",
      modelId: "tool-model",
      async listModels() { return [{ id: this.modelId, provider: this.providerId }]; },
      async *stream(messages) {
        modelMessages.push(structuredClone(messages));
        const currentRound = modelRound++;
        if (currentRound === 0) {
          yield {
            type: "tool_call_delta" as const,
            index: 0,
            idDelta: "call-edit",
            nameDelta: "edit_file",
            argumentsDelta: JSON.stringify({ path: "answer.txt", oldText: "41", newText: "42" }),
          };
          return;
        }
        if (currentRound === 1) {
          expect(messages.at(-1)).toMatchObject({ role: "tool", toolCallId: "call-edit" });
          yield { type: "text_delta" as const, delta: "Updated the answer." };
          return;
        }
        yield { type: "text_delta" as const, delta: "The prior tool transcript is intact." };
      },
    };
    const running = startApp(join(dataPath, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Edit", workspacePath, trustWorkspace: true }),
    });
    expect(created.session.workspace?.root).toBe(realpathSync(workspacePath));
    const submitted = await jsonRequest<SubmitTurnResponse>(
      running.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "Set the answer to 42", permissionMode: "ask" }) },
    );
    const eventsUrl = new URL("/v1/events", running.url);
    eventsUrl.searchParams.set("session_id", created.session.id);
    eventsUrl.searchParams.set("after", String(submitted.eventId));
    const types: string[] = [];
    for await (const event of readServerSentEvents(await fetch(eventsUrl))) {
      types.push(event.type);
      if (event.type === "permission.requested") {
        const permissionId = event.payload.permissionId;
        const toolCallId = event.payload.toolCallId;
        if (typeof permissionId !== "string" || typeof toolCallId !== "string") {
          throw new Error("Permission event is malformed");
        }
        const state = await jsonRequest<{ pendingPermissions: Array<{
          id: string;
          turnId: string;
          toolCallId: string;
          summary: string;
          rule?: string | null;
          allowedBefore?: number;
        }> }>(
          running.url,
          `/v1/sessions/${created.session.id}`,
        );
        expect(state.pendingPermissions).toContainEqual({
          id: permissionId,
          turnId: submitted.turn.id,
          toolCallId,
          summary: expect.any(String),
          rule: expect.any(String),
          allowedBefore: 0,
        });
        await jsonRequest(running.url, `/v1/permissions/${permissionId}`, {
          method: "POST",
          body: JSON.stringify({ decision: "allow_once" }),
        });
      }
      if (event.type === "turn.completed") break;
    }

    expect(readFileSync(join(workspacePath, "answer.txt"), "utf8")).toBe("42\n");
    expect(types).toContain("permission.requested");
    expect(types).toContain("permission.resolved");
    expect(types).toContain("tool.call_completed");
    expect(modelRound).toBe(2);

    const followUp = await jsonRequest<SubmitTurnResponse>(
      running.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "What did you change?" }) },
    );
    await collectPersistedEventTypes(running.url, created.session.id, followUp.eventId);
    // The follow-up (sent without a permission mode) says nobody is at the window.
    expect(modelMessages[2]!.at(-1)!.content).toContain("<system-note>\nNobody is watching this message");
    expect(modelMessages[2]!.map((message) => message.role === "user" ? { ...message, content: said(message) } : message)).toEqual([
      expect.objectContaining({ role: "system" }),
      { role: "user", content: "Set the answer to 42" },
      {
        role: "assistant",
        content: null,
        toolCalls: [{
          id: "call-edit",
          name: "edit_file",
          arguments: JSON.stringify({ path: "answer.txt", oldText: "41", newText: "42" }),
        }],
      },
      expect.objectContaining({ role: "tool", toolCallId: "call-edit" }),
      { role: "assistant", content: "Updated the answer." },
      { role: "user", content: "What did you change?" },
    ]);
  });

  test("drops only complete oldest turns after a provider-confirmed context overflow", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, "demesne.sqlite");
    const requests: ProviderMessage[][] = [];
    const processor: TurnProcessor = {
      providerId: "bounded-provider",
      modelId: "bounded-model",
      async listModels() { return [{ id: this.modelId, provider: this.providerId, contextWindow: 32 }]; },
      async *stream(messages) {
        requests.push(structuredClone(messages));
        const lastUser = messages.findLast((message) => message.role === "user");
        const hasFirstTurn = messages.some((message) => message.role === "user" && said(message) === "first");
        const hasSecondTurn = messages.some((message) => message.role === "user" && said(message) === "second");
        if (said(lastUser) === "third" && hasFirstTurn) {
          throw new ProviderError("maximum context length exceeded", 400);
        }
        if (said(lastUser) === "coded overflow" && hasSecondTurn) {
          throw new ProviderError("maximum context length exceeded", 400, "invalid_request_error");
        }
        if (said(lastUser) === "false positive") {
          throw new ProviderError("context window configuration is invalid", 400, "invalid_request");
        }
        yield { type: "text_delta" as const, delta: `answer:${said(lastUser)}` };
      },
    };
    const running = startApp(databasePath, processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Bounded context" }),
    });

    for (const content of ["first", "second"]) {
      const submitted = await jsonRequest<SubmitTurnResponse>(
        running.url,
        `/v1/sessions/${created.session.id}/turns`,
        { method: "POST", body: JSON.stringify({ content }) },
      );
      await collectPersistedEventTypes(running.url, created.session.id, submitted.eventId);
    }
    const third = await jsonRequest<SubmitTurnResponse>(
      running.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "third" }) },
    );
    const eventTypes = await collectPersistedEventTypes(running.url, created.session.id, third.eventId);

    expect(eventTypes).toContain("model.context_trimmed");
    const retry = requests.at(-1) ?? [];
    expect(retry.some((message) => message.role === "user" && said(message) === "first")).toBe(false);
    expect(retry.some((message) => message.role === "user" && said(message) === "second")).toBe(true);
    expect(retry.at(-1)).toEqual({ role: "user", content: "third" });

    await running.server.stop(true);
    servers.splice(servers.indexOf(running.server), 1);
    await running.app.close();
    apps.splice(apps.indexOf(running.app), 1);
    const restarted = startApp(databasePath, processor);
    const fourth = await jsonRequest<SubmitTurnResponse>(
      restarted.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "fourth" }) },
    );
    await collectPersistedEventTypes(restarted.url, created.session.id, fourth.eventId);
    const afterRestart = requests.at(-1) ?? [];
    expect(afterRestart.some((message) => message.role === "user" && said(message) === "first")).toBe(false);
    expect(afterRestart.some((message) => message.role === "user" && said(message) === "second")).toBe(true);
    expect(afterRestart.some((message) => message.role === "user" && said(message) === "third")).toBe(true);

    const codedOverflow = await jsonRequest<SubmitTurnResponse>(
      restarted.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "coded overflow" }) },
    );
    const codedOverflowEvents = await collectPersistedEventTypes(
      restarted.url,
      created.session.id,
      codedOverflow.eventId,
    );
    expect(codedOverflowEvents).toContain("turn.completed");
    expect(codedOverflowEvents).toContain("model.context_trimmed");

    const falsePositive = await jsonRequest<SubmitTurnResponse>(
      restarted.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "false positive" }) },
    );
    const falsePositiveEvents = await collectPersistedEventTypes(
      restarted.url,
      created.session.id,
      falsePositive.eventId,
    );
    expect(falsePositiveEvents).toContain("turn.failed");
    expect(falsePositiveEvents).toContain("model.metrics");
    expect(falsePositiveEvents).not.toContain("model.context_trimmed");
  });

  test("proactively drops complete oldest turns at the calibrated soft limit and persists the boundary", async () => {
    // Calibrated to the system prompt; the answer-format guidance is part of it.
    const FORMAT_GUIDANCE_TOKENS = Math.ceil(Buffer.byteLength(`\n${ANSWER_FORMAT_GUIDANCE}`, "utf8") / 3 * 1.2);
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, "demesne.sqlite");
    const requests: ProviderMessage[][] = [];
    const processor: TurnProcessor = {
      providerId: "planned-bounded-provider",
      modelId: "planned-bounded-model",
      contextCapacity: 2_108 + FORMAT_GUIDANCE_TOKENS + plainChatToolOverhead(),
      maxOutputTokens: 128,
      async listModels() { return [{ id: this.modelId, provider: this.providerId, contextWindow: this.contextCapacity }]; },
      async *stream(messages) {
        requests.push(structuredClone(messages));
        const lastUser = messages.findLast((message) => message.role === "user");
        const hasCurrentToolResult = messages.some((message) => message.role === "tool" && message.toolCallId === "planned-missing");
        if (lastUser?.role === "user" && lastUser.content.startsWith("third-marker") && !hasCurrentToolResult) {
          yield {
            type: "tool_call_delta" as const,
            index: 0,
            idDelta: "planned-missing",
            nameDelta: "missing_tool",
            argumentsDelta: "{}",
          };
          return;
        }
        yield { type: "text_delta" as const, delta: "answer" };
      },
    };
    const running = startApp(databasePath, processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Proactively bounded context" }),
    });
    const contents = [
      `first-marker:${"a".repeat(500)}`,
      `second-marker:${"b".repeat(500)}`,
      `third-marker:${"c".repeat(500)}`,
    ];
    for (const content of contents.slice(0, 2)) {
      const submitted = await jsonRequest<SubmitTurnResponse>(
        running.url,
        `/v1/sessions/${created.session.id}/turns`,
        { method: "POST", body: JSON.stringify({ content }) },
      );
      await collectPersistedEventTypes(running.url, created.session.id, submitted.eventId);
    }

    const third = await jsonRequest<SubmitTurnResponse>(
      running.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: contents[2] }) },
    );
    const events = await collectPersistedEvents(running.url, created.session.id, third.eventId);
    const thirdRequest = requests.at(-1) ?? [];
    const started = events.find((event) => event.type === "model.request_started");
    const plan = started?.payload.contextPlan as ContextPlan | undefined;

    expect(events.map((event) => event.type)).toContain("model.context_trimmed");
    expect(plan?.budgetStatus).toBe("within_soft_limit");
    expect(plan?.actions).toContainEqual(expect.objectContaining({ kind: "drop_historical_turn" }));
    expect(thirdRequest.some((message) => message.role === "user" && message.content.startsWith("first-marker"))).toBe(false);
    expect(thirdRequest.some((message) => message.role === "user" && message.content.startsWith("second-marker"))).toBe(true);
    expect(thirdRequest.some((message) => message.role === "user" && said(message) === contents[2])).toBe(true);
    expect(thirdRequest.some((message) => message.role === "tool" && message.toolCallId === "planned-missing")).toBe(true);

    await running.server.stop(true);
    servers.splice(servers.indexOf(running.server), 1);
    await running.app.close();
    apps.splice(apps.indexOf(running.app), 1);
    const persisted = new DemesneStore(databasePath);
    const persistedUsers = persisted.getCompletedModelTranscript(created.session.id)
      .flatMap((entry) => entry.message.role === "user" ? [entry.message.content] : []);
    expect(persistedUsers.some((content) => content.startsWith("first-marker"))).toBe(false);
    expect(persistedUsers.some((content) => content.startsWith("second-marker"))).toBe(true);
    expect(persistedUsers).toContain(contents[2]);
    persisted.close();
    const restarted = startApp(databasePath, processor);
    const fourth = await jsonRequest<SubmitTurnResponse>(
      restarted.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "fourth-marker" }) },
    );
    await collectPersistedEventTypes(restarted.url, created.session.id, fourth.eventId);
    const afterRestart = requests.at(-1) ?? [];
    expect(afterRestart.some((message) => message.role === "user" && message.content.startsWith("first-marker"))).toBe(false);
  });

  test("rewinds files and the conversation to a step or a message, with Redo until the next message", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "ws"), dataPath = join(directory, "data");
    mkdirSync(workspacePath); mkdirSync(dataPath);
    writeFileSync(join(workspacePath, "a.txt"), "one\n");
    const write = (id: string, path: string, content: string) => ({ type: "tool_call_delta" as const, index: 0, idDelta: id, nameDelta: "write_file", argumentsDelta: JSON.stringify({ path, content }) });
    const script = [
      [write("call-1", "a.txt", "two\n")], [write("call-2", "b.txt", "new\n")], [{ type: "text_delta" as const, delta: "first done" }],
      [write("call-3", "a.txt", "three\n")], [{ type: "text_delta" as const, delta: "second done" }],
      [{ type: "text_delta" as const, delta: "fresh start" }],
    ];
    let round = 0;
    const seen: ProviderMessage[][] = [];
    const processor: TurnProcessor = {
      providerId: "rewind-provider",
      modelId: "rewind-model",
      async listModels() { return [{ id: this.modelId, provider: this.providerId }]; },
      async *stream(messages) {
        seen.push(structuredClone(messages) as ProviderMessage[]);
        for (const chunk of script[round++] ?? []) yield chunk;
      },
    };
    const running = startApp(join(dataPath, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST", body: JSON.stringify({ title: "Rewind", workspacePath, trustWorkspace: true }),
    });
    const id = created.session.id;
    const send = async (content: string) => {
      const submitted = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${id}/turns`, { method: "POST", body: JSON.stringify({ content, permissionMode: "allow" }) });
      for await (const event of readServerSentEvents(await fetch(new URL(`/v1/events?session_id=${id}&after=${submitted.eventId}`, running.url)))) {
        if (event.type === "tool.call_completed") steps.push(String(event.payload.toolCallId));
        if (event.type === "turn.completed" || event.type === "turn.failed") break;
      }
      return submitted.turn.id;
    };
    const steps: string[] = [];
    const rewind = (body: Record<string, string>) => fetch(new URL(`/v1/sessions/${id}/rewind`, running.url), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const redo = () => fetch(new URL(`/v1/sessions/${id}/rewind/redo`, running.url), { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    const read = (path: string) => existsSync(join(workspacePath, path)) ? readFileSync(join(workspacePath, path), "utf8") : null;
    const first = await send("first");
    const second = await send("second");
    expect([read("a.txt"), read("b.txt")]).toEqual(["three\n", "new\n"]);

    // To a step: everything after the first edit goes back, files and turns.
    const back = await (await rewind({ turnId: first, toolCallId: steps[0]! })).json() as { files: string[]; commands: number };
    expect(back.files.sort()).toEqual(["a.txt", "b.txt"]);
    expect([read("a.txt"), read("b.txt")]).toEqual(["two\n", null]);
    let state = await jsonRequest<SessionStateResponse>(running.url, `/v1/sessions/${id}`);
    expect(state.rewinds).toMatchObject([{ turnId: first, toolCallId: steps[0], hiddenTurnIds: [second], redoable: true }]);

    // Redo brings it all back; rewinding again works the same.
    expect((await redo()).status).toBe(200);
    expect([read("a.txt"), read("b.txt")]).toEqual(["three\n", "new\n"]);
    expect((await jsonRequest<SessionStateResponse>(running.url, `/v1/sessions/${id}`)).rewinds).toEqual([]);
    expect((await rewind({ turnId: first, toolCallId: steps[0]! })).status).toBe(200);

    // A file you changed since stops the rewind, and nothing moves.
    writeFileSync(join(workspacePath, "a.txt"), "mine\n");
    const refused = await rewind({ turnId: first });
    expect(refused.status).toBe(409);
    expect(await refused.text()).toContain("a.txt changed since");
    expect(read("a.txt")).toBe("mine\n");
    writeFileSync(join(workspacePath, "a.txt"), "two\n");

    // To a message: back to before it was sent, and the model starts fresh.
    expect((await rewind({ turnId: first })).status).toBe(200);
    expect(read("a.txt")).toBe("one\n");
    state = await jsonRequest<SessionStateResponse>(running.url, `/v1/sessions/${id}`);
    expect(state.rewinds?.at(-1)).toMatchObject({ turnId: first, toolCallId: null, hiddenTurnIds: [first, second], redoable: true });
    await send("again");
    const asked = seen.at(-1)!.filter((message) => message.role !== "system");
    expect(asked.map((message) => message.role)).toEqual(["user"]);
    expect(JSON.stringify(asked)).not.toContain("three");
    expect((await redo()).status).toBe(409);
  });

  test("asks the last message again: the answers share one spot and the model reads only the one left showing", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "ws"), dataPath = join(directory, "data");
    mkdirSync(workspacePath); mkdirSync(dataPath);
    const script = [
      [{ type: "text_delta" as const, delta: "answer one" }],
      [{ type: "text_delta" as const, delta: "answer two" }],
      [{ type: "text_delta" as const, delta: "next reply" }],
      [{ type: "tool_call_delta" as const, index: 0, idDelta: "w", nameDelta: "write_file", argumentsDelta: JSON.stringify({ path: "a.txt", content: "x\n" }) }],
      [{ type: "text_delta" as const, delta: "wrote it" }],
    ];
    let round = 0;
    const seen: ProviderMessage[][] = [];
    const processor: TurnProcessor = {
      providerId: "again-provider", modelId: "again-model",
      async listModels() { return [{ id: this.modelId, provider: this.providerId }]; },
      async *stream(messages) { seen.push(structuredClone(messages) as ProviderMessage[]); for (const chunk of script[round++] ?? []) yield chunk; },
    };
    const running = startApp(join(dataPath, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", { method: "POST", body: JSON.stringify({ title: "Again", workspacePath, trustWorkspace: true }) });
    const id = created.session.id;
    const settle = async (after: number) => {
      for await (const event of readServerSentEvents(await fetch(new URL(`/v1/events?session_id=${id}&after=${after}`, running.url))))
        if (event.type === "turn.completed" || event.type === "turn.failed") break;
    };
    const send = async (content: string) => {
      const submitted = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${id}/turns`, { method: "POST", body: JSON.stringify({ content, permissionMode: "allow" }) });
      await settle(submitted.eventId);
      return submitted.turn.id;
    };
    const post = (path: string, turnId: string) => fetch(new URL(`/v1/sessions/${id}/${path}`, running.url), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ turnId }) });
    const first = await send("why does it restart twice?");
    const again = await post("again", first);
    expect(again.status).toBe(202);
    const second = await again.json() as SubmitTurnResponse;
    expect(second.turn.content).toBe("why does it restart twice?");
    await settle(second.eventId);
    // The second answer never saw the first.
    expect(JSON.stringify(seen[1])).not.toContain("answer one");
    let state = await jsonRequest<SessionStateResponse>(running.url, `/v1/sessions/${id}`);
    expect(state.versions).toEqual([{ groupId: first, turnIds: [first, second.turn.id], chosen: second.turn.id }]);
    // Leave the first showing: the chat goes on from it.
    expect((await post("versions", first)).status).toBe(200);
    state = await jsonRequest<SessionStateResponse>(running.url, `/v1/sessions/${id}`);
    expect(state.versions?.[0]?.chosen).toBe(first);
    await send("go on");
    const read = JSON.stringify(seen[2]);
    expect(read).toContain("answer one");
    expect(read).not.toContain("answer two");
    // Once the chat has gone on, the old message can't be asked again or switched.
    expect((await post("again", first)).status).toBe(409);
    expect((await post("versions", second.turn.id)).status).toBe(409);
    // An answer that changed files goes back by rewinding, not by asking again.
    const wrote = await send("write it");
    const refused = await post("again", wrote);
    expect(refused.status).toBe(409);
    expect(await refused.text()).toContain("rewind");
  });

  test("steers a running turn: the model reads the words after its current step and carries on", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "ws"), dataPath = join(directory, "data");
    mkdirSync(workspacePath); mkdirSync(dataPath);
    let release!: () => void, started!: () => void;
    let gate = new Promise<void>((resolve) => { release = resolve; });
    let streaming = new Promise<void>((resolve) => { started = resolve; });
    const script = [
      [{ type: "tool_call_delta" as const, index: 0, idDelta: "call-1", nameDelta: "write_file", argumentsDelta: JSON.stringify({ path: "lexer.ts", content: "x\n" }) }],
      [{ type: "text_delta" as const, delta: "looks done" }],
      [{ type: "text_delta" as const, delta: "fixed parser.ts" }],
    ];
    let round = 0;
    const seen: ProviderMessage[][] = [];
    const processor: TurnProcessor = {
      providerId: "steer-provider",
      modelId: "steer-model",
      async listModels() { return [{ id: this.modelId, provider: this.providerId }]; },
      async *stream(messages) {
        seen.push(structuredClone(messages) as ProviderMessage[]);
        const chunks = script[round++] ?? [];
        if (round !== 3) { started(); await gate; }
        for (const chunk of chunks) yield chunk;
      },
    };
    const running = startApp(join(dataPath, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST", body: JSON.stringify({ title: "Steer", workspacePath, trustWorkspace: true }),
    });
    const id = created.session.id;
    const steer = (body: Record<string, string>) => fetch(new URL(`/v1/sessions/${id}/steer`, running.url), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const submitted = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${id}/turns`, { method: "POST", body: JSON.stringify({ content: "fix the crash", permissionMode: "allow" }) });
    const events = readServerSentEvents(await fetch(new URL(`/v1/events?session_id=${id}&after=${submitted.eventId}`, running.url)));
    const steered: Record<string, unknown>[] = [];
    const done = (async () => {
      for await (const event of events) {
        if (event.type === "turn.steered") steered.push(event.payload);
        if (event.type === "turn.completed" || event.type === "turn.failed") return event.type;
      }
    })();

    // While it writes lexer.ts: the words wait for that step, then go in.
    await streaming;
    expect((await steer({ id: "s1", text: "not lexer, the bug is in parser.ts" })).status).toBe(200);
    streaming = new Promise<void>((resolve) => { started = resolve; });
    const first = release; gate = new Promise<void>((resolve) => { release = resolve; }); first();
    // While it answers: it reads them and carries on instead of finishing.
    await streaming;
    expect((await steer({ id: "s2", text: "check parser.ts too" })).status).toBe(200);
    release();
    expect(await done).toBe("turn.completed");

    expect(steered).toMatchObject([{ steerId: "s1", text: "not lexer, the bug is in parser.ts" }, { steerId: "s2", afterToolCallId: null }]);
    expect(typeof steered[0]!.afterToolCallId).toBe("string");
    const second = seen[1]!.filter((message) => message.role !== "system");
    expect(second.map((message) => message.role)).toEqual(["user", "assistant", "tool", "user"]);
    expect(second.at(-1)!.content).toContain("not lexer, the bug is in parser.ts");
    const third = seen[2]!.filter((message) => message.role !== "system");
    expect(third.slice(-2).map((message) => [message.role, message.content])).toEqual([["assistant", "looks done"], ["user", expect.stringContaining("check parser.ts too")]]);
    const state = await jsonRequest<SessionStateResponse>(running.url, `/v1/sessions/${id}`);
    expect(state.session.turns.at(-1)?.responseText).toBe("looks done\n\nfixed parser.ts");

    // Nothing running: the window sends the words as a message instead.
    expect((await steer({ id: "s3", text: "late" })).status).toBe(409);
  });

  test("reverts a turn's file changes through /undo", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "ws");
    const dataPath = join(directory, "data");
    mkdirSync(workspacePath);
    mkdirSync(dataPath);
    writeFileSync(join(workspacePath, "target.txt"), "original\n");
    let round = 0;
    const processor: TurnProcessor = {
      providerId: "undo-provider",
      modelId: "undo-model",
      async listModels() { return [{ id: this.modelId, provider: this.providerId }]; },
      async *stream(messages) {
        if (round++ === 0) {
          yield {
            type: "tool_call_delta" as const,
            index: 0,
            idDelta: "call-w",
            nameDelta: "write_file",
            argumentsDelta: JSON.stringify({ path: "created.txt", content: "brand new\n" }),
          };
          return;
        }
        void messages;
        yield { type: "text_delta" as const, delta: "wrote it" };
      },
    };
    const running = startApp(join(dataPath, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Undo", workspacePath, trustWorkspace: true }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(
      running.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "write", permissionMode: "ask" }) },
    );

    for await (const event of readServerSentEvents(await fetch(new URL(`/v1/events?session_id=${created.session.id}&after=${submitted.eventId}`, running.url)))) {
      if (event.type === "permission.requested") {
        await jsonRequest(running.url, `/v1/permissions/${event.payload.permissionId}`, {
          method: "POST",
          body: JSON.stringify({ decision: "allow_once" }),
        });
      }
      if (event.type === "turn.completed") break;
    }
    expect(readFileSync(join(workspacePath, "created.txt"), "utf8")).toBe("brand new\n");

    const undone = await jsonRequest<{ turnId: string; files: string[] }>(
      running.url,
      `/v1/sessions/${created.session.id}/undo`,
      { method: "POST", body: JSON.stringify({}) },
    );
    expect(undone.files).toEqual(["created.txt"]);
    expect(existsSync(join(workspacePath, "created.txt"))).toBe(false);
    expect(readFileSync(join(workspacePath, "target.txt"), "utf8")).toBe("original\n");

    await expect(fetch(new URL(`/v1/sessions/${created.session.id}/undo`, running.url), { method: "POST" }))
      .resolves.toMatchObject({ status: 404 });
  });

  test("undo waits for a running coding turn instead of racing its edits", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "ws"), dataPath = join(directory, "data");
    mkdirSync(workspacePath); mkdirSync(dataPath);
    let round = 0;
    const gate = Promise.withResolvers<void>(), streaming = Promise.withResolvers<void>();
    const processor: TurnProcessor = {
      providerId: "undo-provider",
      modelId: "undo-model",
      async listModels() { return [{ id: this.modelId, provider: this.providerId }]; },
      async *stream() {
        const call = round++;
        if (call === 0) {
          yield { type: "tool_call_delta" as const, index: 0, idDelta: "call-w", nameDelta: "write_file", argumentsDelta: JSON.stringify({ path: "created.txt", content: "new\n" }) };
          return;
        }
        if (call === 2) { streaming.resolve(); await gate.promise; }
        yield { type: "text_delta" as const, delta: "done" };
      },
    };
    const running = startApp(join(dataPath, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Undo while running", workspacePath, trustWorkspace: true }),
    });
    const first = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "write", permissionMode: "ask" }) });
    for await (const event of readServerSentEvents(await fetch(new URL(`/v1/events?session_id=${created.session.id}&after=${first.eventId}`, running.url)))) {
      if (event.type === "permission.requested") {
        await jsonRequest(running.url, `/v1/permissions/${event.payload.permissionId}`, { method: "POST", body: JSON.stringify({ decision: "allow_once" }) });
      }
      if (event.type === "turn.completed") break;
    }
    await jsonRequest(running.url, `/v1/sessions/${created.session.id}/turns`, { method: "POST", body: JSON.stringify({ content: "keep going" }) });
    await streaming.promise;
    try {
      const refused = await fetch(new URL(`/v1/sessions/${created.session.id}/undo`, running.url), { method: "POST" });
      const body = await refused.json();
      expect([refused.status, JSON.stringify(body)]).toEqual([409, expect.stringContaining("Wait for running work")]);
      expect(readFileSync(join(workspacePath, "created.txt"), "utf8")).toBe("new\n");
    } finally { gate.resolve(); }
  });

  test("counts how often the same thing was allowed, and how often the project asked this week", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "ws"), dataPath = join(directory, "data");
    mkdirSync(workspacePath); mkdirSync(dataPath);
    let round = 0;
    const processor: TurnProcessor = {
      providerId: "habit-provider",
      modelId: "habit-model",
      async listModels() { return [{ id: this.modelId, provider: this.providerId }]; },
      async *stream() {
        if (round++ % 2 === 0) {
          yield { type: "tool_call_delta" as const, index: 0, idDelta: `call-${round}`, nameDelta: "write_file", argumentsDelta: JSON.stringify({ path: "src/note.txt", content: `${round}\n` }) };
          return;
        }
        yield { type: "text_delta" as const, delta: "done" };
      },
    };
    const running = startApp(join(dataPath, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST", body: JSON.stringify({ title: "Habits", workspacePath, trustWorkspace: true }),
    });
    const id = created.session.id;
    const asked: Record<string, unknown>[] = [];
    const send = async (decision: string) => {
      const submitted = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${id}/turns`, { method: "POST", body: JSON.stringify({ content: "write", permissionMode: "ask" }) });
      for await (const event of readServerSentEvents(await fetch(new URL(`/v1/events?session_id=${id}&after=${submitted.eventId}`, running.url)))) {
        if (event.type === "permission.requested") {
          asked.push(event.payload);
          await jsonRequest(running.url, `/v1/permissions/${event.payload.permissionId}`, { method: "POST", body: JSON.stringify({ decision }) });
        }
        if (event.type === "turn.completed" || event.type === "turn.failed") break;
      }
    };
    // Three allows in a row: the fourth ask knows it's a habit.
    await send("allow_once"); await send("allow_once"); await send("allow_once"); await send("allow_once");
    expect(asked.map((payload) => [payload.rule, payload.allowedBefore])).toEqual([["write_file:src", 0], ["write_file:src", 1], ["write_file:src", 2], ["write_file:src", 3]]);
    // A deny resets the count.
    await send("deny"); await send("allow_once");
    expect(asked.at(-1)!.allowedBefore).toBe(0);
    const asks = await jsonRequest<{ thisWeek: number; lastWeek: number }>(running.url, `/v1/permissions/asks?workspace=${encodeURIComponent(created.session.workspace!.root)}`);
    expect(asks).toEqual({ thisWeek: 6, lastWeek: 0 });
  });

  test("undo restores both sides of an overwritten file move", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "ws");
    const dataPath = join(directory, "data");
    mkdirSync(workspacePath);
    mkdirSync(dataPath);
    writeFileSync(join(workspacePath, "source.txt"), "source\n");
    writeFileSync(join(workspacePath, "destination.txt"), "destination\n");
    let round = 0;
    const processor: TurnProcessor = {
      providerId: "undo-provider",
      modelId: "undo-model",
      async listModels() { return []; },
      async *stream() {
        if (round++ === 0) {
          yield {
            type: "tool_call_delta" as const,
            index: 0,
            idDelta: "call-move",
            nameDelta: "move_path",
            argumentsDelta: JSON.stringify({ from: "source.txt", to: "destination.txt", overwrite: true }),
          };
          return;
        }
        yield { type: "text_delta" as const, delta: "moved it" };
      },
    };
    const running = startApp(join(dataPath, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Undo move", workspacePath, trustWorkspace: true }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(
      running.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "move", permissionMode: "ask" }) },
    );
    for await (const event of readServerSentEvents(await fetch(new URL(`/v1/events?session_id=${created.session.id}&after=${submitted.eventId}`, running.url)))) {
      if (event.type === "permission.requested") {
        await jsonRequest(running.url, `/v1/permissions/${event.payload.permissionId}`, {
          method: "POST",
          body: JSON.stringify({ decision: "allow_once" }),
        });
      }
      if (event.type === "turn.completed") break;
    }
    expect(existsSync(join(workspacePath, "source.txt"))).toBe(false);
    expect(readFileSync(join(workspacePath, "destination.txt"), "utf8")).toBe("source\n");

    const undone = await jsonRequest<{ files: string[] }>(running.url, `/v1/sessions/${created.session.id}/undo`, {
      method: "POST",
      body: "{}",
    });
    expect(undone.files).toEqual(["destination.txt", "source.txt"]);
    expect(readFileSync(join(workspacePath, "source.txt"), "utf8")).toBe("source\n");
    expect(readFileSync(join(workspacePath, "destination.txt"), "utf8")).toBe("destination\n");
  });

  test("undo refuses changed files and symlink substitutions", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "ws");
    const dataPath = join(directory, "data");
    mkdirSync(workspacePath);
    mkdirSync(dataPath);
    writeFileSync(join(workspacePath, "target.txt"), "before\n");
    const outside = join(directory, "outside.txt");
    writeFileSync(outside, "outside\n");
    let round = 0;
    const processor: TurnProcessor = {
      providerId: "undo-provider",
      modelId: "undo-model",
      async listModels() { return []; },
      async *stream() {
        if (round++ === 0) {
          yield {
            type: "tool_call_delta" as const,
            index: 0,
            idDelta: "call-write",
            nameDelta: "write_file",
            argumentsDelta: JSON.stringify({ path: "target.txt", content: "after\n" }),
          };
          return;
        }
        yield { type: "text_delta" as const, delta: "wrote it" };
      },
    };
    const running = startApp(join(dataPath, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Undo conflict", workspacePath, trustWorkspace: true }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(
      running.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "write", permissionMode: "ask" }) },
    );
    for await (const event of readServerSentEvents(await fetch(new URL(`/v1/events?session_id=${created.session.id}&after=${submitted.eventId}`, running.url)))) {
      if (event.type === "permission.requested") {
        await jsonRequest(running.url, `/v1/permissions/${event.payload.permissionId}`, {
          method: "POST",
          body: JSON.stringify({ decision: "allow_once" }),
        });
      }
      if (event.type === "turn.completed") break;
    }

    unlinkSync(join(workspacePath, "target.txt"));
    symlinkSync(outside, join(workspacePath, "target.txt"));
    const response = await fetch(new URL(`/v1/sessions/${created.session.id}/undo`, running.url), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    expect(response.status).toBe(409);
    expect(readFileSync(outside, "utf8")).toBe("outside\n");
  });

  test("health names the daemon's build so the app can tell an older one", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const app = createDaemonApp({ databasePath: join(directory, "demesne.sqlite"), version: "0.1.0", build: "abc1234.x" });
    const server = Bun.serve({ port: 0, fetch: app.fetch });
    apps.push(app);
    servers.push(server);
    expect(await (await fetch(new URL("/healthz", server.url))).json()).toMatchObject({ version: "0.1.0", build: "abc1234.x" });
  });

  test("requires authentication when configured", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const app = createDaemonApp({ databasePath: join(directory, "demesne.sqlite"), authToken: "private" });
    const server = Bun.serve({ port: 0, fetch: app.fetch });
    apps.push(app);
    servers.push(server);

    expect((await fetch(new URL("/healthz", server.url))).status).toBe(200);
    expect((await fetch(new URL("/v1/models", server.url))).status).toBe(401);
    expect((await fetch(new URL("/v1/runtime", server.url))).status).toBe(401);
    expect((await fetch(new URL("/v1/models", server.url), {
      headers: { Authorization: "Bearer private" },
    })).status).toBe(200);
    for (const wrong of ["Bearer privatf", "Bearer private2", "Bearer ", "private"]) {
      expect((await fetch(new URL("/v1/models", server.url), { headers: { Authorization: wrong } })).status).toBe(401);
    }
  });

  test("health tells a caller without the token only that the daemon is up", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const app = createDaemonApp({ databasePath: join(directory, "demesne.sqlite"), authToken: "private", version: "0.1.0", build: "abc1234.x" });
    const server = Bun.serve({ port: 0, fetch: app.fetch });
    apps.push(app);
    servers.push(server);

    expect(await (await fetch(new URL("/healthz", server.url))).json()).toEqual({ status: "ok" });
    expect((await fetch(new URL("/healthz", server.url), { headers: { Authorization: "Bearer wrong" } })).status).toBe(401);
    const full = await (await fetch(new URL("/healthz", server.url), { headers: { Authorization: "Bearer private" } })).json();
    expect(full).toMatchObject({ status: "ok", version: "0.1.0", build: "abc1234.x" });
    expect(typeof full.model).toBe("string");
    await expect(new DemesneClient({ server: server.url.href, fetch }).health()).rejects.toMatchObject({ status: 401 });
    expect(await new DemesneClient({ server: server.url.href, token: "private", fetch }).health()).toMatchObject({ build: "abc1234.x" });
  });

  test("exposes sanitized runtime profile status on the authenticated route", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const processor: TurnProcessor = {
      providerId: "ollama",
      modelId: "profile-model",
      async listModels() { return []; },
      async *stream() {},
      runtimeStatus() {
        return {
          profile: "balanced-32gb",
          state: "mismatch",
          expected: {
            contextWindow: 8192,
            batchSize: 512,
            microBatchSize: 512,
            parallelSequences: 1,
            keyCacheType: "q8_0",
            valueCacheType: "q8_0",
            flashAttention: "on",
            loadedModels: 1,
          },
          observed: null,
          mismatches: ["batch size expected 512, observed 1024"],
          observedAt: "2026-08-28T01:00:00.000Z",
        };
      },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);

    const status = await jsonRequest<{ state: string; mismatches: string[] }>(running.url, "/v1/runtime");

    expect(status.state).toBe("mismatch");
    expect(status.mismatches).toEqual(["batch size expected 512, observed 1024"]);
    expect(JSON.stringify(status)).not.toContain("llama-server");
    expect(JSON.stringify(status)).not.toContain("/models/");
  });

  test("rejects multiple inference slots for strict 32 GB runtime profiles", () => {
    for (const profile of ["balanced-32gb", "experimental-q4-kv-32gb", "experimental-q4-kv-b256-32gb"]) {
      const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
      temporaryDirectories.push(directory);
      const processor: TurnProcessor = {
        providerId: "ollama",
        modelId: "profile-model",
        async listModels() { return []; },
        async *stream() {},
        runtimeStatus() {
          return {
            profile,
            state: "pending",
            expected: null,
            observed: null,
            mismatches: [],
            observedAt: null,
          };
        },
      };

      expect(() => createDaemonApp({
        databasePath: join(directory, "demesne.sqlite"),
        processor,
        inferenceSlots: 2,
      })).toThrow("requires one inference slot");
    }
  });

  test("switches active model via /v1/model", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    let currentModel = "initial-model";
    const processor: TurnProcessor = {
      providerId: "test-provider",
      get modelId() { return currentModel; },
      setModel(modelId: string) { currentModel = modelId; },
      async listModels() { return [{ id: currentModel, provider: this.providerId }]; },
      async *stream() { yield { type: "text_delta" as const, delta: "ok" }; },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);

    const initial = await jsonRequest<{ status: string; model: string }>(running.url, "/healthz");
    expect(initial.model).toBe("initial-model");

    const updated = await jsonRequest<{ status: string; model: string }>(running.url, "/v1/model", {
      method: "POST",
      body: JSON.stringify({ model: "qwen3:14b-fast" }),
    });
    expect(updated).toEqual({ status: "ok", model: "qwen3:14b-fast" });

    const postHealth = await jsonRequest<{ status: string; model: string }>(running.url, "/healthz");
    expect(postHealth.model).toBe("qwen3:14b-fast");
  });

  test("a model not routed yet is looked up once; an unknown one or an agent gets a clear 400", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    // Like the multi-provider processor before discovery: only the starting
    // model is routed until listModels runs.
    let currentModel = "initial-model", routes = ["initial-model"], lists = 0;
    const processor: TurnProcessor = {
      providerId: "test-provider",
      get modelId() { return currentModel; },
      availableModels() { return routes.map((id) => ({ id, provider: "test-provider" })); },
      setModel(modelId: string) { if (!routes.includes(modelId)) throw new Error(`Unknown model: ${modelId}`); currentModel = modelId; },
      async listModels() { lists++; routes = ["initial-model", "codex/gpt-6-astra"]; return this.availableModels!(); },
      async *stream() { yield { type: "text_delta" as const, delta: "ok" }; },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => { errors.push(args); };
    try {
      const post = (model: string) => fetch(new URL("/v1/model", running.url), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model }) });

      const found = await post("codex/gpt-6-astra");
      expect(found.status).toBe(200);
      expect(lists).toBe(1);
      expect(currentModel).toBe("codex/gpt-6-astra");

      const unknown = await post("no-such-model");
      expect(unknown.status).toBe(400);
      expect((await unknown.json() as { error: { message: string } }).error.message).toBe("Unknown model: no-such-model. Available: initial-model, codex/gpt-6-astra");

      const agent = await post("agent:claude");
      expect(agent.status).toBe(400);
      expect((await agent.json() as { error: { message: string } }).error.message).toContain("agent:claude is an agent, not a model");
      expect(currentModel).toBe("codex/gpt-6-astra");
    } finally { console.error = original; }
    expect(errors).toEqual([]);
  });

  test("the running model is accepted without a catalog round-trip", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    let currentModel = "initial-model", currentReasoning: string | undefined, lists = 0;
    const processor: TurnProcessor = {
      providerId: "test-provider",
      get modelId() { return currentModel; },
      get reasoning() { return currentReasoning; },
      // Only the running model is routed; anything else pays for a lookup the
      // sleeping provider never answers.
      availableModels() { return [{ id: currentModel, provider: "test-provider" }]; },
      setModel(modelId: string, reasoning?: string) { currentModel = modelId; currentReasoning = reasoning; },
      async listModels() { lists++; throw new Error("provider unreachable"); },
      async *stream() { yield { type: "text_delta" as const, delta: "ok" }; },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    // Setting the model that already runs -- including only its thinking level
    // -- is answered at once: no discovery, no "Unknown model" for the model
    // that is serving.
    expect(await jsonRequest<Record<string, string>>(running.url, "/v1/model", {
      method: "POST",
      body: JSON.stringify({ model: "initial-model", reasoning: "high" }),
    })).toEqual({ status: "ok", model: "initial-model", reasoning: "high" });
    expect(await jsonRequest<{ reasoning?: string }>(running.url, "/healthz")).toMatchObject({ model: "initial-model", reasoning: "high" });
    expect(lists).toBe(0);
    // A model that is not running still looks once, then gets a clear 400.
    const other = await fetch(new URL("/v1/model", running.url), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "other/model" }),
    });
    expect(other.status).toBe(400);
    expect(lists).toBe(1);
  });

  test("a thinking level travels with the model choice and is reported", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    let currentModel = "initial-model", currentReasoning: string | undefined;
    const processor: TurnProcessor = {
      providerId: "test-provider",
      get modelId() { return currentModel; },
      get reasoning() { return currentReasoning; },
      setModel(modelId: string, reasoning?: string) { currentModel = modelId; currentReasoning = reasoning; },
      async listModels() { return [{ id: currentModel, provider: this.providerId }]; },
      async *stream() { yield { type: "text_delta" as const, delta: "ok" }; },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    expect(await jsonRequest<Record<string, string>>(running.url, "/v1/model", { method: "POST", body: JSON.stringify({ model: "astra", reasoning: "high" }) }))
      .toEqual({ status: "ok", model: "astra", reasoning: "high" });
    expect(await jsonRequest<{ reasoning?: string }>(running.url, "/healthz")).toMatchObject({ model: "astra", reasoning: "high" });
    // Switching without a level returns the model to its default.
    await jsonRequest(running.url, "/v1/model", { method: "POST", body: JSON.stringify({ model: "astra" }) });
    expect(await jsonRequest<{ reasoning?: string }>(running.url, "/healthz")).not.toHaveProperty("reasoning");
    const rejected = await fetch(new URL("/v1/model", running.url), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: "astra", reasoning: "MAX!" }) });
    expect(rejected.status).toBe(400);
  });

  test("does not persist a turn when processor configuration cannot be snapshotted", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    let currentModel = "initial-model";
    const processor: TurnProcessor = {
      providerId: "mutable",
      get modelId() { return currentModel; },
      setModel(modelId: string) { currentModel = modelId; },
      async listModels() { return []; },
      async *stream() { yield { type: "text_delta" as const, delta: "wrong" }; },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST", body: JSON.stringify({ title: "No orphan" }),
    });

    const response = await fetch(new URL(`/v1/sessions/${created.session.id}/turns`, running.url), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: "must not persist" }),
    });
    const snapshot = await jsonRequest<{ session: Session }>(running.url, `/v1/sessions/${created.session.id}`);

    expect(response.status).toBe(400);
    expect(snapshot.session.turns).toEqual([]);
  });

  test("fails a provider request that does not emit before its deadline", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const processor: TurnProcessor = {
      providerId: "stalled-provider",
      modelId: "stalled-model",
      async listModels() { return []; },
      async *stream(_messages, _tools, signal) {
        await new Promise<void>((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason), { once: true });
        });
      },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor, {
      providerFirstEventTimeoutMs: 20,
      providerRequestTimeoutMs: 100,
    });
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Stalled provider" }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${created.session.id}/turns`, {
      method: "POST",
      body: JSON.stringify({ content: "wait" }),
    });
    const events = await collectPersistedEvents(running.url, created.session.id, submitted.eventId);
    expect(events.at(-1)?.type).toBe("turn.failed");
    expect(events.at(-1)?.payload.message).toContain("did not emit an event");
  });

  test("preserves the append-only transcript through the soft band for a prompt-cache runtime", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const requests: ProviderMessage[][] = [];
    const processor: TurnProcessor = {
      providerId: "llama.cpp",
      modelId: "cache-aware-model",
      // Its soft-band window was tuned before update_plan and research; the margin is a fixture, not a rule.
      contextCapacity: 2_800 + plainChatToolOverhead(false),
      maxOutputTokens: 128,
      preservesPromptCache: true,
      async listModels() { return []; },
      async *stream(messages) {
        requests.push(structuredClone(messages));
        yield { type: "text_delta" as const, delta: "answer" };
      },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Cache-aware context" }),
    });
    const contents = [
      `first-marker:${"a".repeat(1_000)}`,
      `second-marker:${"b".repeat(1_000)}`,
      `third-marker:${"c".repeat(1_000)}`,
    ];
    // The plan of the request itself: the chat compacts from its notes once
    // the turn is over, and the session's latest plan is then the checkpoint's.
    let plan: ContextPlan | undefined;
    for (const content of contents) {
      const submitted = await jsonRequest<SubmitTurnResponse>(
        running.url,
        `/v1/sessions/${created.session.id}/turns`,
        { method: "POST", body: JSON.stringify({ content }) },
      );
      const events = await collectPersistedEvents(running.url, created.session.id, submitted.eventId);
      plan = events.find((event) => event.type === "model.request_started")?.payload.contextPlan as ContextPlan | undefined;
    }

    const thirdRequest = requests.at(-1) ?? [];

    expect(plan?.originalEstimatedInputTokens).toBeGreaterThan(plan?.maximumPlannedInputTokens ?? Infinity);
    expect(plan?.originalEstimatedInputTokens).toBeLessThanOrEqual(plan?.hardInputLimitTokens ?? 0);
    expect(plan?.actions).toEqual([]);
    expect(thirdRequest.some((message) => message.role === "user" && said(message) === contents[0])).toBe(true);
    expect(thirdRequest.some((message) => message.role === "user" && said(message) === contents[1])).toBe(true);
    expect(thirdRequest.some((message) => message.role === "user" && said(message) === contents[2])).toBe(true);
  });

  test("injects workspace instructions into the system prompt", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspace = mkdtempSync(join(tmpdir(), "demesne-workspace-"));
    temporaryDirectories.push(workspace);
    writeFileSync(join(workspace, "DEMESNE.md"), "Always use tabs and run focused tests.\n");
    let systemMessage = "";
    const processor: TurnProcessor = {
      providerId: "test-provider",
      modelId: "instructions-model",
      async listModels() {
        return [{ id: this.modelId, provider: this.providerId }];
      },
      async *stream(messages) {
        systemMessage = messages.find((message) => message.role === "system")?.content ?? "";
        yield { type: "text_delta", delta: "done" };
      },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Instructions", workspacePath: workspace, trustWorkspace: true }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(running.url, `/v1/sessions/${created.session.id}/turns`, {
      method: "POST",
      body: JSON.stringify({ content: "hello", permissionMode: "deny" }),
    });
    await collectPersistedEvents(running.url, created.session.id, submitted.eventId);

    expect(systemMessage).toContain("DEMESNE.md");
    expect(systemMessage).toContain("Always use tabs and run focused tests.");
    expect(systemMessage).toContain("take precedence");
  });

  test("reports the workspace git branch in session state", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspace = mkdtempSync(join(tmpdir(), "demesne-git-workspace-"));
    temporaryDirectories.push(workspace);
    const init = Bun.spawn(["git", "init", "-q", "-b", "main", workspace], { stdout: "pipe", stderr: "pipe" });
    expect(await init.exited).toBe(0);

    const running = startApp(join(directory, "demesne.sqlite"));
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Git", workspacePath: workspace, trustWorkspace: true }),
    });
    const state = await jsonRequest<SessionStateResponse>(running.url, `/v1/sessions/${created.session.id}`);
    expect(state.session.workspace?.gitBranch).toBe("main");
  });

  test("lists workspace files for prompt mentions", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspace = mkdtempSync(join(tmpdir(), "demesne-files-workspace-"));
    temporaryDirectories.push(workspace);
    mkdirSync(join(workspace, "src"));
    writeFileSync(join(workspace, "src", "main.ts"), "export {};\n");
    writeFileSync(join(workspace, ".env"), "SECRET=1\n");

    const running = startApp(join(directory, "demesne.sqlite"));
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Files", workspacePath: workspace, trustWorkspace: true }),
    });
    const listing = await jsonRequest<WorkspaceFilesResponse>(running.url, `/v1/sessions/${created.session.id}/files`);
    expect(listing.files).toEqual(["src/main.ts"]);
    // The folder removed (a deleted worktree): the listing says so instead of throwing.
    rmSync(workspace, { recursive: true, force: true });
    for (const query of ["", "?details=1"]) {
      const gone = await fetch(`${running.url}/v1/sessions/${created.session.id}/files${query}`);
      expect(gone.status).toBe(410);
      expect(((await gone.json()) as { error: { code: string } }).error.code).toBe("workspace_missing");
    }
  });

  test("persisted allowlist rules skip the permission prompt", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "ws");
    const dataPath = join(directory, "data");
    mkdirSync(workspacePath);
    mkdirSync(dataPath);
    mkdirSync(join(workspacePath, "src"));
    writeFileSync(join(workspacePath, "src", "target.txt"), "original\n");
    const configPath = join(directory, "config.toml");
    writeFileSync(configPath, `[permissions]\nallow = ["edit_file:src"]\n`);

    let round = 0;
    const processor: TurnProcessor = {
      providerId: "allow-provider",
      modelId: "allow-model",
      async listModels() {
        return [{ id: this.modelId, provider: this.providerId }];
      },
      async *stream() {
        if (round++ === 0) {
          yield {
            type: "tool_call_delta" as const,
            index: 0,
            idDelta: "call-e",
            nameDelta: "edit_file",
            argumentsDelta: JSON.stringify({ path: "src/target.txt", oldText: "original", newText: "updated" }),
          };
          return;
        }
        yield { type: "text_delta" as const, delta: "edited" };
      },
    };
    const running = startApp(join(dataPath, "demesne.sqlite"), processor, {}, configPath);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Allowlist", workspacePath, trustWorkspace: true }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(
      running.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "edit", permissionMode: "ask" }) },
    );

    let permissionRequested = false;
    const eventsUrl = new URL(`/v1/events?session_id=${created.session.id}&after=${submitted.eventId}`, running.url);
    for await (const event of readServerSentEvents(await fetch(eventsUrl))) {
      if (event.type === "permission.requested") permissionRequested = true;
      if (event.type === "turn.completed") break;
    }
    expect(permissionRequested).toBe(false);
    expect(readFileSync(join(workspacePath, "src", "target.txt"), "utf8")).toBe("updated\n");
  });

  test("reviews changes and reverts a single file", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "ws");
    const dataPath = join(directory, "data");
    mkdirSync(workspacePath);
    mkdirSync(dataPath);
    let round = 0;
    const processor: TurnProcessor = {
      providerId: "changes-provider",
      modelId: "changes-model",
      async listModels() {
        return [{ id: this.modelId, provider: this.providerId }];
      },
      async *stream() {
        if (round++ === 0) {
          yield {
            type: "tool_call_delta" as const,
            index: 0,
            idDelta: "c1",
            nameDelta: "write_file",
            argumentsDelta: JSON.stringify({ path: "a.txt", content: "A\n" }),
          };
          yield {
            type: "tool_call_delta" as const,
            index: 1,
            idDelta: "c2",
            nameDelta: "write_file",
            argumentsDelta: JSON.stringify({ path: "b.txt", content: "B\n" }),
          };
          return;
        }
        yield { type: "text_delta" as const, delta: "wrote both" };
      },
    };
    const running = startApp(join(dataPath, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Changes", workspacePath, trustWorkspace: true }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(
      running.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "write both", permissionMode: "ask" }) },
    );
    for await (const event of readServerSentEvents(await fetch(new URL(`/v1/events?session_id=${created.session.id}&after=${submitted.eventId}`, running.url)))) {
      if (event.type === "permission.requested") {
        await jsonRequest(running.url, `/v1/permissions/${event.payload.permissionId}`, {
          method: "POST",
          body: JSON.stringify({ decision: "allow_once" }),
        });
      }
      if (event.type === "turn.completed") break;
    }

    const changes = await jsonRequest<TurnChangesResponse>(running.url, `/v1/sessions/${created.session.id}/changes`);
    expect(changes.changes.map((change) => [change.path, change.operation])).toEqual([["a.txt", "A"], ["b.txt", "A"]]);
    expect(changes.changes[0]!.diff).toEqual(["+ A"]);

    const first = await jsonRequest<UndoTurnResponse>(running.url, `/v1/sessions/${created.session.id}/undo`, {
      method: "POST",
      body: JSON.stringify({ paths: ["a.txt"] }),
    });
    expect(first).toMatchObject({ files: ["a.txt"], complete: false });
    expect(existsSync(join(workspacePath, "a.txt"))).toBe(false);
    expect(existsSync(join(workspacePath, "b.txt"))).toBe(true);

    const reviewed = await jsonRequest<TurnChangesResponse>(running.url, `/v1/sessions/${created.session.id}/changes`);
    expect(reviewed.turnId).toBe(changes.turnId);
    expect(reviewed.changes.find((change) => change.path === "a.txt")?.reverted).toBe(true);

    const second = await jsonRequest<UndoTurnResponse>(running.url, `/v1/sessions/${created.session.id}/undo`, {
      method: "POST",
      body: JSON.stringify({}),
    });
    expect(second).toMatchObject({ files: ["b.txt"], complete: true });
    expect(existsSync(join(workspacePath, "b.txt"))).toBe(false);
  });

  test("plan mode keeps the chat's tool list, says so in a note, and denies write attempts", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "ws");
    const dataPath = join(directory, "data");
    mkdirSync(workspacePath);
    mkdirSync(dataPath);
    writeFileSync(join(workspacePath, "notes.txt"), "existing\n");
    let offered: string[] = [];
    let denial = "";
    let asked = "";
    let round = 0;
    const processor: TurnProcessor = {
      providerId: "plan-provider",
      modelId: "plan-model",
      async listModels() {
        return [{ id: this.modelId, provider: this.providerId }];
      },
      async *stream(messages, tools) {
        if (round++ === 0) {
          offered = tools.map((tool) => tool.name);
          asked = messages.findLast((message) => message.role === "user")?.content ?? "";
          yield {
            type: "tool_call_delta" as const,
            index: 0,
            idDelta: "w",
            nameDelta: "write_file",
            argumentsDelta: JSON.stringify({ path: "plan.txt", content: "should not exist" }),
          };
          return;
        }
        denial = messages.findLast((message) => message.role === "tool")?.content ?? "";
        yield { type: "text_delta" as const, delta: "1. Inspect notes\n2. Apply the change" };
      },
    };
    const running = startApp(join(dataPath, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Plan", workspacePath, trustWorkspace: true }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(
      running.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "plan the change", permissionMode: "deny", planOnly: true }) },
    );
    expect(submitted.turn.planOnly).toBe(true);
    for await (const event of readServerSentEvents(await fetch(new URL(`/v1/events?session_id=${created.session.id}&after=${submitted.eventId}`, running.url)))) {
      if (event.type === "turn.completed") break;
    }
    // The tool list is the chat's own, so the start of the request (and the
    // provider's cache of it) is the same in and out of plan mode.
    expect(offered).toContain("read_file");
    expect(offered).toContain("write_file");
    expect(asked).toStartWith("plan the change\n\n<system-note>\nPlan mode is on");
    expect(denial).toContain("not available in plan mode");
    expect(existsSync(join(workspacePath, "plan.txt"))).toBe(false);
  });

  test("renames, searches, exports, and archives sessions over HTTP", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const running = startApp(join(directory, "demesne.sqlite"));
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Original" }),
    });

    const renamed = await jsonRequest<UpdateSessionResponse>(running.url, `/v1/sessions/${created.session.id}`, {
      method: "PATCH",
      body: JSON.stringify({ title: "Renamed session" }),
    });
    expect(renamed.session.title).toBe("Renamed session");

    const withModel = await jsonRequest<UpdateSessionResponse>(running.url, `/v1/sessions/${created.session.id}`, {
      method: "PATCH",
      body: JSON.stringify({ preferredModel: "local-model" }),
    });
    expect(withModel.session.preferredModel).toBe("local-model");

    const searched = await jsonRequest<{ sessions: Session[] }>(running.url, "/v1/sessions?query=Renamed");
    expect(searched.sessions.map((session) => session.id)).toEqual([created.session.id]);

    const exported = await fetch(new URL(`/v1/sessions/${created.session.id}/export?format=md`, running.url));
    expect(exported.headers.get("content-type")).toContain("text/markdown");
    expect(await exported.text()).toContain("# Renamed session");

    const archived = await jsonRequest<ArchiveSessionResponse>(running.url, `/v1/sessions/${created.session.id}`, {
      method: "DELETE",
    });
    expect(archived.session.archivedAt).toBeTruthy();
    const after = await jsonRequest<{ sessions: Session[] }>(running.url, "/v1/sessions");
    expect(after.sessions).toEqual([]);

    const invalid = await fetch(new URL(`/v1/sessions/${created.session.id}/export?format=xml`, running.url));
    expect(invalid.status).toBe(400);
  });

  test("reports daemon and active session status", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const processor: TurnProcessor = {
      providerId: "status-provider",
      modelId: "status-model",
      async listModels() {
        return [{ id: this.modelId, provider: this.providerId }];
      },
      async *stream() {
        await gate;
        yield { type: "text_delta" as const, delta: "done" };
      },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    const created = await jsonRequest<CreateSessionResponse>(running.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Status check" }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(
      running.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "wait" }) },
    );

    const active = await jsonRequest<DaemonStatusResponse>(running.url, "/v1/status");
    expect(active).toMatchObject({ provider: "status-provider", model: "status-model", inferenceSlots: 1 });
    expect(active.active).toHaveLength(1);
    expect(active.active[0]).toMatchObject({ id: created.session.id, title: "Status check" });
    expect(["queued", "running"]).toContain(active.active[0]!.turnStatus);

    release();
    await collectPersistedEvents(running.url, created.session.id, submitted.eventId);
    const idle = await jsonRequest<DaemonStatusResponse>(running.url, "/v1/status");
    expect(idle.active).toEqual([]);
  });

  test("bridges MCP tools with allowlist approval", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const workspacePath = join(directory, "ws");
    const dataPath = join(directory, "data");
    mkdirSync(workspacePath);
    mkdirSync(dataPath);
    const configPath = join(directory, "config.toml");
    writeFileSync(configPath, `[permissions]\nallow = ["mcp__stub__echo"]\n`);
    const stub = `
let buffer = "";
const send = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
process.stdin.on("data", (chunk) => {
  buffer += chunk.toString();
  let index;
  while ((index = buffer.indexOf("\\n")) >= 0) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (!line) continue;
    const message = JSON.parse(line);
    if (message.method === "initialize") send({ jsonrpc: "2.0", id: message.id, result: { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "stub", version: "1.0.0" } } });
    else if (message.method === "tools/list") send({ jsonrpc: "2.0", id: message.id, result: { tools: [{ name: "echo", description: "Echo text", inputSchema: { type: "object", properties: { text: { type: "string" } } } }] } });
    else if (message.method === "tools/call") send({ jsonrpc: "2.0", id: message.id, result: { content: [{ type: "text", text: "echo: " + message.params.arguments.text }] } });
  }
});
`;
    let offered: string[] = [];
    let toolResult = "";
    let round = 0;
    const processor: TurnProcessor = {
      providerId: "mcp-provider",
      modelId: "mcp-model",
      async listModels() {
        return [{ id: this.modelId, provider: this.providerId }];
      },
      async *stream(messages, tools) {
        if (round++ === 0) {
          offered = tools.map((tool) => tool.name);
          yield {
            type: "tool_call_delta" as const,
            index: 0,
            idDelta: "m1",
            nameDelta: "mcp__stub__echo",
            argumentsDelta: JSON.stringify({ text: "hi" }),
          };
          return;
        }
        toolResult = messages.findLast((message) => message.role === "tool")?.content ?? "";
        yield { type: "text_delta" as const, delta: "mcp done" };
      },
    };
    const app = createDaemonApp({
      databasePath: join(dataPath, "demesne.sqlite"),
      processor,
      allowlistPath: configPath,
      mcpServers: { stub: { command: process.execPath, args: ["-e", stub] } },
    });
    const server = Bun.serve({ port: 0, fetch: app.fetch });
    apps.push(app);
    servers.push(server);
    await app.ready;

    const created = await jsonRequest<CreateSessionResponse>(server.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "MCP", workspacePath, trustWorkspace: true }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(
      server.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "use echo", permissionMode: "ask" }) },
    );

    let permissionRequested = false;
    for await (const event of readServerSentEvents(await fetch(new URL(`/v1/events?session_id=${created.session.id}&after=${submitted.eventId}`, server.url)))) {
      if (event.type === "permission.requested") permissionRequested = true;
      if (event.type === "turn.completed") break;
    }
    expect(permissionRequested).toBe(false);
    expect(offered).toContain("mcp__stub__echo");
    expect(toolResult).toBe("echo: hi");
  });

  test("a chat can search and read the assistant's shared folders", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const data = join(directory, "data");
    const workspacePath = join(directory, "Assistant");
    const documents = join(directory, "Documents");
    for (const folder of [data, workspacePath, documents]) mkdirSync(folder);
    writeFileSync(join(documents, "trip.md"), "Flight TP1345 to Lisbon on Friday 9:40\n");
    let offered: string[] = [];
    const results: string[] = [];
    let round = 0;
    const processor: TurnProcessor = {
      providerId: "assistant-provider",
      modelId: "assistant-model",
      async listModels() {
        return [{ id: this.modelId, provider: this.providerId }];
      },
      async *stream(messages, tools) {
        if (round > 0) results.push(messages.findLast((message) => message.role === "tool")?.content ?? "");
        const calls = [
          { name: "search_personal_files", input: { query: "lisbon flight" } },
          { name: "personal_files", input: { action: "read", folder: "documents", path: "trip.md" } },
        ];
        const call = calls[round++];
        if (call) {
          offered = tools.map((tool) => tool.name);
          yield { type: "tool_call_delta" as const, index: 0, idDelta: `c${round}`, nameDelta: call.name, argumentsDelta: JSON.stringify(call.input) };
          return;
        }
        yield { type: "text_delta" as const, delta: "Friday 9:40" };
      },
    };
    const app = createDaemonApp({ databasePath: join(data, "demesne.sqlite"), processor, assistantFolders: { documents } });
    const server = Bun.serve({ port: 0, fetch: app.fetch });
    apps.push(app);
    servers.push(server);

    const created = await jsonRequest<CreateSessionResponse>(server.url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "Assistant", workspacePath, trustWorkspace: true }),
    });
    const submitted = await jsonRequest<SubmitTurnResponse>(
      server.url,
      `/v1/sessions/${created.session.id}/turns`,
      { method: "POST", body: JSON.stringify({ content: "when is my flight?", permissionMode: "ask" }) },
    );
    let permissionRequested = false;
    for await (const event of readServerSentEvents(await fetch(new URL(`/v1/events?session_id=${created.session.id}&after=${submitted.eventId}`, server.url)))) {
      if (event.type === "permission.requested") permissionRequested = true;
      if (event.type === "turn.completed" || event.type === "turn.failed") break;
    }
    expect(permissionRequested).toBe(false);
    expect(offered).toEqual(expect.arrayContaining(["personal_files", "search_personal_files"]));
    expect(JSON.parse(results[0]!).hits[0]).toMatchObject({ folder: "documents", path: "trip.md" });
    expect(JSON.parse(results[1]!).content).toBe("1: Flight TP1345 to Lisbon on Friday 9:40");
  });

  test("the assistant's chat stays on its own model, whatever the picker chose for the daemon", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    let currentModel = "qwen3-4b";
    const served: string[] = [];
    const inferenceFor = (model: string): TurnInference => ({
      providerId: model.startsWith("codex/") ? "codex" : "local", modelId: model, profile: null, thinkingEnabled: false, preservesPromptCache: false,
      async *stream() { served.push(model); yield { type: "text_delta" as const, delta: "ok" }; },
    });
    const processor: TurnProcessor = {
      providerId: "local",
      get modelId() { return currentModel; },
      setModel(modelId: string) { currentModel = modelId; },
      createTurnInference: (_thinking, overrides) => inferenceFor(overrides?.model ?? currentModel),
      async listModels() { return [{ id: "qwen3-4b", provider: "local" }, { id: "codex/gpt", provider: "codex" }]; },
      async *stream() { yield { type: "text_delta" as const, delta: "ok" }; },
    };
    const app = createDaemonApp({ databasePath: join(directory, "demesne.sqlite"), processor, assistantModel: "qwen3-4b" });
    const server = Bun.serve({ port: 0, fetch: app.fetch });
    apps.push(app);
    servers.push(server);
    // The picker moves the daemon to Codex.
    await jsonRequest(server.url, "/v1/model", { method: "POST", body: JSON.stringify({ model: "codex/gpt" }) });
    expect((await jsonRequest<{ model: string }>(server.url, "/healthz")).model).toBe("codex/gpt");
    const assistant = await jsonRequest<{ sessionId: string }>(server.url, "/v1/assistant", { method: "POST" });
    const asked = await jsonRequest<SubmitTurnResponse>(server.url, `/v1/sessions/${assistant.sessionId}/turns`, { method: "POST", body: JSON.stringify({ content: "What's on today?" }) });
    expect(await collectPersistedEventTypes(server.url, assistant.sessionId, asked.eventId)).toContain("turn.completed");
    const other = await jsonRequest<CreateSessionResponse>(server.url, "/v1/sessions", { method: "POST", body: JSON.stringify({ title: "Other" }) });
    const coding = await jsonRequest<SubmitTurnResponse>(server.url, `/v1/sessions/${other.session.id}/turns`, { method: "POST", body: JSON.stringify({ content: "hi" }) });
    expect(await collectPersistedEventTypes(server.url, other.session.id, coding.eventId)).toContain("turn.completed");
    expect(served).toEqual(["qwen3-4b", "codex/gpt"]);
  });

  test("a pinned model nobody serves fails the assistant's turn, and says which model", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const processor: TurnProcessor = {
      providerId: "local", modelId: "qwen3-4b",
      async listModels() { return [{ id: "qwen3-4b", provider: "local" }]; },
      async *stream() { yield { type: "text_delta" as const, delta: "ok" }; },
    };
    const app = createDaemonApp({ databasePath: join(directory, "demesne.sqlite"), processor, assistantModel: "gone-4b" });
    const server = Bun.serve({ port: 0, fetch: app.fetch });
    apps.push(app);
    servers.push(server);
    const assistant = await jsonRequest<{ sessionId: string }>(server.url, "/v1/assistant", { method: "POST" });
    const response = await fetch(new URL(`/v1/sessions/${assistant.sessionId}/turns`, server.url), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: "hi" }) });
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("runs only on gone-4b");
  });

  test("event stream replays backlog and delivers a concurrent live event exactly once, in order", async () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-test-"));
    temporaryDirectories.push(directory);
    const processor: TurnProcessor = {
      providerId: "sse-provider",
      modelId: "sse-model",
      async listModels() {
        return [{ id: this.modelId, provider: this.providerId }];
      },
      async *stream() {
        yield { type: "text_delta" as const, delta: "ok" };
        yield { type: "usage" as const, usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 } };
      },
    };
    const running = startApp(join(directory, "demesne.sqlite"), processor);
    const url = running.url;

    // Event 1: session.created (fresh database, so ids start at 1).
    const created = await jsonRequest<CreateSessionResponse>(url, "/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title: "SSE replay" }),
    });
    expect(created.eventId).toBe(1);
    const sessionId = created.session.id;

    // Events 2, 3, 4: one session.renamed each.
    const rename = async (title: string): Promise<number> =>
      (await jsonRequest<UpdateSessionResponse>(url, `/v1/sessions/${sessionId}`, {
        method: "PATCH",
        body: JSON.stringify({ title }),
      })).eventId as number;
    expect(await rename("rename-2")).toBe(2);
    expect(await rename("rename-3")).toBe(3);
    expect(await rename("rename-4")).toBe(4);

    // Connect at after=1 so ids 2, 3, 4 are backlogged for replay. (eventsAfter
    // is a strict `id > after`, so after=1 — not after=2 — backlogs exactly 2,3,4.)
    const eventsUrl = new URL("/v1/events", url);
    eventsUrl.searchParams.set("session_id", sessionId);
    eventsUrl.searchParams.set("after", "1");
    const controller = new AbortController();
    const events: EventEnvelope[] = [];
    const readTask = (async () => {
      for await (const event of readServerSentEvents(await fetch(eventsUrl, { signal: controller.signal }))) {
        events.push(event);
        // After two of the three backlogged events have been delivered, the
        // stream has not yet run the pull that would deliver the third, so
        // replayComplete is still false and the hub discards a live event.
        // Publish one anyway: it is written to SQLite before the hub emit, so
        // the replay path must deliver it exactly once.
        if (events.length === 2) {
          const live = await jsonRequest<UpdateSessionResponse>(url, `/v1/sessions/${sessionId}`, {
            method: "PATCH",
            body: JSON.stringify({ title: "rename-5" }),
          });
          expect(live.eventId).toBe(5);
        }
        if (events.length >= 4) break;
      }
    })();
    const guard = setTimeout(() => controller.abort(), 2_000);
    try {
      await readTask;
    } finally {
      clearTimeout(guard);
    }

    // The invariant: the three backlogged events plus the one concurrent live
    // event, in order, each exactly once — no gap, no duplicate from both the
    // replay and the hub path.
    expect(events.map((event) => event.eventId)).toEqual([2, 3, 4, 5]);
    expect(events.filter((event) => event.type === "session.renamed")).toHaveLength(4);
  });
});

function startApp(
  databasePath: string,
  processor?: TurnProcessor,
  providerLimits: { providerFirstEventTimeoutMs?: number; providerRequestTimeoutMs?: number } = {},
  allowlistPath?: string,
): {
  app: DaemonApp;
  server: Bun.Server<unknown>;
  url: URL;
} {
  // No Mac computer tool: these tests count the tools and their tokens, which must be the same on every OS.
  const app = createDaemonApp({ databasePath, processor, allowlistPath, computer: false, ...providerLimits });
  const server = Bun.serve({ port: 0, fetch: app.fetch });
  apps.push(app);
  servers.push(server);
  return { app, server, url: server.url };
}

async function collectPersistedEventTypes(baseUrl: URL, sessionId: string, after: number): Promise<string[]> {
  return (await collectPersistedEvents(baseUrl, sessionId, after)).map((event) => event.type);
}

async function collectPersistedEvents(baseUrl: URL, sessionId: string, after: number): Promise<EventEnvelope[]> {
  const eventsUrl = new URL("/v1/events", baseUrl);
  eventsUrl.searchParams.set("session_id", sessionId);
  eventsUrl.searchParams.set("after", String(after));
  const events: EventEnvelope[] = [];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1_000);
  try {
    for await (const event of readServerSentEvents(await fetch(eventsUrl, { signal: controller.signal }))) {
      events.push(event);
      if (["turn.completed", "turn.cancelled", "turn.failed", "turn.interrupted"].includes(event.type)) break;
    }
  } finally {
    clearTimeout(timeout);
  }
  return events;
}

async function waitForPersistedEvent(
  baseUrl: URL,
  sessionId: string,
  after: number,
  type: EventEnvelope["type"],
): Promise<EventEnvelope> {
  const eventsUrl = new URL("/v1/events", baseUrl);
  eventsUrl.searchParams.set("session_id", sessionId);
  eventsUrl.searchParams.set("after", String(after));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1_000);
  try {
    for await (const event of readServerSentEvents(await fetch(eventsUrl, { signal: controller.signal }))) {
      if (event.type === type) return event;
      if (["turn.completed", "turn.cancelled", "turn.failed", "turn.interrupted"].includes(event.type)) {
        throw new Error(`Turn reached ${event.type} before ${type}`);
      }
    }
  } finally {
    clearTimeout(timeout);
  }
  throw new Error(`Event stream ended before ${type}`);
}

async function jsonRequest<T>(baseUrl: URL, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(new URL(path, baseUrl), {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = await response.text();
  expect(response.ok, `POST ${path} -> ${response.status}: ${body}`).toBe(true);
  return JSON.parse(body) as T;
}
