import { expect, test } from "bun:test";
import { fixture } from "./fixture.ts";

test("the daemon keeps what each run said, waits for or stopped on", async () => {
  const f = await fixture({
    providerId: "fixture", modelId: "routines", contextCapacity: 262144, maxOutputTokens: 4096,
    async listModels() { return [{ id: "routines", provider: "fixture", contextWindow: 262144 }]; },
    async *stream(messages: readonly { role: string; content: unknown }[]) {
      const asked = String(messages.findLast((message) => message.role === "user")?.content);
      if (/stop/i.test(asked)) throw new Error("The model is out of usage until 10:00 am");
      if (/push/i.test(asked)) {
        yield { type: "tool_call_delta", index: 0, idDelta: "push", nameDelta: "run_command", argumentsDelta: JSON.stringify({ argv: ["git", "push", "origin", "main"] }) };
        yield { type: "finish", reason: "tool_calls" }; return;
      }
      yield { type: "text_delta", delta: "Done. **Two** wait on you:\n- the pricing page" };
      yield { type: "finish", reason: "stop" };
    },
  } as never);
  try {
    const last = async (text: string) => {
      const { id } = (await f.client.addRoutine(text, f.workspace)).routines.at(-1)!;
      await f.client.runRoutine(id);
      for (let wait = 0; wait < 200; wait++) {
        const run = (await f.client.routines()).routines.find((routine) => routine.id === id)!.runs.at(-1)!;
        if (run.state !== "working") return { id, run };
        await Bun.sleep(25);
      }
      throw new Error("still working");
    };
    const { id, run } = await last("Every hour, list what waits on me");
    expect(run).toMatchObject({ state: "done", said: "Done. Two wait on you: the pricing page" });
    // An hourly routine's runs share the day's chat; one you put away stays away.
    const again = (await f.client.runRoutine(id)).routines.at(-1)!.runs.at(-1)!;
    expect(again.sessionId).toBe(run.sessionId);
    expect(again.turnId).not.toBe(run.turnId);
    expect((await last("Every day at 9, push the branch")).run).toMatchObject({ state: "needs", said: "Wants to run git push origin main" });
    expect((await last("Every day at 9, stop")).run).toMatchObject({ state: "failed", said: "The model is out of usage until 10:00 am" });

    expect(await f.client.readRoutine("Every weekday at 9 and 17:00, check the queue")).toMatchObject({ when: "Weekdays · 9:00 and 17:00", prompt: "Check the queue" });
    expect(await f.client.readRoutine("check the queue")).toHaveProperty("error");
    expect((await f.client.editRoutine(id, "Fridays at 5, list what waits on me")).routines[0]).toMatchObject({ when: "Fridays · 17:00", runs: [{ state: "done" }, {}] });
    await expect(f.client.editRoutine(id, "sometimes, list it")).rejects.toThrow(/when first/i);
    expect((await f.client.removeRoutine(id)).routines).toHaveLength(2);
    expect((await f.client.restoreRoutine(id)).routines[0]).toMatchObject({ id, when: "Fridays · 17:00" });
    await expect(f.client.restoreRoutine(id)).rejects.toThrow();
  } finally { await f.close(); }
}, 20_000);
