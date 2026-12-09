import { expect, test } from "bun:test";
import { branchFor, releaseNotes, shipTool } from "../src/ship.ts";
import { publishesOutside } from "../src/engine.ts";
import type { GhResult } from "../src/github.ts";

const context = () => ({ workspaceRoot: "/repo", signal: new AbortController().signal });
const ok = (value: unknown = ""): GhResult => ({ code: 0, out: typeof value === "string" ? value : JSON.stringify(value), err: "" });
const fail = (err: string): GhResult => ({ code: 1, out: "", err });

const passed = [{ __typename: "CheckRun", workflowName: "CI", name: "test", status: "COMPLETED", conclusion: "SUCCESS", detailsUrl: "https://github.com/acme/hello/actions/runs/1/job/2" }];
const failing = [{ __typename: "CheckRun", workflowName: "CI", name: "test", status: "COMPLETED", conclusion: "FAILURE", detailsUrl: "https://github.com/acme/hello/actions/runs/1/job/2" }];
const running = [{ __typename: "CheckRun", workflowName: "CI", name: "test", status: "IN_PROGRESS", conclusion: "", detailsUrl: "https://github.com/acme/hello/actions/runs/1/job/2" }];
const pr = (rollup: unknown[], extra: Record<string, unknown> = {}) => ({
  number: 7, title: "Fix greeting", url: "https://github.com/acme/hello/pull/7", state: "OPEN", isDraft: false, mergeable: "MERGEABLE", mergeStateStatus: "CLEAN", reviewDecision: null,
  statusCheckRollup: rollup, commits: [{ messageHeadline: "fix: greet an empty name" }, { messageHeadline: "feat(cli): add --loud" }, { messageHeadline: "Tidy tests" }], ...extra,
});

interface World { branch: string; dirty: string; ahead: string; prs: (unknown | null)[]; merge?: GhResult; log?: string }

function fakes(world: World) {
  const calls: string[][] = [];
  let views = 0;
  const git = async (argv: string[]) => {
    calls.push(["git", ...argv]);
    const [cmd] = argv;
    if (cmd === "rev-parse") return ok("true");
    if (cmd === "symbolic-ref") return ok(`${world.branch}\n`);
    if (cmd === "status") return ok(world.dirty);
    if (cmd === "switch" && argv[1] === "-c") { world.branch = argv[2]!; return ok(); }
    if (cmd === "rev-list") return ok(`${world.ahead}\n`);
    if (cmd === "log") return ok("fix: greet an empty name\n");
    return ok();
  };
  const gh = async (argv: string[]) => {
    calls.push(["gh", ...argv]);
    if (argv[0] === "repo") return ok({ nameWithOwner: "acme/hello", defaultBranchRef: { name: "main" } });
    if (argv[0] === "pr" && argv[1] === "view") {
      const answer = world.prs[Math.min(views++, world.prs.length - 1)];
      return answer ? ok(answer) : fail("no pull requests found for branch");
    }
    if (argv[0] === "pr" && argv[1] === "create") return ok("https://github.com/acme/hello/pull/7\n");
    if (argv[0] === "pr" && argv[1] === "merge") return world.merge ?? ok();
    if (argv[0] === "run") return ok(world.log ?? "build\tTest\t2026-01-01T00:00:00Z expected 1 to be 2\n");
    return ok();
  };
  return { calls, tool: shipTool({ git, gh, pollMs: 1 }) };
}

const has = (calls: string[][], ...prefix: string[]) => calls.some((call) => prefix.every((word, i) => call[i] === word));

test("on main with changes it branches, commits, pushes, opens a PR and reports green", async () => {
  const { calls, tool } = fakes({ branch: "main", dirty: " M hello.ts", ahead: "1", prs: [null, pr(passed)] });
  const result = JSON.parse(await tool.execute({ message: "fix: greet an empty name", title: "Fix greeting" }, context()));
  expect(has(calls, "git", "switch", "-c", "ship/fix-greeting")).toBe(true);
  expect(has(calls, "git", "commit", "-m", "fix: greet an empty name")).toBe(true);
  expect(has(calls, "git", "push", "-u", "origin", "ship/fix-greeting")).toBe(true);
  expect(has(calls, "gh", "pr", "create", "--base", "main", "--head", "ship/fix-greeting", "--title", "Fix greeting")).toBe(true);
  expect(has(calls, "gh", "pr", "merge")).toBe(false);
  expect(result.status).toBe("ready");
  expect(result.checks).toEqual({ passed: 1, failed: [], pending: [] });
  expect(result.releaseNotes).toContain("### Features\n- Add --loud");
});

