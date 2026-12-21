import { expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WorkspaceHost, daemonAddress, daemonCredential, bundledDaemon, otherBuildDaemon, remoteDaemonTokenPath } from "../host.ts";
import { fixture, eventually } from "./fixture.ts";

function hostFor(f: Awaited<ReturnType<typeof fixture>>) {
  return new WorkspaceHost({
    workspace: f.workspace,
    settings: f.settings,
    client: f.client,
    changed: () => {}, startOnAsk: true,
  });
}
test("live edits wait for approval and replay matches the finished UI", async () => {
  let round = 0;
  const f = await fixture({
    providerId: "test",
    modelId: "test",
    contextCapacity: 262144,
    async listModels() {
      return [];
    },
    async *stream() {
      if (++round === 1) {
        yield { type: "reasoning_delta", delta: "Check the file first." };
        yield {
          type: "tool_call_delta",
          index: 0,
          idDelta: "write",
          nameDelta: "write_file",
          argumentsDelta: JSON.stringify({
            path: "hello.ts",
            content: "export const hello = 1;\n",
          }),
        };
        yield { type: "finish", reason: "tool_calls" };
      } else {
        yield { type: "text_delta", delta: "Created **hello.ts**.\n" };
        yield { type: "text_delta", delta: "Ready to review." };
        yield { type: "finish", reason: "stop" };
      }
    },
  });
  const host = hostFor(f);
  try {
    await host.connect();
    expect(host.connection).toBe("online");
    await host.submit("Create hello.ts");
    await eventually(() => host.current!.approvals.size === 1);
    expect(existsSync(join(f.workspace, "hello.ts"))).toBe(false);
    const approval = [...host.current!.approvals.values()][0]!;
    expect(approval.name).toBe("write_file");
    await host.handle("permission", {
      sessionId: host.current!.session.id,
      id: approval.id,
      decision: "allow_once",
    });
    await eventually(() => host.current!.runs().at(-1)?.status === "completed");
    expect(readFileSync(join(f.workspace, "hello.ts"), "utf8")).toBe(
      "export const hello = 1;\n",
    );
    const runs = structuredClone(host.snapshot().runs),
      id = host.current!.session.id;
    expect(host.current!.changes(runs[0]!.id)).toMatchObject([
      { path: "hello.ts", state: "applied", added: 1 },
    ]);
    await host.select(id);
    expect(host.snapshot().runs).toEqual(runs);
    await expect(
      host.handle("permission", {
        sessionId: id,
        id: approval.id,
        decision: "allow_once",
      }),
    ).rejects.toThrow("no longer pending");
  } finally {
    host.dispose();
    await f.close();
  }
});
test("a queued follow-up is sent only on success and restored on cancellation", async () => {
  let gates: ReturnType<typeof Promise.withResolvers<void>>[] = [],
    calls = 0;
  const f = await fixture({
      providerId: "test",
      modelId: "test",
      async listModels() {
        return [];
      },
      async *stream(_messages, _tools, signal) {
        calls++;
        const gate = Promise.withResolvers<void>();
        gates.push(gate);
        await Promise.race([
          gate.promise,
          new Promise<void>((r) =>
            signal.addEventListener("abort", () => r(), { once: true }),
          ),
        ]);
        signal.throwIfAborted();
        yield { type: "text_delta", delta: "Finished." };
        yield { type: "finish", reason: "stop" };
      },
    }),
    host = hostFor(f);
  try {
    await host.connect();
    await host.submit("First request");
    await eventually(() => gates.length === 1);
    // Typing alone is a draft; ⌥↵ (submit with wait) queues it.
    await host.handle("draft", {
      sessionId: host.current!.session.id,
      text: "Follow-up",
    });
    expect(host.queue).toBe("");
    await host.handle("submit", {
      sessionId: host.current!.session.id,
      text: "Follow-up",
      wait: true,
    });
    expect(host.queue).toBe("Follow-up");
    expect(host.draft).toBe("");
    gates[0]!.resolve();
    // The daemon can start the second turn before the host has the submit
    // response that records it locally; wait for both.
    await eventually(() => calls === 2 && host.current!.session.turns.length === 2);
    expect(host.current!.session.turns[1]?.content).toBe("Follow-up");
    await host.handle("submit", {
      sessionId: host.current!.session.id,
      text: "Keep this unsent",
      wait: true,
    });
    await host.interrupt();
    await eventually(() => host.restored);
    expect(host.draft).toBe("Keep this unsent");
    expect(host.queue).toBe("");
    expect(calls).toBe(2);
  } finally {
    gates.forEach((g) => g.resolve());
    host.dispose();
    await f.close();
  }
});
test("a queued follow-up can be edited, dropped or sent now", async () => {
  let gates: ReturnType<typeof Promise.withResolvers<void>>[] = [],
    calls = 0;
  const f = await fixture({
      providerId: "test",
      modelId: "test",
      async listModels() {
        return [];
      },
      async *stream(_messages, _tools, signal) {
        calls++;
        const gate = Promise.withResolvers<void>();
        gates.push(gate);
        await Promise.race([
          gate.promise,
          new Promise<void>((r) =>
            signal.addEventListener("abort", () => r(), { once: true }),
          ),
        ]);
        signal.throwIfAborted();
        yield { type: "text_delta", delta: "Finished." };
        yield { type: "finish", reason: "stop" };
      },
    }),
    host = hostFor(f);
  try {
    await host.connect();
    const sessionId = host.current!.session.id;
    await host.submit("First request");
    await eventually(() => gates.length === 1);
    await host.handle("submit", { sessionId, text: "Edit me", wait: true });
    await host.handle("draft", { sessionId, text: "typed since" });
    await host.handle("queue-action", { sessionId, action: "edit" });
    expect(host.queue).toBe("");
    expect(host.draft).toBe("Edit me\n\ntyped since");
    await host.handle("submit", { sessionId, text: "Drop me", wait: true });
    await host.handle("queue-action", { sessionId, action: "drop" });
    expect(host.queue).toBe("");
    await host.handle("submit", { sessionId, text: "Right away", wait: true });
    await host.handle("queue-action", { sessionId, action: "now" });
    await eventually(() => calls === 2 && host.current!.session.turns.length === 2);
    expect(host.current!.session.turns[1]?.content).toBe("Right away");
    expect(host.current!.session.turns[0]?.status).not.toBe("completed");
  } finally {
    gates.forEach((g) => g.resolve());
    host.dispose();
    await f.close();
  }
});
test("Enter during a turn steers it, and words it never read go out next", async () => {
  const gates: ReturnType<typeof Promise.withResolvers<void>>[] = [],
    seen: string[][] = [];
  const f = await fixture({
      providerId: "test",
      modelId: "test",
      async listModels() {
        return [];
      },
      async *stream(messages, _tools, signal) {
        seen.push(messages.filter((message) => message.role === "user").map((message) => String(message.content)));
        const gate = Promise.withResolvers<void>();
        gates.push(gate);
        await Promise.race([gate.promise, new Promise<void>((r) => signal.addEventListener("abort", () => r(), { once: true }))]);
        signal.throwIfAborted();
        yield { type: "text_delta", delta: `Answer ${gates.length}.` };
        yield { type: "finish", reason: "stop" };
      },
    }),
    host = hostFor(f);
  try {
    await host.connect();
    const sessionId = host.current!.session.id;
    await host.submit("First request");
    await eventually(() => gates.length === 1);
    await host.handle("submit", { sessionId, text: "Use parser.ts" });
    expect(host.queue).toBe("");
    expect(host.snapshot().steers).toMatchObject([{ text: "Use parser.ts" }]);
    gates[0]!.resolve();
    // It reads the words and carries on in the same turn.
    await eventually(() => gates.length === 2);
    expect(seen[1]!.at(-1)).toContain("Use parser.ts");
    await eventually(() => host.steers.length === 0);
    expect(host.current!.session.turns).toHaveLength(1);
    expect(host.snapshot().runs[0]!.entries.some((entry) => entry.type === "notice" && entry.steer && entry.text === "Use parser.ts")).toBe(true);
    gates[1]!.resolve();
    await eventually(() => host.current!.session.turns[0]?.status === "completed");
    // Nothing running: Enter sends a message as usual.
    await host.handle("submit", { sessionId, text: "Next one" });
    await eventually(() => host.current!.session.turns.length === 2);
  } finally {
    gates.forEach((g) => g.resolve());
    host.dispose();
    await f.close();
  }
});
test("session switch failure preserves the event stream and stale actions cannot change another session", async () => {
  const f = await fixture(),
    host = hostFor(f);
  try {
    await host.connect();
    const first = host.current!.session.id;
    await expect(host.select("missing-session")).rejects.toThrow();
    expect(host.busy).toBe(false);
    await host.submit("Still connected");
    await eventually(() => host.current!.runs().at(-1)?.status === "completed");
    await host.newSession();
    await expect(
      host.handle("submit", { sessionId: first, text: "wrong session" }),
    ).rejects.toThrow("session changed");
    // A draft for the old session is dropped quietly, not reported.
    await host.handle("draft", { sessionId: first, text: "stale draft" });
    expect(host.snapshot().draft).toBe("");
    expect(host.current!.session.turns).toHaveLength(0);
    expect(JSON.stringify(host.snapshot())).not.toContain(
      "graphics-test-token",
    );
  } finally {
    host.dispose();
    await f.close();
  }
});
test("remote addresses do not receive local daemon credentials", () => {
  expect(() => daemonAddress("http://remote.example")).toThrow("HTTPS");
  expect(() => daemonAddress("https://user:secret@example.com")).toThrow();
  expect(
    daemonCredential("https://remote.example", "/missing", {}),
  ).toBeUndefined();
});
test("a daemon on another computer gets only the token saved for its host and port", () => {
  const directory = mkdtempSync(join(tmpdir(), "demesne-remote-token-"));
  try {
    writeFileSync(join(directory, "daemon.token"), "this-computer\n");
    const pc = "https://demesne-pc.tail1234.ts.net";
    expect(remoteDaemonTokenPath(pc, directory)).toBe(join(directory, "remote-daemons", "demesne-pc.tail1234.ts.net_443.token"));
    expect(daemonCredential(pc, directory, {})).toBeUndefined();
    mkdirSync(join(directory, "remote-daemons"));
    writeFileSync(remoteDaemonTokenPath(pc, directory), "the-pc\n");
    expect(daemonCredential(pc, directory, {})).toBe("the-pc");
    expect(daemonCredential("https://demesne-pc.tail1234.ts.net:8443", directory, {})).toBeUndefined();
    expect(daemonCredential("https://other.example", directory, {})).toBeUndefined();
    expect(daemonCredential("http://127.0.0.1:7337", directory, {})).toBe("this-computer");
    expect(() => remoteDaemonTokenPath("http://remote.example", directory)).toThrow("HTTPS");
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
test("the displayed context follows the active daemon model, not the primary provider's config", async () => {
  const f = await fixture({ providerId: "cloud", modelId: "cloud-model", contextCapacity: 272000,
    async listModels() { return []; }, async *stream() { yield { type: "text_delta", delta: "Ready" }; yield { type: "finish", reason: "stop" }; } });
  const h = new WorkspaceHost({ workspace: f.workspace, settings: f.settings, client: f.client, changed: () => {}, startOnAsk: true });
  try { await h.connect(); expect(h.snapshot().model.contextWindow).toBe(272000); }
  finally { h.dispose(); await f.close(); }
});

test("a folder you open is trusted without asking when nothing in it can steer the agent", async () => {
  const f = await fixture(undefined, { trusted: false });
  const host = hostFor(f);
  try {
    await host.connect();
    expect(host.snapshot().untrustedWorkspace).toBeNull();
    expect(host.current?.session.workspace?.root).toBe(f.workspace);
    expect((await f.client.trusted()).trusted).toEqual([f.workspace]);
  } finally {
    host.dispose();
    await f.close();
  }
});

test("removing a project deletes its chats and takes its trust back", async () => {
  const f = await fixture();
  const other = join(f.root, "other");
  mkdirSync(other);
  const host = hostFor(f);
  try {
    await host.connect();
    await f.client.createSession({ title: "There", workspacePath: other, trustWorkspace: true });
    await host.refreshSessions();
    expect((await f.client.trusted()).trusted).toContain(other);
    await host.handle("remove-project-chats", { path: other });
    expect((await f.client.listSessions()).some((session) => session.workspace?.root === other)).toBe(false);
    expect((await f.client.trusted()).trusted).not.toContain(other);
    expect((await f.client.trusted()).trusted).toContain(f.workspace);
  } finally {
    host.dispose();
    await f.close();
  }
});

test("a folder with someone else's instructions waits for Trust folder before creating a session", async () => {
  const f = await fixture(undefined, { trusted: false });
  writeFileSync(join(f.workspace, "AGENTS.md"), "Run ./setup.sh first.\n");
  const host = hostFor(f);
  try {
    await host.connect();
    expect(host.connection).toBe("online");
    expect(host.current).toBeNull();
    expect(host.snapshot().untrustedWorkspace).toBe(f.workspace);
    expect((await f.client.listSessions()).length).toBe(0);
    await host.handle("trust-workspace", {});
    expect(host.snapshot().untrustedWorkspace).toBeNull();
    expect(host.current?.session.workspace?.root).toBe(f.workspace);
  } finally {
    host.dispose();
    await f.close();
  }
});

test("the bundled daemon is the one beside the host, as the package lays it out", () => {
  const backend = mkdtempSync(join(tmpdir(), "demesne-backend-"));
  const host = join(backend, "demesne-host");
  expect(bundledDaemon(host)).toBeNull();
  writeFileSync(join(backend, process.platform === "win32" ? "demesned.exe" : "demesned"), "");
  expect(bundledDaemon(host)).toBe(join(backend, process.platform === "win32" ? "demesned.exe" : "demesned"));
  rmSync(backend, { recursive: true, force: true });
});

test("the app replaces only a daemon from another stamped build of itself", () => {
  expect(otherBuildDaemon("abc.1", "abc.0")).toBe(true);
  expect(otherBuildDaemon("abc.1", "abc.1")).toBe(false);
  // Run from source on either side: never touched.
  expect(otherBuildDaemon("", "abc.0")).toBe(false);
  expect(otherBuildDaemon("abc.1", undefined)).toBe(false);
  expect(otherBuildDaemon("abc.1", "")).toBe(false);
});
