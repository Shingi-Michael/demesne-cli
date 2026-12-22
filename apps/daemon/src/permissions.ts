import { browserSiteKey, computerAppKey, isRecord, openAppKey, siteCovers, type PermissionDecision, type PermissionScope } from "@demesne/protocol";
import { allowRulesCover, pathsOf, type ConfigAllowlist } from "./allowlist.ts";

interface PendingPermission {
  turnId: string;
  sessionId: string;
  toolName?: string;
  argsJson?: string;
  resolve: (decision: PermissionDecision) => void;
  reject: (error: unknown) => void;
  timeout: ReturnType<typeof setTimeout>;
  clearAbort: () => void;
}

export interface SessionRule {
  tool: string;
  /// Workspace-relative directory the grant covers; empty string = whole workspace.
  pathPrefix: string;
  /// For `run_command`: the exact argv and working directory approved. A
  /// command grant covers only that same command in that same place, never
  /// a longer or different one.
  argv?: string[];
  cwd?: string;
}

const MAX_SESSION_RULES = 16;

/// What "Accept edits" lets through without asking. Deletes and commands still ask.
export const EDIT_TOOLS = new Set(["edit_file", "write_file", "move_path", "remember"]);

/// In-memory per-session approval grants ("always this session") plus the
/// persisted user allowlist, which is consulted first. Session grants never
/// outlive the daemon process and expire implicitly when a session ends.
export class PermissionBroker {
  private readonly pending = new Map<string, PendingPermission>();
  private readonly grants = new Map<string, SessionRule[]>();

  constructor(
    private readonly allowlist?: ConfigAllowlist,
    private readonly sessionAutoApprove: (sessionId: string) => boolean = () => false,
    private readonly sessionAcceptEdits: (sessionId: string) => boolean = () => false,
  ) {}

  /// The session's own policy covers this tool: Auto covers everything,
  /// Accept edits covers file edits.
  private sessionAllows(sessionId: string, toolName: string | undefined): boolean {
    return this.sessionAutoApprove(sessionId) || (toolName !== undefined && EDIT_TOOLS.has(toolName) && this.sessionAcceptEdits(sessionId));
  }

  wait(
    permissionId: string,
    turnId: string,
    sessionId: string,
    toolName: string,
    argsJson: string,
    signal: AbortSignal,
    /// Ask even where the chat allows the tool (another agent's file).
    always = false,
  ): Promise<PermissionDecision> {
    if (signal.aborted) return Promise.reject(signal.reason);
    // The UI can enable the policy synchronously while the permission event
    // is being delivered, before this waiter has been registered.
    if (!always && this.sessionAllows(sessionId, toolName)) return Promise.resolve("allow_once");
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(permissionId);
        pending.clearAbort();
        resolve("deny");
      }, 5 * 60_000);
      const onAbort = () => {
        if (this.pending.delete(permissionId)) {
          clearTimeout(timeout);
          pending.clearAbort();
          reject(signal.reason);
        }
      };
      const pending: PendingPermission = { turnId, sessionId, toolName, argsJson, resolve, reject, timeout,
        clearAbort: () => signal.removeEventListener("abort", onAbort) };
      this.pending.set(permissionId, pending);
      signal.addEventListener("abort", onAbort, { once: true });
    });
  }

  preapproved(sessionId: string, toolName: string, input: unknown): boolean {
    if (this.sessionAllows(sessionId, toolName)) return true;
    const rules = this.grants.get(sessionId);
    if (rules && sessionRulesCover(rules, toolName, input)) return true;
    const allowRules = this.allowlist?.rulesFor();
    return allowRules ? allowRulesCover(allowRules, toolName, input) : false;
  }

  listGrants(sessionId: string): SessionRule[] {
    return [...this.grants.get(sessionId) ?? []];
  }

  /// Enabling the persisted policy releases this session's existing waiters.
  /// One-shot decisions never create grants that would survive disabling it.
  approvePendingSession(sessionId: string): number {
    let resolved = 0;
    for (const [permissionId, pending] of this.pending) {
      if (pending.sessionId === sessionId && this.sessionAllows(sessionId, pending.toolName) && this.resolve(permissionId, "allow_once")) resolved++;
    }
    return resolved;
  }

  resolve(permissionId: string, decision: PermissionDecision, scope?: PermissionScope): boolean {
    const pending = this.pending.get(permissionId);
    if (!pending) return false;
    this.pending.delete(permissionId);
    clearTimeout(pending.timeout);
    pending.clearAbort();
    // "Browse any site in this chat" (pass 289): one grant for every public site, for this chat only.
    if (decision === "allow_session" && scope === "any_site" && pending.toolName === "browser") this.grant(pending.sessionId, { tool: "browser", pathPrefix: ANY_SITE });
    else if ((decision === "allow_session" || decision === "allow_always") && pending.toolName) {
      for (const rule of deriveRules(pending.toolName, pending.argsJson)) this.grant(pending.sessionId, rule);
    }
    pending.resolve(decision);
    return true;
  }

  /// Whether the person let this chat's browser go to any site.
  anySite(sessionId: string): boolean {
    return (this.grants.get(sessionId) ?? []).some((rule) => rule.tool === "browser" && rule.pathPrefix === ANY_SITE);
  }

  /// Whether a chat waits on the person for an approval.
  waitingIn(sessionId: string): boolean {
    for (const pending of this.pending.values()) if (pending.sessionId === sessionId) return true;
    return false;
  }

  cancelTurn(turnId: string, reason: unknown): void {
    for (const [permissionId, pending] of this.pending) {
      if (pending.turnId !== turnId) continue;
      this.pending.delete(permissionId);
      clearTimeout(pending.timeout);
      pending.clearAbort();
      pending.reject(reason);
    }
  }

  private grant(sessionId: string, rule: SessionRule): void {
    const rules = this.grants.get(sessionId) ?? [];
    if (rules.some((existing) => existing.tool === rule.tool && existing.pathPrefix === rule.pathPrefix
      && sameArgv(existing.argv, rule.argv) && existing.cwd === rule.cwd)) return;
    rules.push(rule);
    this.grants.set(sessionId, rules.slice(-MAX_SESSION_RULES));
  }
}

