import { isRecord } from "@demesne/protocol";
import { checksOf, jobOf, repoOf, runGh, trimLog, type Check, type GhResult, type GhRunner } from "./github.ts";
import { toolError, type AgentTool } from "./tools.ts";

/// Ship: one tool that carries finished work out the door, the loop a person
/// runs by hand after every change. Each call looks at where the work stands
/// and goes as far as it can:
///
///   1. commit what's uncommitted (on a new branch when you're on the default
///      one, so main is never committed to directly);
///   2. push the branch;
///   3. open the pull request, or find the one already open;
///   4. wait for its checks; a failure comes back with the failing log lines,
///      so the model fixes it and calls ship again;
///   5. with merge, merge once every check passed and nothing blocks it, delete
///      the branch on GitHub and here, and bring the default branch up to date;
///   6. write release notes from the pull request's commits.
///
/// It goes through the git and gh you are signed in to; nothing else is set
/// up. It speaks on GitHub as you, so it always asks first, even where other
/// tools are allowed (engine.ts publishesOutside).
///
/// Read more:
///  - GitHub flow, the branch, PR, merge loop this follows:
///    https://docs.github.com/en/get-started/using-github/github-flow
///  - Conventional commits, which the release notes are grouped by:
///    https://www.conventionalcommits.org/
///  - Required status checks, why merging waits for green:
///    https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches#require-status-checks-before-merging
///  - Squash merging, the default here:
///    https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/about-merge-methods-on-github

export const SHIP_TOOL = "ship";

export type GitRunner = GhRunner;

const GIT_TIMEOUT_MS = 60_000;

export const runGit: GitRunner = async (args, cwd, signal) => {
  let child: ReturnType<typeof Bun.spawn>;
  try {
    child = Bun.spawn(["git", ...args], { cwd, stdout: "pipe", stderr: "pipe", stdin: "ignore", env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
  } catch {
    return { code: 127, out: "", err: "git not found" };
  }
  const stop = () => child.kill();
  const timer = setTimeout(stop, GIT_TIMEOUT_MS);
  signal.addEventListener("abort", stop, { once: true });
  try {
    const [out, err] = await Promise.all([new Response(child.stdout as ReadableStream).text(), new Response(child.stderr as ReadableStream).text()]);
    return { code: await child.exited, out, err };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
};

export interface ShipOptions { git?: GitRunner; gh?: GhRunner; pollMs?: number }

const METHODS = ["squash", "merge", "rebase"] as const;
type Method = typeof METHODS[number];

const firstLine = (text: string) => text.trim().split("\n")[0]?.slice(0, 300) ?? "";

/// A branch name from a title: "Fix the login page" -> "ship/fix-the-login-page".
export function branchFor(title: string): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/, "");
  return `ship/${slug || "change"}`;
}

/// Release notes from commit subjects, grouped by their conventional-commit
/// type; subjects without one go under Changes.
export function releaseNotes(subjects: readonly string[]): string {
  const groups: Record<string, string[]> = { Features: [], Fixes: [], Changes: [] };
  for (const raw of subjects) {
    const subject = raw.trim();
    if (!subject || /^merge (branch|pull request)/i.test(subject)) continue;
    const match = /^(\w+)(\([^)]*\))?!?:\s*(.+)$/.exec(subject);
    const type = match?.[1]?.toLowerCase();
    const text = match ? match[3]! : subject;
    const line = text.charAt(0).toUpperCase() + text.slice(1);
    (type === "feat" ? groups.Features : type === "fix" ? groups.Fixes : groups.Changes)!.push(line);
  }
  return Object.entries(groups).filter(([, lines]) => lines.length)
    .map(([heading, lines]) => `### ${heading}\n${[...new Set(lines)].map((line) => `- ${line}`).join("\n")}`).join("\n\n");
}

const sleep = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
  const timer = setTimeout(resolve, ms);
  signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
});

function args(input: unknown): Record<string, unknown> {
  return isRecord(input) ? input : {};
}
const text = (value: unknown, max: number) => typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined;

