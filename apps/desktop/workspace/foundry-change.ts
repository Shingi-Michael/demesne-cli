/// What you ask for from the line at a mockup's foot (pass 298 A), as one
/// message for the chat that made it: your words for the whole design, the
/// notes pinned on it and where you left its sliders. What you said comes
/// first and reads as you said it; the folded block under it is for the
/// model: which mockup, which of its variants you had open, and what to do.
/// So "make it warmer" is enough.
import { knobsDetail, knobsSaid, type FoundryKnob } from "@demesne/protocol";
import { notesMessage, type FoundryNote } from "./foundry-notes.ts";
import { fenced } from "./pastes.ts";

export interface FoundryChange {
  words?: string;
  notes?: readonly FoundryNote[];
  /// Which notes have their picture attached.
  pictured?: readonly number[];
  /// The sliders moved, each from where it stood, and where they are now.
  knobs?: readonly FoundryKnob[];
  set?: Readonly<Record<string, number>>;
  /// The variant on screen, when the mockup has several.
  variant?: string;
  /// The mockup's newest version, when an older one is the one looked at.
  newest?: number;
}

/// What a change says in a few words, for the line while it is being drawn: your words, else what you moved, else the notes.
export function changeSaid(change: Pick<FoundryChange, "words" | "notes" | "knobs" | "set">): string {
  const notes = change.notes?.length ?? 0;
  return change.words?.replace(/\s+/g, " ").trim()
    || [knobsSaid(change.knobs ?? [], change.set ?? {}), notes ? `${notes} note${notes === 1 ? "" : "s"}` : ""].filter(Boolean).join(", ");
}

export function changeMessage(mockup: { id: string; title: string; version: number }, change: FoundryChange): string {
  const words = change.words?.trim() ?? "", notes = change.notes ?? [], moved = knobsSaid(change.knobs ?? [], change.set ?? {});
  const older = change.newest !== undefined && change.newest > mockup.version;
  // Notes alone say all of it by themselves.
  if (!words && !moved && !older) return notesMessage(mockup, notes, change.pictured);
  if (!words && !moved && !notes.length) return "";
  const how = older
    ? `They are looking at v${mockup.version}, not the newest (v${change.newest}): start from it. foundry_read version ${mockup.version}, make the change there, and foundry_save the whole page as this mockup's next version (base_version ${change.newest}).`
    : "foundry_read it, then one foundry_edit, so it all lands as one new version.";
  const does = [
    words ? `The person's words come first in the message and are about this mockup${change.variant ? `, and about that variant unless they name another` : ""}.` : "",
    `${words ? "For a change: " : ""}${how} Leave everything they did not mention exactly as it is.`,
    words && !notes.length && !moved ? "If they only ask something, answer it in a line or two and make no new version." : "",
  ].filter(Boolean).join(" ");
  const detail = moved ? `They moved the page's knobs to where they like them. Set only those values where the page declares them, and keep the knobs:\n${knobsDetail(change.knobs!, change.set!)}` : "";
  const said = [words, moved].filter(Boolean).join("\n\n");
  if (notes.length) return notesMessage(mockup, notes, change.pictured, { said, does: `${change.variant ? `The person is looking at its variant "${change.variant}". ` : ""}${does}`, detail });
  return `${said}\n\n${fenced([`Said on the Foundry mockup "${mockup.title}" (id ${mockup.id}, v${mockup.version})${change.variant ? `, looking at its variant "${change.variant}"` : ""}. ${does}`, detail].filter(Boolean).join("\n"), "parts")}`;
}
