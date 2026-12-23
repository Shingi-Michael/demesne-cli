import { afterEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Database } from "bun:sqlite";
import { DemesneStore } from "../src/index.ts";
import type { ContextPlan } from "@demesne/protocol";

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe("DemesneStore", () => {
  test("defaults to manual approval and persists a session-scoped policy and event", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, "demesne.sqlite");
    const store = new DemesneStore(databasePath);
    const { session } = store.createSession("Automatic");
    const { session: other } = store.createSession("Manual");
    expect(session.autoApprove).toBe(false);
    expect(store.isSessionAutoApprove("missing")).toBe(false);
    const enabled = store.setSessionAutoApprove(session.id, true);
    expect(enabled.session.autoApprove).toBe(true);
    expect(enabled.event).toMatchObject({ type: "session.permissions_changed", sessionId: session.id, payload: { autoApprove: true } });
    expect(store.isSessionAutoApprove(other.id)).toBe(false);
    expect(store.setSessionAutoApprove(session.id, true).event).toBeNull();
    store.close();
    const reopened = new DemesneStore(databasePath);
    expect(reopened.getSession(session.id)?.autoApprove).toBe(true);
    expect(reopened.isSessionAutoApprove(session.id)).toBe(true);
    expect(reopened.setSessionAutoApprove(session.id, false).event?.payload).toEqual({ autoApprove: false });
    expect(reopened.isSessionAutoApprove(session.id)).toBe(false);
    expect(reopened.listSessions().every(session => session.autoApprove === false)).toBe(true);
    expect(reopened.getSession(session.id)?.acceptEdits).toBe(false);
    expect(reopened.setSessionAcceptEdits(session.id, true).event?.payload).toEqual({ acceptEdits: true });
    expect(reopened.isSessionAcceptEdits(session.id)).toBe(true);
    expect(reopened.isSessionAcceptEdits(other.id)).toBe(false);
    expect(reopened.setSessionAcceptEdits(session.id, true).event).toBeNull();
    reopened.close();
  });

  test("keeps the legacy fromDrive marker across a reopen and an older database", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, "demesne.sqlite");
    const store = new DemesneStore(databasePath);
    const { session } = store.createSession("Legacy marker");
    const mine = store.createTurn(session.id, "Typed by you");
    expect(mine.turn.fromDrive).toBeUndefined();
    store.database.run("UPDATE turns SET status = 'completed' WHERE id = ?", [mine.turn.id]);
    const drive = store.createTurn(session.id, "Run the checks", "allow", undefined, false, "chat", [], true);
    expect(drive.event.payload).toMatchObject({ fromDrive: true });
    store.close();
    const reopened = new DemesneStore(databasePath);
    expect(reopened.getSession(session.id)?.turns.map(turn => turn.fromDrive ?? false)).toEqual([false, true]);
    reopened.database.run("ALTER TABLE turns DROP COLUMN from_drive");
    reopened.close();
    const migrated = new DemesneStore(databasePath);
    expect(migrated.getSession(session.id)?.turns.map(turn => turn.fromDrive ?? false)).toEqual([false, false]);
    migrated.close();
  });

  test("migrates schema 6 sessions to manual approval without losing history", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, "demesne.sqlite");
    const store = new DemesneStore(databasePath);
    const { session } = store.createSession("Legacy");
    const { turn } = store.createTurn(session.id, "Saved request");
    store.database.run("ALTER TABLE sessions DROP COLUMN auto_approve");
    store.database.run("PRAGMA user_version = 6");
    store.close();
    const migrated = new DemesneStore(databasePath);
    expect(migrated.database.query("PRAGMA user_version").get()).toEqual({ user_version: 8 });
    expect(migrated.getSession(session.id)).toMatchObject({ title: "Legacy", autoApprove: false, turns: [{ id: turn.id, content: "Saved request" }] });
    expect(migrated.isSessionAutoApprove(session.id)).toBe(false);
    expect(migrated.database.query("PRAGMA foreign_key_check").all()).toEqual([]);
    migrated.close();
  });

  test("marks unfinished turns as interrupted when the journal reopens", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, "demesne.sqlite");
    const first = new DemesneStore(databasePath);
    const { session } = first.createSession("Crash recovery");
    const { turn } = first.createTurn(session.id, "Do not repeat side effects");
    first.startTurn(turn.id);
    first.startProviderCall(turn.id, "test-provider", "test-model");
    first.close();

    const second = new DemesneStore(databasePath);
    const recovered = second.getSession(session.id);
    const events = second.eventsAfter(session.id, 0);

    expect(recovered?.turns[0]?.status).toBe("interrupted");
    expect(events.at(-1)?.type).toBe("turn.interrupted");
    expect(events.at(-1)?.turnId).toBe(turn.id);
    expect(events.at(-2)?.type).toBe("model.request_interrupted");
    second.close();
  });

  test("rejects a database created by a newer storage schema", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, "demesne.sqlite");
    const database = new Database(databasePath, { create: true });
    database.run("PRAGMA user_version = 99");
    database.close();
    expect(() => new DemesneStore(databasePath)).toThrow("newer than supported schema");
  });

  test("clears unresolved permissions during crash recovery", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, "demesne.sqlite");
    const first = new DemesneStore(databasePath);
    const { session } = first.createSession("Permission recovery");
    const { turn } = first.createTurn(session.id, "Edit", "ask");
    first.startTurn(turn.id);
    const { providerCallId } = first.startProviderCall(turn.id, "provider", "model");
    first.settleProviderCall(providerCallId, "completed");
    const { toolCallId } = first.recordToolCall(turn.id, providerCallId, "call", "edit_file", "{}");
    first.requestToolPermission(toolCallId, "write", "edit file");
    first.close();

    const second = new DemesneStore(databasePath);
    expect(second.getSessionState(session.id)?.pendingPermissions).toEqual([]);
    expect(second.database.query("SELECT status, permission_status FROM tool_calls WHERE id = ?").get(toolCallId)).toEqual({
      status: "interrupted",
      permission_status: "denied",
    });
    second.close();
  });

  test("journals reasoning separately from the final response", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const store = new DemesneStore(join(directory, "demesne.sqlite"));
    const { session } = store.createSession("Reasoning");
    const { turn } = store.createTurn(session.id, "Think through this");
    expect(turn.thinkingEnabled).toBeNull();
    store.startTurn(turn.id);

    store.appendReasoningDelta(turn.id, "private working");
    store.appendMessageDelta(turn.id, "final answer");

    const events = store.eventsAfter(session.id, 0);
    expect(events.find((event) => event.type === "reasoning.delta")?.payload).toEqual({ delta: "private working" });
    expect(store.getTurn(turn.id)?.responseText).toBe("final answer");
    store.close();
  });

  test("a turn's text keeps its messages apart", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const store = new DemesneStore(join(directory, "demesne.sqlite"));
    const { session } = store.createSession("Two messages");
    const { turn } = store.createTurn(session.id, "Fix the basket");
    store.startTurn(turn.id);
    store.appendMessageDelta(turn.id, "Reading the ");
    store.appendMessageDelta(turn.id, "file first.");
    store.appendModelMessage(turn.id, { role: "assistant", content: "Reading the file first." });
    store.appendMessageDelta(turn.id, "An empty basket ");
    store.appendMessageDelta(turn.id, "now totals 0.");
    store.appendModelMessage(turn.id, { role: "assistant", content: "An empty basket now totals 0." });
    expect(store.getTurn(turn.id)?.responseText).toBe("Reading the file first.\n\nAn empty basket now totals 0.");
    store.close();
  });

  test("cancelling a permission wait clears persisted permission state", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const store = new DemesneStore(join(directory, "demesne.sqlite"));
    const { session } = store.createSession("Cancelled permission");
    const { turn } = store.createTurn(session.id, "Edit the file", "ask");
    store.startTurn(turn.id);
    const { providerCallId } = store.startProviderCall(turn.id, "provider", "model");
    store.settleProviderCall(providerCallId, "completed");
    const { toolCallId } = store.recordToolCall(turn.id, providerCallId, "edit", "edit_file", "{}");
    const { permissionId } = store.requestToolPermission(toolCallId, "write", "Edit file");

    expect(store.getSessionState(session.id)?.pendingPermissions).toHaveLength(1);
    store.cancelTurn(turn.id);

    expect(store.getSessionState(session.id)?.pendingPermissions).toEqual([]);
    expect(store.database.query("SELECT status, permission_status FROM tool_calls WHERE id = ?").get(toolCallId)).toEqual({
      status: "cancelled",
      permission_status: "cancelled",
    });
    expect(() => store.resolveToolPermission(permissionId, "allow_once")).toThrow("no longer pending");
    expect(() => store.startToolCall(toolCallId)).toThrow("not pending");
    store.close();
  });

  test("persists structured model messages across restarts", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, "demesne.sqlite");
    const first = new DemesneStore(databasePath);
    const { session } = first.createSession("Structured transcript");
    const { turn } = first.createTurn(session.id, "Inspect the file");
    first.startTurn(turn.id);
    first.appendModelMessage(turn.id, { role: "user", content: "Inspect the file" });
    first.appendModelMessage(turn.id, {
      role: "assistant",
      content: null,
      toolCalls: [{ id: "call-1", name: "read_file", arguments: "{\"path\":\"a.txt\"}" }],
    });
    first.appendModelMessage(turn.id, { role: "tool", toolCallId: "call-1", content: "contents" });
    first.appendModelMessage(turn.id, { role: "assistant", content: "The file contains contents." });
    first.completeTurn(turn.id);
    first.close();

    const second = new DemesneStore(databasePath);
    expect(second.getCompletedModelTranscript(session.id).map((entry) => entry.message)).toEqual([
      { role: "user", content: "Inspect the file" },
      {
        role: "assistant",
        content: null,
        toolCalls: [{ id: "call-1", name: "read_file", arguments: "{\"path\":\"a.txt\"}" }],
      },
      { role: "tool", toolCallId: "call-1", content: "contents" },
      { role: "assistant", content: "The file contains contents." },
    ]);
    second.close();
  });

  test("backfills tool transcripts and persists exact provider metrics", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, "demesne.sqlite");
    const first = new DemesneStore(databasePath);
    const { session } = first.createSession("Legacy tool transcript");
    const { turn } = first.createTurn(session.id, "Read a.txt");
    expect(() => first.startProviderCall(turn.id, "provider", "model")).toThrow("cannot start from queued");
    first.startTurn(turn.id);
    const contextPlan: ContextPlan = {
      schemaVersion: 1,
      estimator: { method: "openai-json-utf8-bytes-divisor-3", version: 1 },
      capacityTokens: 8_192,
      reserves: { outputTokens: 1_536, toolResultTokens: 768, safetyTokens: 512, totalTokens: 2_816 },
      maximumPlannedInputTokens: 5_376,
      hardInputLimitTokens: 6_656,
      originalEstimatedInputTokens: 101,
      estimatedInputTokens: 100,
      estimatedMessageTokens: 80,
      estimatedToolDefinitionTokens: 20,
      budgetStatus: "within_soft_limit",
      actions: [],
    };
    const { providerCallId } = first.startProviderCall(turn.id, "provider", "model", {
      profile: "balanced-32gb",
      thinkingEnabled: false,
      contextPlan,
    });
    const { toolCallId } = first.recordToolCall(turn.id, providerCallId, "provider-tool", "read_file", "{\"path\":\"a.txt\"}");
    first.startToolCall(toolCallId);
    first.settleToolCall(toolCallId, "completed", "contents");
    first.recordProviderUsage(providerCallId, {
      inputTokens: 100,
      outputTokens: 20,
      totalTokens: 120,
      cachedInputTokens: 80,
      cacheWriteTokens: 15,
    });
    const prefix = { sentChars: 900, previousChars: 700, keptChars: 120, brokeAt: "tools" as const, cause: "The tool list changed: added git_history", idleMs: 4000 };
    first.recordProviderPrefix(providerCallId, prefix);
    first.recordProviderMetrics(providerCallId, { queueDurationMs: 125, durationMs: 500, timeToFirstTokenMs: 75 });
    first.settleProviderCall(providerCallId, "completed");
    first.appendMessageDelta(turn.id, "Read the file.");
    first.completeTurn(turn.id);
    first.close();

    const second = new DemesneStore(databasePath);
    expect(second.getCompletedModelTranscript(session.id).map((entry) => entry.message)).toEqual([
      { role: "user", content: "Read a.txt" },
      {
        role: "assistant",
        content: null,
        toolCalls: [{ id: "provider-tool", name: "read_file", arguments: "{\"path\":\"a.txt\"}" }],
      },
      { role: "tool", toolCallId: "provider-tool", content: "contents" },
      { role: "assistant", content: "Read the file." },
    ]);
    expect(second.database.query(`
      SELECT cached_input_tokens, cache_write_tokens, queue_duration_ms, duration_ms, time_to_first_token_ms
      FROM provider_calls WHERE id = ?
    `).get(providerCallId)).toEqual({
      cached_input_tokens: 80,
      cache_write_tokens: 15,
      queue_duration_ms: 125,
      duration_ms: 500,
      time_to_first_token_ms: 75,
    });
    expect(second.getSessionState(session.id)?.latestProviderCall).toEqual({
      provider: "provider",
      model: "model",
      contextPlan,
      usage: { inputTokens: 100, outputTokens: 20, totalTokens: 120, cachedInputTokens: 80, cacheWriteTokens: 15 },
      metrics: { queueDurationMs: 125, durationMs: 500, timeToFirstTokenMs: 75 },
      prefix,
    });
    second.close();
  });

  test.each(["failed", "cancelled", "interrupted"] as const)("restores valid findings from %s turns without dangling calls or changing the journal", (status) => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-context-recovery-"));
    temporaryDirectories.push(directory);
    const path = join(directory, "state.sqlite");
    let store = new DemesneStore(path);
    try {
      const { session } = store.createSession("Recover findings");
      const { turn } = store.createTurn(session.id, "Inspect parser and lexer");
      store.startTurn(turn.id);
      store.appendModelMessage(turn.id, { role: "user", content: turn.content });
      // Some providers reuse tool IDs between rounds. Match results within each
      // assistant batch, never by ID across the whole historical turn.
      store.appendModelMessage(turn.id, { role: "assistant", content: "Inspecting", toolCalls: [{ id: "read", name: "read_file", arguments: '{"path":"parser.ts"}' }] });
      store.appendModelMessage(turn.id, { role: "tool", toolCallId: "read", content: "Parser finding", imageArtifactIds: ["retained-image"] });
      store.appendModelMessage(turn.id, { role: "assistant", content: null, toolCalls: [
        { id: "read", name: "read_file", arguments: '{"path":"lexer.ts"}' },
        { id: "pending", name: "write_file", arguments: '{"path":"parser.ts","content":"unfinished"}' },
      ] });
      store.appendModelMessage(turn.id, { role: "tool", toolCallId: "read", content: "Lexer finding" });
      store.appendModelMessage(turn.id, { role: "tool", toolCallId: "orphan", content: "Must not reach the provider" });
      if (status === "failed") store.failTurn(turn.id, "Connection lost");
      else if (status === "cancelled") store.cancelTurn(turn.id);
      // Leave the last case running to exercise daemon-crash recovery.
      store.close(); store = new DemesneStore(path);
      const raw = store.database.query("SELECT * FROM model_messages ORDER BY id").all();
      const restored = store.getModelContextTranscript(session.id).map((entry) => entry.message);
      expect(store.getCompletedModelTranscript(session.id)).toEqual([]);
      expect(restored.filter((message) => message.role === "tool")).toEqual([
        { role: "tool", toolCallId: "read", content: "Parser finding", imageArtifactIds: ["retained-image"] },
        { role: "tool", toolCallId: "read", content: "Lexer finding" },
      ]);
      expect(restored.filter((message) => message.role === "assistant").flatMap((message) => message.toolCalls ?? [])).toHaveLength(2);
      expect(restored.at(-1)?.content).toContain(`Historical turn ended ${status}`);
      expect(JSON.stringify(restored)).not.toContain("unfinished");
      expect(JSON.stringify(restored)).not.toContain("Must not reach");
      expect(store.database.query("SELECT * FROM model_messages ORDER BY id").all()).toEqual(raw);
    } finally { store.close(); }
  });

  test("migrates the previous constrained schema without losing journal entries", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, "legacy.sqlite");
    const legacy = new Database(databasePath, { create: true });
    legacy.run(`
      CREATE TABLE sessions (id TEXT PRIMARY KEY, title TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE turns (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES sessions(id),
        content TEXT NOT NULL,
        response_text TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL check (status IN ('queued', 'running', 'completed', 'interrupted', 'failed')),
        created_at TEXT NOT NULL,
        completed_at TEXT
        ,permission_mode TEXT NOT NULL DEFAULT 'deny'
        ,thinking_enabled INTEGER
      );
      CREATE TABLE events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        occurred_at TEXT NOT NULL,
        workspace_id TEXT,
        session_id TEXT NOT NULL REFERENCES sessions(id),
        turn_id TEXT REFERENCES turns(id),
        agent_run_id TEXT,
        payload TEXT NOT NULL
      );
      CREATE TABLE provider_calls (
        id TEXT PRIMARY KEY,
        turn_id TEXT NOT NULL REFERENCES turns(id),
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        status TEXT NOT NULL,
        started_at TEXT NOT NULL,
        completed_at TEXT,
        input_tokens INTEGER,
        output_tokens INTEGER,
        total_tokens INTEGER,
        error_message TEXT
      );
      INSERT INTO sessions VALUES ('session', 'Legacy', '2026-08-23T00:00:00Z', '2026-08-23T00:00:00Z');
      INSERT INTO turns VALUES ('turn', 'session', 'Resume safely', '', 'running', '2026-08-23T00:00:00Z', NULL, 'ask', 1);
      INSERT INTO events VALUES (7, 'turn.created', '2026-08-23T00:00:00Z', NULL, 'session', 'turn', NULL, '{}');
      INSERT INTO provider_calls VALUES ('call', 'turn', 'provider', 'model', 'running', '2026-08-23T00:00:00Z', NULL, NULL, NULL, NULL, NULL);
    `);
    legacy.close();

    const migrated = new DemesneStore(databasePath);
    expect(migrated.getTurn("turn")?.status).toBe("interrupted");
    expect(migrated.getTurn("turn")?.permissionMode).toBe("ask");
    expect(migrated.getTurn("turn")?.thinkingEnabled).toBe(true);
    expect(migrated.eventsAfter("session", 0).map((event) => event.eventId)).toEqual([7, 8, 9]);
    expect(
      (migrated.database.query("PRAGMA table_info(provider_calls)").all() as Array<{ name: string }>)
        .map((column) => column.name),
    ).toEqual(expect.arrayContaining([
      "cached_input_tokens",
      "queue_duration_ms",
      "duration_ms",
      "time_to_first_token_ms",
      "context_plan_json",
    ]));
    expect(migrated.database.query("PRAGMA foreign_key_check").all()).toEqual([]);
    migrated.close();
  });

  test("renames and archives sessions without losing transcripts", () => {
    const store = new DemesneStore(":memory:");
    const { session } = store.createSession("Original");
    const renamed = store.renameSession(session.id, "  Better title  ");
    expect(renamed.session.title).toBe("Better title");
    expect(renamed.event.type).toBe("session.renamed");
    expect(store.listSessions().map((entry) => entry.id)).toEqual([session.id]);

    const archived = store.archiveSession(session.id);
    expect(archived.session.archivedAt).toBeTruthy();
    expect(archived.event.type).toBe("session.archived");
    expect(store.listSessions()).toEqual([]);
    expect(store.listSessions(100, { includeArchived: true }).map((entry) => entry.id)).toEqual([session.id]);
    expect(() => store.archiveSession(session.id)).toThrow("already archived");
    store.close();
  });

  test("pins a chat, lists the archived ones, and restores one", () => {
    const store = new DemesneStore(":memory:");
    const { session } = store.createSession("Keep me");
    expect(store.setSessionPinned(session.id, true).pinnedAt).toBeTruthy();
    expect(store.setSessionPinned(session.id, false).pinnedAt).toBeUndefined();
    store.archiveSession(session.id);
    expect(store.listSessions(100, { archivedOnly: true }).map((entry) => entry.id)).toEqual([session.id]);
    const restored = store.restoreSession(session.id);
    expect(restored.event.type).toBe("session.restored");
    expect(restored.session.archivedAt).toBeUndefined();
    expect(store.listSessions().map((entry) => entry.id)).toEqual([session.id]);
    expect(store.listSessions(100, { archivedOnly: true })).toEqual([]);
    expect(() => store.restoreSession(session.id)).toThrow("not archived");
    store.close();
  });

  test("stores plan-only turns and reports them on the turn", () => {
    const store = new DemesneStore(":memory:");
    const { session } = store.createSession("Plan mode");
    const { turn, event } = store.createTurn(session.id, "Draft a plan", "deny", undefined, true);
    expect(turn.planOnly).toBe(true);
    expect(event.payload.planOnly).toBe(true);
    expect(store.getTurn(turn.id)?.planOnly).toBe(true);
    const { session: chatSession } = store.createSession("Chat mode");
    const { turn: regular } = store.createTurn(chatSession.id, "Just chat");
    expect(regular.planOnly).toBeUndefined();
    store.close();
  });

  test("lists sessions with active turns", () => {
    const store = new DemesneStore(":memory:");
    const { session } = store.createSession("Active work");
    const { turn } = store.createTurn(session.id, "do it");

    const queued = store.listActiveTurns();
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({
      sessionId: session.id,
      title: "Active work",
      turnId: turn.id,
      status: "queued",
      workspaceRoot: null,
    });

    store.startTurn(turn.id);
    expect(store.listActiveTurns()[0]?.status).toBe("running");
    store.completeTurn(turn.id);
    expect(store.listActiveTurns()).toEqual([]);
    store.close();
  });

  test("records and clears a session's preferred model", () => {
    const store = new DemesneStore(":memory:");
    const { session } = store.createSession("Model preference");
    expect(session.preferredModel).toBeUndefined();
    expect(store.setSessionPreferredModel(session.id, "local-model").preferredModel).toBe("local-model");
    expect(store.getSession(session.id)?.preferredModel).toBe("local-model");
    expect(store.setSessionPreferredModel(session.id, null).preferredModel).toBeUndefined();
    store.close();
  });

  test("finds the messages that hold the words, with the words around them", () => {
    const store = new DemesneStore(":memory:");
    const say = (title: string, ask: string, answer: string) => {
      const { session } = store.createSession(title);
      const { turn } = store.createTurn(session.id, ask);
      store.startTurn(turn.id);
      store.appendModelMessage(turn.id, { role: "user", content: ask });
      store.appendModelMessage(turn.id, { role: "assistant", content: answer });
      store.completeTurn(turn.id);
      return { session, turn };
    };
    const first = say("Panel", "Why does the chat\nflicker?", "The border repaints the \"panel\" for each token.");
    const second = say("Picker", "Slim it down", "The list no longer flickers.");
    const gone = say("Gone", "flicker", "flicker");
    store.archiveSession(gone.session.id);

    // Newest first; the last word matches while you type it.
    const hits = store.searchMessages("flick");
    expect(hits.map((hit) => [hit.title, hit.role, hit.turnId])).toEqual([["Picker", "assistant", second.turn.id], ["Panel", "user", first.turn.id]]);
    expect(hits[1]!.snippet).toBe("Why does the chat \u0002flicker\u0003?");
    expect(hits[0]!.workspace).toBeNull();
    // Every word must be there, and signs in what you type are only signs.
    expect(store.searchMessages('repaints* "panel" (')).toHaveLength(1);
    expect(store.searchMessages("list panel")).toEqual([]);
    expect(store.searchMessages(" *() ")).toEqual([]);
    store.close();
  });

  test("searches titles and transcripts, excluding archived sessions", () => {
    const store = new DemesneStore(":memory:");
    const { session } = store.createSession("Parser work");
    const { turn } = store.createTurn(session.id, "Fix the tokenizer bug");
    store.startTurn(turn.id);
    store.appendModelMessage(turn.id, { role: "user", content: "Fix the tokenizer bug" });
    store.appendModelMessage(turn.id, { role: "assistant", content: "The lexer now handles unicode." });
    store.completeTurn(turn.id);

    const { session: archived } = store.createSession("Unrelated archived");
    store.archiveSession(archived.id);

    expect(store.searchSessions("tokenizer").map((entry) => entry.id)).toEqual([session.id]);
    expect(store.searchSessions("Parser").map((entry) => entry.id)).toEqual([session.id]);
    expect(store.searchSessions("unicode").map((entry) => entry.id)).toEqual([session.id]);
    expect(store.searchSessions("Unrelated")).toEqual([]);
    expect(store.searchSessions("missing")).toEqual([]);
    store.close();
  });

  test("exports visible requests and responses only", () => {
    const store = new DemesneStore(":memory:");
    const { session } = store.createSession("Export me");
    const { turn } = store.createTurn(session.id, "Summarize the parser");
    store.startTurn(turn.id);
    store.appendModelMessage(turn.id, { role: "user", content: "Summarize the parser" });
    store.appendReasoningDelta(turn.id, "hidden reasoning");
    store.appendModelMessage(turn.id, { role: "assistant", content: "It tokenizes and parses." });
    store.completeTurn(turn.id);

    const exported = store.getSessionExport(session.id);
    expect(exported.session.title).toBe("Export me");
    expect(exported.turns).toEqual([{
      id: turn.id,
      content: "Summarize the parser",
      status: "completed",
      createdAt: expect.any(String),
      responses: ["It tokenizes and parses."],
    }]);
    store.close();
  });

  test("partial reverts keep the turn undoable for the remaining files", () => {
    const store = new DemesneStore(":memory:");
    const { session } = store.createSession("Partial undo");
    const { turn } = store.createTurn(session.id, "edit two files");
    store.startTurn(turn.id);
    store.recordSnapshot(turn.id, [
      { path: "a.txt", existed: true, data: new TextEncoder().encode("a0\n") },
      { path: "b.txt", existed: true, data: new TextEncoder().encode("b0\n") },
    ]);
    store.recordSnapshotPostState(turn.id, [
      { path: "a.txt", existed: true, data: null, postHash: "ha" },
      { path: "b.txt", existed: true, data: null, postHash: "hb" },
    ]);
    store.completeTurn(turn.id);

    expect(store.undoableTurn(session.id)?.files.map((file) => file.path)).toEqual(["a.txt", "b.txt"]);
    const first = store.markTurnReverted(session.id, turn.id, ["a.txt"]);
    expect(first.complete).toBe(false);
    expect(first.event.payload.complete).toBe(false);
    expect(store.undoableTurn(session.id)?.files.map((file) => file.path)).toEqual(["b.txt"]);

    const all = store.snapshotsForTurn(session.id, turn.id)!;
    expect(all.find((file) => file.path === "a.txt")?.revertedAt).toBeTruthy();
    expect(all.find((file) => file.path === "b.txt")?.revertedAt).toBeUndefined();

    const second = store.markTurnReverted(session.id, turn.id, ["b.txt"]);
    expect(second.complete).toBe(true);
    expect(store.undoableTurn(session.id)).toBeNull();
    store.close();
  });

  test("creates private database files", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const dataDirectory = join(directory, "private");
    const databasePath = join(dataDirectory, "demesne.sqlite");
    const store = new DemesneStore(databasePath);
    store.createSession("Private");

    expect(statSync(dataDirectory).mode & 0o777).toBe(0o700);
    expect(statSync(databasePath).mode & 0o777).toBe(0o600);
    for (const suffix of ["-wal", "-shm"]) {
      if (existsSync(databasePath + suffix)) expect(statSync(databasePath + suffix).mode & 0o077).toBe(0);
    }

    for (const suffix of ["", "-wal", "-shm"]) {
      if (existsSync(databasePath + suffix)) chmodSync(databasePath + suffix, 0o644);
    }
    const reopened = new DemesneStore(databasePath);
    for (const suffix of ["", "-wal", "-shm"]) {
      if (existsSync(databasePath + suffix)) expect(statSync(databasePath + suffix).mode & 0o077).toBe(0);
    }
    reopened.close();
    store.close();
  });

  test("does not change an existing parent directory mode", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    chmodSync(directory, 0o755);
    const store = new DemesneStore(join(directory, "demesne.sqlite"));

    expect(statSync(directory).mode & 0o777).toBe(0o755);
    expect(statSync(join(directory, "demesne.sqlite")).mode & 0o777).toBe(0o600);
    store.close();
  });

  test("a chat keeps the pull request a tool opened", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const store = new DemesneStore(join(directory, "demesne.sqlite"));
    const { session } = store.createSession("PR", directory);
    const { turn } = store.createTurn(session.id, "Open a PR", "ask", false);
    store.startTurn(turn.id);
    const { providerCallId } = store.startProviderCall(turn.id, "provider", "model");
    store.settleProviderCall(providerCallId, "completed");
    const { toolCallId } = store.recordToolCall(turn.id, providerCallId, "provider-pr", "run_command", JSON.stringify({ argv: ["gh", "pr", "create", "--fill"] }));
    store.startToolCall(toolCallId);
    store.settleToolCall(toolCallId, "completed", "https://github.com/a/b/pull/12\n");
    expect(store.getSession(session.id)?.prUrl).toBe("https://github.com/a/b/pull/12");
    expect(store.setSessionPrUrl(session.id, null).prUrl).toBeUndefined();
    store.close();
  });

  test("persists workspace, tool, and permission lifecycle events", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const store = new DemesneStore(join(directory, "demesne.sqlite"));
    const { session, event: sessionEvent } = store.createSession("Tools", directory);
    const { turn } = store.createTurn(session.id, "Edit a file", "ask", false);
    store.startTurn(turn.id);
    const { providerCallId } = store.startProviderCall(turn.id, "provider", "model");
    store.settleProviderCall(providerCallId, "completed");
    const { toolCallId } = store.recordToolCall(turn.id, providerCallId, "provider-call", "edit_file", "{}");
    const { permissionId } = store.requestToolPermission(toolCallId, "write", "edit file.txt");
    store.resolveToolPermission(permissionId, "allow_once");
    store.startToolCall(toolCallId);
    store.settleToolCall(toolCallId, "completed", JSON.stringify({ path: "file.txt", created: true, bytes: 2 }));
    const { toolCallId: writeCallId } = store.recordToolCall(turn.id, providerCallId, "provider-call-write", "write_file", "{}");
    const { permissionId: writePermissionId } = store.requestToolPermission(writeCallId, "write", "write created.txt");
    store.resolveToolPermission(writePermissionId, "allow_once");
    store.startToolCall(writeCallId);
    store.settleToolCall(writeCallId, "completed", JSON.stringify({ path: "created.txt", created: true, bytes: 3 }));
    const { toolCallId: commandId } = store.recordToolCall(turn.id, providerCallId, "provider-command", "run_command", "{}");
    store.startToolCall(commandId);
    store.settleToolCall(commandId, "completed", JSON.stringify({ exitCode: 1, stdout: "x".repeat(20_000), stderr: "test failed" }));

    const snapshot = store.getSession(session.id);
    const events = store.eventsAfter(session.id, 0, 100);
    if (!session.workspace) throw new Error("Expected a workspace-bound session");
    const workspaceId = session.workspace.id;
    expect(snapshot?.workspace).toEqual({ id: workspaceId, root: directory });
    expect(snapshot?.turns[0]?.permissionMode).toBe("ask");
    expect(snapshot?.turns[0]?.thinkingEnabled).toBe(false);
    expect(events.find((event) => event.type === "turn.created")?.payload.thinkingEnabled).toBe(false);
    expect(sessionEvent.workspaceId).toBe(workspaceId);
    expect(events.every((event) => event.workspaceId === workspaceId)).toBe(true);
    expect(events.map((event) => event.type)).toContain("permission.resolved");
    expect(events.map((event) => event.type)).toContain("tool.call_completed");
    expect(events.find((event) => event.type === "tool.call_completed")?.payload).toMatchObject({
      path: "file.txt",
      created: true,
      bytes: 2,
    });
    expect(events.find((event) => event.type === "tool.call_completed" && event.payload.name === "write_file")?.payload).toMatchObject({
      path: "created.txt",
      created: true,
      bytes: 3,
    });
    expect(events.find((event) => event.type === "tool.call_completed" && event.payload.name === "run_command")?.payload).toMatchObject({
      exitCode: 1, stdout: "x".repeat(16_000), stderr: "test failed", outputTruncated: true,
    });
    store.close();
  });

  test("a test run's step carries how its tests ended and which ones failed", () => {
    const directory = mkdtempSync(join(tmpdir(), "demesne-storage-test-"));
    temporaryDirectories.push(directory);
    const store = new DemesneStore(join(directory, "demesne.sqlite"));
    const { session } = store.createSession("Tests", directory);
    const { turn } = store.createTurn(session.id, "Run the tests");
    store.startTurn(turn.id);
    const { providerCallId } = store.startProviderCall(turn.id, "provider", "model");
    store.settleProviderCall(providerCallId, "completed");
    const settled = (id: string, result: Record<string, unknown>) => {
      const { toolCallId } = store.recordToolCall(turn.id, providerCallId, id, "run_tests", "{}");
      store.startToolCall(toolCallId);
      return store.settleToolCall(toolCallId, "completed", JSON.stringify(result)).payload;
    };
    const bad = settled("one", { ok: false, exitCode: 1, passed: 40, failed: 2, failures: [{ name: "total > empty basket", message: "Expected: 0\nReceived: NaN" }] });
    expect(bad).toMatchObject({ exitCode: 1, message: "2 failed, 40 passed\n\ntotal > empty basket\nExpected: 0\nReceived: NaN" });
    // The source a runner prints around an error doesn't crowd out what it wanted and got.
    const source = Array.from({ length: 12 }, (_, line) => `${line + 1} |   ${"const row = 1; ".repeat(6)}`).join("\n");
    expect(settled("framed", { ok: false, exitCode: 1, passed: 3, failed: 1, failures: [{ name: "rounds once", message: `${source}\n         ^\nerror: expect(received).toBe(expected)\nExpected: 14.99\nReceived: 15` }] }))
      .toMatchObject({ message: "1 failed, 3 passed\n\nrounds once\nerror: expect(received).toBe(expected)\nExpected: 14.99\nReceived: 15" });
    expect(settled("two", { ok: true, exitCode: 0, passed: 41, failed: 0, skipped: 1, failures: [] })).toMatchObject({ exitCode: 0, message: "41 passed, 1 skipped" });
    expect(settled("three", { ok: false, exitCode: null, timedOut: true, tail: "still going" })).toMatchObject({ timedOut: true, message: "timed out\n\nstill going" });
    store.close();
  });
});
