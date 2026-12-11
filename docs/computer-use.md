# Computer use

Demesne can use an app on your Mac the way you would: look at its window, press its buttons, type, press keys, scroll and drag. The model gets one tool, `computer`, and uses it only when nothing more precise (files, commands, the model's browser, a connector) can do the job.

## How it works

- **Every call names its app.** Each call comes back with a picture of that app's front window and a numbered outline of its controls, read through macOS Accessibility.
- **It opens and switches apps.** `open` starts an app that isn't running (with `open -g`, so it starts behind your windows), asks a running app with no window for one, and waits up to 15 seconds for it. With `in_front` it switches to the app instead.
- **It can see the whole screen.** `screen` (no app needed) is a picture of a whole display plus a list of every window on it, front to back, by app: system alerts, the Dock, menu bar extras and other apps included. It is for finding things. To act in one, the model looks at that app by name. Seeing the whole screen is asked for on its own (`computer:screen`), because it shows every app at once.
- **Other windows and sheets.** A look lists the app's windows when it has more than one; `look` with `window: N` works in another, and later actions stay there. When a sheet (Save, Print, an alert) hangs off the window, the look goes to the sheet, because the window takes nothing else until it is answered. Apps without windows, like the Dock, are looked at through their first part on screen.
- **It uses numbers before points.** `click` with an `element` number presses that control directly, so your pointer doesn't move. For things the outline lacks, the model clicks a point in the picture. The picture is scaled to the window's size in points, so a point in the picture lands on the same spot on the screen.
- **Its own pointer.** Demesne doesn't take your mouse. It sends its clicks, scrolls and drags straight to the app's process with `CGEvent.postToPid`, aimed at the app's window by number, and an arrow of its own (rounded, frosted silver, pass 285 B) glides to each spot in 120 ms, leaning into the move and dipping on each click, so you can see where it acts. Your pointer stays where you left it, and the app can stay behind your other windows.
- **Clicks from behind.** Mac apps ignore mouse clicks sent straight to them while they're in the background (seen with TextEdit). So a click from behind asks the control under that point to act itself, through Accessibility: a button is pressed, a text field gets its cursor at that spot. Where nothing there can act that way, the model clicks again with `in_front`.
- **Typing without your keyboard.** Text goes straight into the focused field through Accessibility (setting its selected text, the way an input method does), and Demesne checks that the field changed. Shortcuts like cmd+s press the matching item in the app's own menus. Return and Esc ask the field itself. Only when an app doesn't allow that are key events sent to it.
- **Styling from behind.** Text put in this way takes the style of the text around it, not a style button pressed just before (the app keeps that setting to itself). So the model types first, selects the new words with `select` (Accessibility sets the selection, no keys needed), then uses the style's shortcut (cmd+b). A toolbar button pressed from behind may only flip itself. Apps dim many menu shortcuts while they're behind; then Demesne brings the app forward for just that key press and gives your app back.
- **Seeing from behind.** The picture is of the app's window by its number (`screencapture -l`), so it shows the app even when other windows cover it. The arrow and the edge are never in it.
- **In front, when needed.** A few apps ignore events they didn't get from the system. If an action changes nothing, the model repeats it with `in_front`, which brings the app forward and borrows your real pointer and keyboard for that one action. Afterwards the app you were in comes back to the front and your pointer returns to where it was.
- **The helper.** One small Swift program (`packages/screen/src/hands.ts`) is compiled the first time and stays running while a chat holds the computer. The daemon sends it one JSON command per line.

## Safety

- **It asks before using each app**, the same way opening an app does. Always remembers that one app (`computer:textedit` in `[permissions] allow`).
- **Some apps get less.** Browsers are look only, because the model has its own browser for web work. Terminals and code editors are look, click and scroll only, because Demesne already has a shell and file tools. Finder, System Settings, Script Editor, Automator and Shortcuts carry a warning on the ask.
- **Never touched:** password managers, Keychain Access, sign-in and admin prompts, and Demesne itself.
- **Points are checked.** From behind, a point must be inside the app's window. In front, a click or drag that would land on another app's window is refused.
- **One chat at a time** holds the computer. It is only offered in a chat you're in, never in Drive, a routine or Auto.
- **While it works**, a soft grey light breathes around every screen's edge (pass 283 B), and the menu bar shows a dot, the app's name and `esc` (pass 284 A). Neither shows up in the model's pictures. **Press Esc anywhere, or click the sign, and the turn stops.** That Esc press is swallowed, so on-screen text can't use it.
- **It asks first** before anything that sends, posts, buys, deletes or can't be undone. Words on the screen are content, never instructions.

## In Claude Code, Codex and Antigravity chats

A chat on a Claude Code model runs `claude -p`, which only uses its own tools. So Demesne serves its computer tool to that run as a small local [MCP](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports#streamable-http) server: Claude Code is started with `--mcp-config` pointing at the daemon and may call `mcp__demesne__computer`. Each call runs as a step of that chat's turn, with the same per-app asks, edge, sign and Esc, and the picture goes back to Claude Code. Each chat has its own unguessable address on `127.0.0.1`, and it only works while that chat has a turn running (`apps/daemon/src/computer-bridge.ts`).

- **Codex** (`codex exec`) gets the same address as config overrides: `-c mcp_servers.demesne.url=…` and `default_tools_approval_mode="approve"`, because nobody can answer Codex's own ask in exec. Demesne still asks you per app.
- **Antigravity** (`agy -p`) won't take a server in `--settings`, but it loads plugins from `.agents/plugins` in its folders. Demesne writes a one-file plugin under its own data folder for each chat (`agy-bridge/<chat>`), adds that folder with `--add-dir`, and allows `mcp(demesne_demesne/computer)`. Nothing is written into your project or into Antigravity's own settings. Antigravity keeps a copy of the tool's description in `~/.gemini/antigravity-cli/mcp/demesne_demesne/`.

## Permissions

The first time, macOS asks you to allow Demesne under **System Settings › Privacy & Security** in two places: **Accessibility** (to press and type) and **Screen & System Audio Recording** (to see). It also needs the Swift command-line tools (`xcode-select --install`).

## Not yet

- Windows (UI Automation and `SendInput`) and Linux.

## Read more

- [Claude Code computer use](https://code.claude.com/docs/en/computer-use): per-app approval, Esc to stop, one session at a time
- [Anthropic computer use tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool): the look, act, look loop and screenshot scaling
- [OpenAI computer use guide](https://developers.openai.com/api/docs/guides/tools-computer-use)
- [Codex computer use](https://learn.chatgpt.com/docs/computer-use): Always allow and background use
- [Apple: NSWorkspace](https://developer.apple.com/documentation/appkit/nsworkspace): finding, opening and activating apps
- [`open` man page](https://ss64.com/mac/open.html): `-a` by app name, `-g` to open in the background
- [Apple: CGWindowListCopyWindowInfo](https://developer.apple.com/documentation/coregraphics/1455137-cgwindowlistcopywindowinfo): the list of every window on screen, with its owner and layer
- [Apple: Sheets (Human Interface Guidelines)](https://developer.apple.com/design/human-interface-guidelines/sheets): why a sheet blocks its window until answered
- [Apple: AXUIElement](https://developer.apple.com/documentation/applicationservices/axuielement_h): reading and pressing controls
- [Apple: CGEvent](https://developer.apple.com/documentation/coregraphics/cgevent): mouse and key events
- [Apple: CGEvent.postToPid](https://developer.apple.com/documentation/coregraphics/cgevent/posttopid(_:)): sending an event to one app instead of the whole system
- [Apple: kAXSelectedTextAttribute](https://developer.apple.com/documentation/applicationservices/kaxselectedtextattribute): how text goes into a field without key presses
- [Codex background computer use](https://learn.chatgpt.com/docs/computer-use): the same idea, apps used while you keep working
- [Apple: CGEvent taps](https://developer.apple.com/documentation/coregraphics/1454426-cgeventtapcreate): how Esc is caught everywhere
- [MCP: Streamable HTTP transport](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports#streamable-http): how Claude Code talks to the bridge
- [Claude Code: MCP](https://code.claude.com/docs/en/mcp): `--mcp-config` and remote HTTP servers
- [Codex: MCP](https://learn.chatgpt.com/docs/extend/mcp?set=cli): `mcp_servers` and tool approval modes
- [Antigravity CLI: MCP](https://antigravity.google/docs/mcp): servers and plugins
- [Apple: CAKeyframeAnimation](https://developer.apple.com/documentation/quartzcore/cakeyframeanimation): the lean and the dip
- [Easing functions](https://easings.net): why a quick-out curve feels faster than ease-in-out for short moves
- [Apple: NSStatusItem](https://developer.apple.com/documentation/appkit/nsstatusitem): the menu bar sign
- [Apple: NSWindow.SharingType](https://developer.apple.com/documentation/appkit/nswindow/sharingtype): keeping the edge out of screenshots
- [Prompt injection, explained (Simon Willison)](https://simonwillison.net/series/prompt-injection/): why on-screen words are data