/// A session grant preapproves a call only when every path the call touches is
/// covered by some stored rule for that tool. Single-path tools reduce to the
/// original single-prefix check; `move_path` must have both endpoints covered.
/// The browser grant that covers every public site.
const ANY_SITE = "*";

function sessionRulesCover(rules: SessionRule[], toolName: string, input: unknown): boolean {
  if (toolName === "run_command") {
    const command = commandOf(input);
    return command !== null && rules.some((rule) => rule.tool === "run_command" && rule.argv !== undefined
      && sameArgv(rule.argv, command.argv) && rule.cwd === command.cwd);
  }
  const toolRules = rules.filter((rule) => rule.tool === toolName);
  if (toolRules.length === 0) return false;
  // Opening is granted per app (pass 210 A).
  if (toolName === "open") { const key = openAppKey(input); return key !== null && toolRules.some((rule) => rule.pathPrefix === key); }
  // Using the computer is granted per app (pass 283).
  if (toolName === "computer") { const key = computerAppKey(input); return key !== null && toolRules.some((rule) => rule.pathPrefix === key); }
  // Its browser is granted per site.
  if (toolName === "browser") { const site = browserSiteKey(input); return site !== null && toolRules.some((rule) => rule.pathPrefix === ANY_SITE || siteCovers(rule.pathPrefix, site)); }
  // Reading a database is granted per database; trying a change on one asks every time (database.ts).
  if (toolName === "database") { const key = databaseKey(input); return key !== null && toolRules.some((rule) => rule.pathPrefix === key); }
  const paths = pathsOf(input);
  if (paths.length === 0) return true;
  return paths.every((path) => toolRules.some((rule) => pathMatchesRule(path, rule)));
}

function pathMatchesRule(target: string, rule: SessionRule): boolean {
  if (!rule.pathPrefix) return true;
  const normalized = target.split("\\").join("/");
  return normalized === rule.pathPrefix || normalized.startsWith(`${rule.pathPrefix}/`);
}

/// Derives one scoped rule per path a tool call touches, so approving a
/// `move_path` grants both its source and destination directories.
function deriveRules(toolName: string, argsJson: string | undefined): SessionRule[] {
  let input: unknown;
  try {
    input = argsJson === undefined ? undefined : JSON.parse(argsJson);
  } catch {
    input = undefined;
  }
  // Host commands are unsandboxed: a grant is the exact argv in the same
  // working directory, and nothing when the arguments are malformed.
  if (toolName === "run_command") {
    const command = commandOf(input);
    return command ? [{ tool: toolName, pathPrefix: "", argv: command.argv, cwd: command.cwd }] : [];
  }
  if (toolName === "open") { const key = openAppKey(input); return key ? [{ tool: toolName, pathPrefix: key }] : []; }
  if (toolName === "computer") { const key = computerAppKey(input); return key ? [{ tool: toolName, pathPrefix: key }] : []; }
  if (toolName === "browser") { const site = browserSiteKey(input); return site ? [{ tool: toolName, pathPrefix: site }] : []; }
  if (toolName === "database") { const key = databaseKey(input); return key ? [{ tool: toolName, pathPrefix: key }] : []; }
  const paths = pathsOf(input);
  if (paths.length === 0) return [{ tool: toolName, pathPrefix: "" }];
  return paths.map((path) => {
    const segments = path.split("\\").join("/").split("/").filter(Boolean);
    segments.pop();
    return { tool: toolName, pathPrefix: segments.join("/") };
  });
}

/// What reading a database is granted by: the database's name. A try has none, so it always asks.
function databaseKey(input: unknown): string | null {
  if (!isRecord(input) || input.action === "try") return null;
  return `database:${typeof input.database === "string" ? input.database.trim() : ""}`;
}

/// A command's argv and working directory, normalized so `./`, `.` and an
/// omitted cwd compare equal. Null unless argv is a non-empty string array.
function commandOf(input: unknown): { argv: string[]; cwd: string } | null {
  if (!isRecord(input) || !Array.isArray(input.argv) || input.argv.length === 0) return null;
  if (!input.argv.every((entry) => typeof entry === "string")) return null;
  if (input.cwd !== undefined && typeof input.cwd !== "string") return null;
  const cwd = (typeof input.cwd === "string" ? input.cwd : ".").split("\\").join("/").replace(/^(\.\/)+/, "").replace(/\/+$/, "") || ".";
  return { argv: [...input.argv as string[]], cwd };
}

function sameArgv(left: readonly string[] | undefined, right: readonly string[] | undefined): boolean {
  if (left === undefined || right === undefined) return left === right;
  return left.length === right.length && left.every((word, index) => word === right[index]);
}
