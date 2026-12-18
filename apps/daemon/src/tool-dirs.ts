import { readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/// Where agent tools install themselves. An app opened from the Dock or
/// Finder starts the daemon with a short PATH (/usr/bin:/bin…), so Codex from
/// Homebrew or npm, and the node it runs on, are looked for here as well.
export function toolDirs(home = homedir(), platform = process.platform): string[] {
  if (platform === "win32") return [join(home, "AppData", "Roaming", "npm"), join(home, ".bun", "bin"), join(home, ".local", "bin")];
  const nvm = join(home, ".nvm", "versions", "node");
  let nvmBins: string[] = [];
  try { nvmBins = readdirSync(nvm).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })).map((version) => join(nvm, version, "bin")); } catch { /* no nvm */ }
  return [join(home, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin", join(home, ".npm-global", "bin"), join(home, ".bun", "bin"),
    join(home, ".volta", "bin"), ...nvmBins, join(home, ".cargo", "bin"), "/home/linuxbrew/.linuxbrew/bin"];
}

/// PATH with the tool folders after what was already there, so a tool's
/// `#!/usr/bin/env node` finds node from an app-started daemon too.
export function toolPath(path = process.env.PATH ?? "", home = homedir(), platform = process.platform): string {
  const separator = platform === "win32" ? ";" : ":";
  return [...new Set([...path.split(separator).filter(Boolean), ...toolDirs(home, platform)])].join(separator);
}

/// The PATH agent commands run with: fixed, not the daemon's own (which
/// differs between a terminal and the Dock), so a command finds the same
/// programs every time. System folders come first, then where tools install
/// themselves, so bun, cargo or nvm's node are found on Linux too.
export function commandPath(home = homedir(), platform = process.platform): string {
  return toolPath("/usr/bin:/bin:/usr/sbin:/sbin", home, platform);
}
