import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { renderConfigDocument } from "@demesne/config";
import { isRecord } from "@demesne/protocol";

/** Config writes back up the previous document, credentials included. Never
 * leave a replaced or removed key in that backup: `matches` is the provider's
 * config key, or a test of its URL. */
export function scrubProviderBackup(path: string | null, matches: ((url: string) => boolean) | string) {
  if (!path || !existsSync(path)) return;
  const document = Bun.TOML.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  const additional = isRecord(document.additional_providers) ? document.additional_providers : {};
  for (const [name, profile] of [["provider", document.provider], ...Object.entries(additional)]) {
    if (isRecord(profile) && (typeof matches === "string" ? name === matches : typeof profile.url === "string" && matches(profile.url))) delete profile.api_key;
  }
  const temporary = `${path}.key-cleanup.tmp`;
  try { writeFileSync(temporary, renderConfigDocument(document), { mode: 0o600 }); renameSync(temporary, path); }
  finally { if (existsSync(temporary)) rmSync(temporary); }
}
