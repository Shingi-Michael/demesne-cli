import { expect, test } from "bun:test";
import { withoutNotes } from "../src/chat-notes.ts";
import { Database } from "bun:sqlite";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DemesneClient } from "../../../packages/client/src/index.ts";
import { DemesneStore } from "@demesne/storage";
import type { EventEnvelope, SubmitTurnResponse } from "@demesne/protocol";
import type { ProviderMessage, ProviderStreamEvent } from "@demesne/providers";
import { createDaemonApp } from "../src/app.ts";
import type { TurnProcessor } from "../src/processor.ts";

const summary = JSON.stringify({ schemaVersion: 1, goal: "Improve the parser", currentState: "Inspection complete; implementation pending",
  constraints: [{ id: "REQ-01", text: "Preserve Unicode support" }], decisions: [{ id: "DEC-01", status: "active", text: "Use a shared lexer", supersedes: [] }],
  files: [{ path: "src/parser.ts", facts: ["Parser delegates to the lexer"], changes: [] }], validation: [], unresolved: [{ id: "OPEN-01", text: "Run parser tests" }] });

/// Priorities send /compact to the model; without them it stitches the turns' notes.
const SUMMARIZE = { instructions: "Keep the parser work" };

async function fixture(run: (value: {
  client: DemesneClient; id: string; initialMessages: unknown[]; originalTurns: string[]; db: Database;
  requests: ProviderMessage[][]; consume: (submitted: SubmitTurnResponse) => Promise<EventEnvelope[]>;
  restart: () => Promise<void>; setStream: (stream: TurnProcessor["stream"]) => void; close: () => Promise<void>;
}) => Promise<void>, options: { count?: number; size?: number; capacity?: number; source?: string; undo?: boolean; stopped?: number[]; assistant?: boolean; compactAwayMs?: number } = {}) {
  const root = mkdtempSync(join(tmpdir(), "demesne-compaction-"));
  mkdirSync(join(root, "data"));
  const databasePath = join(root, "data/state.sqlite");
  const store = new DemesneStore(databasePath);
  const { session } = store.createSession("Compact this session", options.undo ? root : undefined);
  const originalTurns: string[] = [];
  for (let i = 0; i < (options.count ?? 5); i++) {
    const { turn } = store.createTurn(session.id, `Request ${i}: preserve Unicode support`);
    originalTurns.push(turn.id);
    store.startTurn(turn.id);
    if (options.undo && i === 0) {
      mkdirSync(join(root, "src"));
      for (const path of ["src/parser.ts", "src/lexer.ts"]) {
        store.recordSnapshot(turn.id, [{ path, existed: true, data: new TextEncoder().encode("before") }]);
        writeFileSync(join(root, path), "after");
        store.recordSnapshotPostState(turn.id, [{ path, existed: true, data: null, postHash: createHash("sha256").update("after").digest("hex") }]);
      }
    }
    store.appendModelMessage(turn.id, { role: "user", content: turn.content });
    store.appendModelMessage(turn.id, { role: "assistant", content: null, toolCalls: [{ id: `read-${i}`, name: "read_file", arguments: '{"path":"src/parser.ts"}' }] });
    store.appendModelMessage(turn.id, { role: "tool", toolCallId: `read-${i}`, content: `OLD_SOURCE_${i}: ` + (options.source ?? "parser evidence ").repeat(options.size ?? 300) });
    store.appendModelMessage(turn.id, { role: "assistant", content: `Answer ${i}` });
    store.appendMessageDelta(turn.id, `Answer ${i}`);
    if (options.stopped?.includes(i)) store.interruptTurn(turn.id, "Reached the model-round allowance");
    else store.completeTurn(turn.id);
  }
  if (options.assistant) writeFileSync(join(root, "data/assistant.json"), JSON.stringify({ sessionId: session.id }));
  const initialMessages = store.database.query("SELECT * FROM model_messages ORDER BY id").all();
  store.close();
  const requests: ProviderMessage[][] = [];
  let implementation: TurnProcessor["stream"] = async function* (messages, tools, _signal, thinking) {
    if (messages[0]?.content?.includes("immutable coding-session checkpoints")) {
      expect(tools).toEqual([]); expect(thinking).toBe(false);
      yield { type: "text_delta", delta: summary };
    } else yield { type: "text_delta", delta: "Continuing from the checkpoint" };
    yield { type: "finish", reason: "stop" };
    yield { type: "usage", usage: { inputTokens: 2000, outputTokens: 200, totalTokens: 2200 } };
  };
  const processor: TurnProcessor = { providerId: "test", modelId: "test-model", contextCapacity: options.capacity ?? 32768,
    maxOutputTokens: 1024, async listModels() { return []; }, async *stream(...args) {
      requests.push(structuredClone(args[0]));
      yield* implementation(...args);
    } };
  // No Mac computer tool: these tests count the tools and their tokens, which must be the same on every OS.
  const appOptions = { databasePath, processor, computer: false as const, ...(options.compactAwayMs ? { compactAwayMs: options.compactAwayMs } : {}) };
  let app = createDaemonApp(appOptions);
  const db = new Database(databasePath, { readonly: true });
  const client = new DemesneClient({ server: "http://localhost", fetch: ((input: string | URL | Request, init?: RequestInit) =>
    Promise.resolve(app.fetch(new Request(input, init)))) as typeof fetch });
  const consume = async (submitted: SubmitTurnResponse) => {
    const events: EventEnvelope[] = [];
    for await (const event of client.streamEvents(session.id, submitted.eventId, AbortSignal.timeout(3000))) {
      if (event.turnId !== submitted.turn.id) continue;
      events.push(event);
      if (/^turn\.(completed|failed|cancelled|interrupted)$/.test(event.type)) break;
    }
    expect(events.at(-1)?.type).toMatch(/^turn\.(completed|failed|cancelled|interrupted)$/);
    return events;
  };
  try {
    await run({ client, id: session.id, db, initialMessages, originalTurns, requests, consume,
      setStream: (stream) => { implementation = stream; }, restart: async () => { await app.close(); app = createDaemonApp(appOptions); }, close: () => app.close() });
  } finally { db.close(); await app.close(); rmSync(root, { recursive: true, force: true }); }
}

