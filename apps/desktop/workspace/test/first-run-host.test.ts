import { expect, test } from "bun:test";
import { claudeRun, fakeProcess } from "../../../daemon/test/agent-cli-fakes.ts";
import { NothingConnected } from "../../../daemon/src/processor.ts";
import type { FirstRunFound } from "../first-run.ts";
import { WorkspaceHost } from "../host.ts";
import { eventually, fixture } from "./fixture.ts";

test("with nothing connected Home has no model; picking Claude Code answers, and the next chat keeps it", async () => {
  const f = await fixture(new NothingConnected(), { agentCli: {
    which: (command) => command === "claude" ? "/usr/bin/claude" : null,
    spawn: (argv) => fakeProcess(claudeRun(argv[argv.indexOf("--session-id") + 1] ?? "s", "Hello.")),
  } });
  const open = async () => { const host = new WorkspaceHost({ client: f.client, settings: f.settings, workspace: f.workspace, projectless: true, home: "plain", changed() {} }); await host.connect(); return host; };
  const host = await open();
  try {
    // An empty model is what tells the window to ask what should answer.
    expect(host.model).toEqual({ id: "", provider: "" });
    const found = await host.handle("first-run", { sessionId: host.current?.session.id }) as FirstRunFound;
    expect(found.tools).toEqual([{ name: "Claude Code", line: "Uses your Claude plan, no key needed", model: "claude-code/claude-opus-5-6" }]);
    expect(found.codex).toBe(false);
    await host.handle("model", { id: found.tools[0]!.model, sessionId: host.current?.session.id });
    expect(host.model).toMatchObject({ id: "claude-code/claude-opus-5-6", provider: "Claude Code" });
    await host.submit("Hello");
    await eventually(() => host.current?.session.turns.at(-1)?.status === "completed");
    expect(host.current!.session.turns.at(-1)!.responseText).toContain("Hello.");
    expect(host.current!.session.workspace).toBeFalsy();
    // The daemon still has no model of its own: the tool's carries on.
    expect((await f.client.health()).provider).toBe("none");
    const next = await open();
    try { expect(next.model.id).toBe("claude-code/claude-opus-5-6"); } finally { next.dispose(); }
  } finally { host.dispose(); await f.close(); }
});