export function shipTool(options: ShipOptions = {}): AgentTool {
  const git = options.git ?? runGit, gh = options.gh ?? runGh, pollMs = options.pollMs ?? 20_000;

  return {
    definition: {
      name: SHIP_TOOL,
      description: "Ship finished work: commit what's uncommitted (message), push, open the pull request (or reuse the open one), and wait for its checks. "
        + "On the default branch it first makes a new branch (branch, or one named from title). "
        + "A failed check comes back with its log: fix it, then call ship again with a message for the fix. Checks still running: call again. "
        + "With merge: true it also merges once every check passed and nothing blocks it (conflicts, changes requested), deletes the branch on GitHub and locally, and updates the default branch. "
        + "Every result carries release notes from the PR's commits. Only merge when the person asked for it or the task says so.",
      inputSchema: {
        type: "object",
        properties: {
          message: { type: "string", maxLength: 4000, description: "Commit message for uncommitted changes. Needed only when there are some." },
          title: { type: "string", maxLength: 200, description: "Pull request title when one is opened. Default: the first commit's subject." },
          body: { type: "string", maxLength: 20000, description: "Pull request description when one is opened." },
          branch: { type: "string", maxLength: 120, description: "Branch to create when on the default branch." },
          base: { type: "string", maxLength: 120, description: "Branch to merge into. Default: the repository's default branch." },
          draft: { type: "boolean", description: "Open the pull request as a draft." },
          merge: { type: "boolean", description: "Merge when every check passed." },
          method: { type: "string", enum: [...METHODS], description: "How to merge. Default squash." },
          waitMinutes: { type: "integer", minimum: 0, maximum: 30, description: "How long to wait for checks. Default 15; 0 doesn't wait." },
        },
        additionalProperties: false,
      },
    },
    permission(input) {
      const a = args(input);
      const title = text(a.title, 80);
      const what = a.merge === true ? "commit, push, open a PR and merge it when checks pass" : "commit, push and open a pull request";
      return { kind: "execute", summary: `Ship${title ? ` "${title}"` : ""}: ${what}` };
    },
    async execute(input, context) {
      const a = args(input);
      const cwd = context.workspaceRoot;
      if (!cwd) throw toolError("NO_REPO", "ship needs a project folder", "open the chat in a project that is a git repository");
      const signal = context.signal;
      const steps: string[] = [];
      const run = async (runner: GitRunner, argv: string[], what: string): Promise<GhResult> => {
        const result = await runner(argv, cwd, signal);
        if (result.code !== 0) {
          const err = firstLine(result.err) || firstLine(result.out) || `exit ${result.code}`;
          if (runner === gh && (result.code === 127 || /not found/.test(err))) throw toolError("GH_MISSING", "the GitHub CLI (gh) is not installed", "tell the person to install gh and run `gh auth login`");
          if (runner === gh && /auth login|not logged|authentication/i.test(err)) throw toolError("GH_SIGNED_OUT", "gh is not signed in to GitHub", "tell the person to run `gh auth login`");
          throw toolError("SHIP_FAILED", `${what} failed: ${err}`, steps.length ? `done so far: ${steps.join("; ")}` : "check the repository, then try again");
        }
        return result;
      };
      const quiet = (runner: GitRunner, argv: string[]) => runner(argv, cwd, signal);

      // Where the work stands.
      const inside = await quiet(git, ["rev-parse", "--is-inside-work-tree"]);
      if (inside.code !== 0) throw toolError("NO_REPO", "this folder is not a git repository", "ship works in a git project with a GitHub remote");
      let branch = (await quiet(git, ["symbolic-ref", "--short", "-q", "HEAD"])).out.trim();
      if (!branch) throw toolError("DETACHED", "HEAD is detached, not on a branch", "check out a branch first");
      const repoInfo = await run(gh, ["repo", "view", "--json", "nameWithOwner,defaultBranchRef"], "reading the GitHub repository");
      let repo = "", defaultBranch = "main";
      try {
        const parsed = JSON.parse(repoInfo.out) as { nameWithOwner?: string; defaultBranchRef?: { name?: string } };
        repo = parsed.nameWithOwner ?? "";
        defaultBranch = parsed.defaultBranchRef?.name || defaultBranch;
      } catch { /* the defaults hold */ }
      const base = text(a.base, 120) ?? defaultBranch;

      // 1. Commit.
      const dirty = (await run(git, ["status", "--porcelain"], "git status")).out.trim();
      if (dirty) {
        const message = text(a.message, 4000);
        if (!message) throw toolError("NEEDS_MESSAGE", "there are uncommitted changes and no commit message", "call ship again with message");
        if (branch === base || branch === defaultBranch) {
          const name = text(a.branch, 120) ?? branchFor(text(a.title, 200) ?? firstLine(message));
          await run(git, ["switch", "-c", name], `making branch ${name}`);
          steps.push(`made branch ${name}`);
          branch = name;
        }
        await run(git, ["add", "-A"], "git add");
        await run(git, ["commit", "-m", message], "git commit");
        steps.push(`committed "${firstLine(message)}"`);
      } else if (branch === base || branch === defaultBranch) {
        throw toolError("NOTHING_TO_SHIP", `you're on ${branch} with nothing uncommitted`, "make the change first, or check out the branch that holds it");
      }

      // 2. Push.
      const ahead = await quiet(git, ["rev-list", "--count", `origin/${base}..HEAD`]);
      if (ahead.code === 0 && ahead.out.trim() === "0") throw toolError("NOTHING_TO_SHIP", `${branch} has no commits that ${base} doesn't`, "nothing to ship");
      await run(git, ["push", "-u", "origin", branch], "git push");
      steps.push(`pushed ${branch}`);

      // 3. The pull request.
      const fields = "number,title,url,state,isDraft,mergeable,mergeStateStatus,reviewDecision,statusCheckRollup,commits";
      const view = async (ref: string) => {
        const result = await quiet(gh, ["pr", "view", ref, "--json", fields]);
        if (result.code !== 0) return null;
        try { return JSON.parse(result.out) as Record<string, unknown>; } catch { return null; }
      };
      let pr = await view(branch);
      if (pr && String(pr.state).toUpperCase() !== "OPEN") pr = null;
      if (!pr) {
        const subject = firstLine((await quiet(git, ["log", "--reverse", "--format=%s", `origin/${base}..HEAD`])).out);
        const title = text(a.title, 200) ?? (subject || branch);
        const body = text(a.body, 20000) ?? "";
        const created = await run(gh, ["pr", "create", "--base", base, "--head", branch, "--title", title, "--body", body, ...(a.draft === true ? ["--draft"] : [])], "opening the pull request");
        const url = created.out.trim().split("\n").at(-1) ?? "";
        steps.push(`opened ${url || "the pull request"}`);
        pr = await view(url || branch);
        if (!pr) throw toolError("SHIP_FAILED", "the pull request was opened but can't be read back", `done so far: ${steps.join("; ")}`);
      } else {
        steps.push(`updated #${pr.number}`);
      }
      const number = String(pr.number);

      // 4. Checks. A push takes a moment to start them.
      const limit = Math.max(0, Math.min(30, typeof a.waitMinutes === "number" ? Math.floor(a.waitMinutes) : 15)) * 60_000;
      let checks: Check[] = checksOf(pr.statusCheckRollup);
      let waited = 0;
      const unsettled = () => checks.some((check) => check.state === "pending") || (checks.length === 0 && waited < Math.min(limit, 60_000));
      while (limit > 0 && unsettled() && waited < limit && !signal.aborted) {
        await sleep(pollMs, signal);
        waited += pollMs;
        pr = (await view(number)) ?? pr;
        checks = checksOf(pr.statusCheckRollup);
      }
      const failed = checks.filter((check) => check.state === "failed");
      const pendingNames = checks.filter((check) => check.state === "pending").map((check) => check.name);
      const subjects = (Array.isArray(pr.commits) ? pr.commits : []).filter(isRecord).map((commit) => String(commit.messageHeadline ?? ""));
      const notes = releaseNotes(subjects);
      const summary = { number: pr.number, url: pr.url, branch, base, steps, checks: { passed: checks.filter((c) => c.state === "passed").length, failed: failed.map((c) => c.name), pending: pendingNames }, releaseNotes: notes };

      if (failed.length) {
        const where = repoOf(pr.url);
        const logs = [];
        for (const check of failed.slice(0, 2)) {
          const job = jobOf(check.url);
          if (!job) { logs.push({ check: check.name, url: check.url, log: null }); continue; }
          const result = await quiet(gh, ["run", "view", "--job", job.job, "--log-failed", ...(where ? ["-R", `${where.owner}/${where.repo}`] : [])]);
          logs.push({ check: check.name, url: check.url, log: result.code === 0 ? trimLog(result.out).text : null });
        }
        return JSON.stringify({ status: "checks_failed", ...summary, logs, next: "Fix what failed, then call ship again with a message for the fix." });
      }
      if (pendingNames.length) return JSON.stringify({ status: "checks_running", ...summary, next: "Checks are still running. Call ship again (it waits for them)." });

      // 5. Merge.
      if (a.merge !== true) return JSON.stringify({ status: "ready", ...summary, next: checks.length ? "Every check passed. Call ship with merge: true when the person wants it merged." : "No checks ran on this repository. Call ship with merge: true when the person wants it merged." });
      if (pr.isDraft === true) await run(gh, ["pr", "ready", number], "marking the pull request ready");
      const mergeable = String(pr.mergeable ?? "").toUpperCase();
      if (mergeable === "CONFLICTING") return JSON.stringify({ status: "conflicts", ...summary, next: `The branch conflicts with ${base}. Merge ${base} into it, fix the conflicts, then call ship again.` });
      if (String(pr.reviewDecision ?? "").toUpperCase() === "CHANGES_REQUESTED") return JSON.stringify({ status: "changes_requested", ...summary, next: "A reviewer asked for changes. Read them with github_pr, fix them, then call ship again." });
      const method: Method = METHODS.includes(a.method as Method) ? a.method as Method : "squash";
      const merged = await quiet(gh, ["pr", "merge", number, `--${method}`, "--delete-branch", ...(repo ? ["-R", repo] : [])]);
      if (merged.code !== 0) {
        const err = firstLine(merged.err) || `exit ${merged.code}`;
        return JSON.stringify({ status: "merge_blocked", ...summary, reason: err, next: "GitHub refused the merge. Read the reason; it may need a review, or a rule on the base branch." });
      }
      steps.push(`merged #${number} (${method})`, `deleted ${branch}`);
      // gh switches back to the base branch when it deletes the local one; make sure, and bring it up to date.
      await quiet(git, ["switch", base]);
      await quiet(git, ["branch", "-D", branch]);
      const pulled = await quiet(git, ["pull", "--ff-only", "origin", base]);
      steps.push(pulled.code === 0 ? `updated ${base}` : `could not update ${base}: ${firstLine(pulled.err)}`);
      return JSON.stringify({ status: "merged", ...summary, steps, next: "Shipped. Tell the person, with the PR link and the release notes." });
    },
  };
}

