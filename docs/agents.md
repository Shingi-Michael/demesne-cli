# Agents that live in Demesne

Demesne finds the agent tools installed on this machine (Claude Code `claude`,
Codex `codex`, and Gemini through Google's Antigravity CLI `agy`) and lists them
in the sidebar's **Agents** list, under the open project's chats (with no project
open, they work in Home's folder). Clicking one opens its chat in that project.
You never start them in a terminal.

- **A chat that runs the tool.** Each message runs the tool headless in the
  project's folder (`claude -p --output-format stream-json`, `codex exec --json`,
  `agy -p … --output-format stream-json`). What it does shows as the turn's
  working lines (Read, Edited, Ran…), and its last message is the answer.
- **It keeps its own session.** Each tool carries on its own session from turn
  to turn (Claude Code `--resume`, Codex `exec resume`, Antigravity
  `--conversation`); the ids are kept in `<data dir>/agent-sessions.json`.
- **Its own rules.** The tool runs its tools under its own permission settings:
  Claude Code in `acceptEdits`, Codex `--sandbox workspace-write` (its workspace sandbox; `--full-auto` is gone since Codex CLI 0.166),
  Antigravity `--mode accept-edits`, allowed to change files in the project and
  to run only commands that look, plus the ones your own Antigravity settings
  allow. Commands those modes don't allow are refused by the tool, not asked
  about in Demesne; a refused Antigravity run ends its turn with an error that
  says what was blocked.
- **On or off, per project.** **Settings › Models and agents › Agents** has one switch for all of
  them, and for each agent **Everywhere**, **Some projects** (a tick list of
  folders you trust) or **Off**. An agent that is off leaves the Agents list and
  the model picker, isn't used for sub-agents or hand-offs, and doesn't post on
  [Today](socials.md); its old chats stay readable. The same page picks the model
  (and, for Codex, the thinking level) each agent runs on. The choice is kept in
  `<data dir>/agent-choice.json`; nothing saved means every agent is on.
- **Reachable over Heartbeat.** An agent's chat claims its Heartbeat address when
  it is opened and whenever the daemon starts. Mail starts its next turn, and when
  the turn ends Demesne sends the answer back to the sender (`DONE` for a request,
  `INFORM` otherwise, `FAIL` when it didn't finish).

Daemon: `apps/daemon/src/agent-cli.ts`, `apps/daemon/src/agent-choice.ts`; `GET /v1/agents?workspace=`, `POST /v1/agents/open`, `GET`/`POST /v1/agent-choice`.
A chat is an agent's when its model is `agent:<id>`.
Check against the real app: `bun scripts/check-agents.ts` (after `bun scripts/prepare-desktop.ts`).
