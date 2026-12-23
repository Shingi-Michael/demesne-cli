/// Words from Foundry's page for the chat that made a mockup: the notes you
/// pinned on it, where you left its sliders, an error it hit. They go to that
/// chat wherever it is, in this project or another, without opening it: the
/// chat you have open stays open, with what you typed there and what waits in
/// line there. A chat that is still working gets them when it is done, never
/// in the middle of a turn, and the page can ask how far they are.
import { ApiRequestError, type DemesneClient } from "@demesne/client";
import type { Turn } from "@demesne/protocol";

export interface MailPicture { name: string; mimeType: string; data: Uint8Array }
/// In line behind a turn that runs there, being worked on, finished, or not sent (and why).
/// `pictures`: what the pictures are called in that chat, once it has them.
export type MailState = { state: "line" } | { state: "working" | "done"; pictures: string[] } | { state: "failed"; error: string };

interface Letter { session: string; text: string; pictures: MailPicture[]; ids: string[]; turn?: string; error?: string }
type MailClient = Pick<DemesneClient, "submitTurn" | "uploadAttachment" | "listSessions">;
export interface MailHost {
  client: () => MailClient;
  /// Just before a chat gets words: what it needs first, and the words as that chat reads them.
  ready?: (session: string, text: string) => Promise<string>;
  /// The chat is set to plan only: it plans with these words too.
  plans?: (session: string) => boolean;
  /// A chat took them: its turn, so the chat shows it at once if it is the open one.
  taken?: (session: string, turn: Turn, text: string) => void;
}

/// The daemon takes one turn at a time: the chat is working on something else.
const busy = (error: unknown) => error instanceof ApiRequestError && error.status === 409 && error.code === "invalid_state";
const ended = (turn: Turn) => turn.status !== "queued" && turn.status !== "running";
class ChatGone extends Error {}
/// The letters it still knows about, for a page that asks: far more than one sitting sends.
const REMEMBERED = 200;

export class FoundryMail {
  private readonly letters = new Map<string, Letter>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  constructor(private readonly host: MailHost, private readonly every = 1200) {}

  /// Sends words to a chat, or puts them in line there. Throws when the chat can't take them at all.
  async send(id: string, session: string, text: string, pictures: MailPicture[] = []): Promise<MailState> {
    if (this.letters.has(id)) throw new Error("That was already sent");
    const letter: Letter = { session, text, pictures, ids: [] };
    // Behind anything already waiting for that chat: it gets them in the order you sent them.
    const behind = this.waiting().some((item) => item.session === session);
    this.letters.set(id, letter);
    try { if (behind || !(await this.post(letter))) this.later(); }
    catch (error) { this.letters.delete(id); throw error; }
    for (const [old, item] of this.letters) { if (this.letters.size <= REMEMBERED) break; if (item.turn || item.error) this.letters.delete(old); }
    return letter.turn ? { state: "working", pictures: letter.ids } : { state: "line" };
  }

  async state(id: string): Promise<MailState> {
    const letter = this.letters.get(id);
    if (!letter) return { state: "failed", error: "Demesne was closed before they were sent" };
    if (letter.error) return { state: "failed", error: letter.error };
    if (!letter.turn) return { state: "line" };
    const session = (await this.host.client().listSessions()).find((item) => item.id === letter.session);
    const turn = session?.turns.find((item) => item.id === letter.turn);
    return { state: !turn || ended(turn) ? "done" : "working", pictures: letter.ids };
  }

  stop() { this.stopped = true; if (this.timer) clearTimeout(this.timer); this.timer = null; }

  private waiting() { return [...this.letters.values()].filter((item) => !item.turn && !item.error); }

  /// One try; false when the chat is busy.
  private async post(letter: Letter): Promise<boolean> {
    const client = this.host.client();
    // Asked first, so its pictures aren't sent to a chat that can't take the words yet.
    const chat = (await client.listSessions()).find((item) => item.id === letter.session);
    if (!chat) throw new ChatGone("The chat that made it is gone");
    if (chat.turns.some((turn) => !ended(turn))) return false;
    const text = await this.host.ready?.(letter.session, letter.text) ?? letter.text;
    while (letter.pictures.length) {
      const picture = letter.pictures[0]!;
      letter.ids.push((await client.uploadAttachment(letter.session, picture.data, picture.mimeType, picture.name)).id);
      letter.pictures = letter.pictures.slice(1);
    }
    try {
      const { turn } = await client.submitTurn(letter.session, { content: text, permissionMode: "ask", planOnly: this.host.plans?.(letter.session) ?? false, ...(letter.ids.length ? { attachmentIds: letter.ids } : {}) });
      letter.turn = turn.id;
      this.host.taken?.(letter.session, turn, letter.text);
      return true;
    } catch (error) {
      if (busy(error)) return false;
      throw error;
    }
  }

  private later() {
    if (this.timer || this.stopped) return;
    this.timer = setTimeout(() => { void this.round(); }, this.every);
    (this.timer as { unref?: () => void }).unref?.();
  }
  /// The first letter in line for each chat gets another try.
  private async round() {
    const tried = new Set<string>();
    for (const letter of this.waiting()) {
      if (this.stopped || tried.has(letter.session)) continue;
      tried.add(letter.session);
      try { await this.post(letter); }
      // The daemon is away for a moment (it restarts, the machine slept): the words stay in line. A no is a no.
      catch (error) { if (error instanceof ApiRequestError || error instanceof ChatGone) letter.error = error instanceof Error ? error.message : String(error); }
    }
    this.timer = null;
    if (this.waiting().length) this.later();
  }
}
