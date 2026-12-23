# Architecture and API map

[Documentation index](README.md) · [Configuration](configuration.md) · [Security](../SECURITY.md)

## Processes and ownership

```mermaid
flowchart LR
    Person[User] --> Page[Sandboxed Chromium renderer]
    Page <-->|named actions and public snapshots| Main[Electron main process]
    Main <-->|private process pipes| Host[Bun desktop host]
    Main --> Native[Project picker, clipboard and external opening]
    Host <-->|authenticated HTTP and SSE| Daemon[Local daemon]
    Daemon --> Store[(SQLite and artifact files)]
    Daemon --> Slots[Provider-specific schedulers]
    Slots --> Models[Local or hosted model providers]
    Daemon --> Tools[Workspace tools and approved commands]
    Daemon --> MCP[Configured MCP processes]
```

The [workspace host](../apps/desktop/workspace/host.ts) owns the authenticated client, local UI state, config writes, and browser opening; the [desktop host](../apps/desktop/host.ts) runs it beside the window. The web page has no Node API, daemon token, or unrestricted network access.

The [daemon](../apps/daemon/src/app.ts) owns turns, threads and background commands. Closing the UI does not stop daemon-owned coding work. The [store](../packages/storage/src/index.ts) marks interrupted daemon work on restart instead of replaying side effects.

## Desktop process boundary

The [Electron desktop app](desktop.md) displays the [workspace UI](../apps/desktop/workspace/README.md) in bundled Chromium. Its main process supplies native project selection, clipboard and external opening. The compiled Bun host owns the authenticated daemon client and local UI state. Public state and named actions cross private process pipes and a context-isolated preload bridge. IPC validates the main frame and local `demesne://app` origin. The sandboxed renderer has no Node integration or credentials; remote navigation, new windows and embedded webviews are denied.

