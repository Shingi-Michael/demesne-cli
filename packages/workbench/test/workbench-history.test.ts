import { expect, test } from "bun:test";
import type { EventEnvelope, SessionReplayPage, SessionStateResponse } from "@demesne/protocol";
import { ApiRequestError } from "@demesne/client";
import { replaySession, toolTarget } from "../src/history.ts";
import { toolCompletion } from "../src/tool-result.ts";

const at = "2026-09-21T12:00:00Z";
const state: SessionStateResponse = {
  session: { id: "session", title: "Saved session", createdAt: at, updatedAt: at, workspace: null,
    turns: [{ id: "turn", sessionId: "session", content: "Fix lexer", responseText: "Done", status: "completed", createdAt: at, completedAt: at, permissionMode: "ask", thinkingEnabled: false }] },
  lastEventId: 7, pendingPermissions: [], latestProviderCall: null,
};
function event(eventId: number, type: EventEnvelope["type"], payload: Record<string, unknown> = {}): EventEnvelope {
  return { schemaVersion: 1, eventId, type, payload, sessionId: "session", turnId: "turn", workspaceId: null, agentRunId: null, occurredAt: at };
}
const events = [event(1, "model.request_started", { model: "saved-model" }), event(2, "message.delta", { delta: "Checking the lexer." }),
  event(3, "tool.call_requested", { toolCallId: "check", name: "run_command", arguments: JSON.stringify({ argv: ["bun", "test"] }) }),
  event(4, "tool.call_completed", { toolCallId: "check", name: "run_command", exitCode: 0, stdout: "42 passed" }),
  event(5, "model.request_started"), event(6, "message.delta", { delta: "Done" }), event(7, "turn.completed")];

test("replay stops at the saved cursor and closes the stream", async () => {
  let closed = false;
  let signal: AbortSignal | undefined;
  const restored = await replaySession(state, async function* (id, after, abort) {
    expect(id).toBe("session"); expect(after).toBe(0); signal = abort;
    try { yield* events; throw new Error("read past snapshot"); } finally { closed = true; }
  });
  expect(restored).toHaveLength(7);
  expect(closed).toBe(true);
  expect(signal?.aborted).toBe(true);
  await expect(replaySession(state, async function* () { yield events[0]!; })).rejects.toThrow("before the saved cursor");
});

test("bulk history rejects gaps, overlaps, future ranges and partial-page failures", async () => {
  const stream = async function* (): AsyncGenerator<EventEnvelope> { throw new Error("Unexpected SSE fallback"); };
  const invalid: SessionReplayPage[] = [
    { throughEventId: 8, events, nextCursor: null },
    { throughEventId: 7, events: [], nextCursor: null },
    { throughEventId: 7, events: events.slice(0, 2), nextCursor: null },
    { throughEventId: 7, events: [events[0]!, events[0]!], nextCursor: 1 },
    { throughEventId: 7, events: [{ ...events[0]!, throughEventId: 8, deltaCount: 2 }], nextCursor: null },
    { throughEventId: 7, events, nextCursor: 7 },
  ];
  for (const page of invalid) await expect(replaySession(state, stream, async () => page)).rejects.toThrow();
  let calls = 0;
  await expect(replaySession(state, stream, async () => {
    if (++calls === 1) return { throughEventId: 7, events: events.slice(0, 2), nextCursor: 2 };
    throw new ApiRequestError("Missing page", 404, "not_found");
  })).rejects.toThrow("Missing page");
});

