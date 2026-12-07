import { existsSync, statSync } from "node:fs";
import { browserSiteKey, computerAppKey, isRecord, openAppKey, siteCovers } from "@demesne/protocol";
import { parseConfigFile } from "@demesne/config";

/// Persistent approval allowlists.
///
/// Entries in `[permissions] allow` are strings:
///
/// - `edit_file:src` allows edits at `src` and below (never `src2`).
/// - `write_file:README.md` allows exactly that file.
/// - `run_command:git status` allows exactly the argv `git status`, as the
///   approval that saved it did; `run_command:git status *` opts in to any
///   further arguments. A bare `run_command` or `run_command:*` entry is
///   rejected because host execution is not sandboxed and must stay explicit.
/// - `open:figma` allows opening Figma (an app's name; "web links",
///   ".pdf files" or "folders" when no app was named).
/// - A bare `tool` entry allows every use of that tool.
///
/// The daemon re-reads the user config when its mtime changes, so a rule saved
/// by the CLI takes effect without a restart.

export interface AllowRule {
  tool: string;
  /// The argv for `run_command`: matched exactly, or as a prefix when the
  /// entry ends in ` *` (`prefix`).
  argv?: string[];
  prefix?: boolean;
  /// Workspace-relative file or directory prefix for path tools.
  pathPrefix?: string;
  raw: string;
}

export function parseAllowRule(entry: string): AllowRule | null {
  const trimmed = entry.trim();
  if (!trimmed) return null;
  const separator = trimmed.indexOf(":");
  if (separator === -1) {
    // A bare run_command rule would approve arbitrary host execution.
    if (trimmed === "run_command") return null;
    return { tool: trimmed, raw: trimmed };
  }
  const tool = trimmed.slice(0, separator).trim();
  const value = trimmed.slice(separator + 1).trim();
  if (!tool || !value) return null;
  if (tool === "run_command") {
    const words = value.split(/\s+/);
    const prefix = words.at(-1) === "*";
    const argv = prefix ? words.slice(0, -1) : words;
    // `run_command:*` would approve arbitrary host execution, like a bare entry.
    if (!argv.length) return null;
    return prefix ? { tool, argv, prefix, raw: trimmed } : { tool, argv, raw: trimmed };
  }
  return { tool, pathPrefix: value, raw: trimmed };
}

export function allowRuleMatches(rule: AllowRule, toolName: string, input: unknown): boolean {
  if (rule.tool !== toolName) return false;
  // `open:figma` allows opening Figma, and nothing else (pass 210 A).
  if (toolName === "open" && rule.pathPrefix !== undefined) return rule.pathPrefix.toLowerCase() === openAppKey(input);
  // `computer:textedit` lets Demesne use TextEdit, and nothing else (pass 283).
  if (toolName === "computer" && rule.pathPrefix !== undefined) return rule.pathPrefix.toLowerCase() === computerAppKey(input);
  // `browser:github.com` lets its browser onto that site, and nothing else.
  if (toolName === "browser" && rule.pathPrefix !== undefined) return siteCovers(rule.pathPrefix, browserSiteKey(input));
  if (rule.argv) {
    if (!isRecord(input) || !Array.isArray(input.argv)) return false;
    const argv = input.argv;
    if (!argv.every((entry) => typeof entry === "string")) return false;
    if (rule.prefix ? rule.argv.length > argv.length : rule.argv.length !== argv.length) return false;
    return rule.argv.every((word, index) => argv[index] === word);
  }
  if (rule.pathPrefix !== undefined) {
    const target = pathsOf(input)[0];
    if (!target) return false;
    const normalized = target.split("\\").join("/").replace(/^\.\//, "");
    const prefix = rule.pathPrefix.replace(/\/+$/, "");
    if (!prefix) return false;
    return normalized === prefix || normalized.startsWith(`${prefix}/`);
  }
  return true;
}

/// A call is covered by the allowlist when every path it touches matches some
/// entry for that tool (e.g. `move_path` needs both a source and a destination
/// entry). `run_command` stays argv-scoped, as before.
export function allowRulesCover(rules: AllowRule[], toolName: string, input: unknown): boolean {
  const toolRules = rules.filter((rule) => rule.tool === toolName);
  if (toolRules.length === 0) return false;
  if (toolName === "run_command" || toolName === "open" || toolName === "computer") return toolRules.some((rule) => allowRuleMatches(rule, toolName, input));
  const paths = pathsOf(input);
  if (paths.length === 0) return toolRules.some((rule) => allowRuleMatches(rule, toolName, input));
  return paths.every((path) => toolRules.some((rule) => pathUnderPrefix(path, rule)));
}

function pathUnderPrefix(target: string, rule: AllowRule): boolean {
  if (rule.argv) return false;
  if (rule.pathPrefix === undefined) return true;
  const normalized = target.split("\\").join("/").replace(/^\.\//, "");
  const prefix = rule.pathPrefix.replace(/\/+$/, "");
  if (!prefix) return false;
  return normalized === prefix || normalized.startsWith(`${prefix}/`);
}

export class ConfigAllowlist {
  private rules: AllowRule[] = [];
  private invalid: string[] = [];
  private mtimeMs: number | null = null;

  constructor(private readonly path: string | null) {
    this.reload();
  }

  /// Reloads when the file's mtime changes. Parse failures keep the previous
  /// rules so a half-written file cannot silently open or close access.
  reload(): void {
    if (!this.path || !existsSync(this.path)) {
      this.rules = [];
      this.invalid = [];
      this.mtimeMs = null;
      return;
    }
    let mtimeMs: number;
    try {
      mtimeMs = statSync(this.path).mtimeMs;
    } catch {
      return;
    }
    if (this.mtimeMs === mtimeMs) return;
    let document: Record<string, unknown>;
    try {
      document = parseConfigFile(this.path);
    } catch {
      return;
    }
    const allow = isRecord(document.permissions) && Array.isArray(document.permissions.allow)
      ? document.permissions.allow
      : [];
    const rules: AllowRule[] = [];
    const invalid: string[] = [];
    for (const entry of allow) {
      if (typeof entry !== "string") continue;
      const rule = parseAllowRule(entry);
      if (rule) rules.push(rule);
      else invalid.push(entry);
    }
    this.rules = rules;
    this.invalid = invalid;
    this.mtimeMs = mtimeMs;
  }

  rulesFor(): AllowRule[] {
    this.reload();
    return this.rules;
  }

  invalidEntries(): string[] {
    this.reload();
    return this.invalid;
  }
}

/// Every workspace path a tool call operates on. Single-path tools
/// (edit_file, write_file, delete_path, ...) return one; `move_path` returns
/// both its source and destination, so a grant must cover each of them.
export function pathsOf(input: unknown): string[] {
  if (!isRecord(input)) return [];
  const paths: string[] = [];
  for (const key of ["path", "from", "to"]) {
    const candidate = input[key];
    if (typeof candidate === "string" && candidate.length > 0) paths.push(candidate);
  }
  return paths;
}
