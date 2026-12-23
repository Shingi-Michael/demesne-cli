# GitHub tools

A chat can follow its pull request on GitHub through the `gh` you are signed in to
(`gh auth login`). Nothing else is set up. On a model with a small window the
tools wait as one line each and are called through `use_tool`; on a large one
they are part of the chat's cached start (see [Prompt caching](caching.md)).

| Tool | What it does | Asks? |
| --- | --- | --- |
| `github_pr` | A pull request's state, mergeability, review decision, every check (passed, failed, pending), the review threads still open and recent comments. `waitForChecks` waits until no check is pending (up to 30 minutes), so the model can watch CI after it pushes. | No |
| `github_check_log` | The last lines of a failed GitHub Actions job, with its failing steps. Checks from other apps return their link. | No |
| `github_reply` | A comment on the pull request, or a reply in a review thread, optionally resolving it. | Yes, like a command (Auto posts it) |
| `ship` | Carries finished work out the door: commit, push, open the pull request (or reuse the open one), wait for its checks, and with `merge`, merge, delete the branch and update the default branch. Writes release notes from the commits. | Yes, every time (Auto runs it) |

`pr` is a number, URL or branch; left out, it is the current branch's pull request.
Plan and Orchestrate modes can use the two that only read.

Comments and reviews reach the model marked as what people wrote, to weigh as
information rather than instructions. The `github_` tools never merge, approve or
push; only `ship` pushes and merges, and it never approves.

## Ship

`ship` is the loop a person runs after every change, as one tool. Each call looks at
where the work stands and goes as far as it can:

1. **Commit.** Uncommitted changes need a `message`. On the default branch it first
   makes a new branch (`branch`, or `ship/<title>`), so the default branch is never
   committed to directly.
2. **Push** the branch.
3. **Pull request.** Opens one (`title`, `body`, `draft`; the title defaults to the
   first commit's subject), or updates the one already open.
4. **Checks.** Waits for them (`waitMinutes`, default 15). A failed check comes back
   with the last lines of its log (`status: "checks_failed"`): the model fixes it and
   calls `ship` again with a message for the fix. Checks still running come back as
   `checks_running`. A repository with no checks waits a minute for them to appear.
5. **Merge**, only with `merge: true`: once every check passed, nothing conflicts and
   no reviewer asked for changes. It squash-merges by default (`method`), deletes the
   branch on GitHub and here, switches to the default branch and pulls it. A merge
   GitHub refuses (a required review, a branch rule) comes back with GitHub's reason.
6. **Release notes** from the pull request's commits, grouped by their
   conventional-commit type (Features, Fixes, Changes), in every result.

It runs through the `git` and `gh` you are signed in to, so it speaks on GitHub as
you. On Ask and Accept edits it asks before every call, and so it does in a routine
or a thread, where other commands run by themselves. **A chat on Auto doesn't ask,
and new chats start on Auto**: switch the chat to Ask when you want to see a push or
a merge first. Plan and Orchestrate modes don't have it.

Read more:
[GitHub flow](https://docs.github.com/en/get-started/using-github/github-flow) (the
branch, pull request, merge loop it follows),
[conventional commits](https://www.conventionalcommits.org/) (what the release notes
are grouped by),
[required status checks](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches#require-status-checks-before-merging)
(why merging waits for green),
[merge methods on GitHub](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/about-merge-methods-on-github)
(squash, merge, rebase).
