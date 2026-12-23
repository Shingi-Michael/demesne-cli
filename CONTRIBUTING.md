# Contributing to Demesne

[Documentation index](docs/README.md) · [Architecture](docs/architecture.md) · [Security](SECURITY.md)

## Development setup

Use the Bun version pinned in [package.json](package.json):

```sh
bun install --frozen-lockfile
bun run typecheck
bun test
```

Run the daemon and the desktop window in separate terminals:

```sh
bun run daemon
```

```sh
bun run desktop
```

The desktop window needs [Electron and the platform dependencies](docs/desktop.md#prerequisites). With no provider configured the daemon has nothing to answer with, and Home asks you to connect something. Unit tests and desktop checks use deterministic/fake providers; normal verification does not need paid inference or a second local model process.

To build the app, with its own daemon and desktop host:

```sh
bun run build:desktop
```

Rebuilding does not replace an already-running daemon or desktop window. See [rebuilds and running processes](docs/troubleshooting.md#rebuilds-and-running-processes).

## Desktop development

The desktop window shows the interface in `apps/desktop/workspace` in a sandboxed Electron renderer.

Keep the authenticated daemon client and credentials in the backend. Native dialogs, clipboard operations, and external opening must pass through validated desktop commands. See the [desktop implementation guide](apps/desktop/README.md) for the process boundary and test commands.

## Repository map

| Location | Responsibility |
| --- | --- |
| `apps/daemon/` | HTTP API, coding turns, tools, approvals, scheduling, threads, breakage signals and artifact ingestion |
| `apps/desktop/` | Electron window, restricted native bridge, Bun host sidecar, desktop integration checks |
| `apps/desktop/workspace/` | The interface the window shows: renderer, authenticated host, state wire, Markdown |
| `packages/workbench/` | Conversation entries, history, diffs, tool previews and allow rules |
| `packages/setup/` | Host config, ChatGPT/Codex/OpenRouter sign-in, finding model servers on this computer, daemon control |
| `packages/protocol/` | API/event types and validation |
| `packages/skills/` | Task skills offered through `use_skill` |
| `packages/client/` | Typed authenticated HTTP/SSE client |
| `packages/config/` | TOML/environment loading, defaults and private config writes |
| `packages/providers/` | Chat Completions, ChatGPT/Codex Responses and Anthropic adapters |
| `packages/chatgpt-auth/` | Registration, OAuth callback, token verification, storage and refresh |
| `packages/codex-auth/` | Codex plan sign-in, token storage and refresh |
| `packages/storage/` | SQLite sessions, journal, checkpoints, artifacts and command records |
| `packages/brand/` | Themes and slash-command grammar |
| `packages/screen/` | Window capture on macOS, Windows and Linux, and the macOS and Windows helpers for computer use |
| `scripts/` | Build, desktop launch and checks, and deterministic provider utilities |

## Implementation conventions

- Keep protocol changes additive where possible. Bump `PROTOCOL_VERSION` for breaking changes, and update client/runtime validation together.
- Keep credentials, filesystem and authenticated daemon requests in the host/daemon. The sandboxed renderer receives public snapshots and sends named actions through the restricted desktop bridge.
- Prefer pure reducers/formatters and dependency injection for fetch, process spawning and clocks. Test boundaries rather than duplicating implementation details.
- Keep rendering tied to recorded facts. A proposal, successful tool result, historical check and fresh verification are different states.
- Do not silently broaden permissions, expose secrets, or treat host commands/MCP servers as sandboxed.
- Explain the user-visible effect and relevant tradeoffs. Add dependencies only when they solve a concrete need.
- Update the linked guide when changing commands, config, API contracts, UI behavior or operational limits. Label experiments and measured profiles with their scope and date.

## Verification

Run `bun run typecheck` and `bun test` before every code PR. CI (`.github/workflows/ci.yml`) runs the same typecheck and unit tests, plus the installer tests, on every pull request to `main` that changes more than docs. It does not run the desktop checks. On headless Linux run the desktop check with `bun scripts/prepare-desktop.ts && dbus-run-session -- xvfb-run -a bun run desktop:check`; that is not a GPU or Wayland test, and native macOS checks remain separate.

| Change | Additional relevant checks |
| --- | --- |
| Desktop UI/bridge/lifecycle | `bun run desktop:check`; Electron boundary tests and desktop bundle build |
| Interface behavior/layout | `bun test apps/desktop/workspace/test`; `bun run desktop:check` |
| Threads and breakage alerts | `bun test apps/daemon/test apps/desktop/workspace/test`; `bun run desktop:check` when their UI changes |
| Packaging | `bun run build:desktop` and `bun scripts/check-desktop-backend.ts` against the packaged daemon |
| Provider/auth/tool execution | Adapter, auth, engine and approval fixtures; never real credentials in test fixtures |
| Documentation only | Validate relative links/anchors, source names, script commands and config examples; preview diagrams |

Desktop check commands and output locations are documented in the [desktop implementation guide](apps/desktop/README.md#verification).

## Pull requests

Keep changes scoped. Lead the description with the concrete problem and resulting behavior, then list the checks actually run and any relevant limits. Do not claim a source-only check validated the installed build. Preserve unrelated local work, and do not stop a user’s active daemon just to run an isolated fixture.

A change people can see or use adds a line to `CHANGELOG.md` and an entry to [What's new](docs/releases.md#how-the-changelog-is-kept).