test("uncommitted changes without a message ask for one, before anything is pushed", async () => {
  const { calls, tool } = fakes({ branch: "fix", dirty: " M a.ts", ahead: "1", prs: [pr(passed)] });
  await expect(tool.execute({}, context())).rejects.toThrow(/no commit message/);
  expect(has(calls, "git", "push")).toBe(false);
});

test("nothing to ship on main says so", async () => {
  const { tool } = fakes({ branch: "main", dirty: "", ahead: "0", prs: [null] });
  await expect(tool.execute({}, context())).rejects.toThrow(/nothing uncommitted/);
});

test("a failed check comes back with its log and no merge", async () => {
  const { calls, tool } = fakes({ branch: "fix", dirty: "", ahead: "2", prs: [pr(failing)] });
  const result = JSON.parse(await tool.execute({ merge: true }, context()));
  expect(result.status).toBe("checks_failed");
  expect(result.logs[0].log).toContain("expected 1 to be 2");
  expect(has(calls, "gh", "run", "view", "--job", "2", "--log-failed")).toBe(true);
  expect(has(calls, "gh", "pr", "merge")).toBe(false);
  expect(has(calls, "gh", "pr", "create")).toBe(false);
});

test("it waits for running checks, then merges, deletes the branch and updates main", async () => {
  const { calls, tool } = fakes({ branch: "fix", dirty: "", ahead: "1", prs: [pr(running), pr(running), pr(passed)] });
  const result = JSON.parse(await tool.execute({ merge: true }, context()));
  expect(result.status).toBe("merged");
  expect(has(calls, "gh", "pr", "merge", "7", "--squash", "--delete-branch")).toBe(true);
  expect(has(calls, "git", "switch", "main")).toBe(true);
  expect(has(calls, "git", "branch", "-D", "fix")).toBe(true);
  expect(has(calls, "git", "pull", "--ff-only", "origin", "main")).toBe(true);
});

test("checks still running after the wait are reported, not merged", async () => {
  const { calls, tool } = fakes({ branch: "fix", dirty: "", ahead: "1", prs: [pr(running)] });
  const result = JSON.parse(await tool.execute({ merge: true, waitMinutes: 0 }, context()));
  expect(result.status).toBe("checks_running");
  expect(has(calls, "gh", "pr", "merge")).toBe(false);
});

test("conflicts and requested changes block the merge", async () => {
  let { calls, tool } = fakes({ branch: "fix", dirty: "", ahead: "1", prs: [pr(passed, { mergeable: "CONFLICTING" })] });
  expect(JSON.parse(await tool.execute({ merge: true }, context())).status).toBe("conflicts");
  expect(has(calls, "gh", "pr", "merge")).toBe(false);
  ({ calls, tool } = fakes({ branch: "fix", dirty: "", ahead: "1", prs: [pr(passed, { reviewDecision: "CHANGES_REQUESTED" })] }));
  expect(JSON.parse(await tool.execute({ merge: true }, context())).status).toBe("changes_requested");
  expect(has(calls, "gh", "pr", "merge")).toBe(false);
});

test("a merge GitHub refuses comes back with its reason", async () => {
  const { tool } = fakes({ branch: "fix", dirty: "", ahead: "1", prs: [pr(passed)], merge: fail("Pull request is not mergeable: the base branch policy prohibits the merge.") });
  const result = JSON.parse(await tool.execute({ merge: true }, context()));
  expect(result.status).toBe("merge_blocked");
  expect(result.reason).toContain("base branch policy");
});

test("ship always asks, even where other tools are allowed", () => {
  const tool = shipTool();
  expect(tool.permission({ title: "Fix greeting", merge: true })).toEqual({ kind: "execute", summary: 'Ship "Fix greeting": commit, push, open a PR and merge it when checks pass' });
  expect(publishesOutside("ship", {})).toBe(true);
});

test("branch names and release notes", () => {
  expect(branchFor("Fix the Login page!")).toBe("ship/fix-the-login-page");
  expect(branchFor("???")).toBe("ship/change");
  expect(releaseNotes(["fix: a", "feat!: b", "Merge branch 'main'", "docs: c", "plain"])).toBe("### Features\n- B\n\n### Fixes\n- A\n\n### Changes\n- C\n- Plain");
});
