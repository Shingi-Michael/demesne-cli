# Memory

[Documentation index](README.md)

Demesne keeps what the model learns from you, so you don't have to say it again. There is one memory, in two halves:

| Half | File | What goes in it |
| --- | --- | --- |
| **About you** | `~/.demesne/memory/MEMORY.md` | How you like to work: "skip the summary at the end", "ask before pushing". It goes with you to every project. |
| **This project** | `.demesne/memory/MEMORY.md` in the project | Facts about the project the code doesn't already show: "uses bun, not npm", "releases build only on the Mac". |

Both are plain Markdown, one line per thing, with the day it was learned. Edit or delete lines freely. Each half keeps its newest 60 lines. A chat outside a project keeps everything in About you.

## How a line gets there

When you correct the model or show a lasting preference, it calls `remember` with `learned: "you"` or `learned: "project"` in the same round as its other work. It doesn't ask first. Instead, when the turn ends, a small silver pill above the composer says **Demesne will remember 3 things**:

- A silver light runs around its edge for as long as it is up.
- It leaves by itself after six seconds. Resting on it, or opening its list, keeps it there.
- Click it to see what was kept. **×** drops one line, **Undo all** drops them all.
- The chat also keeps a **Remembered** step for each line.

A rule you say in words ("always…", "never…", "from now on…") still goes to `DEMESNE.md`, which is shared with anyone on the repo, and still asks like an edit. Design taste still goes to the design guide ([Foundry](foundry.md)). The pill only shows for what the model learned on its own.

## How a chat reads it

Both halves are read once, when a chat's first request goes out, and the chat keeps that copy until it ends. Something learned mid-chat is already known to the chat that learned it, and the next chat starts with it. Reading once keeps the start of a running chat the same on every request, so its prompt cache keeps holding ([caching](caching.md)).

## Lessons from failures

Besides what you tell it, Demesne learns from what goes wrong. Lessons live in a third file, `.demesne/memory/LESSONS.md` in the project, one line each, with what the lesson is tied to in brackets:

```
- Build the desktop bundle before its DOM tests; they read build/app [files: apps/desktop/workspace/**] [check: bun test] [after: bun test failed] [2026-12-22]
```

**How a lesson is written.** Demesne notices the moment and the model, which knows the cause, writes the lesson:

- A check fails in a chat (`run_tests`, a test, build, lint or type-check command, or a pull request's checks through `ship`) and later passes. With the passing result the model is asked whether the cause is worth knowing before similar work. A typo keeps nothing.
- You turn a change down (Deny on an edit or command), undo a turn, or a reviewer asks for changes on the pull request. The model is asked to keep the reason if it is clear, now or from what you say next.

It keeps the lesson with `remember` (`learned: "lesson"`), naming the files or globs it concerns and the check that caught it. It never asks first.

**How a lesson comes back.** Once per chat, each lesson returns when similar work starts:

- when the chat reads or changes a file the lesson is tied to, or runs its check, the lesson rides along with that step's result;
- when a new chat's first ask shares at least two words with a lesson, it starts with it, next to the rest of memory.

**What you see.** A lesson that comes back shows as a quiet line under the step it came back with: the lesson, the day it was learned and what it was learned after (pass 293 A). Lessons a chat starts with show under its first step. A lesson the model just kept shows in the memory pill, first, with what brings it back; Undo forgets it.

The newest 40 lessons are kept. Edit or delete lines freely. The nightly tidy leaves this file alone.

## The nightly tidy

Once a day, each half that changed since its last tidy gets one short call to the default model, thinking off ([dream.ts](../apps/daemon/src/dream.ts)). It runs between 2 and 6 am, or, on a computer that sleeps at night, once nothing has been learned for six hours. It covers About you and every project you used in the last three days.

The model sees the lines, numbered, each with the day it was learned, and for a project a few facts from its files (top-level names, `package.json` scripts and dependencies). It answers with what to change, never with a new file:

- **merge** two or more lines that say the same thing, as one line;
- **date** a line with "tomorrow" or "until Friday" in it, from the day it was learned ("Roast day moves to Thursday from tomorrow", learned on 18 Dec, becomes "…from 19 Dec 2026");
- **drop** a line a newer one repeats or contradicts, one about a day already past, or one the project's files show is no longer true, with a few words on why.

Demesne makes those changes itself, so a line the model didn't name stays word for word. A reply that names a line twice, a line that isn't there, or drops more than a third of the half keeps nothing. If you learn something while it's thinking, the tidy waits for another day.

Before it writes, the half as it was goes to `MEMORY.before-tidy.md` next to it, and what changed to `tidy.json`. **Put back** copies the old file back.

The first chat you open after a tidy shows the silver pill once: **Demesne tidied its memory overnight**. Click it for what was merged, dated and dropped, and **Put back**. A night that changed nothing shows nothing.

## Settings › Memory

Both halves on one page (pass 291 A), for the project open now. At the top, one row for the last tidy: when it ran and what it did, **What changed** unfolds the changes in place, **Put back** restores the night before. Then About you and This project, newest line first, each with the chat it was learned in and the day. **Change** (on hover) rewrites a line's words, **×** forgets it.

## Read more

- [Reflexion: language agents with verbal reinforcement learning](https://arxiv.org/abs/2303.11366): the idea lessons come from. After a failure the agent writes what went wrong in words and reads it on its next try.
- [ExpeL: LLM agents are experiential learners](https://arxiv.org/abs/2308.10144): lessons gathered across many tasks and recalled by how similar the new task is.
- [Postmortem culture, Google SRE book](https://sre.google/sre-book/postmortem-culture/): the human version. Each failure leaves a short written cause and a fix, so the same thing doesn't happen twice.

- [How Claude remembers your project](https://code.claude.com/docs/en/memory): Claude Code's CLAUDE.md files and auto memory, the same two-level idea.
- [Components of agent memory](https://www.anthropic.com/research/components-of-agent-memory): Anthropic on the layers of agent memory, why the part every session sees stays small, and dreaming.
- [Dreams, Claude Managed Agents](https://platform.claude.com/docs/en/managed-agents/dreams): what a dream reads and writes.
- [Bringing memory to Claude](https://claude.com/blog/memory): project-scoped memory with a summary you can edit.
- [Memory consolidation](https://en.wikipedia.org/wiki/Memory_consolidation): the sleep idea the nightly tidy borrows, turning many fresh notes into fewer lasting ones.
- [Generative Agents](https://arxiv.org/abs/2304.03442) (Park et al., 2023): agents that periodically "reflect" over their memory stream, the research root of tidying memory with a model.
- [Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/): why the pill says *that* it remembered, and shows *what* only when you click.
- [Timing adjustable, WCAG 2.2](https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable.html): why a pop-up that leaves by itself stops while you rest on it.

Code: [memory.ts](../apps/daemon/src/memory.ts) · [dream.ts](../apps/daemon/src/dream.ts) · [lessons.ts](../apps/daemon/src/lessons.ts) · [remember.ts](../apps/daemon/src/remember.ts) · [memory-pill.ts](../apps/desktop/workspace/memory-pill.ts) · [settings-page.ts](../apps/desktop/workspace/settings-page.ts) · tests: [memory](../apps/daemon/test/memory.test.ts), [tidy](../apps/daemon/test/dream.test.ts), [lessons](../apps/daemon/test/lessons.test.ts), [pill](../apps/desktop/workspace/test/memory-pill.test.ts) · in the app: `bun scripts/check-memory-page.ts`
