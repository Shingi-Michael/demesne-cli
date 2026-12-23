import { expect, test } from "bun:test";
import { ApiRequestError } from "@demesne/client";
import type { QuestionState, Session, Turn, TurnAttachment } from "@demesne/protocol";
import { askAbout, FoundryMail } from "../foundry-mail.ts";

/// A daemon with chats in it: one turn at a time each, as the real one.
function daemon(...ids: string[]) {
  const chats = new Map(ids.map((id) => [id, [] as { id: string; status: string; content: string; responseText: string; files: string[] }[]]));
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
      const turn = { id: `${session}-${turns.length}`, status: "running", content: request.content, responseText: "", files: request.attachmentIds ?? [] };
      turns.push(turn);
      return { turn: turn as unknown as Turn };
    },
  };
  return { client, chats, files, planned, end: (id: string, says = "", status = "completed") => { Object.assign(chats.get(id)!.at(-1)!, { status, responseText: says }); }, away: (now: boolean) => { away = now; }, refuse: (why: string) => { refuse = why; } };
}
const settle = async (until: () => boolean | Promise<boolean>) => { for (let i = 0; i < 200 && !(await until()); i++) await Bun.sleep(5); };
const picture = { name: "note-1.png", mimeType: "image/png", data: new Uint8Array([1]) };

test("words about a mockup go to its chat at once when it is free, with their pictures", async () => {
  const d = daemon("open", "made"), taken: string[] = [];
  const mail = new FoundryMail({ client: () => d.client as never, ready: async (id, text) => `${text} (${id})`, plans: (id) => id === "made", taken: (id, turn, text) => { taken.push(`${id} ${turn.id} ${text}`); } }, 5);
  expect(await mail.send("l1", "made", "warmer", [picture])).toEqual({ state: "working", pictures: ["file-1"] });
  expect(d.chats.get("made")).toEqual([{ id: "made-0", status: "running", content: "warmer (made)", responseText: "", files: ["file-1"] }]);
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

test("a chat that is done says what it answered, and whether it got there", async () => {
  const d = daemon("made"), mail = new FoundryMail({ client: () => d.client as never }, 5);
  await mail.send("l1", "made", "why is it 26px?");
  expect(mail.works("made")).toBe(true);
  d.end("made", "  Because of thumbs.\n");
  expect(await mail.state("l1")).toEqual({ state: "done", pictures: [], says: "Because of thumbs." });
  expect(mail.works("made")).toBe(false);
  for (const [letter, status, how] of [["l2", "failed", "failed"], ["l3", "cancelled", "stopped"], ["l4", "interrupted", "stopped"]] as const) {
    await mail.send(letter, "made", "again");
    d.end("made", "", status);
    expect(await mail.state(letter)).toEqual({ state: "done", pictures: [], how });
  }
  mail.stop();
});

test("an answer given under a mockup is followed like words sent from there", async () => {
  const d = daemon("made"), mail = new FoundryMail({ client: () => d.client as never }, 5);
  const { turn } = await d.client.submitTurn("made", { content: 'Answer to your question "Grey?": yes' });
  expect(mail.follow("l1", "made", turn.id, "a1")).toEqual({ state: "working", pictures: [] });
  expect([mail.works("made"), [...mail.answered("a1")], [...mail.answered("b2")]]).toEqual([true, [turn.id], []]);
  expect((await mail.state("l1")).state).toBe("working");
  d.end("made", "Greyed.");
  expect(await mail.state("l1")).toEqual({ state: "done", pictures: [], says: "Greyed." });
  mail.stop();
});

test("only a question about this mockup is asked under it", () => {
  const asked = (id: string, turnId: string, over: Partial<QuestionState> = {}) => ({ id, turnId, answers: [], revision: 0, questions: [{ question: `${id}?`, suggestions: ["a", "b", "c", "d"] }, { question: `${id} then?`, suggestions: ["x"], multiple: true }], open: true, ...over }) as unknown as QuestionState;
  const turns = [{ id: "t1", content: 'Bigger\n\n```parts\nSaid on the Foundry mockup "Orders" (id a1, v2).' }, { id: "t2", content: "which database?" }, { id: "t3", content: "mock the orders page" }, { id: "t4", content: 'Answer to your question "t1?": a' }] as Turn[];
  const about = (questions: QuestionState[], made: string[] = [], sent = new Set<string>()) => askAbout({ session: { turns } as Session, pendingQuestions: questions }, { id: "a1", made }, sent);
  // Words from its page name it.
  expect(about([asked("q2", "t2"), asked("q1", "t1")])).toEqual({ id: "q1", index: 0, revision: 0, text: "q1?", suggestions: ["a", "b", "c"], open: true });
  // The turn that drew a version of it, and the one that worked with an answer given here.
  expect(about([asked("q3", "t3")], ["t3"])?.id).toBe("q3");
  expect(about([asked("q4", "t4")], [], new Set(["t4"]))?.id).toBe("q4");
  // What the chat asks about something else stays in the chat; so does another mockup's.
  expect(about([asked("q2", "t2")], ["t3"])).toBeNull();
  expect(askAbout({ session: { turns } as Session, pendingQuestions: [asked("q1", "t1")] }, { id: "a", made: [] })).toBeNull();
  // The next one of a set; one with several answers is written, not picked.
  expect(about([asked("q1", "t1", { answers: [{ answer: "a", source: "typed" }], revision: 1, open: false })])).toEqual({ id: "q1", index: 1, revision: 1, text: "q1 then?", suggestions: [], open: false });
  expect(askAbout({ session: { turns } as Session }, { id: "a1", made: [] })).toBeNull();
});
