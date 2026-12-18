# Agent Drive

[Documentation index](README.md) · [Subagents](subagents.md) · [Architecture](architecture.md)

Drive is a separate planning context that coordinates coding turns, inspects recorded evidence, and decides whether a mission is complete. Its orchestration runs in the interface host; the daemon owns model inference, coding tools, approvals, and durable session records.

## Start and control a mission

```text
/drive --bounded Finish the parser change and verify its tests
/drive --continuous Improve the parser within the current project goals
/drive pause
/drive resume
/drive stop
/drive reopen TASK_ID Explain what changed since completion
/drive --here --bounded Run this one in the current session
```

**Every new mission works in its own git worktree** (see [Missions work in a worktree](#missions-work-in-a-worktree)). Add `--here` to keep it in the current session.

**Plain `/drive MISSION` currently defaults to continuous mode.** Use `--bounded` for one verified task. A saved mission retains its mode. A question can finish when answered in either mode. `/drive` or Alt+J shows what Drive is doing, or its ideas.

- **Pause** stops planning; an already submitted coding turn can finish.
- **Stop** also attempts to interrupt coding work in the mission session.
- **Resume** re-observes current state and retains the ledger. It cannot silently restart completed work or clear a protection stop.
- Human typing, pasting and actionable input take over from Drive. Opening its details and passive scrolling do not by themselves request new coding work.
- Drive's coding turns are submitted with permission mode `allow`: every edit and command runs without asking, because Drive is meant to work unattended. Commands that publish beyond the machine still ask: `git push`, `gh pr`/`release`/`repo`/`gist` create, merge, edit, delete and similar, `gh api` writes, and `npm`/`pnpm`/`yarn`/`bun publish` (including inside `sh -c` scripts). Your own turns still ask. Drive cannot answer a human question; it waits for you.

## NEXT: proposed work

Drive has no page of its own. Press Alt+J or type `/drive` with no goal and its sheet opens under the right end of the top bar: its ideas, one per row with Run, Plan and Not now when you point at one. Branches ready to review show on the same line and open their review cards with Apply, Open PR and Discard. If Drive could not look for ideas, the line says so with **look again**. Start a mission with `/drive GOAL` in the composer. A failed Run or Plan leaves the idea to retry, and Plan opens the conversation where the plan is written.

The mission also appears as a turn in its conversation, with Pause/Resume, Stop and Details. **Open conversation** goes there; **Review branches** opens the existing review cards. Stop targets the mission session even when you are reading another chat. Outcomes and blockers Drive records go to project memory. You can also start missions with `/drive` in the composer.

| Action | Result |
| --- | --- |
| Run | Do it in its own git worktree and branch, then show the result to Apply, Open PR or Discard ([below](#run-works-in-a-worktree)) |
| Plan | Write a read-only plan in a new chat of its own; you stay in yours |
| Not now | Hide that proposal for 24 hours |
| look again | Shown when Drive couldn't look for ideas: recollect signals and regenerate proposals |

Run/Plan selections are hidden for six hours to avoid immediate repetition. There is no Never on an idea right now; the host still handles one (`next-never` in `host.ts`), but no button sends it. Dismissals are private, per-workspace client state. A proposal is advice until the user selects an action; collection and planning do not apply file changes.

```mermaid
flowchart TD
    Signals[Checks, Git, sessions, telemetry, TODOs, PRs, CI and drive issues] --> Fingerprint[Fingerprint signals, memory and selected model]
    Memory[Project memory and vetoes] --> Fingerprint
    Fingerprint --> Cache{Fresh matching queue?}
    Cache -->|yes| Queue[Ranked NEXT queue]
    Cache -->|no or look again| Model[One planning request]
    Model --> Evidence[Drop uncited proposals and matching vetoes]
    Evidence --> Rank[Rank by value, confidence, cost and urgency]
    Rank --> Queue
    Queue --> Choice{User action}
    Choice -->|Run| Worktree[Coding turn in its own git worktree]
    Choice -->|Plan| Plan[Read-only coding turn]
    Choice -->|Not now| Hide[Hide for 24 hours]
```

[Signal collection](../apps/daemon/src/drive-signals.ts) uses recent failed checks, unfinished failed/interrupted asks, agent telemetry, uncommitted files, old unmerged branches, tracked-code TODOs, open PRs, open GitHub issues labelled `drive`, and the latest default-branch run for each CI workflow. It excludes protected files before searching and bounds command output. GitHub collection uses `gh` when available; missing Git/GitHub access does not prevent local signals.

To queue work for Drive, label a GitHub issue `drive`. Each open one (up to ten) becomes a signal with its title and description, and the planner proposes one item per issue unless a veto or recorded outcome covers it. It shows up in Next like any other proposal, so Run, Plan and Drive's own runs all work on it. A PR Drive opens for it ends with `Closes #12`, so merging closes the issue. Issue text is treated as untrusted evidence, like every other signal, and only people with triage access can add a label.

[Proposal generation](../apps/daemon/src/drive-next.ts) requires cited signal IDs and ranks value × confidence ÷ estimated cost, with an urgent-evidence boost. It returns at most six items.

**Drive only offers picks that can land.** A fix or tidy must be a small change that one coding turn can finish, and it must name its **check**: the one command that proves it worked (the failing check's own command, or the test, typecheck or lint script that covers the files). A change with no check is dropped, unless it answers an urgent signal such as a failing check or red CI. The row shows the check under its title, and the coder is told to run it. An **investigate** item is a question instead: its title is the question, it sits under **Questions** after the changes (two at most), and **Ask** answers it in a read-only chat of its own. A question never makes a branch, and Drive never runs one on its own. Estimates of minutes, confidence and coders are model estimates, not reservations of runtime capacity.

### Drive learns its own accuracy

Each proposal you **Run** leaves an outcome in `drive-calibration.jsonl` in the daemon's data directory: **landed** (applied or opened as a PR), **discarded** after review, **failed**, or **unchanged** (the coder found nothing to change). An investigation that rightly changes nothing records no outcome. Landed and reviewed runs also record how long they really took.

[Calibration](../apps/daemon/src/drive-calibration.ts) then ranks the queue with this project's evidence instead of the model's word. For each confidence level, the weight is the observed landing rate smoothed toward the default (high 1, medium 0.7, low 0.4) as if that default were three earlier outcomes, so a single run moves it only a little. Each kind of job (fix, tidy) gets the same treatment from a 0.7 prior, and the score is scaled by how that kind lands here, so a kind you keep discarding sinks and one you keep applying rises. The row shows it, for example "4 of 4". Once three runs are timed, estimates are scaled by the median ratio of real to estimated time (clamped to 0.25–4×), and the queue shows the scaled estimate. Only the 50 most recent outcomes per project count. The Next heading then reads, for example, "Drive's picks landed 7 of 9 here · runs take ~1.4× its estimates"; hover it for the breakdown by confidence. Cached queues are re-ranked on every request, so a new outcome changes the order without another model call.

Queues are cached for up to 12 hours when signals, memory, and selected model match. The interface host requests them on connection and after settled turns when its 30-minute refresh interval has elapsed; **look again** bypasses the cache. A new veto (such as **Never for this** on a breakage alert) invalidates the prior cache. Exact matching titles are filtered; semantic veto instructions and task-overlap judgments are not a perfect paraphrase detector.

## Run works in a worktree

Pressing **Run** on a proposal never touches your checkout. Drive creates a git worktree on a new branch named after the proposal (`drive/tidy-…`, `drive/fix-…`, `drive/investigate-…`) and runs one coding turn there with every tool allowed. The prompt is the proposal's title, why and cited evidence. The coder is told to confirm the task is real, keep the change small, and run the checks that cover it. Your files and conversation stay as they are, so you can keep working while it runs.

When it finishes, demesne commits the change on that branch and shows the same card as a breakage fix: the diff size, the files, the checks that ran and the coder's summary, with **Apply to my branch**, **Open PR** and **Discard**. If the coder decides nothing needs changing (common for an investigation), the card says so with its summary, and Discard cleans up. Only one worktree job runs per project at a time.

Outside a git repository, or in one with no commits yet, Run falls back to a **bounded** mission in the current session.

## Drive on its own

Drive can run its top idea by itself while you are away from a project. It is off until you turn it on, per project: **Run on its own** on Drive's ideas line, or **Settings › Drive › Start on its own**. The line then says what it will do ("starts the first after 20 quiet minutes", "done for today", or "waits while your plan is at N%"), with **Turn off**.

Once a minute the daemon checks each project that has it on. It starts a run when all of these hold:

- the project is trusted, and no worktree run, mission or other Drive run is going in it;
- fewer than 3 runs have started today in this project;
- your plan's usage is under 90%;
- the project's last chat turn was within the last 12 hours, and it has been quiet for at least 20 minutes;
- Drive's ideas are less than 12 hours old, and the top one is a change (not a question) that hasn't run in the last 7 days.

Each run is exactly as if you had pressed **Run**: its own git worktree and branch, one coding turn, and a commit. It never pushes or opens a PR. While it works, Drive's line reads "Drive is working on its own" and unfolds to the run with **Stop after this one**; turning it off also stops a run it started. Finished branches wait under **Review** with Apply, Open PR and Discard, marked as run while you were away. Each run records its outcome for [calibration](#drive-learns-its-own-accuracy) like any other Run. **Scheduled** in the sidebar lists it too, with its own switch.

The daemon owns these runs, so closing the window doesn't stop them. A daemon restart marks a run it interrupted as failed. API: `GET`/`POST /v1/drive/auto` (`workspace`, `on`), and the run itself through `GET`/`POST /v1/drive/away` and `POST /v1/drive/away/stop`. [drive-auto.ts](../apps/daemon/src/drive-auto.ts) · [drive-fixes.ts](../apps/daemon/src/drive-fixes.ts)

## Missions work in a worktree

A new `/drive` mission doesn't touch your checkout either. Drive creates a git worktree on a branch named after the mission (`drive/mission-…`), and opens a session rooted there. You stay in the chat you were in: Drive follows the mission's chat in the background, and the planner, check-ins and every coding turn run there, with the same limits and evidence as before. None of it goes into your chat's context, and talking in your chat doesn't pause the mission. Drive's line (in its sheet under the top bar; `/drive` or Alt+J) reads "Drive is working" with the mission's title, and carries its choices right under it: **Pause**, **Watch** (opens the mission's chat, where its steps are) and **Stop**. A stopped mission shows **Resume**, **Drop** and **Watch**; hover "Drive stopped" for why. Tell a running mission something with `/drive tell NOTE` in the composer. In the sidebar the mission's chat shows the working cube. Your original session and files stay as they were.

When the mission settles (completed, idle or stopped), demesne commits what changed on the branch and shows the review card: diff size, files, the checks the mission ran and its summary, with **Apply to my branch**, **Open PR** and **Discard**. If you were watching the mission's chat, applying or discarding takes you back to the session you started from. If you resume a settled mission, it keeps working in the same worktree, and the next settle adds a commit.

### Mission receipts

The review card leads with a receipt headline such as "2 of 3 tasks verified · 4 checks passing", and **Copy receipt** copies the full receipt as Markdown. **Open PR** puts it at the top of the pull request. The receipt is built from the [task ledger](#project-memory-and-task-ledger) and recorded checks, not from the model's summary:

- ✓ **verified**: the task's latest completion has recorded checks, all passing and current for the final files (or it was a question that was answered).
- △ **claimed, not verified**: the task was marked complete, but a check failed, went stale or never ran.
- ○ **not finished**.

Each task lists its acceptance criteria, result, checks (failed and stale ones are named) and files, and the receipt ends with the mission's usage: coder requests, planning cycles, active minutes and an estimated token count.

While a mission's worktree is open, no other worktree job (a breakage fix or a proposal Run) starts in that project: apply or discard it first. A daemon restart keeps the worktree open; the mission reopens paused as usual.

`/drive --here MISSION` runs in the current session instead. So does any mission outside a git repository or in one with no commits. The worktree links your `node_modules` rather than reinstalling, so a coder that installs packages there changes your checkout's dependencies too.

## Workflows

A [workflow file](commands.md#workflows) turns a process you repeat (reproduce, fix, tidy, review) into a mission with fixed steps. `/<workflow> <goal>` starts it like `/drive`, in its own worktree, always bounded.

Each step is one task in the [task ledger](#project-memory-and-task-ledger), and the planner works only on the current one. When the planner says a step is done, Drive runs that step's `check:` command itself in the mission's workspace. The step passes only on the command's real exit code: zero, or non-zero for `expect: fail` (a missing command or a timeout never counts). A failed check rejects the completion and tells the planner what failed, with the end of the output, so it sends the coder back. Checks are copied into the mission when it starts, so editing the file or the coder changing it mid-mission doesn't change them. Checks stop after 10 minutes.

The live block lists the steps with each step's check and its last result, and the review card's receipt headline counts steps, for example "bugfix · 3 of 3 steps passed · 2 checks". A step without a check counts once it is finished.

## Drive keeps working when you close the window

Closing the window doesn't stop a running mission. The window's host hands it to a small background process with no window (the same desktop host, started with `--drive-away`). That process resumes the mission on the same session and keeps going until the mission settles. A worktree mission is then committed for review, just as it would be with the window open, and the process exits. When you open the project again, the window stops the background process and resumes the mission itself, so you're back in the same session with Drive still working. A mission that settled while you were away shows its review card.

Only a running mission is handed off. Pause or Stop it before closing if you want it to wait. Its limits still apply, and its active time keeps counting while it works in the background. Approvals still ask: a mission waiting on one waits until you reopen the window. The process writes to `drive/away.log` in the data directory, and `<journal>.away.json` next to the mission journal records which process has it. [Implementation](../apps/desktop/drive-away.ts)

## Breakage alerts: fix it in a worktree

When something **newly** breaks, a card pops up over the conversation: a check that starts failing, CI on the default branch turning red, or an open pull request whose CI fails. Only changes alert. Whatever was already broken when demesne opened stays in the Next queue, and nothing pops up while a turn is running. Local checks are looked at every two minutes and after each turn; GitHub at most every five minutes. No model runs until you choose:

- **Fix in a worktree**: Drive creates a git worktree on a new branch (`drive/fix-…`) beside the data directory (`~/.demesne-worktrees`), links your `node_modules` into it, and runs a coding turn there with every tool allowed. Your files and conversation are untouched. The card shows the steps as they happen.
- **Not now** hides the card until the next new breakage; **Never for this** remembers to skip that alert (a veto in project memory).

When the fix finishes, demesne commits it on the branch and the card shows the diff size, the files, the checks the agent ran, and its summary:

- **Apply to my branch** cherry-picks the fix onto your current branch, then removes the worktree and branch. If it doesn't apply cleanly (for example, your uncommitted changes touch the same file), nothing changes and the fix stays on its branch.
- **Open PR** pushes the branch and opens a pull request with the evidence. Since you clicked it, it doesn't ask again.
- **Discard** (or **Stop and discard** while running) removes the worktree and branch.

## Direct control

```mermaid
flowchart TD
    Observe[Read recorded session state] --> Decide[Plan one Drive action]
    Decide --> Submit[Submit a bounded coding request through the API]
    Submit --> Worker[Coding turn, tools pre-approved except publishing]
    Worker --> Inspect[Inspect answer, changes, checks or log]
    Inspect --> Judge{Enough evidence?}
    Judge -->|no| Decide
    Judge -->|yes| Record[Record task completion and evidence]
    Record --> Mode{Mission mode}
    Mode -->|bounded| Finished[Completed]
    Mode -->|continuous| Consult[Ask coder about distinct next work]
    Consult --> Next{Worthwhile unfinished work?}
    Next -->|yes| Observe
    Next -->|no| Idle[Idle]
```

[DirectDriveControl](../apps/desktop/workspace/drive-direct.ts) builds observations from daemon-recorded session data and submits work through the host/API. It inspects answers, diffs, checks, and logs; it never reads or drives the screen. The UI only displays the activity.

The planner has a separate context. Drive sees bounded observations, project memory, recorded facts, and inspected evidence—not the coder's full private context. Tool output and repository text are untrusted evidence. A summary saying that tests passed is not equivalent to recorded passing checks.

## Project memory and task ledger

```text
/drive remember Preserve the public CLI commands
/drive forget MEMORY_ID
```

[Project memory](../packages/drive/src/drive-memory.ts) is an append-only private JSONL journal of preferences, decisions, outcomes, blockers and vetoes. The planner receives a bounded selection: standing entries first, then recent learned entries, within 60 entries/8,000 characters. Session UI shows the saved entries; nothing in this memory grants tool permission.

The mission journal and memory are stored under `<data_dir>/drive/`, keyed by daemon and workspace. Unfinished missions reopen paused; the controller does not replay old actions automatically. A journal lock prevents concurrent writers.

The [task ledger](../packages/drive/src/drive-tasks.ts) records stable IDs, goals, acceptance criteria, worker turn IDs, completion revisions and evidence. Criteria cannot be redefined after work starts. Completed work stays completed until an explicit reopen, or a validated automatic reopen citing a relevant changed file/newly failing check. Rephrasing a goal or asking for another summary does not establish new work. Earlier completion evidence remains attached after reopening.

Continuous discovery gets a coder consultation and a bounded clarification opportunity. A next task must be grounded in the current consultation, within the mission, and distinct from finished work. When evidence offers no useful next task, Drive idles.

## Live coder check-ins

[Checkpoint reviews](../packages/drive/src/drive-checkpoints.ts) react to completed checks, batches of at least two edits, or repeated tool calls. The controller coalesces these signals with a 15-second cooldown. The configured interval (default 120 seconds) remains a periodic fallback.

A review acquires the relevant model slot; it does not interrupt an active inference request simply to look. The daemon assembles a **fresh** packet after queueing, using event cursors, tool results, file revisions, and check state. One-slot servers interleave reviews at inference boundaries; provider-specific concurrency can allow overlap.

The planner can keep the worker going or propose a targeted redirect. Cancellation is guarded by session/turn/cursor/revision checks, so an old review cannot cancel newer work. Reviews cannot approve tools, issue arbitrary screen actions, or claim mission completion. Requests and corrections count against mission allowances. [Daemon review validation](../apps/daemon/src/drive-review.ts) · [guarded cancellation route](../apps/daemon/src/app.ts).

## Mission limits

Defaults come from [the protocol](../packages/protocol/src/drive.ts):

| Limit | Default |
| --- | ---: |
| Active mission minutes | 240 |
| Controller/planning cycles | 512 |
| Completed tasks | 16 |
| Worker submissions, including consultations/corrections | 48 |
| Accounted input/output tokens | 2,000,000 |
| Cycles without recorded progress | 24 |
| Check-in interval | 120 seconds |
| Check-ins / redirects | 24 / 3 |

```toml
[drive]
max_active_minutes = 240
max_cycles = 512
max_tasks = 16
max_worker_requests = 48
max_tokens = 2000000
max_stalled_cycles = 24
check_in_interval_seconds = 120
max_check_ins = 24
max_redirects = 3
```

These client-loaded limits apply to **new** missions. Task/submission histories are bounded at 64 tasks/256 worker requests. Active time excludes explicit pauses, but counts time a mission works in the background with the window closed. Tokens use receipts where available and estimates until then; the budget is not a billing quote or a zero-overshoot guarantee.

[Loop protection](../packages/drive/src/drive-protection.ts) detects unchanged repeated submissions, recurring inspect/wait cycles, and overlap with completed goals. It uses recorded file/check outcomes, not clocks or newly generated prose, as progress. A protection stop persists across restarts and ordinary Resume. Review the reason and start a deliberate new mission if the scope should change.

## Verification and boundaries

The UI exposes planning attempts, reasoning summaries when provided, decisions, results, receipts and saved evidence. These traces are not evidence of the coder's success by themselves. Resume refreshes current facts; rebuilding without restarting leaves old daemon routes active.

```sh
bun test packages/drive/test apps/daemon/test/agent-drive.test.ts apps/daemon/test/drive-review.test.ts apps/daemon/test/drive-next.test.ts
bun test apps/desktop/workspace/test/drive-direct.test.ts apps/desktop/workspace/test/drive-facts.test.ts
```

These tests use deterministic model fixtures. They do not demonstrate that an arbitrary model will make good autonomous decisions. Drive still depends on model judgment and the operator's approval policy.
