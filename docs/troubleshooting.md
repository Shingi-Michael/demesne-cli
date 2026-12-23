# Troubleshooting

[Documentation index](README.md) · [Configuration](configuration.md) · [Desktop app](desktop.md)

## Start with the running state

`/status` and `/context` show the active provider, model, context and output limits; the model picker lists what the daemon discovered. Configuration on disk is not proof that an existing process loaded it. Avoid sharing bearer tokens, credential files or unsanitized project logs.

## Rebuilds and running processes

```sh
bun install --frozen-lockfile
bun run build:desktop
```

`bun run build:desktop` builds the app with its own daemon and desktop host. Close the window and reopen it to load a rebuilt interface. A daemon restart alone does not refresh the UI. Conversely, closing the window does not stop daemon-owned work. A system service/launch agent may relaunch its configured binary; inspect that service’s executable path if the old version immediately returns.

## The app doesn't open

On macOS, move `Demesne.app` to `/Applications` or `~/Applications`. If macOS says it can't verify the app, open **System Settings › Privacy & Security** and choose **Open Anyway** once, or clear the download quarantine flag (`xattr -dr com.apple.quarantine ~/Applications/Demesne.app`); releases aren't notarized yet ([why](macos-release-signing.md)). On Windows, if SmartScreen says it protected your PC, choose **More info › Run anyway**. From a checkout, `bun run desktop` builds and opens it. On Linux the window needs a desktop session; see [desktop prerequisites](desktop.md#prerequisites).

## When Demesne crashes

When something stops on its own, not by a quit, Demesne adds an entry to **`~/.demesne/crashes.log`** (`%USERPROFILE%\.demesne\crashes.log` on Windows, or `crashes.log` in your `data_dir`). The desktop app writes one for an uncaught error, a window page or helper process that dies, and the backend exiting with an error, along with the last 40 lines it printed. The daemon writes one for an error nothing caught before it exits. Each entry starts with a line of its own:

```text
=== 2026-12-22T17:40:00.000Z · desktop · backend exited (SIGKILL)
Demesne 0.10.26 · darwin arm64 · 24.2.0
The backend's last lines:
…
```

Nothing is sent anywhere. Things that look like keys and tokens are replaced with `[hidden]` before they are written, but read an entry before you share it, since a stack can name your folders. To report a crash, open an issue with the newest entry (from its `===` line to the next one) and what you were doing. Past 1 MB the log moves to `crashes.log.1`. A native crash also leaves a minidump in the app's Crashpad folder (on macOS `~/Library/Application Support/Demesne/Crashpad`); attach it only if asked. `desktop.log` (on macOS in `~/Library/Logs/Demesne`) and `~/.demesne/daemon.log` hold the ordinary running notes.

## ChatGPT sign-in or incomplete tool calls

Sign in under **Settings › Models and agents** and check the account's model catalog. In-app sign-in reloads providers automatically, and so does saving the config file by hand ([apply changes](configuration.md#apply-changes)). Model availability and supported reasoning levels come from the signed-in account. A separate image backend is still required for generation.

The Responses adapter retains completed output items from streaming events when the terminal response contains an empty output array. It requires a completed response before executing tool calls. Actual truncation, malformed arguments or a failed/incomplete response remain failures; silently executing partial JSON would be incorrect. Update an older daemon before diagnosing repeated incomplete-call errors. Inspect the recorded failure and output allowance; do not assume every incomplete response is an auth error.

## Codex bills credits, or says the plan's limit is reached

Turns are billed to the Codex plan only through the **Codex** provider (`auth = "codex"`, models `codex/…`). The **ChatGPT** provider is metered as credits on the same account, so a turn that spent credits ran on ChatGPT: make Codex primary under Settings › Models and agents, or set `[provider]` to `auth = "codex"`, and sign out of ChatGPT if nothing else should reach it. "Usage limit reached" means the plan's 5-hour or weekly window is full; Demesne waits for you rather than switching billing. "This ChatGPT plan does not include Codex" means the signed-in account has no Codex plan. A sign-in that fails with "port 1455 is in use" has another app's listener on that port (the Codex app, for instance); quit it and try again.

If the picker stays stale after signing in, close it and open it again; its list comes from the daemon. An older daemon may require restarting after active work finishes. Build mode offers edit tools under Demesne's approval policy; Plan mode remains read only. Switching provider does not change filesystem permissions.

## Qwen thinking for too long or subagents waiting

Three agent tasks do not imply three simultaneous GPU executions. Check `providerInferenceSlots` and the server’s actual parallel capacity. Both sides must agree; see [subagents and concurrency](subagents.md).

Lower reasoning effort when supported, and inspect whether time is spent queued, generating reasoning, running tools or awaiting approval. Output capacity, server reasoning budget and context capacity are distinct. Raising all of them increases resource pressure and is not a general performance fix.

Do not load a second model process just to review a busy worker. The scheduler supports sharing one model server across chats, subagents and background work. The documented three-slot Qwen measurements cover a specific profile and short tests, not arbitrary long-context concurrency. If the PC becomes unresponsive, stop adding load and recover the host before further profiling.

## Breakage alerts

The daemon collects breakage signals without a model call: a check whose latest run failed, CI on the default branch that is red, and an open pull request with failing CI. The first check is a baseline, so nothing alerts until something new breaks. After a turn finishes the host checks again, then every couple of minutes locally and every five minutes for GitHub.

**Not now** clears the current alert. **Never for this** records a veto for that alert's title in `<data_dir>/breakage-vetoes.json`; the host reads that file when it starts and checks for new signals, so a vetoed alert stays quiet after a restart too. Remove its line from that file to allow it again.

## Checks or file views seem stale

Historical changes are immutable evidence; Files shows the current workspace. Use the Files **Reload** action after its external-change notice. Verification fingerprints determine freshness; a formerly passing result may become outdated, and incomplete scans cannot certify freshness. Rerun the relevant check from Verification when appropriate.

## Images missing from Preview or model context

Supported inputs are static PNG, JPEG and WebP within ingestion limits. Check whether the image was ingested into this session and whether its content files still exist. Merely writing a path in prose does not create an artifact. A stored image does not mean the selected model can see it: vision hydration must be enabled. A picture a tool took shows on its step once the turn is done, and one you sent stays in your message. See [images](images.md).
