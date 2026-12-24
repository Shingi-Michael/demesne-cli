# Benchmarks

[Documentation index](README.md) · [Configuration](configuration.md) · [Authentication](authentication.md)

Demesne can be scored on [Terminal-Bench](https://github.com/harbor-framework/terminal-bench-2-1), the public part of [Artificial Analysis's coding agent index](https://artificialanalysis.ai/methodology/coding-agents-benchmarking), through [Harbor](https://github.com/harbor-framework/harbor), the runner Terminal-Bench uses. Each task is a Docker container with a job in plain English and hidden tests. The agent works in the container with no person, then the tests decide pass or fail.

## How Demesne runs there

Two files in [scripts/bench](../scripts/bench):

- [run-task.ts](../scripts/bench/run-task.ts) starts the daemon in a private home inside the container, opens a chat on Auto in the task folder, sends the task, allows anything still asked, cancels questions (nobody can answer), and exits when the turn ends. Every event is written to `/logs/agent/demesne-events.jsonl`.
- [harbor_demesne.py](../scripts/bench/harbor_demesne.py) is the Harbor agent. It copies the daemon, its image runtime and the runner into the container, so nothing is downloaded there.

```sh
bun run build:daemon
bun build scripts/bench/run-task.ts --compile --outfile dist/demesne-bench
uv tool install harbor
git clone https://github.com/harbor-framework/terminal-bench-2-1 tb

# On your Codex plan (a copy of your sign-in; it is read, never refreshed if still valid)
DEMESNE_BENCH_CODEX_VAULT=~/.demesne/auth/codex.json PYTHONPATH=scripts/bench \
  harbor run -p tb/tasks/fix-git -a harbor_demesne:Demesne -m codex/gpt-6.1-sol

# On any OpenAI-compatible endpoint
DEMESNE_BENCH_URL=https://host/v1 DEMESNE_BENCH_KEY=... PYTHONPATH=scripts/bench \
  harbor run -p tb/tasks -a harbor_demesne:Demesne -m your-model
```

Optional: `DEMESNE_BENCH_CONTEXT`, `DEMESNE_BENCH_OUTPUT` (token limits) and `DEMESNE_BENCH_MINUTES` (cancel the turn after this long). To compare with Codex on the same plan, run Harbor's own `codex` agent with `CODEX_AUTH_JSON_PATH` pointing at a Codex CLI `auth.json`.

## First trial (2026-12-24)

Five tasks, one try each, both agents on `gpt-6.1-sol` through the same Codex plan, in a cloud container with limited network.

| Task | Level | Demesne | Codex CLI 0.180 |
| --- | --- | --- | --- |
| fix-git | easy | pass, 59 s | pass, 21 s |
| overfull-hbox | easy | pass, 71 s | pass, 58 s |
| prove-plus-comm | easy | pass, 29 s | pass, 15 s |
| constraints-scheduling | medium | pass, 60 s | pass, 45 s |
| nginx-request-logging | medium | not scored | not scored |

Both passed the four tasks that could be scored. nginx-request-logging needs `apt-get install nginx`, which the container's network blocked, so both failed it for the same outside reason. Over the four tasks Demesne read about 1.0M input tokens to Codex's 0.41M (both about 92% from the prompt cache) and took about 1.6 times as long. Its first request alone is about 15K tokens. Five easy-to-medium tasks say nothing about the full 89; they only show the setup works.

The trial container could not reach apt mirrors, astral.sh or GitHub release downloads, so each task's grader got its pinned packages (pytest, pytest-json-ctrf, requests on Python 3.13) from a mounted folder instead of installing them, and Codex was mounted rather than installed. Graders still ran each task's own tests unchanged. On a normal machine with Docker, none of that is needed.

## Tried and dropped: Codex-style tools (2026-12-24)

OpenAI trains its coding models on Codex's own two tools: a shell (`exec_command`, one command line) and `apply_patch` (Codex's patch format). The idea was that a Codex model handed those, in place of Demesne's file and command tools, would finish in fewer requests. It was built behind a setting and raced against the current tools on the four tasks above, same model and plan.

| Per task, on average | Demesne's tools (3 runs) | Codex-style tools (5 runs) |
| --- | --- | --- |
| Passed | 12 of 12 | 20 of 20 |
| Requests to the model | 8.3 | 9.1 |
| Input tokens | 154K | 155K |
| Time | 42 s | 60 s |
| First request | 15.2K tokens | 13.6K tokens |
| Requests spent on a checklist update alone | 0.2 | 1.4 |

The shorter tool list made every request about 1.6K tokens smaller, but the model used the shell the way it does in Codex: exactly one tool call per response, chaining steps with `&&` inside it, and sending each checklist update in a response of its own even when the instructions said not to (rewording them didn't change that). With Demesne's tools the same model sends several calls at once, a checklist update with a read, an edit with the build that checks it. So the requests saved inside each command were spent again between them, and it was slower. The change was dropped; nothing of it shipped.

## Read more

- [Codex's apply_patch format and how it is applied](https://github.com/openai/codex/tree/main/codex-rs/apply-patch)
- [Codex's shell tool (exec_command)](https://github.com/openai/codex/blob/main/codex-rs/core/src/tools/handlers/unified_exec.rs)
- [Parallel function calls in the OpenAI API](https://platform.openai.com/docs/guides/function-calling)
- [Terminal-Bench 2.1 tasks and leaderboard](https://github.com/harbor-framework/terminal-bench-2-1)
- [Harbor, the task runner and its built-in agents](https://github.com/harbor-framework/harbor)
- [How Artificial Analysis scores coding agents](https://artificialanalysis.ai/methodology/coding-agents-benchmarking)
- [Their coding agent index](https://artificialanalysis.ai/agents/coding-agents)
