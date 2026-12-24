import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { formatThreadReport, parseThreadNote, splitNextPrompt, type CommandRecord, type ThreadSpec, type Turn, type WorktreeJob, type WorktreeJobAction, type WorktreeJobChange, type WorktreeJobChangesResponse } from "@demesne/protocol";

/// Unattended work, each thread in its own git worktree on its own branch,
/// started by an orchestrator chat. The user's checkout and conversation are
/// untouched while the agent works, and nothing reaches them until they
/// choose Apply (cherry-pick onto their branch), Open PR (push the branch), or
/// Discard.

export interface FixHost {
  /// A session rooted at the worktree.
  /// `like`: a chat whose model and effort the new one starts on (a thread
  /// runs on its orchestrator's).
  startSession(title: string, workspace: string, like?: string): string;
  /// A coding turn with every tool allowed (publishing still asks).
  startTurn(sessionId: string, prompt: string): { turnId: string; done: Promise<void> };
  turn(turnId: string): Turn | null;
  cancel(turnId: string): void;
  commands(sessionId: string): CommandRecord[];
  activity(turnId: string): { steps: number; last: string | null };
  /// Whether the chat waits on the person: an approval or a question.
  waiting?(sessionId: string): boolean;
  /// A finished thread's report, as a turn in the chat it started from.
  report?(sessionId: string, content: string): void;
  /// Archives a job's chat once nothing in it is left to review, so its
  /// worktree doesn't linger as a project in the sidebar. Its history (and
  /// the model scoreboard's count of it) stays. Skipped while a turn runs.
  archive?(sessionId: string): void;
}

type Run = (argv: string[], cwd: string, timeoutMs?: number) => Promise<{ ok: boolean; out: string; err: string }>;

