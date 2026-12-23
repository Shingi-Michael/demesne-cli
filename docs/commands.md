# Commands and keyboard

[Documentation index](README.md) · [Configuration](configuration.md) · [Desktop app](desktop.md)

## Slash commands

These commands are handled by the interface host. The canonical grammar is in [the brand package](../packages/brand/src/index.ts), with dispatch in [host.ts](../apps/desktop/workspace/host.ts).

| Command | Action |
| --- | --- |
| `/new [title]` | Create a session |
| `/sessions [filter]` | Browse/search sessions |
| `/resume ID` (`/switch`) | Select a session |
| `/rename TITLE` | Rename the current session |
| `/delete` (`/archive`) | Archive, not erase, the session |
| `/cleanup` | Delete sessions for good: lists empty ones, quick questions that changed nothing, ones that never finished, archived ones, ones whose folder is gone, and ones unused for 30+ days, each with its reason. Sessions with no real work come ticked; Delete asks twice. The open session and running ones are never listed. Also in **Settings › Chats and data**. |
| `/model [ID]` | Select a model or open the picker |
| `/subagent [MODEL]` | Choose the subagent default; `same` uses the main model |
| `/providers` (`/login`, `/logout`) | List your providers to sign in to or out of each ([authentication](authentication.md#signing-in-and-out-in-the-app)) |
| `/theme [NAME]` | Change the interface theme |
| `/themefy [PREFERENCES]` | Design and apply a saved palette through an adaptive interview; `/themefy undo` restores the previous palette ([guide](themes.md)) |
| `/status`, `/context` | Session/model status and context budget |
| `/export [md|json]` | Export the transcript |
| `/foundry WHAT` | Make a mockup or page in this chat ([Foundry](foundry.md)) |
| `/race CHANGE` | Have every agent tool make the change and keep the best ([races](subagents.md#races-every-agent-the-best-kept)) |
| `/diff`, `/undo [PATH]` | Review or revert recorded changes |
| `/plan PROMPT` | Submit a read-only planning turn |
| `/compact [instructions]` | Summarize older context, retaining two recent turns |
| `/clear`, `/help` | Refresh the view or open help |
| `/exit` (`/quit`, `/leave`) | Close the interface |

There is no separate `/thinking` command. Settings and the model picker expose supported reasoning choices; left/right changes the highlighted model's level when the model filter is empty.

## Keyboard and focus

| Input | Current behavior |
| --- | --- |
| Enter / Shift+Enter | Send / newline. While a turn runs, Enter steers it: your words arrive after its next step |
| ⌘, (Ctrl+, elsewhere), or Tab on an empty composer | Settings |
| ⌘K (Ctrl+K elsewhere) | Search the sidebar's chats |
| ⌘N | New chat |
| ⌥Enter (Alt+Enter) while a turn runs | Keep the message for after this turn |
| ⌥M (Alt+M) in the composer | Next [mode](desktop.md#modes): Ask, Accept edits, Plan, Auto, Orchestrate |
| ⌥P (Alt+P) on Home | Where this chat lives |
| Esc | Close the current popup first; deny a waiting approval; otherwise arm turn cancellation |
| Esc twice within 1.5 seconds | Cancel an active turn when no popup consumes Escape |
| Ctrl+Q (⌘Q on macOS) | Close the window; daemon work continues |
| Ctrl+O (⌘O on macOS) | Open another project |
| Ctrl+G | Follow live output |
| Ctrl+Tab / Ctrl+Shift+Tab | Next / previous tab |
| ⌘1–⌘8, ⌘9 | Go to that tab, or the last one |
| ⌘T | New chat |
| ⌘W | Close the tab; its chat keeps working (⇧⌘W closes the window on macOS) |
| ⇧⌘T | Reopen the tab closed last, where it was |
| ⇧⌘A | Go to the chat that needs you |
| ↑ ↓ Home End, Delete | Move through the sidebar's chats, archive the focused one |
| ⌘Z outside a text field | Bring back the chat you just archived |
| ⌘= / ⌘- / ⌘0 | Zoom in, out, actual size |
| Double-click a tab or a chat's row | Rename the chat |
| `y`, `n`, `a`, `s` outside a text field | Allow once, deny, session grant, saved grant for an approval |

In text fields, ordinary editing applies. On Linux and Windows, ⌘ is Ctrl. See [input dispatch](../apps/desktop/workspace/live.ts).

## Custom commands and mentions

Markdown files in `~/.demesne/commands/` and `<workspace>/.demesne/commands/` become slash commands that send their text as a prompt. Project commands override user commands; built-ins cannot be replaced.

```markdown
---
description: Review a path
---
Review $ARGUMENTS and report concrete findings with file references.
```

Type `@` to select workspace files. File-viewer **Attach lines** inserts the loaded text and its path/range into the draft. Fenced code remains literal, including `@` characters. Mentions and file tools use the [sensitive-path policy](../SECURITY.md).
