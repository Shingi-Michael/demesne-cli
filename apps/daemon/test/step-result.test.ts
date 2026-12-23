import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DemesneClient } from "../../../packages/client/src/index.ts";
import { createDaemonApp } from "../src/app.ts";
import type { TurnProcessor } from "../src/processor.ts";

test("a finished step gives back what the model read, by its own turn only", async () => {
  const root = mkdtempSync(join(tmpdir(), "demesne-step-result-"));
  const workspace = join(root, "workspace"); mkdirSync(workspace); mkdirSync(join(root, "data"));
  writeFileSync(join(workspace, "a.ts"), "export const a = 1;\nexport const b = 2;\n");
  let round = 0;
  const processor: TurnProcessor = { providerId: "test", modelId: "test", async listModels() { return []; },
    async *stream() {
      if (++round === 1) {
        yield { type: "tool_call_delta", index: 0, idDelta: "read", nameDelta: "read_file", argumentsDelta: '{"path":"a.ts"}' };
        yield { type: "finish", reason: "tool_calls" };
      } else { yield { type: "text_delta", delta: "Read." }; yield { type: "finish", reason: "stop" }; }
    } };
  const app = createDaemonApp({ databasePath: join(root, "data/state.sqlite"), processor });
  const client = new DemesneClient({ server: "http://localhost", fetch: ((url: string | URL | Request, init?: RequestInit) => Promise.resolve(app.fetch(new Request(url, init)))) as typeof fetch });
  try {
    const { session } = await client.createSession({ title: "Read", workspacePath: workspace, trustWorkspace: true });
    const submitted = await client.submitTurn(session.id, { content: "Read a.ts", permissionMode: "ask" });
    let call = "", journal = "";
    for await (const event of client.streamEvents(session.id, submitted.eventId, AbortSignal.timeout(5000))) {
      if (event.type === "tool.call_completed") { call = String(event.payload.toolCallId); journal = JSON.stringify(event.payload); }
      if (event.type === "turn.completed") break;
    }
    // The journal stays light: the lines come only when the step is opened.
    expect(journal).not.toContain("export const a");
    const { text, cut } = await client.stepResult(submitted.turn.id, call);
    expect(cut).toBe(false);
    expect(JSON.parse(text)).toMatchObject({ path: "a.ts", totalLines: 2, content: "1: export const a = 1;\n2: export const b = 2;" });
    await expect(client.stepResult("another-turn", call)).rejects.toThrow("not found");
    await expect(client.stepResult(submitted.turn.id, "missing")).rejects.toThrow("not found");
  } finally { await app.close(); rmSync(root, { recursive: true, force: true }); }
});
