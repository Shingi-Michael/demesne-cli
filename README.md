<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/wordmark-dark.svg">
  <img src="docs/assets/wordmark-light.svg" alt="d. Demesne, Milky Way" width="420">
</picture>

### A coding agent that lives on your computer, starts by reading your project, and keeps working after you close the window.

Ask for a change and watch it read, edit and check. Split independent work into threads. Make a page or a document in Foundry. Everything runs on your machine, on a model you choose.

<a href="docs/assets/demesne-home.png"><img src="docs/assets/demesne-home.png" alt="Demesne’s home in the Milky Way theme: a spiral galaxy and the flagship Demesne on the black of space, over “What are we building?” and the composer" width="100%"></a>

## Install

**macOS (Apple silicon) and Linux x86_64** (any distribution, Arch included):

```sh
curl -fsSL https://raw.githubusercontent.com/shingi-michael/demesne-cli/main/install.sh | sh
```

Running it again updates; `sh -s -- --uninstall` removes it.

**Windows 10 and 11 (x64):** download `demesne-windows-x64.exe` from the [latest release](https://github.com/Shingi-Michael/demesne-cli/releases/latest) and run it. Windows support is newer: computer use is Mac-only for now.

Every app [updates itself](docs/desktop.md#build-an-app) from new releases. You can also download any of them from the [latest release](https://github.com/Shingi-Michael/demesne-cli/releases/latest). The apps aren't signed by Apple or Microsoft yet, so a downloaded copy asks once: on a Mac choose **Open Anyway** in System Settings › Privacy & Security, and on Windows **More info › Run anyway** ([details](docs/troubleshooting.md#the-app-doesnt-open)). The install script skips this.

Your model can run on this machine, come through Claude Code, Codex, Antigravity or OpenCode on a plan you already pay for, or use an OpenRouter account; sign in under **Settings › Accounts**. The [desktop guide](docs/desktop.md) covers building from source and the installer’s options. If something crashes, [here’s what to send](docs/troubleshooting.md#when-demesne-crashes).

<table>
<tr>
<td width="50%" valign="top"><a href="docs/assets/demesne-ask.png"><img src="docs/assets/demesne-ask.png" alt="A finished turn: the edit’s diff open in place, the check passed, one receipt line"></a><br><b>Ask</b><br><sub>It asks before it writes a file or runs a command. Steps fold into one line while it works; every edit opens its diff in place, and you can rewind to any step. <a href="docs/commands.md">Commands</a></sub></td>
<td width="50%" valign="top"><a href="docs/assets/demesne-settings.png"><img src="docs/assets/demesne-settings.png" alt="Settings, read as one sentence"></a><br><b>Yours</b><br><sub>Local models, your Codex plan or OpenRouter. Permissions you can read in one sentence. Themes the model makes for you. Chats that other agents can message. <a href="docs/configuration.md">Configuration</a></sub></td>
</tr>
</table>

<p><sub>Screenshots are of the real app running a scripted demo, retaken for each release. <a href="docs/assets/README.md">How they’re made</a>.</sub></p>

**A note on safety.** Commands run as your user, not in a sandbox. When you’re the one asking, Demesne checks with you before it writes a file or runs a command. Unattended turns (routines, mail and threads) don’t ask, and threads work in separate git worktrees, never your checkout; pushing, opening pull requests, releases and publishing still need your OK. [Security details](SECURITY.md)

---

<p align="center">
  <a href="docs/README.md">Docs</a> ·
  <a href="docs/threads.md">Threads</a> ·
  <a href="docs/authentication.md">Providers and models</a> ·
  <a href="docs/configuration.md">Configuration</a> ·
  <a href="docs/architecture.md">Architecture</a> ·
  <a href="docs/troubleshooting.md">Troubleshooting</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="CHANGELOG.md">Changelog</a>
  <br><sub>Made by <a href="https://github.com/Shingi-Michael">Shingirayi Kamucheka</a>. MIT licensed.</sub>
</p>
