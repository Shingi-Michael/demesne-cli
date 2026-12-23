import { describe, expect, test } from "bun:test";
import { WorkspaceHost } from "../host.ts";
import type { DemesneClient } from "@demesne/client";
import { loadCliSettings } from "@demesne/setup/cli-config.ts";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

describe("WorkspaceHost reconnect", () => {
  test("automatically schedules reconnect when daemon is offline and recovers", async () => {
    let connectCalls = 0;
    const fakeClient = {
      server: "http://127.0.0.1:7337",
      health: async () => {
        connectCalls++;
        if (connectCalls === 1) {
          throw new Error("Connection refused");
        }
        return {
          model: "fake-model",
          provider: "fake-provider",
          contextCapacity: 8000,
          reasoning: undefined,
        };
      },
      themes: async () => ({
        version: 1,
        selected: { name: "demesne-dark", roles: {} },
        custom: [],
        installed: [],
        system: { enabled: false, path: "" },
      }),
      listModels: async () => [],
      listSessions: async () => [],
      createSession: async () => ({ session: { id: "s1" } }),
      getSessionState: async () => ({
        session: { id: "s1", workspace: null, turns: [] },
        events: [],
        pendingPermissions: [],
        userQuestions: [],
        checkpoints: [],
      }),
      events: async function* () {},
    } as unknown as DemesneClient;

    // An empty home: a real config with auto_start = "always" (as on a Mac
    // running Demesne) would swap in a client for the live daemon.
    // auto_start = "never" keeps the app from starting a real daemon here.
    const home = mkdtempSync(join(tmpdir(), "demesne-reconnect-"));
    mkdirSync(join(home, ".demesne"));
    writeFileSync(join(home, ".demesne", "config.toml"), '[daemon]\nauto_start = "never"\n');
    const host = new WorkspaceHost({
      client: fakeClient,
      settings: loadCliSettings({ home, env: {}, workspaceRoot: home, includeProject: false }),
      workspace: home,
      home: "plain",
     
      changed: () => {},
    });

    // Initial connect fails
    await host.connect();
    expect(host.connection).toBe("offline");

    // Wait for the reconnect timer (1500ms + margin)
    await new Promise((r) => setTimeout(r, 1700));

    expect(connectCalls).toBeGreaterThanOrEqual(2);
    expect(host.connection).toBe("online");

    host.dispose();
  });

  test("waits for a daemon a scheduled task owns instead of starting one, whatever auto_start says", async () => {
    const fakeClient = {
      server: "http://127.0.0.1:7337",
      health: async () => { throw new Error("Connection refused"); },
    } as unknown as DemesneClient;
    const home = mkdtempSync(join(tmpdir(), "demesne-managed-"));
    mkdirSync(join(home, ".demesne"));
    writeFileSync(join(home, ".demesne", "config.toml"), '[daemon]\nauto_start = "always"\n');
    writeFileSync(join(home, ".demesne", "daemon.managed"), "the scheduled task \\Demesne\\demesned\n");
    const settings = loadCliSettings({ home, env: {}, workspaceRoot: home, includeProject: false });
    const host = new WorkspaceHost({ client: fakeClient, settings, workspace: home, home: "plain", changed: () => {} });
    await host.connect();
    expect(host.connection).toBe("offline");
    expect(host.error).toContain("the scheduled task \\Demesne\\demesned runs the daemon");
    // Nothing was spawned: no pid file, no daemon log.
    expect(existsSync(join(settings.dataDirectory, "daemon.pid"))).toBe(false);
    expect(existsSync(join(settings.dataDirectory, "daemon.log"))).toBe(false);
    host.dispose();
  });

  test("Restart the daemon waits for the task's daemon to come back instead of starting its own", async () => {
    // No pid file and no lock: stopping finds nothing to stop, and the
    // daemon answers again on the third health check, as the task brings it back.
    let healthCalls = 0;
    // A closed port: stopping must never find a real daemon on this machine
    // (7337 on a Mac running Demesne), and stopping goes by the client's server.
    const fakeClient = {
      server: "http://127.0.0.1:9",
      health: async () => {
        healthCalls++;
        if (healthCalls >= 2 && healthCalls <= 3) throw new Error("Connection refused");
        return { model: "qwen3-4b", provider: "local", contextCapacity: 65536, reasoning: undefined };
      },
      themes: async () => ({ version: 1, selected: { name: "demesne-dark", roles: {} }, custom: [], installed: [], system: { enabled: false, path: "" } }),
      listModels: async () => [],
      listSessions: async () => [],
      createSession: async () => ({ session: { id: "s1" } }),
      getSessionState: async () => ({ session: { id: "s1", workspace: null, turns: [] }, events: [], pendingPermissions: [], userQuestions: [], checkpoints: [] }),
      events: async function* () {},
      streamEvents: async function* () {},
      // What Settings shows after the restart.
      trusted: async () => ({ trusted: [] }),
      subagentModel: async () => ({ model: null }),
    } as unknown as DemesneClient;
    const home = mkdtempSync(join(tmpdir(), "demesne-managed-restart-"));
    mkdirSync(join(home, ".demesne"));
    writeFileSync(join(home, ".demesne", "config.toml"), 'server = "http://127.0.0.1:9"\n[daemon]\nauto_start = "always"\n');
    writeFileSync(join(home, ".demesne", "daemon.managed"), "the scheduled task \\Demesne\\demesned\n");
    const settings = loadCliSettings({ home, env: {}, workspaceRoot: home, includeProject: false });
    const host = new WorkspaceHost({ client: fakeClient, settings, workspace: home, home: "plain", changed: () => {} });
    await host.connect();
    expect(host.connection).toBe("online");
    await host.handle("restart-daemon", { sessionId: "s1" });
    expect(host.connection).toBe("online");
    expect(healthCalls).toBeGreaterThanOrEqual(4);
    expect(existsSync(join(settings.dataDirectory, "daemon.pid"))).toBe(false);
    expect(existsSync(join(settings.dataDirectory, "daemon.log"))).toBe(false);
    host.dispose();
  });

  /// A daemon that can be stopped and started, as the window sees it.
  const stoppable = () => {
    let up = true, submitted: string[] = [];
    const turns: never[] = [];
    const ask = <T,>(answer: () => T) => async () => { if (!up) throw Object.assign(new TypeError("ECONNREFUSED: Unable to connect."), { code: "ECONNREFUSED" }); return answer(); };
    const session = { id: "s1", workspace: null, turns, title: "Chat", updatedAt: "2026-12-23T00:00:00.000Z" };
    const client = {
      server: "http://127.0.0.1:7337",
      health: ask(() => ({ model: "fake-model", provider: "fake", contextCapacity: 8000 })),
      themes: ask(() => ({ version: 1, selected: { name: "demesne-dark", roles: {} }, custom: [], installed: [], system: { enabled: false, path: "" } })),
      listModels: ask(() => []),
      listSessions: ask(() => [session]),
      updateSession: ask(() => ({ session })),
      getSessionState: ask(() => ({ session: { ...session, turns: [...turns] }, lastEventId: 0, events: [], pendingPermissions: [], userQuestions: [], checkpoints: [] })),
      submitTurn: async (_id: string, turn: { content: string }) => { await ask(() => null)(); submitted.push(turn.content); return { turn: { id: `t${submitted.length}`, status: "running", content: turn.content, createdAt: "2026-12-23T00:00:00.000Z" } }; },
      events: async function* () {}, streamEvents: async function* () {},
    } as unknown as DemesneClient;
    return { client, submitted, turns, stop: () => { up = false; }, start: () => { up = true; } };
  };
  const hostFor = async (client: DemesneClient) => {
    const home = mkdtempSync(join(tmpdir(), "demesne-lost-"));
    mkdirSync(join(home, ".demesne"));
    writeFileSync(join(home, ".demesne", "config.toml"), '[daemon]\nauto_start = "never"\n');
    const host = new WorkspaceHost({ client, settings: loadCliSettings({ home, env: {}, workspaceRoot: home, includeProject: false }), workspace: home, home: "plain", changed: () => {} });
    await host.connect();
    expect(host.connection).toBe("online");
    return host;
  };

  test("a daemon that stops while the window is open is noticed, and the window is back when it is", async () => {
    const daemon = stoppable(), host = await hostFor(daemon.client);
    host.queue = "and then the next thing";
    const until = async (met: () => boolean) => { for (const end = Date.now() + 8000; !met() && Date.now() < end;) await Bun.sleep(50); };
    daemon.stop();
    await until(() => host.connection === "offline");
    expect(host.connection).toBe("offline");
    expect(host.error).toContain("Can’t reach Demesne’s daemon at 127.0.0.1:7337");
    daemon.start();
    await until(() => host.connection === "online");
    expect(host.connection).toBe("online");
    expect(host.error).toBeNull();
    // What waited behind the turn that was cut off is back in the composer, not lost.
    expect(host.draft).toBe("and then the next thing");
    host.dispose();
  }, 20_000);

  test("a message sent while the daemon is away waits, and goes once it is back", async () => {
    const daemon = stoppable(), host = await hostFor(daemon.client);
    const until = async (met: () => boolean) => { for (const end = Date.now() + 8000; !met() && Date.now() < end;) await Bun.sleep(20); expect(met()).toBe(true); };
    daemon.stop();
    // The first send finds it gone; the next one is sent while it is still away.
    expect(await host.handle("submit", { text: "hello", sessionId: "s1" })).toEqual({ held: true });
    await until(() => host.connection === "offline");
    expect(await host.handle("submit", { text: "and one more thing", sessionId: "s1" })).toEqual({ held: true });
    const { held, outage } = host.snapshot();
    expect({ held, outage }).toMatchObject({ held: "hello\n\nand one more thing", outage: { state: "stopped", first: false, startable: true } });
    expect(host.hasUnsentDrafts).toBe(true);
    expect(daemon.submitted).toEqual([]);
    // What you type meanwhile stays in the composer when the message goes.
    await host.handle("draft", { text: "typed since", sessionId: "s1" });
    daemon.start();
    await until(() => daemon.submitted.length > 0);
    await until(() => !host.busy);
    expect(daemon.submitted).toEqual(["hello\n\nand one more thing"]);
    expect(host.snapshot()).toMatchObject({ held: "", outage: null, draft: "typed since" });
    host.dispose();
  }, 20_000);

  test("a waiting message can be taken back, and one the daemon already had is not sent twice", async () => {
    const daemon = stoppable(), host = await hostFor(daemon.client);
    const until = async (met: () => boolean) => { for (const end = Date.now() + 8000; !met() && Date.now() < end;) await Bun.sleep(20); expect(met()).toBe(true); };
    daemon.stop();
    await host.handle("submit", { text: "hello", sessionId: "s1" });
    await until(() => host.connection === "offline");
    await host.handle("queue-action", { action: "edit", sessionId: "s1" });
    expect(host.snapshot()).toMatchObject({ held: "", draft: "hello" });
    daemon.start();
    await host.connect();
    expect(daemon.submitted).toEqual([]);

    // The daemon took the message, and the connection broke before it could say so.
    const take = daemon.client.submitTurn.bind(daemon.client);
    daemon.client.submitTurn = (async (...args: Parameters<typeof take>) => {
      const { turn } = await take(...args);
      daemon.turns.push({ ...turn, sessionId: "s1", status: "completed", responseText: "Hi." } as never);
      throw Object.assign(new Error("The socket connection was closed unexpectedly."), { code: "ECONNRESET" });
    }) as typeof take;
    await host.handle("submit", { text: "once only", sessionId: "s1" });
    await until(() => host.connection === "online" && !host.snapshot().held);
    await Bun.sleep(100);
    expect(daemon.submitted).toEqual(["once only"]);
    expect(host.draft).toBe("");
    host.dispose();
  }, 20_000);
});
