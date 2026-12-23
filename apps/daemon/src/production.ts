import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { isRecord } from "@demesne/protocol";
import { parseEnv } from "./database.ts";
import { toolError, type AgentTool } from "./tools.ts";

/// Production truth: what real people hit where the app runs, brought into
/// the chat so the model fixes that instead of guessing.
///
///   - errors: the errors happening now, grouped, most frequent first: Sentry's
///     unresolved issues, and Vercel's error logs grouped by message;
///   - error: one Sentry issue in full, its latest event's exception, the
///     stack with the project's own frames marked and their source lines, the
///     steps that led there (breadcrumbs) and where it happened (release,
///     browser, URL);
///   - logs: Vercel's runtime logs, filtered (level:error, a path, a word).
///
/// It uses what you already set up for those services, and nothing new:
/// Sentry's auth token from the project (.env.sentry-build-plugin, which
/// Sentry's setup wizard writes, or .sentryclirc) or ~/.sentryclirc
/// (`sentry-cli login`), with the organization and project from the project's
/// Sentry config; Vercel through the `vercel` CLI you are signed in to, on the
/// project it is linked to (`vercel link`). Only reads; it asks once per chat.
///
/// Read more:
///  - Why agents need production context: https://blog.sentry.io/agents-need-production-context/
///  - Sentry's issues and events API: https://docs.sentry.io/api/events/list-a-projects-issues/ · https://docs.sentry.io/api/events/retrieve-an-issue-event/
///  - Breadcrumbs, the steps before an error: https://docs.sentry.io/product/issues/issue-details/breadcrumbs/
///  - Vercel runtime logs and `vercel logs`: https://vercel.com/docs/logs/runtime · https://vercel.com/docs/cli/logs

export const PRODUCTION_TOOL = "production";
export const PRODUCTION_ACTIONS = ["errors", "error", "logs"] as const;
const PERIODS = ["1h", "24h", "7d", "14d"] as const;

export interface SentrySetup { token: string; org: string; project: string; url: string; from: string }
export interface CliResult { code: number; out: string; err: string }
export type CliRunner = (argv: string[], cwd: string, signal: AbortSignal) => Promise<CliResult>;
export type Fetcher = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; text(): Promise<string> }>;

const read = (path: string) => { try { return statSync(path).size < 256 * 1024 ? readFileSync(path, "utf8") : null; } catch { return null; } };

/// An ini file's sections ([auth] token=…, [defaults] org=…).
export function parseIni(text: string): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  let section = "";
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith(";")) continue;
    const head = /^\[([^\]]+)\]$/.exec(line);
    if (head) { section = head[1]!.trim().toLowerCase(); continue; }
    const pair = /^([^=]+?)\s*=\s*(.*)$/.exec(line);
    if (pair) (out[section] ??= {})[pair[1]!.trim().toLowerCase()] = pair[2]!.trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

