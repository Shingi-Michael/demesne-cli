import { expect, test } from "bun:test";
import { ApiRequestError } from "@demesne/client";
import type { Session, Turn, TurnAttachment } from "@demesne/protocol";
import { FoundryMail } from "../foundry-mail.ts";

/// A daemon with chats in it: one turn at a time each, as the real one.
function daemon(...ids: string[]) {
  const chats = new Map(ids.map((id) => [id, [] as { id: string; status: string; content: string; files: string[] }[]]));
  const files: string[] = [], planned: string[] = [];
  let away = false, refuse = "";
  const client = {
    async listSessions() { if (away) throw new TypeError("fetch failed"); return [...chats].map(([id, turns]) => ({ id, turns })) as unknown as Session[]; },
    async uploadAttachment(session: string, _data: Uint8Array, _type: string, name: string) { files.push(`${session}/${name}`); return { id: `file-${files.length}` } as TurnAttachment; },
    async submitTurn(session: string, request: { content: string; planOnly?: boolean; attachmentIds?: string[] }) {
      if (request.planOnly) planned.push(session);
      if (refuse) throw new ApiRequestError(refuse, 422, "invalid_request");
      const turns = chats.get(session)!;
      if (turns.some((turn) => turn.status === "running")) throw new ApiRequestError("Session already has an active turn", 409, "invalid_state");
      const turn = { id: `${session}-${turns.length}`, status: "running", content: request.content, files: request.attachmentIds ?? [] };
      turns.push(turn);
      return { turn: turn as unknown as Turn };
    },
  };
  return { client, chats, files, planned, end: (id: string) => { chats.get(id)!.at(-1)!.status = "completed"; }, away: (now: boolean) => { away = now; }, refuse: (why: string) => { refuse = why; } };
}
const settle = async (until: () => boolean | Promise<boolean>) => { for (let i = 0; i < 200 && !(await until()); i++) await Bun.sleep(5); };
const picture = { name: "note-1.png", mimeType: "image/png", data: new Uint8Array([1]) };

test("words about a mockup go to its chat at once when it is free, with their pictures", async () => {
  const d = daemon("open", "made"), taken: string[] = [];
  const mail = new FoundryMail({ client: () => d.client as never, ready: async (id, text) => `${text} (${id})`, plans: (id) => id === "made", taken: (id, turn, text) => { taken.push(`${id} ${turn.id} ${text}`); } }, 5);
  expect(await mail.send("l1", "made", "warmer", [picture])).toEqual({ state: "working", pictures: ["file-1"] });
  expect(d.chats.get("made")).toEqual([{ id: "made-0", status: "running", content: "warmer (made)", files: ["file-1"] }]);
  expect(d.chats.get("open")).toEqual([]);
  expect(d.planned).toEqual(["made"]);
  expect(taken).toEqual(["made made-0 warmer"]);
  expect((await mail.state("l1")).state).toBe("working");
  d.end("made");
  expect(await mail.state("l1")).toEqual({ state: "done", pictures: ["file-1"] });
  await expect(mail.send("l1", "made", "warmer")).rejects.toThrow("already sent");
  mail.stop();
});

test("a chat that is working gets them when it is done, in the order they were sent, and no picture before", async () => {
  const d = daemon("made", "other"), mail = new FoundryMail({ client: () => d.client as never }, 5);
  await mail.send("l0", "made", "first");
  expect(await mail.send("l1", "made", "second", [picture])).toEqual({ state: "line" });
  expect(await mail.send("l2", "made", "third")).toEqual({ state: "line" });
  // Another chat is not held up by this one.
  expect((await mail.send("l3", "other", "elsewhere")).state).toBe("working");
  await Bun.sleep(30);
  expect(d.files).toEqual([]);
  expect(d.chats.get("made")!.map((turn) => turn.content)).toEqual(["first"]);
  d.end("made");
  await settle(async () => (await mail.state("l1")).state === "working");
  expect(d.chats.get("made")!.map((turn) => turn.content)).toEqual(["first", "second"]);
  expect(await mail.state("l2")).toEqual({ state: "line" });
  d.end("made");
  await settle(async () => (await mail.state("l2")).state === "working");
  expect(d.chats.get("made")!.map((turn) => turn.content)).toEqual(["first", "second", "third"]);
  expect(d.files).toEqual(["made/note-1.png"]);
  mail.stop();
});

test("what can't be sent says why; a daemon that is away for a moment loses nothing", async () => {
  const d = daemon("made"), mail = new FoundryMail({ client: () => d.client as never }, 5);
  await expect(mail.send("l1", "gone", "hello")).rejects.toThrow("The chat that made it is gone");
  expect(await mail.state("l1")).toEqual({ state: "failed", error: "Demesne was closed before they were sent" });
  await mail.send("l2", "made", "first");
  await mail.send("l3", "made", "second");
  d.away(true);
  await Bun.sleep(25);
  d.away(false); d.end("made");
  await settle(async () => (await mail.state("l3")).state === "working");
  expect(d.chats.get("made")!.map((turn) => turn.content)).toEqual(["first", "second"]);
  await mail.send("l4", "made", "third");
  d.refuse("This chat has no model"); d.end("made");
  await settle(async () => (await mail.state("l4")).state === "failed");
  expect(await mail.state("l4")).toEqual({ state: "failed", error: "This chat has no model" });
  mail.stop();
});
