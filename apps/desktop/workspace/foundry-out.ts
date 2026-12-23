/// What Foundry's page sent to the chats and still waits on: the notes on a
/// mockup, where its sliders were left, an error it hit. Each is followed on
/// its own until its new version comes back or its turn ends without one, so
/// notes sent while others are being worked on keep their own line.
import type { FoundryShelfVersion } from "@demesne/protocol";
import type { FoundryNote, NoteStore } from "./foundry-notes.ts";

export interface FoundryOut {
  /// What the app calls it, to ask how far it is (foundry-mail.ts).
  letter: string;
  kind: "notes" | "knobs" | "error";
  id: string;
  /// The version it shows on now, and the one it was sent about.
  version: number;
  about: number;
  notes: FoundryNote[];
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

/// How many notes are being worked on under each mockup, and where they went.
export function outOnPage(out: readonly FoundryOut[], store: Pick<NoteStore, "working" | "to">) {
  store.working.clear(); store.to.clear();
  for (const item of out) {
    if (item.kind !== "notes") continue;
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
export const outUnsent = (out: readonly FoundryOut[]) => out.filter((item) => item.kind === "notes" && !item.rides && item.state !== "working");
