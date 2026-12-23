<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/wordmark-dark.svg">
  <img src="docs/assets/wordmark-light.svg" alt="d. Demesne, Milky Way" width="420">
</picture>

### A coding agent that lives on your computer, starts by reading your project, and keeps working after you close the window.

[Install](#install) · [What it does](#what-it-does) · [Models](#bring-your-own-model) · [Safety](#a-note-on-safety) · [Docs](docs/README.md) · [What's new](CHANGELOG.md)

<a href="docs/assets/demesne-home.webp"><img src="docs/assets/demesne-home.webp" alt="Demesne's home: the flagship Demesne crossing a dark sky over “Good evening, Sam” and the composer, with a project and its chats in the sidebar" width="100%"></a>

</div>

Demesne is a desktop app for macOS, Windows and Linux. Ask for a change and watch it read, edit and test. Hand independent jobs to threads that work side by side. Design a page, a deck or a dashboard before you build it. The work runs on your machine, on a model you choose, and a small local service carries on with it when the window is closed.

## Install

**macOS (Apple silicon) and Linux x86_64** (any distribution, Arch included):

```sh
curl -fsSL https://raw.githubusercontent.com/shingi-michael/demesne-cli/main/install.sh | sh
```

Running it again updates; `sh -s -- --uninstall` removes it.

**Windows 10 and 11 (x64):** download `demesne-windows-x64.exe` from the [latest release](https://github.com/Shingi-Michael/demesne-cli/releases/latest) and run it.

The app [updates itself](docs/desktop.md#build-an-app) from new releases. It isn't signed by Apple or Microsoft yet, so a copy you download by hand asks once: on a Mac choose **Open Anyway** in System Settings › Privacy & Security, and on Windows **More info › Run anyway** ([details](docs/troubleshooting.md#the-app-doesnt-open)). The install script skips this.

Then open a project and choose what answers you under **Settings › Models and agents**.

## What it does

### Ask, and watch it work

<a href="docs/assets/demesne-ask.webp"><img src="docs/assets/demesne-ask.webp" alt="A finished turn: three files changed, one edit's diff open in place, the test run, and the answer" width="100%"></a>

Every step opens where it stands: the file it read, the diff it made, the whole output of a command. [Undo a turn, rewind to an earlier step](docs/desktop.md), or ask the same thing again on another model. One word under the box says how much rope it has: **Ask**, **Accept edits**, **Plan**, **Auto** or **Orchestrate**.

### Hand out the work

<a href="docs/assets/demesne-threads.webp"><img src="docs/assets/demesne-threads.webp" alt="One chat with three threads: one asks a question, one is ready to merge, and one is working, open beside the chat" width="100%"></a>

A chat can start up to six [threads](docs/threads.md), each with its own job, git worktree and branch. Demesne checks each one when it finishes, and the chat that started it reads the result. **Merge** is always your button. For one hard change, [`/race`](docs/subagents.md#races-every-agent-the-best-kept) has Claude Code, Codex and Antigravity all try it, runs your tests on each, and keeps the best.

### Design it before you build it

<a href="docs/assets/demesne-foundry.webp"><img src="docs/assets/demesne-foundry.webp" alt="Foundry's front page: a web page, a deck, a dashboard, a sheet, a document, a diagram and a whiteboard made for one project" width="100%"></a>

[Foundry](docs/foundry.md) is where the model shows you something: a page, a deck, a document, a sheet, a dashboard, a diagram, a whiteboard. Open one and it fills the window. Switch between the variants, move a slider, pin a note to the part you mean, or just type what to change while you look at it.

<a href="docs/assets/demesne-mockup.webp"><img src="docs/assets/demesne-mockup.webp" alt="One mockup opened: a gift page in two variants, with a line at its foot to say what to change and sliders for spacing and corners" width="100%"></a>

It draws in your project's own colours and type, remembers your taste, and once you have picked one it measures the real build against it. Share a page with a link, or save it as PowerPoint, Word, Excel or PDF.

### It checks its own work in a real browser

<a href="docs/assets/demesne-browser.webp"><img src="docs/assets/demesne-browser.webp" alt="The model's browser beside the chat, on the project's own page, with the yearly plan it just chose" width="100%"></a>

The model has [a browser of its own](docs/browser.md) beside the chat. It opens your dev server, clicks through it, and reads the [components, stores, database rows and production errors](docs/live-state.md) behind what it sees. Scroll or click the page and it is yours; go back to the chat and it is the model's again.

### It remembers

<a href="docs/assets/demesne-memory.webp"><img src="docs/assets/demesne-memory.webp" alt="Settings › Memory: what Demesne learned about you, and about this project, each line with the chat it came from" width="100%"></a>

What you tell it once stays, in two halves: about you, and about this project. It tidies [its memory](docs/memory.md) each night, says what it changed, and keeps the night before so you can put it back. Both halves are plain Markdown files.

### And also

| | |
| --- | --- |
| **[Uses your apps](docs/computer-use.md)** | On a Mac or a Windows PC it can see, click and type in the apps you allow, often from behind your windows. Esc stops it. |
| **[Works on a schedule](docs/desktop.md#scheduled)** | "Every weekday at 8:30, summarize what changed overnight." One sentence makes a routine. |
| **[Ships](docs/github-tools.md)** | Commits, pushes, opens the pull request, waits for the checks, fixes what fails, and merges if you asked it to. |
| **[Learns your steps](docs/skills.md)** | Skills are saved steps it picks up by itself; [custom commands](docs/commands.md#custom-commands-and-mentions) are your own `/words`. |
| **[Talks to other agents](docs/heartbeat.md)** | Claude Code, Codex and Antigravity can live in the sidebar as [chats of their own](docs/agents.md), and agents on paired machines can send it mail. |
| **[Spends less](docs/caching.md)** | Every request is built so the provider can reuse what it has already read, and each chat shows how much was. |
| **[Looks how you like](docs/themes.md)** | Ten themes, or `/themefy` and the model makes one with you. |

## Bring your own model

<a href="docs/assets/demesne-models.webp"><img src="docs/assets/demesne-models.webp" alt="Settings › Models and agents: Claude Code, Codex and Gemini ready, with sign-ins and API keys below" width="100%"></a>

| You have | Demesne uses |
| --- | --- |
| A ChatGPT plan | [Codex's models](docs/authentication.md), signed in from Settings |
| A Claude or Google plan | [Claude Code's and Antigravity's models](docs/plan-models.md), through the tools you already have installed |
| OpenCode | [Every model it offers](docs/opencode.md) |
| An OpenRouter account | Its whole catalog, with one sign-in |
| An API key | [Anthropic](docs/anthropic.md), [Google](docs/gemini.md), OpenAI, or [any OpenAI-compatible address](docs/configuration.md) |
| Your own hardware | A local server such as Ollama, LM Studio, llama.cpp or vLLM |

Change model in the middle of a chat, and give the side work to a different one.

## A note on safety

**Commands run as you, not in a sandbox.** A new chat starts on **Auto**: it edits files and runs commands, pushes included, without asking first. Click the word under the box to change that chat to **Ask**, where every edit and command waits for your yes. Routines, mail and threads run unattended, but still ask before anything that publishes: a push, a pull request, a release. Threads never touch your checkout until you press Merge. What the model reads goes to the provider you chose. Read the [security policy](SECURITY.md).

## How it fits together

```mermaid
flowchart LR
  You([You]) --> App[Desktop app]
  App <--> Daemon[Local daemon<br>chats, tools, memory]
  Daemon <--> Model[The model you chose]
  Daemon --> Project[Your project]
  Daemon --> Threads[Threads<br>worktrees and branches]
  Daemon --> Browser[The model's browser]
```

The window is only a window. A daemon on your machine owns the chats, the tools and the files under `~/.demesne`, so closing the window stops nothing. It is TypeScript on [Bun](https://bun.sh), with [Electron](https://www.electronjs.org) for the window and SQLite for everything it keeps. The [architecture guide](docs/architecture.md) follows one request the whole way through.

## Build it yourself

With [Bun](https://bun.sh) 1.4.5 and Node.js 22 or newer:

```sh
git clone https://github.com/Shingi-Michael/demesne-cli.git
cd demesne-cli
bun install --frozen-lockfile
bun run desktop
```

[Contributing](CONTRIBUTING.md) has the checks to run before a pull request.

## Read more

[Every guide](docs/README.md) · [Commands and keys](docs/commands.md) · [Configuration](docs/configuration.md) · [Troubleshooting](docs/troubleshooting.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [MIT licence](LICENSE)

<sub>The pictures are the real app on a made-up coffee shop, with a scripted model. [How they're made](docs/assets/README.md).</sub>