/// Sentry as this project is set up for it; null with why, when something is missing.
export function sentrySetup(root: string, home = homedir(), env: Record<string, string | undefined> = process.env): SentrySetup | { missing: string } {
  const values: Record<string, string> = {};
  const from: string[] = [];
  const take = (key: string, value: string | undefined, where: string) => { if (value && !values[key]) { values[key] = value; if (!from.includes(where)) from.push(where); } };
  for (const file of [".env.sentry-build-plugin", ".env.local", ".env", ".env.production"]) {
    const text = read(join(root, file));
    if (text) for (const [key, value] of parseEnv(text)) {
      if (key === "SENTRY_AUTH_TOKEN") take("token", value, file);
      if (key === "SENTRY_ORG") take("org", value, file);
      if (key === "SENTRY_PROJECT") take("project", value, file);
      if (key === "SENTRY_URL") take("url", value, file);
    }
  }
  for (const [path, where] of [[join(root, ".sentryclirc"), ".sentryclirc"], [join(home, ".sentryclirc"), "~/.sentryclirc"]] as const) {
    const text = read(path);
    if (!text) continue;
    const ini = parseIni(text);
    take("token", ini.auth?.token, where); take("org", ini.defaults?.org, where); take("project", ini.defaults?.project, where); take("url", ini.defaults?.url, where);
  }
  // sentry.properties: defaults.org=…, defaults.project=…, auth.token=…
  const properties = read(join(root, "sentry.properties"));
  if (properties) {
    const keys = parseIni(properties)[""] ?? {};
    take("token", keys["auth.token"], "sentry.properties"); take("org", keys["defaults.org"], "sentry.properties");
    take("project", keys["defaults.project"], "sentry.properties"); take("url", keys["defaults.url"], "sentry.properties");
  }
  // The build plugin's own options: withSentryConfig(…, { org: "acme", project: "web" }) or sentryVitePlugin({ … }).
  for (const config of ["next.config.js", "next.config.mjs", "next.config.ts", "vite.config.ts", "vite.config.js", "vite.config.mts", "astro.config.mjs", "nuxt.config.ts", "svelte.config.js", "app.config.ts"]) {
    const text = read(join(root, config));
    if (!text || !/sentry/i.test(text)) continue;
    take("org", /\borg\s*:\s*["'`]([\w.-]+)["'`]/.exec(text)?.[1], config);
    take("project", /\bproject\s*:\s*["'`]([\w.-]+)["'`]/.exec(text)?.[1], config);
  }
  take("token", env.SENTRY_AUTH_TOKEN, "SENTRY_AUTH_TOKEN"); take("org", env.SENTRY_ORG, "SENTRY_ORG"); take("project", env.SENTRY_PROJECT, "SENTRY_PROJECT");
  if (!values.org || !values.project) return { missing: "no Sentry organization and project found for this project (sentry.properties, .sentryclirc, the Sentry options in next.config or vite.config, or SENTRY_ORG and SENTRY_PROJECT in .env)" };
  if (!values.token) return { missing: "no Sentry sign-in: run `sentry-cli login` (it saves a token in ~/.sentryclirc), or put SENTRY_AUTH_TOKEN in the project's .env.sentry-build-plugin" };
  return { token: values.token, org: values.org, project: values.project, url: (values.url || "https://sentry.io").replace(/\/+$/, ""), from: from.join(", ") };
}

/// Whether the project is linked to Vercel (`vercel link` writes .vercel/project.json).
export const vercelLinked = (root: string) => existsSync(join(root, ".vercel", "project.json"));

export const vercelPath = () => Bun.which("vercel", { PATH: `${process.env.PATH ?? ""}:/opt/homebrew/bin:/usr/local/bin:${join(homedir(), ".bun", "bin")}:${join(homedir(), ".npm-global", "bin")}` }) ?? "vercel";

export const runCli: CliRunner = async (argv, cwd, signal) => {
  let child: ReturnType<typeof Bun.spawn>;
  try { child = Bun.spawn(argv, { cwd, stdout: "pipe", stderr: "pipe", stdin: "ignore", env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0", CI: "1" } }); }
  catch { return { code: 127, out: "", err: `${argv[0]} not found` }; }
  const stop = () => child.kill();
  const timer = setTimeout(stop, 60_000);
  signal.addEventListener("abort", stop, { once: true });
  try {
    const [out, err] = await Promise.all([new Response(child.stdout as ReadableStream).text(), new Response(child.stderr as ReadableStream).text()]);
    return { code: await child.exited, out: out.slice(-4 * 1024 * 1024), err };
  } finally { clearTimeout(timer); signal.removeEventListener("abort", stop); }
};

const cut = (text: unknown, max: number) => { const value = String(text ?? "").replace(/\r/g, "").trim(); return value.length > max ? `${value.slice(0, max - 1)}…` : value; };

/// A log message with its numbers, ids and quoted values blanked, so the same error from many requests groups as one.
export function messageShape(message: string): string {
  return message.split("\n")[0]!.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<id>").replace(/\b[0-9a-f]{16,}\b/gi, "<id>").replace(/\d+(\.\d+)?/g, "#").replace(/(["'])[^"']{0,200}\1/g, "$1…$1").slice(0, 200);
}

interface VercelLog { time: string; level: string; source?: string; path?: string; status?: number; message: string }

/// `vercel logs --json` lines into logs; the summary line says whether there are more.
export function parseVercelLogs(out: string): { logs: VercelLog[]; more: boolean } {
  const logs: VercelLog[] = [];
  let more = false;
  for (const line of out.split("\n")) {
    if (!line.trim().startsWith("{")) continue;
    let record: unknown;
    try { record = JSON.parse(line); } catch { continue; }
    if (!isRecord(record)) continue;
    if (record.type === "summary") { more = isRecord(record.pagination) && record.pagination.hasMore === true; continue; }
    const data = isRecord(record.data) ? record.data : record;
    const message = typeof data.message === "string" ? data.message : "";
    if (!message && record.type !== "log") continue;
    const stamp = Number(data.timestampInMs ?? data.timestamp);
    logs.push({ time: Number.isFinite(stamp) && stamp > 0 ? new Date(stamp).toISOString() : String(data.timestamp ?? ""), level: String(data.level ?? "info"),
      ...(data.source ? { source: String(data.source) } : {}), ...(data.requestPath ? { path: `${data.requestMethod ? `${data.requestMethod} ` : ""}${data.requestPath}` } : {}),
      ...(Number(data.responseStatusCode) ? { status: Number(data.responseStatusCode) } : {}), message });
  }
  return { logs, more };
}

/// Frames of a Sentry stack as lines, newest call first, the project's own marked, with the source line when Sentry has it.
export function sentryFrames(frames: unknown[], root: string): string[] {
  const list = frames.filter(isRecord).reverse();
  const own = (frame: Record<string, unknown>) => frame.inApp === true;
  // The project's frames, and the one library frame each is called from or calls, at most 20 lines.
  const keep = list.filter((frame, i) => own(frame) || (list[i - 1] && own(list[i - 1]!)) || (list[i + 1] && own(list[i + 1]!)) || i === 0);
  return keep.slice(0, 20).map((frame) => {
    const raw = String(frame.filename ?? frame.absPath ?? frame.module ?? "?");
    const local = localFile(raw, root);
    const context = Array.isArray(frame.context) ? frame.context.find((pair) => Array.isArray(pair) && pair[0] === frame.lineNo) : undefined;
    return `${own(frame) ? "→ " : "  "}${frame.function ?? "?"} (${local ?? raw}${frame.lineNo ? `:${frame.lineNo}` : ""}${frame.colNo ? `:${frame.colNo}` : ""})${Array.isArray(context) ? `  | ${cut(context[1], 160)}` : ""}`;
  });
}

/// A frame's file as a path in the project, when one matches: "app:///src/cart.ts" → "src/cart.ts".
export function localFile(raw: string, root: string): string | null {
  const bare = raw.replace(/^(app|webpack|webpack-internal):\/{2,3}(\.\/)?/, "").replace(/^~\//, "").replace(/^\(\w+\)\//, "").replace(/^\.\//, "").replace(/\?.*$/, "");
  const parts = bare.split("/").filter(Boolean);
  for (let i = 0; i < parts.length; i++) { const candidate = parts.slice(i).join("/"); if (candidate && existsSync(join(root, candidate))) return candidate; }
  return null;
}

export interface ProductionOptions { fetch?: Fetcher; cli?: CliRunner; home?: string; env?: Record<string, string | undefined> }

export function productionTool(options: ProductionOptions = {}): AgentTool {
  const fetcher = options.fetch ?? (fetch as unknown as Fetcher), cli = options.cli ?? runCli;
  const sentry = async (setup: SentrySetup, path: string, signal: AbortSignal): Promise<unknown> => {
    const response = await fetcher(`${setup.url}/api/0/${path}`, { headers: { Authorization: `Bearer ${setup.token}`, Accept: "application/json" }, signal });
    if (response.status === 401 || response.status === 403) throw toolError("SENTRY_REFUSED", `Sentry refused the token from ${setup.from} (${response.status})`, "tell the person to run `sentry-cli login` again, or make a token with project:read and event:read");
    if (response.status === 404) throw toolError("SENTRY_NOT_FOUND", `Sentry has no ${path.includes("/issues/") || path.includes("shortids") ? "such issue" : `project ${setup.org}/${setup.project}`}`, "check the organization and project in the project's Sentry config, or the issue's id");
    if (!response.ok) throw toolError("SENTRY_FAILED", `Sentry answered ${response.status}: ${cut(await response.text().catch(() => ""), 200)}`, "try again in a moment");
    return response.json();
  };
  const vercel = async (root: string, argv: string[], signal: AbortSignal) => {
    const result = await cli([vercelPath(), "logs", "--json", "--non-interactive", ...argv], root, signal);
    if (result.code === 127 || (/not found|ENOENT/.test(result.err) && !result.out)) throw toolError("VERCEL_MISSING", "the Vercel CLI is not installed", "tell the person to run `npm i -g vercel`, then `vercel login` and `vercel link` in the project");
    if (result.code !== 0 && !result.out.trim()) {
      const err = cut(result.err.split("\n").find((line) => line.trim()) ?? `exit ${result.code}`, 300);
      if (/log ?in|credentials|token|not authorized|authenticate/i.test(result.err)) throw toolError("VERCEL_SIGNED_OUT", "the Vercel CLI is not signed in", "tell the person to run `vercel login`");
      if (/unknown|unexpected|invalid option|--json/i.test(result.err)) throw toolError("VERCEL_OLD", `this Vercel CLI can't query logs: ${err}`, "tell the person to update it: `npm i -g vercel@latest` (needs 64 or later)");
      if (/link/i.test(result.err)) throw toolError("VERCEL_NOT_LINKED", "this project is not linked to a Vercel project", "tell the person to run `vercel link` in the project");
      throw toolError("VERCEL_FAILED", `vercel logs failed: ${err}`, "check the query, or try again");
    }
    return parseVercelLogs(result.out);
  };

  return {
    definition: {
      name: PRODUCTION_TOOL,
      description: "What real people hit where the app runs: errors and logs from production, so you fix what is actually failing instead of guessing. Only reads. "
        + "errors lists what is failing now, most frequent first: Sentry's unresolved issues (with how many times and people, first and last seen) and Vercel's error logs grouped by message. "
        + "error (issue: a Sentry id like 4512 or short id like WEB-3K) gives one Sentry issue in full: the exception, the stack with the project's own frames marked (→) and mapped to its files, the source line, the breadcrumbs that led there, and the release, browser and URL. "
        + "logs reads Vercel runtime logs: query filters them (level:error, a word, requestPath:/api/cart, Vercel's KQL), environment defaults to production. "
        + "source picks sentry or vercel when the project has both. period is how far back: 1h, 24h (default), 7d or 14d. "
        + "It uses the person's own Sentry and Vercel set-up for this project (a Sentry token from sentry-cli or the project's Sentry config; the vercel CLI, linked to the project). When one is missing, the reply says what the person should run; tell them, don't ask for tokens in the chat. "
        + "Read the project's code at the frames you are shown before changing anything.",
      inputSchema: {
        type: "object",
        properties: {
          action: { type: "string", enum: [...PRODUCTION_ACTIONS] },
          source: { type: "string", enum: ["sentry", "vercel"], description: "errors: which service; default every one the project uses" },
          issue: { type: "string", maxLength: 60, description: "error: the Sentry issue's id or short id" },
          period: { type: "string", enum: [...PERIODS], description: "how far back (default 24h)" },
          query: { type: "string", maxLength: 500, description: "errors with sentry: extra Sentry search (e.g. release:1.4.2); logs: a Vercel filter (level:error, a word, requestPath:/api/cart)" },
          environment: { type: "string", maxLength: 60, description: "Vercel environment, default production; Sentry environment filter" },
          limit: { type: "integer", minimum: 1, maximum: 100, description: "most issues or log lines (default 20 issues, 50 lines)" },
        },
        required: ["action"],
        additionalProperties: false,
      },
    },
    permission(input) {
      const a = isRecord(input) ? input : {};
      const where = a.source === "vercel" || a.action === "logs" ? "Vercel" : a.source === "sentry" || a.action === "error" ? "Sentry" : "Sentry and Vercel";
      return { kind: "execute", summary: `Read production errors from ${where}` };
    },
    async execute(input, context) {
      const a = isRecord(input) ? input : {};
      const action = PRODUCTION_ACTIONS.find((one) => one === a.action);
      if (!action) throw toolError("INVALID_ACTION", `action must be one of ${PRODUCTION_ACTIONS.join(", ")}`, "start with action errors");
      const root = context.workspaceRoot;
      if (!root) throw toolError("NO_PROJECT", "production reads a project's errors", "open the chat in a project");
      const signal = context.signal;
      const period = PERIODS.find((one) => one === a.period) ?? "24h";
      const environment = typeof a.environment === "string" && a.environment.trim() ? a.environment.trim() : undefined;
      const limitOf = (fallback: number) => Math.min(100, Math.max(1, Number.isInteger(Number(a.limit)) ? Number(a.limit) : fallback));
      const setup = sentrySetup(root, options.home, options.env);
      const linked = vercelLinked(root);

      if (action === "error") {
        if ("missing" in setup) throw toolError("NO_SENTRY", setup.missing, "tell the person what to set up, in one line");
        const wanted = typeof a.issue === "string" ? a.issue.trim() : "";
        if (!wanted) throw toolError("MISSING_ISSUE", "error needs an issue", "list them with action errors and pass its id or short id");
        const org = encodeURIComponent(setup.org);
        let id = wanted;
        if (!/^\d+$/.test(wanted)) {
          const found = await sentry(setup, `organizations/${org}/shortids/${encodeURIComponent(wanted.toUpperCase())}/`, signal);
          id = isRecord(found) && found.groupId ? String(found.groupId) : "";
          if (!id) throw toolError("SENTRY_NOT_FOUND", `no issue ${wanted}`, "list them with action errors");
        }
        const [issue, event] = await Promise.all([sentry(setup, `organizations/${org}/issues/${id}/`, signal), sentry(setup, `organizations/${org}/issues/${id}/events/latest/`, signal)]);
        return JSON.stringify(sentryIssueReport(issue, event, root));
      }

      if (action === "logs") {
        if (!linked) throw toolError("NO_VERCEL", "this project is not linked to Vercel (no .vercel/project.json)", "tell the person to run `vercel link` in the project");
        const query = typeof a.query === "string" && a.query.trim() ? a.query.trim() : undefined;
        const { logs, more } = await vercel(root, ["--environment", environment ?? "production", "--since", period, "--limit", String(limitOf(50)), ...(query ? ["--query", query] : [])], signal);
        return JSON.stringify({ source: "vercel", since: period, ...(query ? { query } : {}), logs: logs.map((one) => ({ ...one, message: cut(one.message, 600) })), ...(more ? { more: "more lines than shown; narrow the query or the period" } : {}),
          ...(logs.length ? {} : { note: "no log lines in that window" }) });
      }

      // errors: every service the project uses, or the one asked for.
      const wantSentry = a.source !== "vercel", wantVercel = a.source !== "sentry";
      const out: Record<string, unknown> = { since: period };
      const notes: string[] = [];
      if (wantSentry && !("missing" in setup)) {
        const query = ["is:unresolved", ...(environment ? [`environment:${environment}`] : []), ...(typeof a.query === "string" && a.query.trim() ? [a.query.trim()] : [])].join(" ");
        const issues = await sentry(setup, `projects/${encodeURIComponent(setup.org)}/${encodeURIComponent(setup.project)}/issues/?query=${encodeURIComponent(query)}&statsPeriod=${period}&sort=freq&limit=${limitOf(20)}`, signal);
        out.sentry = { project: `${setup.org}/${setup.project}`, issues: (Array.isArray(issues) ? issues : []).filter(isRecord).map((issue) => ({
          id: String(issue.id ?? ""), short: issue.shortId, title: cut(issue.title, 200), where: cut(issue.culprit, 160), level: issue.level,
          events: Number(issue.count) || 0, people: Number(issue.userCount) || 0, first_seen: issue.firstSeen, last_seen: issue.lastSeen,
          ...(isRecord(issue.metadata) && issue.metadata.filename ? { file: issue.metadata.filename } : {}) })) };
      } else if (wantSentry && a.source === "sentry" && "missing" in setup) throw toolError("NO_SENTRY", setup.missing, "tell the person what to set up, in one line");
      else if (wantSentry && "missing" in setup && !linked) notes.push(`Sentry: ${setup.missing}`);
      if (wantVercel && linked) {
        const { logs, more } = await vercel(root, ["--environment", environment ?? "production", "--since", period, "--limit", "500", "--query", "level:(error OR fatal)"], signal);
        const groups = new Map<string, { message: string; count: number; last: string; paths: Set<string>; statuses: Set<number> }>();
        for (const one of logs) {
          const key = messageShape(one.message);
          const group = groups.get(key) ?? { message: cut(one.message, 600), count: 0, last: one.time, paths: new Set(), statuses: new Set() };
          group.count++; if (one.time > group.last) { group.last = one.time; group.message = cut(one.message, 600); }
          if (one.path && group.paths.size < 4) group.paths.add(one.path); if (one.status) group.statuses.add(one.status);
          groups.set(key, group);
        }
        out.vercel = { errors: [...groups.values()].sort((x, y) => y.count - x.count).slice(0, limitOf(20)).map((group) => ({ times: group.count, last: group.last, message: group.message,
          ...(group.paths.size ? { paths: [...group.paths] } : {}), ...(group.statuses.size ? { statuses: [...group.statuses] } : {}) })), ...(more ? { note: "more than 500 error lines; the counts are from the newest 500" } : {}) };
      } else if (a.source === "vercel") throw toolError("NO_VERCEL", "this project is not linked to Vercel (no .vercel/project.json)", "tell the person to run `vercel link` in the project");
      if (!out.sentry && !out.vercel) throw toolError("NOT_SET_UP", `this project sends its errors nowhere Demesne can read: ${"missing" in setup ? setup.missing : ""}; and it is not linked to Vercel`, "tell the person in one line what to set up, or read the app's own logs instead");
      if (notes.length) out.notes = notes;
      return JSON.stringify(out);
    },
  };
}

/// One Sentry issue and its latest event, as the model reads it.
export function sentryIssueReport(issue: unknown, event: unknown, root: string): Record<string, unknown> {
  const i = isRecord(issue) ? issue : {}, e = isRecord(event) ? event : {};
  const entries = Array.isArray(e.entries) ? e.entries.filter(isRecord) : [];
  const exception = entries.find((entry) => entry.type === "exception");
  const values = isRecord(exception?.data) && Array.isArray(exception.data.values) ? exception.data.values.filter(isRecord) : [];
  const errors = values.reverse().slice(0, 3).map((value) => ({
    error: `${value.type ?? "Error"}: ${cut(value.value, 400)}`,
    stack: isRecord(value.stacktrace) && Array.isArray(value.stacktrace.frames) ? sentryFrames(value.stacktrace.frames, root) : [],
  }));
  const crumbs = entries.find((entry) => entry.type === "breadcrumbs");
  const steps = isRecord(crumbs?.data) && Array.isArray(crumbs.data.values) ? crumbs.data.values.filter(isRecord).slice(-12).map((crumb) =>
    `${crumb.timestamp ? String(crumb.timestamp).slice(11, 19) : ""} ${crumb.category ?? crumb.type ?? ""}${crumb.level && crumb.level !== "info" ? ` (${crumb.level})` : ""}: ${cut(crumb.message ?? (isRecord(crumb.data) ? JSON.stringify(crumb.data) : ""), 200)}`.trim()) : [];
  const message = entries.find((entry) => entry.type === "message");
  const request = entries.find((entry) => entry.type === "request");
  const tags = Array.isArray(e.tags) ? Object.fromEntries(e.tags.filter(isRecord).filter((tag) => ["environment", "release", "browser", "os", "runtime", "url", "transaction", "handled", "level", "server_name"].includes(String(tag.key))).map((tag) => [String(tag.key), cut(tag.value, 160)])) : {};
  return {
    issue: { id: String(i.id ?? ""), short: i.shortId, title: cut(i.title, 240), where: cut(i.culprit, 200), events: Number(i.count) || 0, people: Number(i.userCount) || 0, first_seen: i.firstSeen, last_seen: i.lastSeen, status: i.status, ...(i.permalink ? { link: i.permalink } : {}) },
    latest: { when: e.dateCreated, ...(Object.keys(tags).length ? { tags } : {}),
      ...(isRecord(request?.data) ? { request: `${request.data.method ?? ""} ${cut(request.data.url, 200)}`.trim() } : {}),
      ...(errors.length ? { errors } : isRecord(message?.data) ? { message: cut(message.data.formatted ?? message.data.message, 600) } : {}),
      ...(steps.length ? { breadcrumbs: steps } : {}) },
  };
}