test("manual compaction preserves the journal and tool pairs, persists a summary, and injects it after restart", async () => {
  await fixture(async ({ client, id, db, initialMessages, originalTurns, requests, consume, restart }) => {
    const submitted = await client.compactSession(id, { instructions: "Preserve Unicode and unfinished parser tests" });
    expect(submitted.turn.kind).toBe("compaction");
    const events = await consume(submitted);
    expect(events.at(-1)?.type).toBe("turn.completed");
    expect(events.some((event) => event.type === "tool.call_requested")).toBe(false);
    expect(requests[0]?.[1]?.content).toContain("Preserve Unicode and unfinished parser tests");
    expect(requests[0]?.[1]?.content).not.toContain("OLD_SOURCE_3");
    const state = await client.getSessionState(id);
    const checkpoint = state.checkpoint!;
    expect(checkpoint.firstRetainedTurnId).toBe(state.session.turns.filter(turn => turn.kind !== "compaction").at(-2)!.id);
    expect(checkpoint.retainedTurns).toBe(2);
    expect(checkpoint.summarizedTurns).toBe(3);
    expect(checkpoint.afterTokens).toBeLessThan(checkpoint.beforeTokens);
    expect(checkpoint.summary).toContain("Preserve Unicode support");
    expect(state.latestProviderCall?.contextPlan?.estimatedInputTokens).toBe(checkpoint.afterTokens);
    expect(state.session.turns.at(-1)?.responseText).toContain("Full transcript remains in History");
    expect(db.query("SELECT * FROM model_messages WHERE turn_id <> ? ORDER BY id").all(submitted.turn.id)).toEqual(initialMessages);
    expect(state.session.turns.map((turn) => turn.id).slice(0, -1)).toEqual(originalTurns);
    expect(await client.exportSession(id)).toContain("Answer 0");
    // A checkpoint saved by an older daemon has only the model-message cursor.
    const legacy = { ...checkpoint }; delete legacy.firstRetainedTurnId;
    const writer = new Database(db.filename);
    writer.query("UPDATE session_checkpoints SET descriptor = ? WHERE id = ?").run(JSON.stringify(legacy), checkpoint.id);
    writer.close();
    await restart();
    expect((await client.getSessionState(id)).checkpoint).toEqual(checkpoint);
    await consume(await client.submitTurn(id, { content: "Continue the task" }));
    const next = requests.at(-1)!;
    expect(next[1]).toEqual({ role: "assistant", content: checkpoint.summary });
    expect(next.filter((message) => message.role === "user").map((message) => withoutNotes(message.content ?? ""))).toEqual([
      "Request 3: preserve Unicode support", "Request 4: preserve Unicode support", "Continue the task",
    ]);
    expect(JSON.stringify(next)).not.toContain("OLD_SOURCE_0");
    expect(JSON.stringify(next)).not.toContain("/compact");
    expect(next.filter((message) => message.role === "tool").map((message) => message.toolCallId)).toEqual(["read-3", "read-4"]);
  });
});

