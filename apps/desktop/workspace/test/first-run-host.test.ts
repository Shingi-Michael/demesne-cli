import { expect, test } from "bun:test";
import { claudeRun, fakeProcess } from "../../../daemon/test/agent-cli-fakes.ts";
import { NothingConnected } from "../../../daemon/src/processor.ts";
import type { FirstRunFound } from "../first-run.ts";
import { WorkspaceHost } from "../host.ts";
import { fixture } from "./fixture.ts";

test("with nothing connected Home has no model, and Claude Code isn't offered as one: it answers as an agent", async () => {
  const f = await fixture(new NothingConnected(), { agentCli: {
    which: (command) => command === "claude" ? "/usr/bin/claude" : null,
    spawn: (argv) => fakeProcess(claudeRun(argv[argv.indexOf("--session-id") + 1] ?? "s", "Hello.")),
  } });
  const host = new WorkspaceHost({ client: f.client, settings: f.settings, workspace: f.workspace, projectless: true, home: "plain", changed() {} });
  await host.connect();
  try {
    // An empty model is what tells the window to ask what should answer.
    expect(host.model).toEqual({ id: "", provider: "" });
    const found = await host.handle("first-run", { sessionId: host.current?.session.id }) as FirstRunFound;
    expect(found.tools).toEqual([]);
    expect((await f.client.listModels()).some((model) => model.id.startsWith("claude-code/"))).toBe(false);
  } finally { host.dispose(); await f.close(); }
});
