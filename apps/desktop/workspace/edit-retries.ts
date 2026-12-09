import type { ToolEntry } from "@demesne/workbench/entries.ts";

export interface EditAttempts {
  label: string;
  attempts: ToolEntry[];
}

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const draftToken = /foundry-draft:[0-9a-f-]{36}/;
export function foundryResult(tool: ToolEntry): { id?: string; title?: string; note?: string; description?: string } {
  if (!tool.message || tool.state !== "done" || !tool.name.startsWith("foundry_")) return {};
  // Foundry can append image receipts on their own lines after its JSON result.
  try { return JSON.parse(tool.message.split("\n", 1)[0]!) ?? {}; } catch { return {}; }
}

export const editFailed = (tool: ToolEntry) => tool.state === "failed" || tool.state === "denied";

/** Only a failed attempt opens a retry chain. Success closes it, so a later
 * intentional edit to the same file starts its own row. Reads can intervene. */
export function editRetries(tools: readonly ToolEntry[]) {
  const groups = new Map<number, EditAttempts>();
  const pending = new Map<string, EditAttempts>();
  const drafts = new Map<string, string>();
  for (const tool of tools) {
    const { input, name } = tool;
    let key = "", label = "";
    if (name === "edit_file" || name === "write_file") {
      label = text(input.path);
      if (label) key = "file:" + label;
    } else if (name === "foundry_save" || name === "foundry_edit" || name === "foundry_compare") {
      const id = text(input.id), title = text(input.title);
      const repair = typeof input.source === "string" && input.source.startsWith("foundry-draft:") ? drafts.get(input.source) : undefined;
      label = title || id;
      key = repair ?? (id ? "artifact:" + id : title ? "new:" + title : "");
      if (name === "foundry_compare" && key) {
        key = JSON.stringify(["verify", key, input.option]);
        label = text(input.option) || label;
      }
      const token = editFailed(tool) && tool.message?.match(draftToken)?.[0];
      if (token && key) drafts.set(token, key);
    }
    if (!key) continue;
    const group = pending.get(key);
    if (group) {
      const savedTitle = name === "foundry_save" || name === "foundry_edit" ? text(foundryResult(tool).title) : "";
      if (savedTitle) group.label = savedTitle;
      group.attempts.push(tool);
      groups.set(tool.id, group);
      if (!editFailed(tool)) pending.delete(key);
    } else if (editFailed(tool)) {
      const next = { label, attempts: [tool] };
      pending.set(key, next);
      groups.set(tool.id, next);
    }
  }
  return groups;
}