test("repeat compaction merges the checkpoint and only summarizes newly old turns", async () => {
  await fixture(async ({ client, id, requests, consume }) => {
    await consume(await client.compactSession(id, SUMMARIZE));
    const first = (await client.getSessionState(id)).checkpoint!;
    await consume(await client.submitTurn(id, { content: "One more task" }));
    const events = await consume(await client.compactSession(id, SUMMARIZE));
    expect(events.at(-1)?.type).toBe("turn.completed");
    const second = (await client.getSessionState(id)).checkpoint!;
    expect(second.id).not.toBe(first.id);
    expect(second.summarizedTurns).toBe(4);
    const request = requests.at(-1)!;
    expect(request[1]?.content).toContain("Historical conversation checkpoint");
    expect(request[1]?.content).toContain("OLD_SOURCE_3");
    expect(request[1]?.content).not.toContain("OLD_SOURCE_0");
    expect(request[1]?.content).not.toContain("One more task");
  });
});

test("compaction summarizes stopped findings and can retain an interrupted turn at the checkpoint boundary", async () => {
  await fixture(async ({ client, id, requests, consume, restart }) => {
    expect((await consume(await client.compactSession(id, SUMMARIZE))).at(-1)?.type).toBe("turn.completed");
    expect(requests[0]?.[1]?.content).toContain("Historical turn ended interrupted");
    expect(requests[0]?.[1]?.content).toContain("OLD_SOURCE_0");
    const checkpoint = (await client.getSessionState(id)).checkpoint!;
    expect(checkpoint.summarizedTurns).toBe(3);
    await restart();
    await consume(await client.submitTurn(id, { content: "Continue" }));
    const restored = JSON.stringify(requests.at(-1));
    expect(restored).toContain("OLD_SOURCE_3");
    expect(restored).toContain("Historical turn ended interrupted");
    expect(restored).not.toContain("OLD_SOURCE_0");
  }, { stopped: [0, 3] });
});

test.each(["malformed", "truncated", "empty", "tools"] as const)("%s summary failure never changes the active context", async (failure) => {
  await fixture(async ({ client, id, db, consume, setStream }) => {
    await consume(await client.compactSession(id, SUMMARIZE));
    const previous = (await client.getSessionState(id)).checkpoint!;
    await consume(await client.submitTurn(id, { content: "Another task" }));
    setStream(async function* () {
      if (failure === "tools") yield { type: "tool_call_delta", index: 0, idDelta: "write", nameDelta: "write_file", argumentsDelta: '{"path":"surprise"}' };
      else if (failure !== "empty") yield { type: "text_delta", delta: failure === "malformed" ? "not JSON" : summary };
      yield { type: "finish", reason: failure === "truncated" ? "length" : "stop" };
    });
    const events = await consume(await client.compactSession(id, SUMMARIZE));
    expect(events.at(-1)?.type).toBe("turn.failed");
    expect(events.at(-1)?.payload.message).toContain("Previous context remains active");
    expect(events.some((event) => event.type === "session.compacted" || event.type === "tool.call_requested")).toBe(false);
    expect((await client.getSessionState(id)).checkpoint).toEqual(previous);
    expect(db.query("SELECT context_start_message_id FROM sessions WHERE id = ?").get(id)).toEqual({ context_start_message_id: previous.firstRetainedMessageId });
  });
});