test("reopening fetches only the history after what it already read", async () => {
  const stream = async function* (): AsyncGenerator<EventEnvelope> { throw new Error("Unexpected SSE fallback"); };
  const asked: number[] = [];
  const page = async (_id: string, after: number) => { asked.push(after); return { throughEventId: 7, events: events.filter((item) => item.eventId > after), nextCursor: null }; };
  expect(await replaySession(state, stream, page, events.slice(0, 4))).toEqual(events);
  expect(asked).toEqual([4]);
  // Nothing new: no request at all.
  expect(await replaySession(state, stream, async () => { throw new Error("fetched again"); }, events)).toEqual(events);
  // A copy past the saved cursor, or of another chat, is not trusted.
  asked.length = 0;
  expect(await replaySession(state, stream, page, [...events, event(8, "turn.completed")])).toEqual(events);
  expect(await replaySession(state, stream, page, [{ ...events[0]!, sessionId: "other" }])).toEqual(events);
  expect(asked).toEqual([0, 0]);
  // An older daemon without pages streams from the same point.
  const streamed = await replaySession(state, async function* (_id, after) { expect(after).toBe(5); yield* events.slice(5); }, undefined, events.slice(0, 5));
  expect(streamed).toEqual(events);
});

test("command completion retains failure status, exit codes and both output streams", () => {
  expect(toolCompletion(event(1, "tool.call_completed", { toolCallId: "cmd", name: "run_command", exitCode: 1, stdout: "1 failed", stderr: "diagnostic", outputTruncated: true }))).toMatchObject({
    state: "failed", exitCode: 1, message: "1 failed\nstderr:\ndiagnostic\n[Recorded output truncated]",
  });
  expect(toolCompletion(event(2, "tool.call_completed", { timedOut: true, exitCode: 0 })).state).toBe("failed");
});

test("a command's row names the program, not its install path; its arguments stay whole", () => {
  expect(toolTarget("run_command", { argv: ["/opt/homebrew/Cellar/bun/1.4.0/bin/bun", "test", "src/a b.ts"] })).toBe("$ bun test src/a b.ts");
  expect(toolTarget("run_command", { argv: ["git", "status"] })).toBe("$ git status");
  expect(toolTarget("read_files", { files: [{ path: "src/a.ts" }] })).toBe("src/a.ts");
  expect(toolTarget("read_files", { files: [{ path: "src/a.ts" }, { path: "src/b.ts", offset: 10 }] })).toBe("2 files");
  expect(toolTarget("run_command", { argv: ["./scripts/build.sh", "/tmp/out"] })).toBe("$ build.sh /tmp/out");
  expect(toolTarget("notify_phone", { title: "Build done", text: "All green" })).toBe("Build done");
  expect(toolTarget("generate_image", { prompt: "x".repeat(200) })).toHaveLength(80);
  expect(toolTarget("capture_window", {})).toBeUndefined();
  expect(toolTarget("search_files", { query: "toFixed", path: "src" })).toBe('"toFixed" in src');
  expect(toolTarget("search_files", { query: "toFixed", path: "." })).toBe('"toFixed"');
  expect(toolTarget("run_tests", {})).toBeUndefined();
  expect(toolTarget("run_tests", { files: ["test/total.test.ts"], name: "empty basket" })).toBe("test/total.test.ts “empty basket”");
  expect(toolTarget("run_tests", { files: ["a.test.ts", "b.test.ts"] })).toBe("2 files");
});

test("a provider switch is one quiet line on the guide", () => {
  const { restoreSessionEntries } = require("../src/history.ts") as typeof import("../src/history.ts");
  const entries = restoreSessionEntries(state, [events[0]!, event(2, "model.provider_switched", { from: { provider: "Qwen on PC", model: "qwen3.8-27b" }, to: { provider: "ChatGPT", model: "gpt-6.1-sol" }, reason: "socket closed" }),
    event(3, "model.request_started", { model: "gpt-6.1-sol" }), event(4, "message.delta", { delta: "Done" }), event(5, "turn.completed")]);
  const notice = entries.find((entry) => entry.type === "notice" && entry.quiet);
  expect(notice).toMatchObject({ type: "notice", tone: "info", quiet: true, text: "Qwen on PC dropped the connection · continued on ChatGPT gpt-6.1-sol" });
  expect(entries.findLast((entry) => entry.type === "assistant")?.receipt?.model).toBe("gpt-6.1-sol");
});
