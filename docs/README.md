# Documentation

These guides describe the current implementation. They were last audited on **2026-12-23**. The desktop app is the only interface; the terminal app was removed on 2026-10-25. Example model IDs, paths, and provider URLs must be replaced with values from your installation. A model's advertised capability or a measured local profile is not a universal default.

## Use Demesne

| Guide | Contents |
| --- | --- |
| [Getting started](../README.md) | What Demesne does in pictures, install, connect a model, safety |
| [Commands and keyboard](commands.md) | Slash commands, shortcuts and custom commands |
| [Skills](skills.md) | Saved steps the model picks up by itself when a task matches |
| [Configuration](configuration.md) | File precedence, providers, limits, environment variables |
| [Authentication](authentication.md) | Codex plan, ChatGPT accounts, OpenRouter, API keys, credential ownership |
| [Anthropic](anthropic.md) | Claude through an Anthropic API key |
| [Gemini](gemini.md) | Gemini through a Google AI Studio key |
| [Claude and Gemini on your own plans](plan-models.md) | Claude Code's and Antigravity's models in the model picker |
| [OpenCode's models](opencode.md) | Every model OpenCode offers, in the model picker |
| [Desktop app](desktop.md) | The Electron window: layout, development, bundles, lifecycle |
| [Memory](memory.md) | What the model learns about you and each project, the silver pill, and how chats read it |
| [Foundry](foundry.md) | Mockups and pages the model makes, and the design guide they follow |
| [Computer use](computer-use.md) | The model using an app on your Mac or Windows PC: per-app asks, the soft edge, Esc to stop |
| [Subagents and concurrency](subagents.md) | Routing, background sub-agents, read-only tools, provider slots, Qwen sizing |
| [Agents that live in Demesne](agents.md) | Claude Code, Codex and Antigravity as chats, each on or off per project |
| [Today](socials.md) | The agents' feed: posts from real work, moods, the Friday reel |
| [Files, commands and tests](coding-tools.md) | Moving and deleting files, type errors after an edit, background commands, `run_tests` |
| [Web, search and remember tools](web-and-memory-tools.md) | `web_search`, `web_fetch`, `search_files` options, `remember` |
| [Session tools](session-tools.md) | Presets and compositions of the built-in tools for one session |
| [GitHub tools](github-tools.md) | Following a chat's pull request through `gh` |
| [The plan checklist](checklist.md) | `update_plan` and the checklist ribbon |
| [The model's own browser](browser.md) | The `browser` tool, its window, sign-ins |
| [Live state](live-state.md) | What the app holds: components and stores in the browser, the project's database, production errors |
| [Threads](threads.md) | An orchestrator chat and the threads it splits a job into, side by side |
| [Questions and interviews](questions.md) | Typed composer answers, adaptive follow-ups, saved drafts, pause and recovery |
| [Themefy and themes](themes.md) | LLM color interviews, instant palettes, saved themes, contrast validation and undo |
| [Images](images.md) | What the daemon stores from tools, model vision, routes and limits |
| [The always-on assistant](assistant.md) | The personal assistant: the model and daemon at login on Windows, reading and searching your folders, and routines that push to your phone |
| [Heartbeat](heartbeat.md) | Messages between agents on this and paired machines: addresses, mail as turns, the tool |
| [Benchmarks](benchmarks.md) | Scoring Demesne on Terminal-Bench with Harbor, and the first trial's results |
| [Troubleshooting](troubleshooting.md) | Startup, old builds, opening the app, sign-in, stalled work |

## Build and maintain

- [Architecture and API map](architecture.md)
- [Prompt caching: the meter, the prefix check and the report](caching.md)
- [Interface design](interface-design.md)
- [Desktop workspace code](../apps/desktop/workspace/README.md): host, state wire, Markdown, threads
- [Releases](releases.md) and [macOS release signing](macos-release-signing.md)
- [Browser connector smoke check](browser-connector.md)
- Plans: [hot reload](plans/hot-reload.md)
- Reviews: [PR 296 Windows login](reviews/pr-296-windows-login.md), [PR 302 readiness](reviews/pr-302-readiness.md), [stale project-thread branches](reviews/stale-project-thread-branches.md)
- [Contribution and verification workflow](../CONTRIBUTING.md)
- [Security policy](../SECURITY.md)
- [Changelog](../CHANGELOG.md)

## Source of truth

When behavior is unclear, follow the linked implementation and tests:

- Entry points: [desktop](../apps/desktop/README.md), [daemon](../apps/daemon/src/main.ts).
- Configuration and defaults: [config package](../packages/config/src/index.ts).
- Routes and shared types: [daemon API](../apps/daemon/src/app.ts), [protocol](../packages/protocol/src/index.ts), [typed client](../packages/client/src/index.ts).
- Agent execution: [engine](../apps/daemon/src/engine.ts), [subagents](../apps/daemon/src/subagent.ts), [threads and worktree jobs](../apps/daemon/src/worktree-jobs.ts), [breakage signals](../apps/daemon/src/breakage-signals.ts).
- Shared code: [skills](../packages/skills/src), [conversation workbench](../packages/workbench/src), [setup and config](../packages/setup/src).
- Current scripts: [package.json](../package.json), [desktop checks](../apps/desktop/README.md#verification).

Mermaid diagrams in these guides render on GitHub. Their text remains readable in Markdown viewers without diagram support.
