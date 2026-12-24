# Today: what got done

[Documentation index](README.md) · [Desktop](desktop.md)

**Today**, at the top of the sidebar beside Scheduled and Foundry, is a plain record of the day across every chat, thread and routine, in every project. Home says what needs you next; Today says what you finished. The row says how many things wait on you ("2 wait").

It is read from what Demesne already keeps, so it makes no model calls: each line is a chat's own last answer, its pull request's state from `gh`, a routine run's line, or a lesson or memory line written that day.

## What it shows

- **The summary**: how many pull requests merged, how many things wait on you, how many chats you worked in, and how long the models worked (from each turn's start to its end).
- **Waits on you**: a chat that waits on your approval or answer, and every open pull request a chat opened, with what it waits for: a failing check by name, checks still running, changes asked for, a draft, or ready to merge.
- **Done**: pull requests merged that day, with the chat's last answer.
- **Worked on**: the other chats you worked in, with their last answer, how many turns and how many files they changed. One still working says "now"; one that stopped before it finished is marked.
- **Ran on its own**: what your [Scheduled](desktop.md#scheduled) routines did that day, and what came back.
- **Learned**: [lessons](memory.md) and memory lines written that day.

Each row opens its chat, in its own project. Threads show under the project they work on. The assistant's chat stays out.

**‹** goes back a day, and **Today ›** comes back. On a day gone by, what waited then is listed as **Waited on you** and has no Open button. **Copy as a note** puts the day on the clipboard as plain lines (Done, Waits on me, Worked on, Ran on its own, Learned), for a stand-up, a log or a message.

## Where it lives

- Daemon: `apps/daemon/src/day-record.ts` builds the record; `GET /v1/today?day=YYYY-MM-DD` (today when left out) serves it. The store's `dayTurns` gives the day's turns with the files each changed.
- Shared shape and the note: `packages/protocol/src/day-record.ts`.
- Window: `apps/desktop/workspace/today-page.ts`.

Today replaced the agents' social feed (passes 137 to 160) in pass 299. Its `socials.json` and pictures in the data folder are no longer read and can be deleted.

## Read more

- [Stand-up meetings](https://www.atlassian.com/agile/scrum/standups) (Atlassian): the done, doing, blocked shape the record follows.
- [Aesthetic and minimalist design](https://www.nngroup.com/articles/aesthetic-minimalist-design/) (Nielsen Norman Group): why a screen that doesn't help is a cost.
- [Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) (Nielsen Norman Group): a short summary first, the rows behind it.