test("cancellation and busy-session checks leave the cursor unchanged and release inference", async () => {
  await fixture(async ({ client, id, consume, setStream, restart }) => {
    let started!: () => void;
    const ready = new Promise<void>((resolve) => { started = resolve; });
    setStream(async function* (_messages, _tools, signal) {
      started();
      await new Promise<void>((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
    });
    const submitted = await client.compactSession(id, SUMMARIZE);
    await ready;
    await expect(client.compactSession(id, SUMMARIZE)).rejects.toThrow("active turn");
    await expect(client.submitTurn(id, { content: "Cannot interleave" })).rejects.toThrow("active turn");
    await client.cancelTurn(submitted.turn.id);
    expect((await consume(submitted)).at(-1)?.type).toBe("turn.cancelled");
    await restart();
    const state = await client.getSessionState(id);
    expect(state.checkpoint).toBeNull();
    expect(state.session.turns.at(-1)?.status).toBe("cancelled");
  });
});

test("short histories skip inference and invalid instructions do not create a turn", async () => {
  await fixture(async ({ client, id, requests, consume }) => {
    await expect(client.compactSession(id, { instructions: "x".repeat(4001) })).rejects.toThrow("4000");
    await expect(client.request(`/v1/sessions/${id}/compact`, { method: "POST", body: '{"instructions":42}' })).rejects.toThrow("string");
    expect((await client.getSessionState(id)).session.turns).toHaveLength(2);
    await consume(await client.compactSession(id));
    expect(requests).toHaveLength(0);
    expect((await client.getSessionState(id)).session.turns.at(-1)?.responseText).toContain("Nothing older to compact");
  }, { count: 2 });
});

test("a larger summary is not installed", async () => {
  await fixture(async ({ client, id, consume }) => {
    const events = await consume(await client.compactSession(id, SUMMARIZE));
    expect(events.at(-1)?.type).toBe("turn.completed");
    const state = await client.getSessionState(id);
    expect(state.checkpoint).toBeNull();
    expect(state.session.turns.at(-1)?.responseText).toContain("Context unchanged");
  }, { count: 3, size: 0 });
});

test("oversized source messages use bounded rolling summaries instead of dropping source material", async () => {
  await fixture(async ({ client, id, requests, consume, db }) => {
    const submitted = await client.compactSession(id, SUMMARIZE);
    const events = await consume(submitted);
    expect(events.at(-1)?.type).toBe("turn.completed");
    expect(requests.length).toBeGreaterThan(1);
    expect(requests.slice(1).some((request) => request[1]?.content?.includes("Historical conversation checkpoint"))).toBe(true);
    for (const call of db.query("SELECT context_plan_json FROM provider_calls WHERE turn_id = ?").all(submitted.turn.id) as { context_plan_json: string }[]) {
      const plan = JSON.parse(call.context_plan_json);
      expect(plan.estimatedInputTokens).toBeLessThanOrEqual(plan.maximumPlannedInputTokens);
    }
    expect((await client.getSessionState(id)).checkpoint?.retainedTurns).toBe(2);
  }, { count: 3, size: 1500, capacity: 8192 });
});

test("splitting quote-heavy source makes progress without repeatedly escaping fragments", async () => {
  await fixture(async ({ client, id, requests, consume }) => {
    expect((await consume(await client.compactSession(id, SUMMARIZE))).at(-1)?.type).toBe("turn.completed");
    expect(requests.length).toBeGreaterThan(2);
    expect(requests.length).toBeLessThan(32);
    expect((await client.getSessionState(id)).checkpoint).not.toBeNull();
  }, { count: 3, size: 4000, source: '"\\', capacity: 6000 });
});

test.each(["partial", "full"] as const)("%s undo invalidates a checkpoint and restores annotated full history", async (mode) => {
  await fixture(async ({ client, id, originalTurns, requests, consume, restart, db }) => {
    await consume(await client.compactSession(id, SUMMARIZE));
    const checkpoint = (await client.getSessionState(id)).checkpoint!;
    expect(checkpoint).not.toBeNull();
    const reverted = await client.undo(id, { turnId: originalTurns[0], ...(mode === "partial" ? { paths: ["src/parser.ts"] } : {}) });
    expect(reverted.complete).toBe(mode === "full");
    expect((await client.getSessionState(id)).checkpoint).toBeNull();
    expect(db.query("SELECT context_start_message_id FROM sessions WHERE id = ?").get(id)).toEqual({ context_start_message_id: null });
    expect(db.query("SELECT id FROM session_checkpoints WHERE id = ?").get(checkpoint.id)).not.toBeNull();
    await restart();
    await consume(await client.submitTurn(id, { content: "Inspect current state" }));
    const messages = JSON.stringify(requests.at(-1));
    expect(messages).toContain("OLD_SOURCE_0");
    expect(messages).toContain("Recorded user undo");
    expect(messages).toContain("src/parser.ts");
    expect(messages).not.toContain("Historical conversation checkpoint");
    expect((await client.getSessionState(id)).session.turns[0]?.responseText).toBe("Answer 0");
    // Room for all five turns beside a project chat's whole tool list.
  }, { undo: true, capacity: 48_000 });
});

test("undo during summarization prevents committing a stale checkpoint", async () => {
  await fixture(async ({ client, id, originalTurns, consume, setStream, db }) => {
    let started!: () => void; let finish!: () => void;
    const ready = new Promise<void>((resolve) => { started = resolve; });
    const proceed = new Promise<void>((resolve) => { finish = resolve; });
    setStream(async function* () {
      started(); await proceed;
      yield { type: "text_delta", delta: summary };
      yield { type: "finish", reason: "stop" };
    });
    const submitted = await client.compactSession(id, SUMMARIZE);
    try {
      await ready;
      await client.undo(id, { turnId: originalTurns[0], paths: ["src/parser.ts"] });
    } finally { finish(); }
    const events = await consume(submitted);
    expect(events.at(-1)?.type).toBe("turn.failed");
    expect(events.at(-1)?.payload.message).toContain("Session context changed");
    expect(events.some((event) => event.type === "session.compacted" || event.type === "message.delta")).toBe(false);
    expect(db.query("SELECT id FROM session_checkpoints").all()).toEqual([]);
    expect((await client.getSessionState(id)).checkpoint).toBeNull();
  }, { undo: true });
});

test("a persistence failure rolls back the checkpoint, context cursor, and completion together", async () => {
  await fixture(async ({ client, id, db, initialMessages, consume }) => {
    const writer = new Database(db.filename);
    try {
      writer.run(`CREATE TRIGGER reject_compaction BEFORE INSERT ON events WHEN new.type = 'session.compacted'
        BEGIN SELECT RAISE(ABORT, 'Injected checkpoint failure'); END;`);
      const submitted = await client.compactSession(id, SUMMARIZE);
      const events = await consume(submitted);
      expect(events.at(-1)?.type).toBe("turn.failed");
      expect(events.some((event) => event.type === "session.compacted" || event.type === "message.delta")).toBe(false);
      expect(db.query("SELECT id FROM session_checkpoints").all()).toEqual([]);
      expect(db.query("SELECT * FROM model_messages ORDER BY id").all()).toEqual(initialMessages);
      expect(db.query("SELECT context_start_message_id FROM sessions WHERE id = ?").get(id)).toEqual({ context_start_message_id: null });
      expect((await client.getSessionState(id)).checkpoint).toBeNull();
    } finally { writer.close(); }
  });
});

test("shutdown cancels a summary without publishing a checkpoint", async () => {
  await fixture(async ({ client, id, setStream, close, restart }) => {
    let started!: () => void;
    const ready = new Promise<void>((resolve) => { started = resolve; });
    setStream(async function* (_messages, _tools, signal): AsyncGenerator<ProviderStreamEvent> {
      started(); await new Promise<void>((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
    });
    await client.compactSession(id, SUMMARIZE); await ready; await close(); await restart();
    expect((await client.getSessionState(id)).checkpoint).toBeNull();
  });
});

test("agent compact_session schedules one checkpoint after the calling turn completes", async () => {
  await fixture(async ({ client, id, consume, setStream, requests }) => {
    let calls = 0;
    setStream(async function* (messages, tools) {
      if (messages[0]?.content?.includes("immutable coding-session checkpoints")) {
        yield { type: "text_delta", delta: summary };
      } else if (++calls === 1) {
        expect(tools.some(tool => tool.name === "compact_session")).toBe(true);
        yield { type: "tool_call_delta", index: 0, idDelta: "compact", nameDelta: "compact_session", argumentsDelta: '{"instructions":"Preserve parser tests"}' };
        yield { type: "tool_call_delta", index: 1, idDelta: "compact-again", nameDelta: "compact_session", argumentsDelta: '{}' };
        yield { type: "finish", reason: "tool_calls" };
        return;
      } else {
        expect(messages.some(message => message.role === "tool" && message.content?.includes('"status":"scheduled"'))).toBe(true);
        expect((await client.getSessionState(id)).session.turns.at(-1)?.kind).not.toBe("compaction");
        yield { type: "text_delta", delta: "Compaction scheduled." };
      }
      yield { type: "finish", reason: "stop" };
    });
    const submitted = await client.submitTurn(id, { content: "Compact the session", permissionMode: "allow" });
    expect((await consume(submitted)).at(-1)?.type).toBe("turn.completed");
    for (let i = 0; i < 100; i++) {
      if ((await client.getSessionState(id)).checkpoint) break;
      await Bun.sleep(10);
    }
    const state = await client.getSessionState(id);
    expect(state.checkpoint?.instructions).toBe("Preserve parser tests");
    expect(state.session.turns.filter(turn => turn.kind === "compaction")).toHaveLength(1);
    expect(requests.at(-1)?.[1]?.content).toContain("Preserve parser tests");
    // A window large enough that compact_session is in the list itself, not behind tool_search.
  }, { undo: true, capacity: 64_000 });
});

test("cancelling the calling turn discards scheduled agent compaction", async () => {
  await fixture(async ({ client, id, consume, setStream }) => {
    let calls = 0;
    const ready = Promise.withResolvers<void>();
    setStream(async function* (_messages, _tools, signal) {
      if (++calls === 1) {
        yield { type: "tool_call_delta", index: 0, idDelta: "compact", nameDelta: "compact_session", argumentsDelta: '{}' };
        yield { type: "finish", reason: "tool_calls" };
      } else {
        ready.resolve();
        await new Promise<void>((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
      }
    });
    const submitted = await client.submitTurn(id, { content: "Compact", permissionMode: "allow" });
    await ready.promise;
    await client.cancelTurn(submitted.turn.id);
    await consume(submitted);
    await Bun.sleep(20);
    const state = await client.getSessionState(id);
    expect(state.checkpoint).toBeNull();
    expect(state.session.turns.some(turn => turn.kind === "compaction")).toBe(false);
  }, { undo: true });
});
test("invalid agent compaction arguments cannot target another session", async () => {
  await fixture(async ({ client, id, consume, setStream }) => {
    let calls = 0;
    setStream(async function* (messages) {
      if (++calls === 1) {
        yield { type: "tool_call_delta", index: 0, idDelta: "compact", nameDelta: "compact_session", argumentsDelta: '{"sessionId":"another-session"}' };
        yield { type: "finish", reason: "tool_calls" };
      } else {
        expect(messages.some(message => message.role === "tool" && message.content?.includes("Only compaction instructions"))).toBe(true);
        yield { type: "text_delta", delta: "Invalid request rejected." };
        yield { type: "finish", reason: "stop" };
      }
    });
    await consume(await client.submitTurn(id, { content: "Compact", permissionMode: "allow" }));
    expect((await client.getSessionState(id)).session.turns.some(turn => turn.kind === "compaction")).toBe(false);
    // Room enough that the tool list alone never asks for a compaction: this is about the arguments.
  }, { undo: true, capacity: 64_000 });
});

test("failure of the calling turn discards scheduled compaction", async () => {
  await fixture(async ({ client, id, consume, setStream }) => {
    let calls = 0;
    setStream(async function* () {
      if (++calls === 1) {
        yield { type: "tool_call_delta", index: 0, idDelta: "compact", nameDelta: "compact_session", argumentsDelta: '{}' };
        yield { type: "finish", reason: "tool_calls" };
      } else throw new Error("Injected failure after scheduling");
    });
    const events = await consume(await client.submitTurn(id, { content: "Compact", permissionMode: "allow" }));
    expect(events.at(-1)?.type).toBe("turn.failed");
    const state = await client.getSessionState(id);
    expect(state.checkpoint).toBeNull();
    expect(state.session.turns.some(turn => turn.kind === "compaction")).toBe(false);
  }, { undo: true });
});
// The assistant's chat never ends: it summarizes itself after a turn once its
// last request used most of the room, so it never reaches the planner's
// trimming, which would change the start of every request after it.
async function settledTurns(client: DemesneClient, id: string, count: number) {
  // A summary is queued just after the turn that called for it completes.
  await new Promise((resolve) => setTimeout(resolve, 50));
  for (let i = 0; i < 100; i++) {
    const turns = (await client.getSessionState(id)).session.turns;
    if (turns.length >= count && turns.every((turn) => !["queued", "running"].includes(turn.status))) return turns;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("Turns did not settle");
}

function usingTokens(inputTokens: number): TurnProcessor["stream"] {
  return async function* (messages) {
    if (messages[0]?.content?.includes("immutable coding-session checkpoints")) yield { type: "text_delta", delta: summary };
    else yield { type: "text_delta", delta: "Here's what I found" };
    yield { type: "finish", reason: "stop" };
    yield { type: "usage", usage: { inputTokens, outputTokens: 200, totalTokens: inputTokens + 200 } };
  };
}

test("the assistant's chat summarizes itself once a request fills three quarters of the room", async () => {
  await fixture(async ({ client, id, consume, setStream }) => {
    // 32768 window, 1024 for the reply: three quarters of the rest is 23808.
    setStream(usingTokens(23000));
    await consume(await client.submitTurn(id, { content: "What's on today?" }));
    expect((await settledTurns(client, id, 6)).map((turn) => turn.kind)).not.toContain("compaction");
    setStream(usingTokens(24000));
    await consume(await client.submitTurn(id, { content: "And tomorrow?" }));
    const turns = await settledTurns(client, id, 8);
    expect(turns.at(-1)).toMatchObject({ kind: "compaction", status: "completed", content: "/compact" });
    expect((await client.getSessionState(id)).checkpoint).not.toBeNull();
    // Right after a summary there is nothing older to summarize yet.
    await consume(await client.submitTurn(id, { content: "Thanks" }));
    const after = await settledTurns(client, id, 9);
    expect(after).toHaveLength(9);
    expect(after.at(-1)?.kind).not.toBe("compaction");
  }, { assistant: true });
});

test("other chats compact themselves from notes, with no model call, once a request fills three quarters of the room", async () => {
  await fixture(async ({ client, id, consume, setStream, requests }) => {
    setStream(usingTokens(23000));
    await consume(await client.submitTurn(id, { content: "Keep going" }));
    expect((await settledTurns(client, id, 6)).map((turn) => turn.kind)).not.toContain("compaction");
    setStream(usingTokens(24000));
    await consume(await client.submitTurn(id, { content: "Never push to main. Keep going" }));
    const before = requests.length;
    const turns = await settledTurns(client, id, 8);
    expect(turns.at(-1)).toMatchObject({ kind: "compaction", status: "completed", content: "/compact" });
    expect(requests.length).toBe(before);
    const checkpoint = (await client.getSessionState(id)).checkpoint!;
    expect(checkpoint.notes).toHaveLength(5);
    expect(checkpoint.notes![0]).toContain("You asked: Request 0: preserve Unicode support");
    expect(checkpoint.summary).toContain("### Turn notes, oldest first");
    expect(checkpoint.summary).not.toContain("OLD_SOURCE_0");
  });
});

test("past two fifths of the window the model writes a hidden note, kept for compaction and never shown", async () => {
  await fixture(async ({ client, id, consume, setStream, requests, db }) => {
    setStream(async function* () {
      yield { type: "text_delta", delta: "Done.\n\n<turn-" };
      yield { type: "text_delta", delta: "note>\nDecided: a shared lexer\nKeep: the port is 4317\n</turn-note>" };
      yield { type: "finish", reason: "stop" };
      yield { type: "usage", usage: { inputTokens: 9000, outputTokens: 40, totalTokens: 9040 } };
    });
    await consume(await client.submitTurn(id, { content: "Finish the parser" }));
    // Asked for in a note with the message: the instructions don't change as a chat grows (chat-notes.ts).
    expect(requests.at(-1)![0]?.content).not.toContain("<turn-note>");
    expect(requests.at(-1)!.at(-1)?.content).toContain("<turn-note>");
    const state = await client.getSessionState(id);
    expect(state.session.turns.at(-1)?.responseText).toBe("Done.");
    expect(state.latestProviderCall?.contextPlan?.parts?.keep).toEqual([]);
    const stored = db.query("SELECT content FROM model_messages ORDER BY id DESC LIMIT 1").get() as { content: string };
    expect(stored.content).toContain("Decided: a shared lexer");
  }, { capacity: 16384 });
});

test("a turn swapped for its note can be recalled whole", async () => {
  await fixture(async ({ client, id, consume, setStream, requests }) => {
    await consume(await client.compactSession(id));
    const checkpoint = (await client.getSessionState(id)).checkpoint!;
    expect(checkpoint.noteTurnIds).toHaveLength(3);
    let offered: string[] = [];
    setStream(async function* (messages, tools) {
      offered = tools.map((tool) => tool.name);
      if (!messages.some((message) => message.role === "tool" && message.toolCallId === "recall")) {
        yield { type: "tool_call_delta", index: 0, idDelta: "recall", nameDelta: "recall_turn", argumentsDelta: '{"note":1}' };
        yield { type: "finish", reason: "tool_calls" };
      } else {
        yield { type: "text_delta", delta: "It read the parser." };
        yield { type: "finish", reason: "stop" };
      }
      yield { type: "usage", usage: { inputTokens: 2000, outputTokens: 20, totalTokens: 2020 } };
    });
    await consume(await client.submitTurn(id, { content: "What exactly did the first turn read?" }));
    expect(offered).toContain("recall_turn");
    const recalled = requests.at(-1)!.find((message) => message.role === "tool" && message.toolCallId === "recall");
    expect(recalled?.content).toContain("User: Request 0: preserve Unicode support");
    expect(recalled?.content).toContain("OLD_SOURCE_0");
  });
});

test("the Keep list takes your additions and removals, and compaction carries them", async () => {
  await fixture(async ({ client, id, consume }) => {
    await client.request(`/v1/sessions/${id}/keep`, { method: "POST", body: JSON.stringify({ add: "The port is 4317" }) });
    const { keep } = await client.editKeep(id, { add: "Never push to main" });
    expect(keep).toEqual(["The port is 4317", "Never push to main"]);
    expect((await client.editKeep(id, { remove: "the port is 4317" })).keep).toEqual(["Never push to main"]);
    await consume(await client.compactSession(id));
    const checkpoint = (await client.getSessionState(id)).checkpoint!;
    expect(checkpoint.keep).toEqual(["Never push to main"]);
    expect(checkpoint.summary).toContain("- Never push to main");
  });
});

test("a chat past two fifths compacts from its notes once it has sat idle long enough for the cache to go cold", async () => {
  await fixture(async ({ client, id, consume, setStream }) => {
    setStream(usingTokens(14000));
    await consume(await client.submitTurn(id, { content: "Keep going" }));
    expect((await client.getSessionState(id)).checkpoint).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 150));
    const turns = await settledTurns(client, id, 7);
    expect(turns.at(-1)).toMatchObject({ kind: "compaction", status: "completed" });
    expect((await client.getSessionState(id)).checkpoint?.notes).toHaveLength(4);
  }, { compactAwayMs: 50 });
});
