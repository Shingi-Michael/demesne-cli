import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import type { WorkspaceFileChanges, WorkspaceFileInfo } from "@demesne/protocol";
import { listWorkspaceFiles, resolveWorkspacePath } from "./tools.ts";

export function workspaceFileInfo(root: string): WorkspaceFileInfo[] {
  const statuses = new Map<string, string>();
  const counts = new Map<string, { additions: number; deletions: number }>();
  try {
    const prefix = execFileSync("git", ["-C", root, "rev-parse", "--show-prefix"], { encoding: "utf8", timeout: 5000, maxBuffer: 64 * 1024, stdio: ["ignore", "pipe", "ignore"] }).trim();
    const records = execFileSync("git", ["-C", root, "status", "--porcelain=v1", "-z", "--untracked-files=all", "--", "."], { encoding: "utf8", timeout: 5000, maxBuffer: 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] }).split("\0");
    for (let index = 0; index < records.length; index++) {
      const record = records[index]!;
      if (record.length < 4) continue;
      const status = record.slice(0, 2);
      const path = record.slice(3);
      if (path.startsWith(prefix)) statuses.set(path.slice(prefix.length), status === "??" ? "?" : status.includes("M") ? "M" : status.trim()[0] ?? "?");
      if (status.includes("R") || status.includes("C")) index++;
    }
    // Lines added and removed since the last commit, per tracked file.
    const numstat = execFileSync("git", ["-C", root, "diff", "--numstat", "-z", "HEAD", "--", "."], { encoding: "utf8", timeout: 5000, maxBuffer: 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] }).split("\0");
    for (const record of numstat) {
      const match = /^(\d+|-)\t(\d+|-)\t(.+)$/.exec(record);
      if (match && match[3]!.startsWith(prefix)) counts.set(match[3]!.slice(prefix.length), { additions: Number(match[1]) || 0, deletions: Number(match[2]) || 0 });
    }
  } catch { /* Non-git workspaces still display file sizes. */ }
  // git counts no lines in a file it doesn't track yet: every line of it is new.
  let toCount = 200;
  const listed = listWorkspaceFiles(root), have = new Set(listed);
  // A deleted file is a change too, and so is one past the end of a long
  // listing: neither is in the list, both are still uncommitted.
  const missed = [...statuses].filter(([path, status]) => status !== "?" && status !== "A" && !have.has(path)).map(([path]) => path);
  return [...listed, ...missed].map((path) => {
    let byteLength: number | null = null;
    try {
      const file = resolveWorkspacePath(root, path, true, true);
      byteLength = statSync(file).size;
      if (statuses.get(path) === "?" && byteLength <= 1024 * 1024 && toCount-- > 0) counts.set(path, { additions: linesIn(readFileSync(file)), deletions: 0 });
    } catch {}
    return { path, byteLength, status: statuses.get(path) ?? null, ...counts.get(path) };
  });
}

/// Lines of text, as git counts them; a file with a null byte is not text.
function linesIn(bytes: Buffer): number {
  if (!bytes.length || bytes.subarray(0, 8000).includes(0)) return 0;
  let lines = bytes.at(-1) === 10 ? 0 : 1;
  for (const byte of bytes) if (byte === 10) lines++;
  return lines;
}

/// One file's changes since the last commit, from `git diff -U0`. Untracked
/// files are all new; files outside git, or unchanged, have none.
export function workspaceFileChanges(root: string, path: string): WorkspaceFileChanges | undefined {
  const git = (args: string[]) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", timeout: 5000, maxBuffer: 4 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  try {
    if (git(["status", "--porcelain=v1", "--", path]).startsWith("??")) return { added: [], modified: [], removed: [], additions: 0, deletions: 0, untracked: true };
    const changes: WorkspaceFileChanges = { added: [], modified: [], removed: [], additions: 0, deletions: 0 };
    for (const line of git(["diff", "-U0", "--no-color", "HEAD", "--", path]).split("\n")) {
      const hunk = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
      if (!hunk) continue;
      const removed = hunk[1] === undefined ? 1 : Number(hunk[1]), start = Number(hunk[2]), added = hunk[3] === undefined ? 1 : Number(hunk[3]);
      changes.additions += added; changes.deletions += removed;
      if (!added) changes.removed.push(start);
      else if (!removed) changes.added.push([start, start + added - 1]);
      else changes.modified.push([start, start + added - 1]);
    }
    return changes.additions || changes.deletions ? changes : undefined;
  } catch { return undefined; }
}
