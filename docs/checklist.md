# The plan checklist

On a task of several steps the model calls `update_plan` with its steps, then
again as each one completes. The chat draws the newest list as the checklist
ribbon at the top of the turn (`apps/desktop/workspace/plan-ribbon.ts`);
once the turn ends it shrinks into a small pill ("5 steps").

## How many steps

The count is the model's own call, sized to the work: two steps for a small
fix, ten or more for a large change, up to 20. A quick or one-step ask gets no
checklist at all.

Until 2026-11-23 the system prompt and the tool's description both said "on a
task of 3 or more distinct steps". Models read that threshold as a target, and
nearly every plan came out with exactly three steps. Nothing in the window
clamped the list; the number in the words did. Both now say there is no set
or target count, and a test (`apps/daemon/test/plan.test.ts`) fails if a
threshold like "3 or more" comes back.

The schema still allows 1 to 20 steps; over 20 the tool asks the model to group
them into fewer, larger ones.

## Never a request of its own

Each tool round is one request carrying the whole chat, so a round that only
updates the checklist costs as much as one that does work. In a Terminal-Bench
trial (2026-12-24) a quarter of Demesne's requests did nothing but update the
plan. The prompt and the tool now say to send `update_plan` in the same round
as that step's first read, edit or command, and to skip it when the whole task
takes only a few tool calls. The same pass tells the model to run a sequence of
commands as one shell command (`sh -c "a && b"`, or `powershell -Command` on
Windows) and to put independent commands in one round.

Measured on four tasks, two runs each, `gpt-6.1-sol` on the Codex plan, all 8
passing before and after:

| | Requests per task | Input tokens per task | Seconds per task | Plan-only requests |
| --- | --- | --- | --- | --- |
| Before | 18 | 397K | 91 | 4 |
| After | 13 | 271K | 63 | 1 |
| Then | 12 | 260K | 70 | 0.6 |

"Then" is a second pass: an `update_plan` that was the only call of its round
is answered with a note that it cost a whole request (the stored step keeps its
plain result), the model is told it needn't tick the last step because a
finished turn's checklist shows every step done (`finishedPlan` in
`plan-ribbon.ts`), and that a round which edits or runs anything runs its calls
in order, so an edit and the command that checks it go in one round. It took
constraints-scheduling from 5 requests to 4 and lone checklist rounds to 0.6
per task; the overall change is within the runs' noise.

One task (overfull-hbox, an edit-compile loop) swung widely between runs on
both versions; the other three dropped steadily, for example prove-plus-comm
from 10 requests to 5.

## Read more

- [Anchoring effect](https://en.wikipedia.org/wiki/Anchoring_effect): why a number in the instructions pulls answers toward it, in people and in language models.
- [Plan-and-Solve prompting (Wang et al., 2023)](https://arxiv.org/abs/2305.04091): asking a model to split a task into its own subtasks before solving it.
- [Least-to-most prompting (Zhou et al., 2022)](https://arxiv.org/abs/2205.10625): breaking a problem into as many simpler subproblems as it needs.
- [Be clear and direct (Anthropic prompt engineering guide)](https://docs.anthropic.com/en/docs/build-with-claude/prompt-engineering/be-clear-and-direct): writing instructions that say what you mean, without accidental examples or numbers.
- [Task analysis](https://en.wikipedia.org/wiki/Task_analysis): the human-factors idea of breaking work into steps at the right grain.
- [Parallel tool use (Anthropic docs)](https://docs.anthropic.com/en/docs/agents-and-tools/tool-use/implement-tool-use#parallel-tool-use): a model calling several tools in one response, and why it saves round trips.
- [Function calling (OpenAI docs)](https://platform.openai.com/docs/guides/function-calling): the same idea for OpenAI models, including `parallel_tool_calls`, which Demesne turns on for the Codex route.
- [Terminal-Bench 2.1](https://github.com/harbor-framework/terminal-bench-2-1): the tasks used to measure this.
