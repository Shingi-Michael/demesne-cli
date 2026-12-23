# Security policy

[Documentation index](docs/README.md) · [Authentication](docs/authentication.md) · [Configuration](docs/configuration.md)

## Execution boundary

Demesne executes model-authored tools with the operating-system permissions of the daemon’s user. **`run_command` is host execution, not a sandbox.** Approval and scoped grants control when it runs; a granted command may read, write or contact anything its OS account can access. An external MCP server likewise has its own host access.

Native workspace file tools validate paths, reject symlink escapes and exclude protected secret/key paths. Workspaces cannot be `/`, the user’s home directory, or overlap Demesne’s data directory. These guards do not sandbox an approved process or an external tool server.

### Workspace trust

A workspace's `DEMESNE.md`/`AGENTS.md`, `.demesne/commands/` and `.demesne/config.toml` can steer the agent, so the daemon refuses to create a session in a folder you haven't trusted (`403 workspace_untrusted`). A client that passes `autoTrust` (the desktop window does, for folders you open yourself) has a folder trusted without asking when nothing in it can steer the agent, or when it is a git repository you have committed to (an author with your `git config user.email`); any other folder still asks. Trust is stored in `<data_dir>/trusted-workspaces.json` (mode `0600`) and applies to the folder and its subfolders. Directory ownership and mode bits are not checked; trust is your decision about the content, not about the filesystem.

- **A new chat starts on Auto, and Auto runs everything without asking:** edits, deletes, host commands, and what leaves this computer too, such as `git push`, pull requests, `ship` and a browser press that sends or buys. Switch the chat to **Ask** or **Accept edits** (the word under the composer, or Alt+M) to approve each step yourself; `Settings › Permissions` shows the open chat's mode. [The modes](docs/desktop.md#modes) lists what each one asks for.
- In the other modes, writes and commands use the permission broker unless an applicable explicit grant exists. Session grants and persistent config grants are different lifetimes.
- Command grants match argv in their allowed scope; a trailing wildcard deliberately broadens the allowed arguments.
- Non-interactive approval requests are denied, and an ask nobody answers within five minutes counts as no. Existing configured grants can still authorize operations.
- **Unattended turns use permission mode `allow`:** a routine in a project, a mail turn or a thread's coding turn runs writes and host commands without approval, so it can do anything the daemon's OS account can, unattended. Only commands that publish beyond the machine (pushes, pull request/release/repo changes, `gh api` writes, package publishes) still ask. Use them only in workspaces where that is acceptable.
- Inspection commands sent through `run_command` that a built-in read tool answers identically (`ls`, `cat`, `head`, `sed -n 'X,Yp'`, plain-text `grep`/`rg`, `find DIR -name PATTERN`) run as that tool instead: no host process and no approval. `tail` and `wc` are pointed at `read_file` instead of running. Other commands run normally.
- Session tools (`session_tools`, see [docs/session-tools.md](docs/session-tools.md)) can't widen access: a preset runs as its base tool through that tool's own approval, and compositions may only chain read-only tools. They last for one session.
- `git_history` (log, show, blame, diffs between revisions) is read-only: revisions are validated, protected paths are refused, and git runs without hooks, external diff drivers or the user's config.
- Subagents that look things up receive only read/search/Git-inspection tools; they cannot run commands, edit files or spawn further subagents. Work handed to another agent or a thread does change files, in its own git worktree ([subagents](docs/subagents.md)).

See [permissions](apps/daemon/src/permissions.ts), [workspace tools](apps/daemon/src/tools.ts) and [subagent limits](docs/subagents.md).

## Local service and credentials

The daemon binds to loopback. All routes except `GET /healthz` require the daemon bearer token, which is compared in constant time. Without the token `/healthz` says only `{"status":"ok"}`; the provider, model, version and build go only to a request that carries it. The token defaults to `<data_dir>/daemon.token`; private data/credential files use restrictive permissions. The token is separate from provider API keys and ChatGPT credentials.

