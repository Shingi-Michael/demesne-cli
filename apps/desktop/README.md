# Demesne desktop

[Desktop user guide](../../docs/desktop.md) · [Architecture](../../docs/architecture.md) · [Contributing](../../CONTRIBUTING.md)

Electron displays the HTML/CSS/TypeScript interface in [`workspace/`](workspace/README.md) in bundled Chromium on macOS, Linux, and Windows. The main process starts the compiled Bun host over private JSON-line pipes. That host retains the authenticated daemon client, project/session preferences, provider setup, and local UI state. The independent daemon continues to own coding turns.

## Process boundary

The sandboxed renderer has no Node.js integration or credentials. Its context-isolated preload exposes only a named request function and four public event subscriptions. The main process validates IPC senders against the main frame and `demesne://app` origin, bounds requests, and implements folder selection, clipboard, validated external opening, menus, and persisted zoom. Remote navigation, new windows, embedded webviews, downloads, and permission requests are denied in the app's window. The browser a chat uses is a separate view with its own profile ([the model's own browser](../../docs/browser.md)). A restrictive CSP applies to packaged local assets; rendered Markdown remains sanitized.

`electron/backend.ts` manages host framing, response correlation, request deadlines, native action replies, failure recovery, and shutdown. Quitting closes the host's input pipe so its existing disposal logic shuts down cleanly. It never stops the daemon. Closing the window on macOS hides it; Dock activation brings it back. Closing on Linux/Windows quits.

## Run and package

Install Bun and Node.js (for packaging tools), then from the repository root:

```sh
bun install --frozen-lockfile
bun run desktop
bun run build:desktop
```

Preparation bundles renderer/main/preload code into `build/app`, compiles the Bun host and daemon into `build/backend`, and copies native image dependencies beside them. Electron Builder packages those backends outside ASAR under `resources/backend`. No Rust toolchain or system webview is required. The normal build packages only the current host platform and architecture, ensuring Bun and sharp match it.

The app command and package name are `demesne`; the daemon remains `demesned`. `demesne-host` is a private bundled helper, not another public command. App IDs and data locations are unchanged. Debian packages declare that they replace/conflict with the old `demesne-desktop` package; release builds temporarily retain old installer asset aliases and the private helper alias for in-place upgrades.

Outputs are under `apps/desktop/release`: `mac-arm64/Demesne.app` (or `mac/Demesne.app` on Intel), a Linux `.deb`, or a Windows NSIS installer. `--dir` builds an unpacked application. Local builds are signed ad hoc unless `DEMESNE_SIGN_IDENTITY` names a certificate; release builds use the Demesne self-signed certificate. See [macOS release signing](../../docs/macos-release-signing.md) and [releases](../../docs/releases.md).

## Verification

```sh
bun scripts/prepare-desktop.ts
bun test apps/desktop/test apps/desktop/workspace/test
DEMESNE_TEST_DESKTOP_HOST="$PWD/apps/desktop/build/backend/demesne-host" bun test apps/desktop/test/host.test.ts
bun scripts/check-desktop-backend.ts
bun run desktop:check
bun run build:desktop
```

On headless Linux run `dbus-run-session -- xvfb-run -a bun run desktop:check`. The Electron Playwright check creates private fixture configuration and a deterministic daemon; it never stops the user's daemon or uses a paid model. It verifies actual renderer isolation, approvals, edits and commands, Markdown/code/math, inline diffs, project/session restoration, and daemon work continuing after app exit. Screenshots and logs go to `test-results/desktop`.

Host tests additionally cover native reply correlation, malformed IPC, draft preservation and theme persistence. CI (`.github/workflows/ci.yml`) runs typecheck and unit tests on pull requests; it does not run the desktop checks, so run those locally. Every merge to `main` makes a release; see [releases](../../docs/releases.md). Window capture and computer use work on macOS and Windows; on Windows, `bun scripts/check-computer-windows.ts` checks them on a real PC. A release build updates itself (`electron/updater.ts`); there is no tray mode.
