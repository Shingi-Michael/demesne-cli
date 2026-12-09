import { FOUNDRY_MAX_VARIANTS, isRecord, optionNames, WALK_LABEL_ERROR } from "@demesne/protocol";
import type { ToolContext } from "./tools.ts";

type Draft = { token: string; session: string; input: Record<string, unknown>; entries: Record<string, unknown>[]; options: string[] };
const prefix = "foundry-draft:";

/// Only an explicit mapping can bind a paragraph to a tab. Retain the rejected
/// input briefly so the model can supply that decision without rewriting HTML.
export class FoundryWalkRepairs {
  private drafts = new Map<string, Draft>();

  forget(turn?: string) { if (turn) this.drafts.delete(turn); }

  retain(input: Record<string, unknown>, context: ToolContext, error: unknown): never {
    if (!(error instanceof Error) || !error.message.startsWith(WALK_LABEL_ERROR) || !context.turnId || !context.sessionId) throw error;
    const entries = isRecord(input.why) && input.why.walkthrough;
    if (!Array.isArray(entries) || !entries.every(isRecord) || entries.length > FOUNDRY_MAX_VARIANTS || typeof input.source !== "string") throw error;
    const options = optionNames(input.source);
    const required = options.filter(name => !/^today\b/i.test(name));
    if (entries.length < required.length || entries.length > options.length || new Set(options).size !== options.length) throw error;
    if (Buffer.byteLength(JSON.stringify(input)) > 600_000) throw error;
    const token = prefix + crypto.randomUUID();
    this.forget(context.turnId);
    this.drafts.set(context.turnId, { token, session: context.sessionId, input, entries, options });
    if (this.drafts.size > 8) this.forget(this.drafts.keys().next().value);
    const rows = entries.map((row, i) => `${i + 1}. ${JSON.stringify(String(row.what ?? "").slice(0, 120))}`).join("\n");
    throw new Error(error.message.split("\n")[0] + "\nRepair this draft with foundry_save using ONLY these two arguments: source = "
      + JSON.stringify(token) + " and walkthrough_options = an object mapping each tab name to its matching paragraph NUMBER. Read each paragraph: their order may differ from the tabs. "
      + "Use these exact object keys: " + JSON.stringify(options) + ".\n" + rows
      + "\nIf a paragraph is missing or needs rewriting, submit the complete corrected page instead.");
  }

  resolve(input: unknown, context: ToolContext): unknown {
    if (!isRecord(input) || typeof input.source !== "string") return input;
    if (!/^foundry-draft:[0-9a-f-]{36}$/.test(input.source)) {
      if ("walkthrough_options" in input) throw new Error("[invalid_input] walkthrough_options requires the draft token returned by foundry_save");
      return input;
    }
    const draft = context.turnId && this.drafts.get(context.turnId);
    if (!draft || draft.token !== input.source || draft.session !== context.sessionId) throw new Error("[invalid_input] Draft unavailable in this turn. Send the complete corrected page.");
    const mapping = input.walkthrough_options;
    const bindings = isRecord(mapping) ? Object.entries(mapping) : [];
    const labels = new Map(bindings.map(([name, index]) => [index, name]));
    if (Object.keys(input).some(key => key !== "source" && key !== "walkthrough_options")
      || bindings.length !== draft.entries.length || labels.size !== bindings.length
      || !bindings.every(([name, index]) => draft.options.includes(name) && Number.isSafeInteger(index)
        && Number(index) >= 1 && Number(index) <= draft.entries.length)
      || !draft.options.every(name => /^today\b/i.test(name) || bindings.some(([label]) => label === name))) {
      throw new Error(WALK_LABEL_ERROR + JSON.stringify(draft.options) + ".\nSend only the draft token and map exact tab names to distinct paragraph numbers, covering every variant.");
    }
    this.forget(context.turnId);
    return { ...draft.input, why: { ...(draft.input.why as Record<string, unknown>),
      walkthrough: draft.entries.map((row, i) => ({ ...row, option: labels.get(i + 1) })) } };
  }
}
