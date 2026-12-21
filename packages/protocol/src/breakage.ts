import { isRecord, ProtocolValidationError } from "./index.ts";

/// Breakage alerts: a fact about the workspace that says something newly
/// broke — a check starting to fail, CI on the default branch turning red,
/// an open PR's CI failing. Collected without a model call, so they can be
/// polled; only transitions alert.
export interface BreakageSignal { id: string; source: "checks" | "git" | "github" | "sessions" | "telemetry" | "code"; title: string; detail: string; urgent?: boolean }

/// The urgent signals only (failing checks, red CI, PRs with failing CI),
/// collected without a model call so they can be polled.
export interface BreakageAlertsRequest { workspace: string; gh?: boolean }
export interface BreakageAlertsResponse { workspace: string; signals: BreakageSignal[]; checkedAt: string }

function invalid(path: string, requirement: string): never { throw new ProtocolValidationError(`Breakage alerts ${path}: ${requirement}`); }
function text(value: unknown, limit: number, path: string): string {
  if (typeof value !== "string" || value.length > limit || !value.trim()) invalid(path, `expected a non-empty string of at most ${limit} characters`);
  return value;
}
export function parseBreakageAlertsRequest(value: unknown): BreakageAlertsRequest {
  if (!isRecord(value)) invalid("request", "expected an object");
  return { workspace: text(value.workspace, 4096, "workspace"), ...(value.gh === true ? { gh: true } : {}) };
}