Provider URLs require HTTPS except loopback or an explicitly permitted exact Tailscale HTTP endpoint. That opt-in does not encrypt traffic and does not expose the local daemon remotely. ChatGPT tokens use fixed official destinations and are not forwarded to a configured custom model URL.

ChatGPT OAuth uses PKCE, state, nonce, a loopback callback and verified identity tokens. Its private credential store is `<data_dir>/auth/chatgpt.json`; refresh uses an interprocess lock and atomic replacement. Demesne does not use another application’s saved login. See [authentication](docs/authentication.md) for logout and setup persistence behavior.

Session journals, command output, memory and image artifacts may contain project content. They are durable local data, not encrypted storage. Treat backups and exported sessions accordingly. Authenticated model requests send the selected conversation/tool evidence to the selected provider; image hydration may also send preview pixels.

## Desktop boundary

The [Electron desktop client](apps/desktop/README.md#process-boundary) loads local authored assets from `demesne://app` with a restrictive CSP. The renderer is sandboxed with context isolation, Node integration disabled, and no embedded webview support. Its preload exposes only named desktop requests and four public event subscriptions; it never exposes raw Electron IPC or event objects. The main process validates the sender's webContents, main frame and local origin. Remote navigation, new windows, downloads and permission requests are denied in this window. The model's browser is separate: its pages run in their own sandboxed views with their own profile, away from the app's window, and may download into the project ([the model's browser](docs/browser.md)). The compiled Bun host owns credentials and configuration. The renderer receives public snapshots and named actions, with no general shell/filesystem bridge or authenticated daemon HTTP access. External web links and absolute paths go through validated native handlers; Markdown remains sanitized.

Native project selection validates the canonical directory and existing workspace ownership/write-permission rules. Choosing a project does not authorize commands or relax daemon tool approval. Quitting ends the UI host without killing daemon-owned work; closing on macOS hides the window. Daemon-owned turns and threads continue until they finish or are stopped. Electron/Playwright integration tests use private fixture data and ordinary browser automation; no production test endpoint or renderer-side privileged testing API is added.

**Trusted folders.** A project's instruction files (`DEMESNE.md`, `AGENTS.md`, `DESIGN.md`) and its `.demesne` folder (config, commands, skills) steer the agent. A folder you open yourself is trusted without asking when it has none of these, or when it is a git repository you have committed to. Otherwise, such as a fresh clone of someone else's repository with an `AGENTS.md`, the window asks once: "Do you trust the files in …?" with **Trust folder** and **Quit**. Trusting a folder covers its subfolders and is kept in `<data_dir>/trusted-workspaces.json`. Until a folder is trusted the daemon refuses to start chats there, and threads, agent chats and routines don't work in it. Removing a project from the sidebar takes its trust back (`POST /v1/trusted/forget`); `GET /v1/trusted` lists the folders. Trust is not a sandbox, and it doesn't change the chat's mode.

The bundled Chromium is updated only when Demesne's Electron version is. A release build updates itself from the latest GitHub release: it checks the download against the release's published SHA-256 checksum before swapping it in, and puts the old app back if the new one doesn't start. macOS releases are signed with a self-signed certificate, not Developer ID, and are not notarized. See [releases](docs/releases.md) and [macOS release signing](docs/macos-release-signing.md).

These are defense boundaries, not a promise that untrusted generated code is safe to execute. Review requested actions and keep grants specific to the intended work.

## Reporting a vulnerability

Use the repository’s [private security advisory form](https://github.com/Shingi-Michael/demesne-cli/security/advisories/new), rather than a public issue. Include the impact, minimal reproduction, affected commit/version, platform and configuration. Remove tokens and private project contents from logs before sharing them.

Only the latest maintained code receives security fixes during pre-1.0 development. Coordinate disclosure privately; acknowledgement and release timing depend on investigation and severity.
