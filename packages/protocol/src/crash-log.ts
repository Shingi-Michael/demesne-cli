import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import { dirname } from "node:path";

/// The crash log: one plain-text file, ~/.demesne/crashes.log, that the
/// desktop app and the daemon both add to when something goes wrong that
/// isn't a normal quit (an uncaught error, a window or helper that died, the
/// backend killed by a signal). It stays on this computer; nothing is sent
/// anywhere. Someone hit by a crash can open the file, read it, and paste the
/// newest entry into an issue (docs/troubleshooting.md#when-demesne-crashes).
///
/// Each entry starts with a line of its own, so the newest one is easy to cut out:
///
///   === 2026-12-22T17:40:00.000Z · desktop · backend exited (SIGKILL)
///   Demesne 0.10.26 · darwin arm64 · 24.2.0
///   <details: a stack, or the backend's last lines of output>

export const CRASH_LOG_NAME = "crashes.log";
/// Past this size the log moves to crashes.log.1 (replacing the older one), so it never grows without end.
export const CRASH_LOG_MAX_BYTES = 1024 * 1024;
/// Details past this many characters are cut: a runaway stack or output shouldn't flood the file.
const DETAIL_MAX = 16 * 1024;

export type CrashEntry = {
  /// Which part of Demesne: "desktop", "window", "daemon"…
  part: string;
  /// One line on what happened, such as "uncaught exception" or "backend exited (SIGKILL)".
  what: string;
  /// A stack, or the last lines a process printed.
  detail?: string;
  /// Demesne's version and the computer, so a pasted entry says where it came from.
  version: string;
  platform: string;
  arch: string;
  osRelease: string;
  at?: Date;
};

/// Hides anything that looks like a secret before it reaches the file: an
/// error message can carry a request's headers or a URL with a key in it, and
/// people paste this log into public issues.
export function redactSecrets(text: string): string {
  return text
    .replace(/\b(Bearer|Basic|token)\s+[A-Za-z0-9._~+/=-]{8,}/gi, "$1 [hidden]")
    .replace(/\b(sk|rk|pk)-[A-Za-z0-9_-]{12,}/g, "$1-[hidden]")
    .replace(/\bgh[pousr]_[A-Za-z0-9]{20,}/g, "gh_[hidden]")
    .replace(/\bgithub_pat_[A-Za-z0-9_]{20,}/g, "github_pat_[hidden]")
    .replace(/\bAIza[0-9A-Za-z_-]{20,}/g, "AIza[hidden]")
    .replace(/([?&](?:key|token|access_token|api_key|apikey|password|secret)=)[^&\s"']+/gi, "$1[hidden]")
    .replace(/("?(?:authorization|api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret)"?\s*[:=]\s*"?)[^"\s,}]{6,}/gi, "$1[hidden]");
}

/// What an error looks like in the log: its stack when it has one, else its text.
export function describeError(error: unknown): string {
  if (error instanceof Error) return error.stack || `${error.name}: ${error.message}`;
  try { return typeof error === "string" ? error : JSON.stringify(error) ?? String(error); } catch { return String(error); }
}

export function formatCrash(entry: CrashEntry): string {
  const at = (entry.at ?? new Date()).toISOString();
  const what = entry.what.replace(/\s+/g, " ").trim();
  let detail = (entry.detail ?? "").replace(/\r\n/g, "\n").trimEnd();
  if (detail.length > DETAIL_MAX) detail = `…\n${detail.slice(-DETAIL_MAX)}`;
  const lines = [`=== ${at} · ${entry.part} · ${what}`, `Demesne ${entry.version} · ${entry.platform} ${entry.arch} · ${entry.osRelease}`];
  if (detail) lines.push(detail);
  return redactSecrets(lines.join("\n")) + "\n\n";
}

/// Adds one entry. Never throws: the crash log must not be the thing that crashes.
export function writeCrash(file: string, entry: CrashEntry): boolean {
  try {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    try { if (statSync(file).size > CRASH_LOG_MAX_BYTES) renameSync(file, `${file}.1`); } catch {}
    appendFileSync(file, formatCrash(entry), { mode: 0o600 });
    return true;
  } catch {
    return false;
  }
}

/// The last lines a process printed, kept so a crash entry can show what led
/// up to it. Holds at most `max` lines; a partial line waits for its end.
export class RecentLines {
  private lines: string[] = [];
  private partial = "";
  constructor(private max = 40) {}
  add(text: string) {
    const parts = (this.partial + text).split(/\r?\n/);
    this.partial = parts.pop() ?? "";
    for (const line of parts) if (line.trim()) this.lines.push(line.length > 2000 ? `${line.slice(0, 2000)}…` : line);
    if (this.lines.length > this.max) this.lines.splice(0, this.lines.length - this.max);
    if (this.partial.length > 8000) this.partial = this.partial.slice(-8000);
  }
  text(): string {
    return [...this.lines, ...(this.partial.trim() ? [this.partial] : [])].join("\n");
  }
}
