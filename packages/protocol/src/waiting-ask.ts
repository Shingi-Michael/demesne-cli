import type { PendingPermissionSnapshot, QuestionState } from "./index.ts";

/// What a chat in the background waits on: an approval Home can answer, or a
/// question that opens the chat.
export type AwayAsk =
  /// `command` is one too long for the row, whole; `cut` is one the summary
  /// cut short, so it is allowed in its own chat, where all of it can be read.
  | { kind: "permission"; id: string; verb: string; target: string; rule: string | null; allowedBefore: number; command?: string[] | string; cut?: true }
  | { kind: "question"; text: string; id?: string; index?: number; revision?: number; suggestions?: string[] };

/// What it waits on, as one short line: "Wants to run git push", or its question.
export const waitingWords = (ask: AwayAsk) => ask.kind === "question" ? ask.text : ["Wants to", ask.verb, ask.target || (ask.cut ? "a long command" : "")].filter(Boolean).join(" ");

/// The first approval or question a chat waits on. A pending approval's
/// summary is "tool: {arguments}", cut at 500 characters.
export function waitingAsk(pending: PendingPermissionSnapshot[], questions: QuestionState[] = []): AwayAsk | null {
  const permission = pending[0];
  if (permission) {
    const colon = permission.summary.indexOf(": "),
      name = colon > 0 ? permission.summary.slice(0, colon) : permission.summary;
    let input: Record<string, unknown> = {}, cut = false;
    try { input = JSON.parse(permission.summary.slice(colon + 2)) as Record<string, unknown>; } catch { cut = colon > 0 && name === "run_command"; }
    const argv = Array.isArray(input.argv) ? input.argv.map(String) : null;
    const [verb, target] = name === "run_command"
      ? ["run", argv?.length ? [argv[0]!.split("/").at(-1)!, ...argv.slice(1)].join(" ") : String(input.command ?? "")]
      : name === "edit_file" || name === "write_file" ? [input.mode === "append" ? "append to" : "edit", String(input.path ?? "")]
      : name === "delete_file" ? ["delete", String(input.path ?? "")]
      : name === "browser" ? ["open", host(input.url) || "a page in the browser"]
      : name === "computer" ? ["use", String(input.app ?? "an app")]
      : [name.replace(/_/g, " "), ""];
    const long = name === "run_command" && (target.length > 60 || target.includes("\n"));
    return { kind: "permission", id: permission.id, verb, target: clip(target, 60), rule: permission.rule ?? null, allowedBefore: permission.allowedBefore ?? 0,
      ...(long ? { command: argv?.length ? argv : target } : {}), ...(cut ? { cut: true as const } : {}) };
  }
  const question = questions.find((item) => item.status !== "answered" && item.status !== "cancelled") ?? questions[0];
  const index = question?.answers?.length ?? 0, item = question?.questions[index] ?? question?.questions[0];
  if (!question || !item?.question) return null;
  // What a notification needs to answer it in place.
  return { kind: "question", text: clip(item.question, 120), id: question.id, index, revision: question.revision ?? 0, suggestions: (item.multiple ? [] : item.suggestions ?? []).slice(0, 3) };
}

const clip = (text: string, n: number) => (text.length > n ? `${text.slice(0, n - 1).trimEnd()}…` : text);
const host = (url: unknown) => { try { return new URL(String(url)).host.replace(/^www\./, ""); } catch { return ""; } };
