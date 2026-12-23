/// What Foundry's page sent to the chats and still waits on: a change you
/// asked for (your words, the notes on a mockup, where its sliders were
/// left), an error it hit. Each is followed on its own until its new version
/// comes back or its turn ends without one, so what you send while something
/// else is being worked on keeps its own place.
import type { FoundryShelfVersion } from "@demesne/protocol";
import type { FoundryNote, NoteStore } from "./foundry-notes.ts";

export interface FoundryOut {
  /// What the app calls it, to ask how far it is (foundry-mail.ts).
  letter: string;
  kind: "change" | "error";
  id: string;
  /// The version it shows on now (the newest), the newest when it was sent, and the one it was sent about.
  version: number;
  since: number;
  about: number;
  notes: FoundryNote[];
  /// What you wrote in the line, and what the change says in a few words (foundry-change.ts).
  words?: string;
  says?: string;
  /// The sliders that went along, and what they were set to.
  set?: Record<string, number>;
  session: string;
  chat: string;
  state: "sending" | "line" | "working";
  /// Went along with a message you typed: the chat you have open tells how far it is.
  rides?: boolean;
  /// Its turn has ended: the shelf is read once more, in case the save and the turn's end crossed.
  ended?: boolean;
}
export const NOTHING_CAME = "No new version came back. The chat has the answer.";
const keyOf = (item: FoundryOut) => `${item.id}:${item.version}`;

/// How many notes are being worked on under each mockup (none: only your words are), and where they went.
export function outOnPage(out: readonly FoundryOut[], store: Pick<NoteStore, "working" | "to">) {
  store.working.clear(); store.to.clear();
  for (const item of out) {
    if (item.kind !== "change") continue;
    const key = keyOf(item);
    store.working.set(key, (store.working.get(key) ?? 0) + item.notes.length);
    // Some worked on and more in line: the line says what is being worked on.
    const was = store.to.get(key);
    if (item.session && (!was || was.queued)) store.to.set(key, { session: item.session, chat: item.chat, queued: item.state === "line" });
  }
}

/// The shelf was read: what came back as a new version is done (`back`). What still waits in line, or got a version
/// that isn't its chat's (your own words, saved meanwhile), moves to the newest one and stays (`left`).
export function outAfter(out: readonly FoundryOut[], versions: readonly Pick<FoundryShelfVersion, "artifactId" | "version" | "sessionId">[]): { left: FoundryOut[]; back: FoundryOut[] } {
  const left: FoundryOut[] = [], back: FoundryOut[] = [];
  for (const item of out) {
    const newer = versions.filter((one) => one.artifactId === item.id && one.version > item.version);
    if (!newer.length) { left.push(item); continue; }
    if (item.state === "working" && newer.some((one) => one.sessionId === item.session)) back.push(item);
    else { item.version = Math.max(...newer.map((one) => one.version)); left.push(item); }
  }
  return { left, back };
}

/// Notes the chat doesn't have yet are still yours: they are kept with the waiting ones, so closing Demesne never loses them.
export const outUnsent = (out: readonly FoundryOut[]) => out.filter((item) => item.notes.length > 0 && !item.rides && item.state !== "working");

/// What is being drawn for a mockup now: the first thing its chat works on, else the first in line, and how many wait behind it.
export function outFor(out: readonly FoundryOut[], id: string): { item: FoundryOut; behind: number } | null {
  const mine = out.filter((item) => item.id === id), item = mine.find((one) => one.state === "working") ?? mine[0];
  return item ? { item, behind: mine.length - 1 } : null;
}