const CHANGES_FILES = 40, CHANGES_LINES = 400;
/// Splits `git diff` output into files: each one's path, its counts, and
/// its hunks without git's header lines.
export function parseChanges(diff: string): WorktreeJobChange[] {
  const files: WorktreeJobChange[] = [];
  for (const block of diff.split(/^diff --git /m).slice(1)) {
    const lines = block.split("\n");
    const first = lines.findIndex((line) => line.startsWith("@@"));
    const head = first < 0 ? lines : lines.slice(0, first);
    const to = head.find((line) => line.startsWith("+++ "))?.slice(4), from = head.find((line) => line.startsWith("--- "))?.slice(4);
    const named = to && to !== "/dev/null" ? to : from && from !== "/dev/null" ? from : "";
    const path = named ? named.replace(/^[ab]\//, "").replace(/\t$/, "") : / b\/(.+)$/.exec(lines[0] ?? "")?.[1] ?? "";
    if (!path) continue;
    const hunks = first < 0 ? [] : lines.slice(first);
    while (hunks.length && hunks.at(-1) === "") hunks.pop();
    let additions = 0, deletions = 0;
    for (const line of hunks) { if (line.startsWith("+")) additions++; else if (line.startsWith("-")) deletions++; }
    const cut = hunks.length > CHANGES_LINES;
    files.push({ path, additions, deletions, patch: (cut ? hunks.slice(0, CHANGES_LINES) : hunks).join("\n"), ...(cut ? { cut: true } : {}) });
  }
  return files;
}

async function run(argv: string[], cwd: string, timeoutMs = 60_000) {
  const child = Bun.spawn(argv, { cwd, stdout: "pipe", stderr: "pipe", stdin: "ignore", env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
  const timer = setTimeout(() => child.kill(), timeoutMs);
  try {
    const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    return { ok: code === 0, out: out.trim(), err: err.trim() };
  } catch (error) { return { ok: false, out: "", err: error instanceof Error ? error.message : String(error) }; }
  finally { clearTimeout(timer); }
}

const ACTIVE = new Set(["starting", "running", "ready", "failed"]);
/// How often ready threads are looked over for a merge made elsewhere.
const NOTICE_EVERY_MS = 5_000, GITHUB_EVERY_MS = 60_000;
const firstLine = (text: string) => text.split("\n").find((line) => line.trim())?.trim().slice(0, 300) ?? "";

export function threadPrompt(fix: Pick<WorktreeJob, "branch" | "title"> & { thread: ThreadSpec }) {
  return `You're one of the threads an orchestrator chat split a job into. You work in a separate git worktree on branch ${fix.branch}, so the user's own checkout and the other threads are untouched.

Your job: ${fix.title}
${fix.thread.brief}

Files you claim: ${fix.thread.files.join(", ") || "(none listed)"}. Other threads own other files, so stay inside these. If the job truly needs a file outside them, say so at the end instead of editing it.

1. Read the relevant code before changing anything.
2. Make the change the job asks for, and nothing else: don't refactor or touch unrelated code.
3. Run the checks that cover what you changed (tests, typecheck, lint) and confirm they pass.
4. Don't install or upgrade dependencies (node_modules is shared with the user's checkout), and don't commit or push: demesne commits the result, and the person merges it from the orchestrator.
5. Decide small things yourself and say what you chose. Only when the job turns on a choice that is the person's to make, ask once with ask_user (one short question, your recommended answer first) and wait; the person sees it in the orchestrator's chat.

End with two or three plain sentences: what you changed and how you checked it.`;
}

/// At most this many threads work at once in a project.
export const MAX_THREADS = 6;
/// A thread is sent back at most this many times in all: once by its own
/// check when it lands, once more by its orchestrator after reading it.
export const MAX_SEND_BACKS = 2;

const claimOf = (path: string) => path.trim().replace(/^\.\//, "").replace(/\/+$/, "");
/// What's off with a thread that came back (pass 211): files it changed
/// outside its claim, or a check that failed. No issues and a passing check
/// is "checked". Paths are relative to the thread's project folder.
export function threadIssues(fix: Pick<WorktreeJob, "thread" | "checks">, paths: string[]): string[] {
  const claims = (fix.thread?.files ?? []).map(claimOf);
  const outside = claims.some((claim) => claim === "" || claim === ".") ? [] : paths.filter((path) => !claims.some((claim) => path === claim || path.startsWith(`${claim}/`)));
  const failed = (fix.checks ?? []).filter((check) => !check.passed).map((check) => check.command);
  return [
    ...(outside.length ? [`it changed files outside its claim (${outside.slice(0, 6).join(", ")}${outside.length > 6 ? ", …" : ""}). Undo those changes, unless the job can't be done without them; then keep them and say why at the end`] : []),
    ...(failed.length ? [`a check failed (${failed.slice(0, 3).join("; ")}). Fix what it reports and run it again until it passes`] : []),
  ];
}

const slugOf = (text: string, fallback: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32).replace(/-$/, "") || fallback;

/// The body of the PR demesne opens for a fix or a thread.
export function prBody(fix: WorktreeJob): string {
  const body = [fix.thread ? `A thread an orchestrator chat started: ${fix.title}` : `Fixes a breakage demesne noticed:`,
    ...fix.signals.map((signal) => `- **${signal.title}**: ${signal.detail}`), "", fix.summary ?? "",
    ...(fix.checks?.length ? ["", "Checks run in the worktree:", ...fix.checks.map((check) => `- ${check.passed ? "✓" : "✕"} \`${check.command}\``)] : [])].join("\n");
  // A PR for a queued issue closes it when it merges.
  const closes = [...new Set(fix.signals.flatMap((signal) => /^issue:(\d+)$/.exec(signal.id)?.[1] ?? []))].map((n) => `Closes #${n}`);
  // Kept last and outside the length cap so it always survives.
  return closes.length ? `${body.slice(0, 59_000)}\n\n${closes.join("\n")}` : body.slice(0, 60_000);
}

export class WorktreeJobs {
  private fixes: WorktreeJob[] = [];
  private done = new Map<string, Promise<void>>();
  private noticing = new Map<string, Promise<void>>();
  private noticedAt = new Map<string, number>();
  private askedGitHub = new Map<string, number>();

  constructor(private readonly stateFile: string, private readonly worktreeRoot: string, private readonly host: FixHost, private readonly git: Run = run,
    private readonly now: () => number = Date.now) {
    try { this.fixes = JSON.parse(readFileSync(stateFile, "utf8")) as WorktreeJob[]; } catch { this.fixes = []; }
    // The store used to hold Drive's proposals and missions too. Old records
    // stay readable so threads started before the rename still show; only
    // the threads carry over.
    if (!existsSync(stateFile)) {
      const legacy = join(dirname(stateFile), "drive-fixes.json");
      try { this.fixes = (JSON.parse(readFileSync(legacy, "utf8")) as WorktreeJob[]).filter((fix) => fix.thread); this.save(); } catch { /* nothing to carry over */ }
    }
    // A job that was working when the daemon stopped can't resume. A proposed
    // thread never started, so it has nothing to lose.
    let changed = false;
    for (const fix of this.fixes) if ((fix.status === "starting" && !fix.thread?.proposed) || fix.status === "running") {
      Object.assign(fix, { status: "failed", finishedAt: new Date().toISOString(), error: "The daemon restarted while this was running." });
      changed = true;
    }
    if (changed) this.save();
  }

  private save() {
    mkdirSync(dirname(this.stateFile), { recursive: true, mode: 0o700 });
    // Keep every unfinished fix and the 20 most recent finished ones.
    const finished = this.fixes.filter((fix) => !ACTIVE.has(fix.status)).slice(-20);
    this.fixes = this.fixes.filter((fix) => ACTIVE.has(fix.status) || finished.includes(fix));
    const temp = `${this.stateFile}.${process.pid}.tmp`;
    writeFileSync(temp, JSON.stringify(this.fixes), { mode: 0o600 });
    renameSync(temp, this.stateFile);
  }

  list(workspace: string): WorktreeJob[] {
    return this.fixes.filter((fix) => fix.workspace === workspace).map((fix) =>
      fix.status === "running" && fix.turnId ? { ...fix, activity: this.host.activity(fix.turnId), ...(fix.sessionId && this.host.waiting?.(fix.sessionId) ? { waiting: true } : {}) } : fix);
  }

  /// The threads an orchestrator chat started, oldest first.
  /// Whether a chat is a thread's own chat.
  isThread(sessionId: string): boolean {
    return this.fixes.some((fix) => fix.thread && fix.sessionId === sessionId);
  }

  /// The project a thread's chat works on (its worktree is somewhere else).
  workspaceOf(sessionId: string): string | null {
    return this.fixes.find((fix) => fix.sessionId === sessionId)?.workspace ?? null;
  }

  /// What a job changed on its branch against where it started, file by
  /// file, so a thread can be read before it is merged. Long files and long
  /// lists are cut; the counts stay whole.
  async changes(id: string): Promise<WorktreeJobChangesResponse> {
    const fix = this.fixes.find((item) => item.id === id);
    if (!fix) throw new Error("Unknown job");
    const diff = await this.git(["git", "diff", "--no-color", "--no-ext-diff", "-U3", `${fix.base}..${fix.branch}`], fix.workspace);
    if (!diff.ok) return { files: [], more: 0 };
    const files = parseChanges(diff.out);
    return { files: files.slice(0, CHANGES_FILES), more: Math.max(0, files.length - CHANGES_FILES) };
  }

  threads(from: string): WorktreeJob[] {
    const workspace = this.fixes.find((fix) => fix.thread && fix.from === from)?.workspace;
    // Whoever is looking at the threads is how they get looked over.
    if (workspace) void this.noticeMerged(workspace);
    // A working thread whose chat is gone never comes back: it stops, so the
    // person can try it again or delete it.
    // Whatever its state, it stops naming that chat: its row then opens its
    // line in the ribbon, where Delete and Try again are, not a chat that isn't there.
    for (const fix of this.fixes) if (fix.thread && fix.from === from && this.orphaned(fix)) {
      if (fix.status === "running") this.fail(fix, new Error("Its chat is gone, so it can't finish."));
      Object.assign(fix, { sessionId: null, turnId: null });
      this.save();
    }
    return workspace ? this.list(workspace).filter((fix) => fix.thread && fix.from === from) : [];
  }

  get(id: string) { return this.fixes.find((fix) => fix.id === id); }

  /// Still open, but its turn (and the chat it was in) no longer exists.
  private orphaned(fix: WorktreeJob) {
    return ACTIVE.has(fix.status) && Boolean(fix.sessionId && fix.turnId) && !this.host.turn(fix.turnId!);
  }

  /// Waits for a running fix to finish (tests and shutdown).
  async settled(id: string) { await this.done.get(id); }

  /// A thread: one job of an orchestrator chat's split, in its own worktree
  /// and branch, side by side with the others. It reports back to the chat
  /// that started it, and only the person merges it (Apply).
  /// With `propose` it is only listed for the person: nothing runs until
  /// they start it (act "start").
  async startThread(workspace: string, from: string, job: { title: string } & ThreadSpec, propose = false): Promise<WorktreeJob> {
    if (!propose) this.roomForThread(workspace);
    const top = await this.git(["git", "rev-parse", "--show-toplevel"], workspace);
    if (!top.ok) throw new Error("Threads only work inside a project with a git repository.");
    const base = await this.git(["git", "rev-parse", "HEAD"], workspace);
    if (!base.ok) throw new Error("This repository has no commits yet.");
    const after = job.after ? this.get(job.after) : null;
    if (job.after && (!after?.thread || after.from !== from || !ACTIVE.has(after.status))) throw new Error("The thread it waits for isn't open.");
    const id = randomUUID().slice(0, 8);
    const title = firstLine(job.title).slice(0, 120) || "Thread";
    const branch = `thread/${slugOf(title, "job")}-${id.slice(0, 4)}`;
    const path = join(this.worktreeRoot, `${basename(top.out)}-${id}`);
    const thread: ThreadSpec = { brief: job.brief.trim().slice(0, 4000), files: job.files.map((file) => file.trim()).filter(Boolean).slice(0, 40), ...(after ? { after: after.id } : {}), ...(propose ? { proposed: true } : {}) };
    const fix: WorktreeJob = { id, workspace, title, signals: [], from, thread, branch, path, base: base.out, sessionId: null, turnId: null, status: "starting", startedAt: new Date().toISOString(), finishedAt: null };
    this.fixes.push(fix); this.save();
    // One that waits starts once the thread it waits for is back and checked.
    if (propose || (after && after.status !== "ready")) return fix;
    await this.launchThread(fix, top.out);
    return fix;
  }

  private roomForThread(workspace: string) {
    const open = this.fixes.filter((fix) => fix.workspace === workspace && fix.thread && fix.sessionId && (fix.status === "starting" || fix.status === "running"));
    if (open.length >= MAX_THREADS) throw new Error(`${MAX_THREADS} threads are already working in this project; wait for one to finish.`);
  }

  /// A new split replaces the chat's proposals nobody started: they hold no
  /// worktree, branch or chat, so they simply go. With `titles`, only the
  /// proposals of those names go (they are being started for real).
  dropProposed(from: string, titles?: string[]): number {
    const named = titles?.map((title) => title.toLowerCase());
    const gone = this.fixes.filter((fix) => fix.thread?.proposed && fix.from === from && fix.status === "starting" && (!named || named.includes(fix.title.toLowerCase())));
    if (!gone.length) return 0;
    this.fixes = this.fixes.filter((fix) => !gone.includes(fix));
    this.save();
    return gone.length;
  }

  /// The person starts a proposed thread. One built on another that is still
  /// working waits for it, like any thread started that way.
  private async startProposed(fix: WorktreeJob): Promise<WorktreeJob> {
    this.roomForThread(fix.workspace);
    const thread = fix.thread!;
    const after = thread.after ? this.get(thread.after) : null;
    if (thread.after && (!after || after.status === "failed" || after.status === "discarded" || after.status === "pr"))
      throw new Error(`"${after?.title ?? "The thread it waits for"}", which it is built on, didn't finish.`);
    if (after?.thread?.proposed) throw new Error(`Start "${after.title}" first: this thread is built on it.`);
    // Built on a thread that is already merged: it starts from your branch, which holds that work.
    if (after?.status === "applied") delete thread.after;
    const base = await this.git(["git", "rev-parse", "HEAD"], fix.workspace);
    if (!base.ok) throw new Error("This repository has no commits yet.");
    delete thread.proposed;
    Object.assign(fix, { base: base.out, startedAt: new Date().toISOString() });
    this.save();
    if (thread.after && after!.status !== "ready") return fix;
    await this.launchThread(fix);
    return fix;
  }

  /// The person sends a stopped thread back to work. One that got as far as
  /// its own chat picks up there, in the worktree it left; one that never
  /// started is started again from your branch as it is now.
  private async retryThread(fix: WorktreeJob): Promise<WorktreeJob> {
    this.roomForThread(fix.workspace);
    const why = fix.error;
    if (fix.sessionId && existsSync(fix.path)) {
      const next = this.host.startTurn(fix.sessionId, `Your last turn stopped before the job was done${why ? ` (${why})` : ""}. Look at where your work stands, pick it up from there and finish the job. End with two or three plain sentences: what you changed and how you checked it.`);
      delete fix.error;
      Object.assign(fix, { turnId: next.turnId, status: "running", finishedAt: null });
      this.save();
      this.watchThread(fix, next.done);
      return fix;
    }
    const thread = fix.thread!;
    // Its chat is gone but its worktree and branch stayed: start over cleanly.
    if (!fix.sessionId) await this.cleanup(fix, true);
    const after = thread.after ? this.get(thread.after) : null;
    if (thread.after && after?.status === "applied") delete thread.after;
    else if (thread.after && (!after || !ACTIVE.has(after.status) || after.status === "failed")) throw new Error(`Try "${after?.title ?? "the thread it is built on"}" again first: this thread is built on it.`);
    const base = await this.git(["git", "rev-parse", "HEAD"], fix.workspace);
    if (!base.ok) throw new Error("This repository has no commits yet.");
    delete fix.error;
    Object.assign(fix, { base: base.out, sessionId: null, turnId: null, status: "starting", startedAt: new Date().toISOString(), finishedAt: null });
    this.save();
    if (thread.after && after!.status !== "ready") return fix;
    await this.launchThread(fix);
    return fix;
  }

  /// Makes a thread's worktree and starts its first turn. One that waits
  /// starts on the tip of the thread it waits for, so it only carries its own work.
  private async launchThread(fix: WorktreeJob, top?: string) {
    const thread = fix.thread!;
    try {
      top ??= (await this.git(["git", "rev-parse", "--show-toplevel"], fix.workspace)).out;
      if (thread.after) {
        const after = this.get(thread.after);
        const tip = after ? await this.git(["git", "rev-parse", after.branch], fix.workspace) : null;
        if (!tip?.ok) throw new Error("The thread it waited for has no branch any more.");
        fix.base = tip.out;
      }
      const { workspace, branch, path, title, from } = fix;
      mkdirSync(this.worktreeRoot, { recursive: true, mode: 0o700 });
      const added = await this.git(["git", "worktree", "add", "-b", branch, path, fix.base], workspace, 120_000);
      if (!added.ok) throw new Error(`Couldn't create the worktree: ${firstLine(added.err)}`);
      fix.linked = await this.linkDependencies(top, path);
      const sub = relative(top, workspace);
      const sessionId = this.host.startSession(title, sub ? join(path, sub) : path, from);
      // Known as a thread before its first turn runs (it never sees Heartbeat).
      fix.sessionId = sessionId;
      const { turnId, done } = this.host.startTurn(sessionId, threadPrompt({ ...fix, thread }));
      Object.assign(fix, { sessionId, turnId, status: "running", startedAt: new Date().toISOString() });
      this.save();
      this.watchThread(fix, done);
    } catch (error) {
      this.fail(fix, error);
      await this.cleanup(fix, true);
      this.thenWaiting(fix);
    }
  }

  /// Follows a thread's turn to its end, then checks it: work outside its
  /// claim or a failed check sends it back once with what to fix. Then it
  /// reports to its orchestrator, and threads waiting on it start.
  private watchThread(fix: WorktreeJob, done: Promise<void>) {
    const work = (async () => {
      for (;;) {
        try { await done; await this.finish(fix); } catch (error) { this.fail(fix, error); }
        if (fix.status !== "ready") break;
        const issues = threadIssues(fix, await this.threadPaths(fix));
        const review = fix.review ?? { sentBack: 0 };
        if (issues.length && review.sentBack < 1 && fix.sessionId) {
          const note = issues.join("; ");
          fix.review = { sentBack: review.sentBack + 1, note };
          const next = this.host.startTurn(fix.sessionId, `Your work came back with something to fix before it's ready: ${note}.`);
          Object.assign(fix, { turnId: next.turnId, status: "running", finishedAt: null });
          this.save();
          done = next.done;
          continue;
        }
        fix.review = { sentBack: review.sentBack, ...(issues.length ? { note: issues.join("; ") } : !fix.checks?.length ? { note: "no checks ran" } : { checked: true }) };
        this.save();
        break;
      }
    })().finally(() => { this.done.delete(fix.id); this.reportThread(fix); this.thenWaiting(fix); });
    this.done.set(fix.id, work);
  }

  /// The files a thread changed, relative to its project folder.
  private async threadPaths(fix: WorktreeJob): Promise<string[]> {
    const prefix = (await this.git(["git", "rev-parse", "--show-prefix"], fix.workspace)).out;
    const listed = await this.git(["git", "diff", "--name-only", "--relative", `${fix.base}..HEAD`], prefix ? join(fix.path, prefix) : fix.path);
    return listed.ok ? listed.out.split("\n").filter(Boolean) : [];
  }

  /// Threads waiting on this one start once it's back and checked, and fail
  /// with it when it didn't make it.
  private thenWaiting(fix: WorktreeJob) {
    for (const next of this.fixes.filter((item) => item.thread?.after === fix.id && item.status === "starting" && !item.sessionId && !item.thread.proposed)) {
      if (fix.status === "ready") void this.launchThread(next);
      else if (fix.status !== "running") { this.fail(next, new Error(`"${fix.title}", which it waited for, didn't finish.`)); this.reportThread(next); }
    }
  }

  /// The orchestrator (or you) sends a thread that's back to work again: it
  /// runs, is checked and reports again like the first time.
  sendBack(id: string, text: string, by: "orchestrator" | "you" = "you"): WorktreeJob {
    const fix = this.get(id);
    if (!fix?.thread || !fix.sessionId || fix.status !== "ready") throw new Error("That thread isn't back.");
    const review = fix.review ?? { sentBack: 0 };
    fix.review = by === "orchestrator" ? { sentBack: review.sentBack + 1, note: (parseThreadNote(text)?.purpose ?? text.split("\n")[0]!).slice(0, 200) } : { sentBack: review.sentBack };
    const next = this.host.startTurn(fix.sessionId, text);
    Object.assign(fix, { turnId: next.turnId, status: "running", finishedAt: null });
    this.save();
    this.watchThread(fix, next.done);
    return fix;
  }

  /// A finished thread tells its orchestrator how it went.
  private reportThread(fix: WorktreeJob) {
    if (!fix.thread || !fix.from || !fix.sessionId || (fix.status !== "ready" && fix.status !== "failed")) return;
    const others = this.fixes.filter((item) => item.thread && item.from === fix.from && item.workspace === fix.workspace && item.id !== fix.id && !item.thread.proposed && (item.status === "starting" || item.status === "running")).length;
    const waiting = this.fixes.filter((item) => item.thread?.after && !item.thread.proposed && item.from === fix.from && item.status === "starting" && !item.sessionId).length;
    this.host.report?.(fix.from, formatThreadReport({ title: fix.title, fix: fix.id, chat: fix.sessionId, branch: fix.branch, status: fix.status, working: others + waiting,
      ...(fix.diff ? { diff: fix.diff } : {}), ...(fix.checks?.length ? { checks: fix.checks } : {}),
      ...(fix.review ? { review: { sentBack: fix.review.sentBack, checked: fix.review.checked === true, ...(fix.review.note ? { note: fix.review.note } : {}), last: fix.review.sentBack >= MAX_SEND_BACKS } } : {}),
      ...(fix.thread.after ? { after: this.get(fix.thread.after)?.title ?? fix.thread.after } : {}),
      summary: fix.status === "failed" ? fix.error ?? "It stopped." : fix.summary ?? "" }));
  }

  /// node_modules folders aren't in git: link the user's into the worktree so
  /// checks run at once, instead of a fresh install.
  private async linkDependencies(repo: string, path: string) {
    const ignored = await this.git(["git", "ls-files", "--others", "--ignored", "--exclude-standard", "--directory"], repo);
    const linked: string[] = [];
    for (const entry of ignored.ok ? ignored.out.split("\n") : []) {
      const rel = entry.replace(/\/$/, "");
      if (basename(rel) !== "node_modules" || rel.split("/").length > 4 || !existsSync(join(path, dirname(rel)))) continue;
      try { symlinkSync(join(repo, rel), join(path, rel), "dir"); linked.push(rel); } catch { /* already there */ }
    }
    return linked;
  }

  private fail(fix: WorktreeJob, error: unknown) {
    Object.assign(fix, { status: "failed", finishedAt: new Date().toISOString(), error: error instanceof Error ? error.message : String(error) });
    this.save();
  }

  private async finish(fix: WorktreeJob) {
    if (fix.status !== "running") return;
    const turn = fix.turnId ? this.host.turn(fix.turnId) : null;
    const summary = splitNextPrompt(turn?.responseText ?? "").text.trim().slice(-1200);
    if (summary) fix.summary = summary;
    fix.checks = this.checks(fix);
    if (turn?.status !== "completed") return this.fail(fix, new Error(turn?.status === "cancelled" ? `The ${fix.thread ? "thread" : "fix"} was stopped.` : `The coding turn ${turn?.status ?? "was lost"}.`));
    await this.commit(fix);
  }

  /// The latest result of each check the session ran, newest first.
  private checks(fix: WorktreeJob) {
    const latest = new Map<string, CommandRecord>();
    for (const command of fix.sessionId ? this.host.commands(fix.sessionId) : []) {
      const key = command.argv.join(" ");
      if (command.check && command.status !== "running" && !latest.has(key)) latest.set(key, command);
    }
    return [...latest.entries()].slice(0, 6).map(([command, record]) => ({ command, passed: record.status === "completed" && record.exitCode === 0 }));
  }

  private async commit(fix: WorktreeJob) {
    const summary = fix.summary ?? "";
    // Commit what the agent changed, never the linked dependencies.
    const excludes = (fix.linked ?? []).map((rel) => `:(exclude,top)${rel}`);
    await this.git(["git", "add", "-A", "--", ".", ...excludes], fix.path);
    const staged = await this.git(["git", "diff", "--cached", "--quiet"], fix.path);
    if (!staged.ok) {
      const committed = await this.git(["git", "commit", "-m", (fix.thread ? fix.title : `Fix: ${fix.title}`).slice(0, 200), "-m", (summary || "Made by demesne in a worktree.").slice(0, 2000)], fix.path);
      if (!committed.ok) return this.fail(fix, new Error(`Couldn't commit the ${fix.thread ? "change" : "fix"}: ${firstLine(committed.err || committed.out)}`));
    }
    const numstat = await this.git(["git", "diff", "--numstat", `${fix.base}..HEAD`], fix.path);
    const rows = numstat.out.split("\n").filter(Boolean).map((line) => line.split("\t"));
    if (!rows.length) {
      fix.unchanged = true;
      this.fail(fix, new Error("The agent made no changes."));
      // A fix that changed nothing has nothing to apply: its findings stay
      // in its summary, and its worktree, branch and chat go. A thread can
      // be resumed, so it keeps them.
      if (!fix.thread) await this.release(fix);
      return;
    }
    fix.diff = { files: rows.length, additions: rows.reduce((n, [a]) => n + (Number(a) || 0), 0), deletions: rows.reduce((n, [, d]) => n + (Number(d) || 0), 0), paths: rows.slice(0, 8).map((row) => row[2]!) };
    Object.assign(fix, { status: "ready", finishedAt: new Date().toISOString() });
    this.save();
  }

  async act(id: string, action: WorktreeJobAction): Promise<WorktreeJob> {
    const fix = this.get(id);
    // A merged thread is already off its worktree and branch: deleting it
    // only takes it off the orchestrator's list.
    if (fix?.thread && fix.status === "applied" && action === "discard") {
      fix.status = "discarded";
      this.archive(fix);
      this.save();
      return fix;
    }
    if (!fix || !ACTIVE.has(fix.status)) throw new Error("That fix is no longer open.");
    if (action === "start") {
      if (!fix.thread?.proposed || fix.status !== "starting") throw new Error("That thread has already started.");
      return this.startProposed(fix);
    }
    if (action === "retry") {
      if (!fix.thread || fix.status !== "failed") throw new Error("Only a thread that stopped can be tried again.");
      return this.retryThread(fix);
    }
    if (action === "discard") {
      if (fix.status === "running" && fix.turnId) {
        // A turn whose chat is gone can't be cancelled or waited for: delete anyway.
        const live = this.host.turn(fix.turnId);
        try { this.host.cancel(fix.turnId); } catch { /* already gone */ }
        const settling = this.done.get(id);
        if (live && settling) await Promise.race([settling, new Promise((resolve) => setTimeout(resolve, 10_000))]);
      }
      await this.cleanup(fix, true);
      Object.assign(fix, { status: "discarded", finishedAt: fix.finishedAt ?? new Date().toISOString() });
      this.archive(fix);
      this.save();
      return fix;
    }
    if (fix.status !== "ready") throw new Error(`The ${fix.thread ? "thread" : "fix"} isn't ready yet.`);
    if (action === "apply") {
      // Words the person sent the thread after it finished may have changed more.
      if (fix.thread) {
        const first = fix.thread.after ? this.get(fix.thread.after) : null;
        if (first && first.status !== "applied") throw new Error(`Merge "${first.title}" first: this thread was built on it.`);
        await this.commit(fix); if (fix.status !== "ready") throw new Error(fix.error ?? "The thread isn't ready.");
      }
      const picked = await this.git(["git", "cherry-pick", `${fix.base}..${fix.branch}`], fix.workspace, 120_000);
      if (!picked.ok) {
        await this.git(["git", "cherry-pick", "--abort"], fix.workspace);
        // A thread fixes its own merge: its work goes onto your branch as it
        // is now, and a turn settles the conflicts. Merge again once it's back.
        const refit = fix.thread ? await this.refit(fix) : false;
        if (refit === "fixing") return fix;
        if (!refit) throw new Error(`It didn't apply cleanly to your checkout (${firstLine(picked.err || picked.out)}). It's still on ${fix.branch}.`);
      }
      await this.cleanup(fix, true);
      fix.status = "applied";
    } else {
      const pushed = await this.git(["git", "push", "-u", "origin", fix.branch], fix.path, 120_000);
      if (!pushed.ok) throw new Error(`Couldn't push ${fix.branch}: ${firstLine(pushed.err)}`);
      const pr = await this.git(["gh", "pr", "create", "--head", fix.branch, "--title", (fix.thread ? fix.title : `Fix: ${fix.title}`).slice(0, 200), "--body", prBody(fix)], fix.path, 120_000);
      if (!pr.ok) throw new Error(`Pushed ${fix.branch}, but couldn't open the PR: ${firstLine(pr.err)}`);
      fix.prUrl = pr.out.split("\n").findLast((line) => /^https?:\/\//.test(line)) ?? pr.out;
      await this.cleanup(fix, false);
      fix.status = "pr";
    }
    // A merged thread's conversation stays on the orchestrator's list until
    // it's deleted there.
    if (!fix.thread) this.archive(fix);
    this.save();
    return fix;
  }

  /// A ready thread whose work was merged somewhere else stops offering
  /// Merge. Looked for each time the threads are read, a few seconds apart;
  /// GitHub is asked at most once a minute, and only for a branch that was
  /// pushed.
  noticeMerged(workspace: string): Promise<void> {
    const running = this.noticing.get(workspace);
    if (running) return running;
    if (this.now() - (this.noticedAt.get(workspace) ?? -Infinity) < NOTICE_EVERY_MS) return Promise.resolve();
    this.noticedAt.set(workspace, this.now());
    const pass = (async () => {
      for (const fix of this.fixes.filter((item) => item.workspace === workspace && item.thread && item.status === "ready")) {
        const where = await this.mergedElsewhere(fix).catch(() => null);
        if (!where || fix.status !== "ready") continue;
        await this.cleanup(fix, true);
        Object.assign(fix, { status: "applied", mergedElsewhere: where, finishedAt: fix.finishedAt ?? new Date(this.now()).toISOString() });
        this.save();
      }
    })().finally(() => this.noticing.delete(workspace));
    this.noticing.set(workspace, pass);
    return pass;
  }

  /// Where a ready thread's work already landed, if it did: "branch" when
  /// your checkout holds it (merged, cherry-picked, or squashed and pulled),
  /// "github" when its pull request was merged there. Null while it still
  /// has work of its own, or words since it finished that aren't committed.
  private async mergedElsewhere(fix: WorktreeJob): Promise<"branch" | "github" | null> {
    const tip = await this.git(["git", "rev-parse", "--verify", "--quiet", `refs/heads/${fix.branch}`], fix.workspace);
    if (!tip.ok || !tip.out || tip.out === fix.base) return null;
    if (existsSync(fix.path)) {
      const dirty = await this.git(["git", "status", "--porcelain", "--untracked-files=all", "--", ".", ...(fix.linked ?? []).map((rel) => `:(exclude,top)${rel}`)], fix.path);
      if (!dirty.ok || dirty.out) return null;
    }
    if ((await this.git(["git", "merge-base", "--is-ancestor", tip.out, "HEAD"], fix.workspace)).ok) return "branch";
    const cherry = await this.git(["git", "cherry", "HEAD", tip.out, fix.base], fix.workspace);
    const commits = cherry.out.split("\n").filter(Boolean);
    if (cherry.ok && commits.length && commits.every((line) => line.startsWith("-"))) return "branch";
    // Squashed: no commit matches, but taking the thread's change back out
    // of your checkout would apply cleanly, so all of it is there.
    const patch = await this.git(["git", "diff", "--binary", `${fix.base}..${tip.out}`], fix.workspace);
    if (patch.ok && patch.out) {
      const file = join(dirname(this.stateFile), `thread-${fix.id}.merged.patch`);
      writeFileSync(file, `${patch.out}\n`, { mode: 0o600 });
      try {
        // Forward too: a change that also applies forward isn't there yet.
        const back = await this.git(["git", "apply", "--check", "--reverse", "--whitespace=nowarn", file], fix.workspace);
        if (back.ok && !(await this.git(["git", "apply", "--check", "--whitespace=nowarn", file], fix.workspace)).ok) return "branch";
      } finally { rmSync(file, { force: true }); }
    }
    if (this.now() - (this.askedGitHub.get(fix.id) ?? -Infinity) < GITHUB_EVERY_MS) return null;
    if (!(await this.git(["git", "rev-parse", "--verify", "--quiet", `refs/remotes/origin/${fix.branch}`], fix.workspace)).ok) return null;
    this.askedGitHub.set(fix.id, this.now());
    const merged = await this.git(["gh", "pr", "list", "--head", fix.branch, "--state", "merged", "--json", "url", "--limit", "1"], fix.workspace, 20_000);
    try { return merged.ok && (JSON.parse(merged.out || "[]") as unknown[]).length ? "github" : null; } catch { return null; }
  }

  /// A thread that no longer applies: its work is laid on top of your
  /// branch's latest commit in its own worktree. What applies cleanly is
  /// committed at once; conflicts are left marked for a thread turn to
  /// settle. False when it couldn't even be laid on (it stays as it was).
  private async refit(fix: WorktreeJob): Promise<"applied" | "fixing" | false> {
    if (!fix.sessionId) return false;
    const head = await this.git(["git", "rev-parse", "HEAD"], fix.workspace);
    const tip = await this.git(["git", "rev-parse", "HEAD"], fix.path);
    const patch = await this.git(["git", "diff", "--binary", `${fix.base}..HEAD`], fix.path);
    if (!head.ok || !tip.ok || !patch.ok || !patch.out) return false;
    const base = fix.base, file = join(dirname(this.stateFile), `thread-${fix.id}.patch`);
    writeFileSync(file, `${patch.out}\n`, { mode: 0o600 });
    try {
      const reset = await this.git(["git", "reset", "--hard", head.out], fix.path);
      if (!reset.ok) return false;
      const applied = await this.git(["git", "apply", "--3way", "--whitespace=nowarn", file], fix.path, 120_000);
      fix.base = head.out;
      if (applied.ok) {
        await this.commit(fix);
        if (fix.status !== "ready") return false;
        const picked = await this.git(["git", "cherry-pick", `${fix.base}..${fix.branch}`], fix.workspace, 120_000);
        if (!picked.ok) { await this.git(["git", "cherry-pick", "--abort"], fix.workspace); return false; }
        return "applied";
      }
      const marked = await this.git(["git", "diff", "--name-only", "--diff-filter=U"], fix.path);
      const files = marked.out.split("\n").filter(Boolean);
      if (!files.length) { await this.git(["git", "reset", "--hard", tip.out], fix.path); fix.base = base; return false; }
      fix.review = { sentBack: fix.review?.sentBack ?? 0, note: `fixing the merge in ${files.slice(0, 4).join(", ")}` };
      const next = this.host.startTurn(fix.sessionId, `Your work didn't merge onto the person's branch: it moved on since you started. Your changes are now laid on top of its latest commit, with conflict markers (<<<<<<<, =======, >>>>>>>) in: ${files.join(", ")}. Settle each conflict so both their change and yours still work, remove every marker, then run the checks that cover it. Don't commit; demesne does.`);
      Object.assign(fix, { turnId: next.turnId, status: "running", finishedAt: null });
      this.save();
      this.watchThread(fix, next.done);
      return "fixing";
    } finally { rmSync(file, { force: true }); }
  }

  /// Takes the worktree and its branch off the machine, and the chat out of
  /// the sidebar, once a job has nothing left to review there.
  private async release(fix: WorktreeJob) {
    await this.cleanup(fix, true);
    this.archive(fix);
    this.save();
  }

  private archive(fix: WorktreeJob) {
    if (!fix.sessionId) return;
    try { this.host.archive?.(fix.sessionId); } catch { /* a chat already gone is fine */ }
  }

  /// Removes the worktree, and the branch unless it was pushed.
  private async cleanup(fix: WorktreeJob, deleteBranch: boolean) {
    if (existsSync(fix.path)) {
      const removed = await this.git(["git", "worktree", "remove", "--force", fix.path], fix.workspace);
      if (!removed.ok) { rmSync(fix.path, { recursive: true, force: true }); await this.git(["git", "worktree", "prune"], fix.workspace); }
    }
    if (deleteBranch) await this.git(["git", "branch", "-D", fix.branch], fix.workspace);
  }
}