Quitting ends its UI host; closing the window on macOS hides it. Daemon-owned turns and threads continue, and the project/session can be reopened. See the [desktop implementation](../apps/desktop/README.md#process-boundary).

## One coding turn

```mermaid
flowchart TD
    Request[Submit a workspace-bound turn] --> Plan[Assemble and budget context]
    Plan --> Acquire[Acquire this provider's slot]
    Acquire --> Stream[Stream reasoning, text, tool drafts and usage]
    Stream --> Complete{Provider response complete?}
    Complete -->|no| Failed[Save partial progress; fail or interrupt]
    Complete -->|yes| Calls{Tool calls?}
    Calls -->|no| Done[Complete the turn]
    Calls -->|yes| Release[Release the model slot]
    Release --> Permission{Permission required?}
    Permission -->|yes| Operator[Operator or matching saved grant]
    Permission -->|no| Execute[Execute bounded tools]
    Operator -->|allow| Execute
    Operator -->|deny| Result[Record denied result]
    Execute --> Result
    Result --> Plan
```

The [engine](../apps/daemon/src/engine.ts) executes tools only after validating response completion. Context compaction, tool allowances, and request timeouts remain separate controls. File evidence, approvals, check outcomes, and usage are journaled with their original turn attribution.

[Subagents](subagents.md) have separate transcripts and restricted tools. Their requests use the selected provider's scheduler. [Threads](threads.md) are separate chats, each in its own worktree and branch, that report back to the chat that started them.

## Providers and authentication

| Adapter | Transport | Credential source |
| --- | --- | --- |
| [OpenAI-compatible](../packages/providers/src/index.ts) | `/v1/models`, streamed Chat Completions | Optional provider API key |
| [ChatGPT](../packages/providers/src/chatgpt.ts) | Public `/v1/models` catalog and streamed `/v1/responses` (credits) | [Demesne's OAuth store](../packages/chatgpt-auth/src/index.ts) |
| [Codex](../packages/providers/src/chatgpt.ts) | Codex backend `models` catalog and streamed `responses` (the Codex plan); same adapter, Codex route | [Codex sign-in](../packages/codex-auth/src/index.ts) |
| [Anthropic](../packages/providers/src/anthropic.ts) | Anthropic Models API and streamed Messages | Anthropic API key ([guide](anthropic.md)) |
| [Agent tools](../apps/daemon/src/agent-cli.ts) | Claude Code, Codex and Antigravity run headless in the chat's folder ([guide](plan-models.md)) | The tool's own sign-in; Demesne never reads it |
| [OpenCode](../apps/daemon/src/opencode-cli.ts) | The `opencode` command ([guide](opencode.md)) | OpenCode's own sign-ins |

The Responses adapter retains completed output items, including encrypted reasoning, for stateless continuation. An empty terminal `response.output` does not discard previously completed stream items. Incomplete/conflicting calls remain errors. A provider change does not send another provider's opaque continuation state to it.

A [multi-provider processor](../apps/daemon/src/multi-provider-processor.ts) routes model IDs. Duplicate model IDs across providers are rejected as ambiguous. Inference settings are captured for a turn; model selection does not rewrite an already-running request.

### Direct ChatGPT tool flow

The [Responses adapter](../packages/providers/src/chatgpt.ts) sends model-visible history and Demesne's function definitions directly to the Responses API: the public route for ChatGPT, Codex's backend for Codex (system text goes as `instructions`, tools are plain functions, and the account header names the billed plan). It uses the selected account's OAuth token, `store: false` and streamed events. Demesne assembles context, validates response completion and executes tools through its existing workspace and approval policy. No external coding-agent process owns the conversation or executes native tools.

```mermaid
sequenceDiagram
    participant E as Demesne engine
    participant P as ChatGPT adapter
    participant O as OpenAI Responses API
    participant A as Demesne approvals
    participant T as Local workspace tools
    E->>P: Budgeted history and function definitions
    P->>O: POST /v1/responses with account token
    O-->>P: Text, reasoning and function-call events
    P-->>E: Stream deltas
    O-->>P: response.completed
    P-->>E: Validated complete tool calls
    E->>A: Check session policy and scoped grants
    A-->>E: Allow or deny
    alt Allowed
        E->>T: Execute call
        T-->>E: Tool result
    else Denied
        E->>E: Record denied tool result
    end
    E->>P: History and function-call results
    P->>O: Next Responses request
    O-->>P: Final answer and response.completed
    P-->>E: Complete turn
```

Function calls and results keep their original call IDs in subsequent requests. Denied calls produce tool results too, so the model can respond to the refusal. Completed output and opaque reasoning are retained with the local transcript for continuation, scoped to the matching account and model. Plan mode supplies inspection tools only; Build tools still pass through Demesne's permissions, including the session's auto-approve setting.

Only a completed response permits execution. Failed, incomplete or interrupted streams and malformed/conflicting calls remain failures. Account model discovery normally performs no inference; explicitly selecting Sol when it is missing from the catalog runs a small verification request before saving that choice. See [authentication](authentication.md#continue-with-chatgpt) for account access and plan usage.

## API map

All routes except `/healthz` and the computer-use bridge (`/v1/mcp/:token`, whose token is in the path) require the daemon bearer token; without it, `/healthz` answers only `{"status":"ok"}` (the model and build need the token). Every route is in one `fetch` handler in [app.ts](../apps/daemon/src/app.ts). This is a navigation map, not a replacement for the [typed client](../packages/client/src/index.ts) and [protocol types](../packages/protocol/src/index.ts). `:id` is a session id unless said otherwise.

| Surface | Routes |
| --- | --- |
| Health and capacity | `GET /healthz`, `GET /v1/status`, `GET /v1/runtime` ([runtime profiles](configuration.md#runtime-profiles)), `GET /v1/limits` (plan usage windows), `GET /v1/connectors`, `POST /v1/daemon/reload` |
| Models and providers | `GET /v1/models`, `GET /v1/models/scoreboard?days=&workspace=`, `POST /v1/model`, `GET/POST /v1/subagent-model` (model, or `often`), `POST /v1/providers/reload` |
| Sessions | `GET/POST /v1/sessions` (`?query=` searches, `?archived=1` lists archived chats), `GET /v1/search?query=` (the messages that hold the words, with the words around them), `GET /v1/sessions/cleanup`, `POST /v1/sessions/delete`, `GET /v1/sessions/prs`, `GET/PATCH/DELETE /v1/sessions/:id`, `POST /v1/sessions/:id/restore`, `GET /v1/sessions/:id/export`, `GET /v1/sessions/:id/cache`, `POST /v1/sessions/:id/keep` |
| Files and sources | `GET /v1/sessions/:id/files`, `/file?path=`, `/preview?path=`; `GET/POST /v1/sessions/:id/sources`, `DELETE /v1/sessions/:id/sources/:sourceId`, `GET /v1/sessions/:id/turns/:turnId/sources[/:docId/content]` |
| Turns and history | `POST /v1/sessions/:id/turns`, `/compact`, `/themefy`, `/undo`, `/steer`, `/again`, `/versions`, `/rewind`, `/rewind/redo`; `POST /v1/turns/:turnId/cancel`, `GET /v1/turns/:turnId/steps/:toolCallId` (what one finished step found); `GET /v1/sessions/:id/changes`, `/review`, `/replay` |
| Commands and sub-agents | `GET /v1/sessions/:id/commands`, `POST /v1/sessions/:id/commands/:commandId/stop` and `/rerun`, `POST /v1/sessions/:id/agents/stop` (a [background sub-agent](subagents.md#in-the-background)) |
| Live events | `GET /v1/events` with session and event cursor |
| Questions, permissions and trust | `POST /v1/questions/:id` ([questions](questions.md)), `POST /v1/permissions/:id`, `GET /v1/permissions/asks?workspace=`, `GET /v1/trusted`, `POST /v1/trusted/forget` |
| Images | `GET /v1/sessions/:id/input-capabilities`, `POST /v1/sessions/:id/attachments`, `GET /v1/sessions/:id/artifacts[/:artifactId[/content]]`, `POST /v1/sessions/:id/artifacts/import` ([images](images.md#http-contract)) |
| Breakage alerts | `POST /v1/breakage/alerts` ([breakage signals](../apps/daemon/src/breakage-signals.ts)) |
| Threads and hand-offs | `GET /v1/threads?from=`, `GET /v1/jobs/:id/changes`, `POST /v1/jobs/:id/apply`, `/pr`, `/discard`, `/start`, `/retry`, `GET/POST /v1/handoffs/:handoffId` |
| Memory | `GET /v1/memory`, `POST /v1/memory/edit`, `/forget` and `/put-back` ([memory](memory.md)) |
| Routines and assistant | `GET/POST /v1/routines` (`{text, workspace, assistant}`: one sentence, when then what), `POST /v1/routines/read` (`{text}`: how a sentence would be read), `PATCH/DELETE /v1/routines/:routineId` (`{on}` or `{text}`), `POST /v1/routines/:routineId/run` and `/restore`, kept in `routines.json` in the data directory; `GET/POST /v1/assistant` |
| Agents and Heartbeat | `GET/POST /v1/agent-choice`, `GET /v1/agents?workspace=`, `POST /v1/agents/open`, `GET /v1/heartbeat/agents` |
| Today | `GET /v1/socials` and the routes under it ([socials](socials.md#where-it-lives)) |
| Browser | `GET/POST /v1/browser/signins`, `POST /v1/browser/signins/remove`, `GET /v1/sessions/:id/browser/frame`, `POST /v1/sessions/:id/browser/take`, `/go`, `/input`, `/shield`, `/hand-back`, `GET /v1/sessions/:id/browser/history?q=` and `/replay?turn=` ([the model's browser](browser.md)) |
| Foundry | `GET/POST /v1/foundry`, `GET/PATCH/DELETE /v1/foundry/:artifactId`, `POST /v1/foundry/:artifactId/copy`, `GET/POST /v1/foundry/:artifactId/data`, `PUT /v1/foundry/:artifactId/notes`, `GET /v1/foundry/:artifactId/shots/:hash`, `POST /v1/foundry/:artifactId/ask`, `GET /v1/foundry-notes`, `GET /v1/foundry-search?q=`, `GET /v1/project-look?workspace=` |
| Themes | `GET/POST /v1/themes` |
| Computer use | `POST/DELETE /v1/mcp/:token`: the per-chat MCP bridge an agent tool reaches Demesne's computer tool through ([computer use](computer-use.md)) |

SSE clients resume from event cursors and use bounded replay to recover gaps. Filesystem operations resolve against the session's canonical workspace. Image bytes use [authenticated binary routes](images.md#http-contract), not event JSON.

## Storage and lifecycle

The default data directory is `~/.demesne`, overridden by `data_dir` or `DEMESNE_DATA_DIR`.

| Data | Owner/location |
| --- | --- |
| Sessions, events, tools, approvals, question progress/drafts, checkpoints, commands, artifact descriptors | Daemon SQLite database |
| Immutable image originals and previews | `artifacts/` beside the database |
| Daemon token, PID, log and lock | Data directory |
| ChatGPT tokens and issued registrations | `auth/chatgpt.json` |
| Codex tokens | `auth/codex.json` |
| Thread and worktree jobs | `worktree-jobs.json` |
| Breakage alert vetoes | `breakage-vetoes.json` |
| Trusted folders, agent on/off, agent tool sessions | `trusted-workspaces.json`, `agent-choice.json`, `agent-sessions.json` |
| The Today feed | `socials.json` |
| What the chats' browsers visited, for the address bar | `browser-history.json` |
| What Demesne learned about you | `memory/MEMORY.md`; each project's half is `.demesne/memory/MEMORY.md` in the project |
| Desktop project/session preferences | `desktop-ui.json` |

The desktop host exits cleanly on EOF or quit and disposes its client streams without stopping the daemon. See the [desktop implementation](../apps/desktop/README.md#process-boundary) and [troubleshooting](troubleshooting.md).
