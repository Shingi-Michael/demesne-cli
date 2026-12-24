# Desktop app

[Documentation index](README.md) · [Implementation](../apps/desktop/README.md) · [Configuration](configuration.md) · [Security](../SECURITY.md)

Demesne uses Electron and bundled Chromium on macOS, Linux and Windows. Its HTML/CSS/TypeScript interface covers conversations, diffs, checks, authentication, subagents and threads. The Bun daemon owns coding turns and session data.

## Prerequisites

For development, install [Bun 1.4.5](https://bun.sh) and Node.js 22 or newer for packaging tools. No Rust or system webview development libraries are needed. Build on the target operating system and architecture so the compiled Bun backends and native image codecs match the package.

On macOS, install Xcode command-line tools for packaging. Linux needs a graphical session and Chromium runtime libraries (GTK 3, NSS, ALSA, GBM). Windows packaging uses NSIS. Window capture and computer use work on macOS and Windows; on Linux window capture depends on the desktop ([images](images.md)) and there is no computer use.

## Run from source

```sh
bun install --frozen-lockfile
bun run desktop
```

The first time, Home asks what should answer you (see [The first run](#the-first-run)). Use **Open project** to select a folder. Your sessions and private `desktop-ui.json` preferences remain in the same daemon data directory.

## Build an app

```sh
bun run build:desktop
```

Outputs under `apps/desktop/release` are a macOS `.app`, Linux `.deb`, or Windows NSIS `.exe`. Use `bun run build:desktop -- --dir` for an unpacked package. The package includes Chromium, the Bun host and daemon, frontend assets and native image dependencies. End users do not need Bun, Node.js or Rust. Configured external tools and model servers remain separate dependencies.

Every merge to `main` makes a release with platform artifacts and checksums, including `demesne-linux-x64.tar.gz`, the unpacked Linux app with its icon that `install.sh` installs per user; see [releases](releases.md). `install.sh --source` builds this package from a clone instead; it needs git and Node.js 22+, and uses the Bun version the clone's `package.json` names, downloading it (checked against Bun's checksums) when that isn't the Bun on the machine. No GitHub login is needed. When `GH_TOKEN`, `GITHUB_TOKEN` or a logged-in `gh` is there the installer downloads through the GitHub API with it, which a private fork (`DEMESNE_REPO`) needs, and clones with it for `--source`. Keep the complete application together; copying a single executable loses required resources.

A release build updates itself. A minute after it starts, and every four hours after that, it looks for a newer release, downloads it in the background and checks it against the release's checksum. The new version goes in when you press **Restart** once it says the new version is ready, or the next time the app opens; if it doesn't start, the old app comes back. **Settings › General › Update Demesne by itself** turns this off. Builds from source are left alone.

macOS releases are signed with Demesne's own self-signed certificate so that Screen Recording and Accessibility permissions survive updates. They are not Developer ID signed or notarized yet, so macOS warns on first launch of a downloaded copy (the install script avoids this). The release workflow signs for Developer ID and notarizes as soon as the Apple account's secrets are added; see [macOS release signing](macos-release-signing.md).

## The first run

On a computer where nothing is connected yet, Home asks one thing: what should answer you. It looks at what the computer already has and offers each with one press:

- **OpenCode**, when installed, uses the models it is signed in to. Claude Code and Antigravity answer as agents instead ([Claude and Gemini](claude-and-gemini.md)).
- **Codex** uses your ChatGPT plan after one browser sign-in of Demesne's own. Demesne never reads another application's credentials.
- **Ollama**, **LM Studio** and **llama.cpp**, when running on this computer, need no key.

Below those are ChatGPT and OpenRouter by browser, and **An API key or your own server**, which opens **Settings › Models and agents**. A server on your own machines needs no key there either. The first thing you connect is ready at once, with no restart. Then Home has its usual composer, and a row to open a project until you have one.

Implementation: [first-run.ts](../apps/desktop/workspace/first-run.ts), [compatible-settings.ts](../apps/desktop/workspace/compatible-settings.ts), `NothingConnected` in [processor.ts](../apps/daemon/src/processor.ts). Read more: [designing empty states](https://www.nngroup.com/articles/empty-state-interface-design/), [why a first run should be short](https://www.nngroup.com/articles/onboarding-tutorials/).

## Closing the app and stopping work

On macOS the window's close button hides it; click the Dock icon to return. Quit exits the app and its UI host. On Linux and Windows, closing the window quits. Daemon-owned turns and threads continue after app exit. Use Esc twice or the stop square to cancel a turn. Stopping the daemon is a separate operation.

The last project and session are restored on launch. Missing or archived sessions open a new session instead.

## When the daemon stops

The daemon is the part that runs your chats. If it stops while the window is open (a crash, or something killed it), the window notices within about four seconds, starts it again and opens the same chat, with what you typed, the files on your next message and any queued message back in the composer.

- **One silver pill at the foot of the sidebar says so** (pass 296 A). "Starting Demesne again" while it is brought back; usually it is back before you would read it, so nothing shows at all. "Demesne stopped", with **Start**, only when it wasn't started for you (`auto_start = "never"`) or starting it didn't work. "Waiting for Demesne" when it can't be started from here: it runs on another computer, or a scheduled task owns it. Rest on the pill for the reason. The pill holds still, stays until that is over, and the window keeps trying meanwhile.
- **You can keep writing.** A message you send meanwhile stands above the composer with "sends when Demesne is back", and goes once, by itself. Click it to change it. If the daemon had already taken it before it died, it is not sent twice. What you type after it stays in the composer.

`bun scripts/check-daemon-back.ts` kills the daemon and checks all of this. Read more: [Crash-only software (Candea and Fox)](https://www.usenix.org/conference/hotos-ix/crash-only-software), [Timeouts, retries and backoff with jitter, AWS](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter), [Making retries safe with idempotent APIs, AWS](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/) (why a message must not go twice), [Offline UX design guidelines, web.dev](https://web.dev/articles/offline-ux-design-guidelines) (say what state the app is in, and let people keep working), [Error message guidelines, NN/g](https://www.nngroup.com/articles/error-message-guidelines/) (plain words, close to where it matters, with the way out).

The starting and error screens wear the light or dark the app last had, and an error says the reason in plain words.

## Verification

See the [implementation guide](../apps/desktop/README.md#verification). Electron lifecycle checks exercise the real Chromium renderer with a disposable workspace and deterministic model, including approvals, edits, persisted sessions and background work. No personal credentials or production test endpoint are used. Tests run on Linux for every pull request, and each release is built on macOS, Linux and Windows machines. The window itself is checked by hand on macOS and Windows, and a virtual display says nothing about speed on a real GPU.

## Foundry in a conversation

Ask for a mockup, interactive page, graphic or document in any chat, or use `/foundry` followed by what you want to make. This works in a project and in **Just a chat**. You don't have to name Foundry: the model goes by what the best answer is, not by your words, so "show me", "what would it look like" or "compare them" gets a page when the answer is something to look at, click or compare (a screen or layout, a flow, a chart, a small game or tool, two designs side by side). It makes the page in that turn rather than offering first. Code changes, fixes and questions answered in words get no page, and a mockup is never a file in your project unless you ask for one there. Plan mode makes pages too (they change no project files); routines and mail make one only when the task asks for it. `bun scripts/eval-foundry-inference.ts` scores this against your configured model on 30 requests; a turn that stops to ask you first, or is still reading when the eval's round cap ends it, is counted apart instead of as a miss. The chat shows a chip for what the turn made (a kind tile, the title, "Prototype · v2"); clicking it opens the Foundry page at that version. A finished mockup also leaves a card with a still picture under the answer. Nothing live runs inside the conversation.

Foundry opens on a front page: a card with a picture for everything made, a search over it all, and a row that starts a page, deck, doc, sheet, dashboard, diagram or whiteboard. A card opens the long page, which holds every version of every mockup, newest first, under the day it was made, each at real size. An opened mockup has one line at its foot: type what should change, pin notes to its parts, or move its sliders, and it goes as one message to the chat that made it. A mockup sits on the surface the model chose (a window, a browser, a phone, just the part, or a page) and plays its demo while it is on screen, with the words under it; moving into it stops the demo so you can use it. Each version shows its name, the chat it came from, the ask that made it, what it is, why it looks the way it does, and, once built, the pull request that built it. [Foundry](foundry.md) describes all of that, the design guide every page follows, and the critic that checks a page before you see it.

Revisions work like edits to a file: the model reads the artifact, then changes just the parts you asked about with `foundry_edit` (exact find and replace, each match required to be unique) and only rewrites the whole source when most of it changes. Every change names the version it was read from, so if another chat saved in the meantime the change is refused and the model reads the latest version first instead of overwriting it. The model fixing its own page in the same ask changes that version in place rather than adding another.

After each save of a page the model looks at what it made. The desktop app renders it off screen (no window, its own profile, the page under the same policy as on the Foundry page, motion settled) once, at 1280px wide (a phone screen at 390px instead), and the save's result carries what it measured and a picture: sideways scroll and what sticks out, text cut off or clipped, text over text, text below 3:1 contrast, uneven rows and gaps, images that didn't load, console errors, and the page's design numbers against their targets. The model critiques and fixes what is off with one `foundry_edit` and answers; the fix is looked at once more, and later saves in the same turn go without, so a page can't loop. Pages with controls are also clicked through once with `foundry_try`. You see none of these checks. When the daemon has no app to render with (a daemon run from source without `DEMESNE_ELECTRON`, or Linux with no display) pages save without the look; `DEMESNE_FOUNDRY_LOOK=0` turns it off. `xvfb-run -a bun scripts/check-foundry-look.ts` checks it against a page with known faults.

Foundry costs a chat little while it isn't in use: on a model with a small window its tools are found by tool search when a turn needs them (on a large one they are in the chat's cached start, see [Prompt caching](caching.md)), and once a turn that made or read a page is over, the page's source is left out of the history sent to the model (a one-line stub names the artifact instead). The artifact is stored, so the model reads it again with `foundry_read` when it needs the text.

Every page starts from the Foundry kit, served to its frame from inside the app: `foundry://kit/base.css` (Demesne's hand: Inter at 14px, one ink and its tints, hairlines, radii 8 and 12, light and dark from the system or `html[data-theme]`, plain elements styled plus a few classes such as `.card`, `.row`, `.grid`, `.pill`, `.tabs`), `foundry://kit/parts.js` (frames such as `<d-demesne>`, `<d-window>` and `<d-phone>`, and `<d-compare>` for options) and `foundry://kit/anime.js` (anime.js 4) when the page moves. The kit is the floor, not the ceiling. The kit's source is `apps/desktop/foundry-kit/`. A mockup of Demesne itself is drawn with the app's own markup and stylesheet (`foundry://kit/app.css`, the shipped styles fenced into the mockup's window), so it starts identical to the app; see [foundry.md](foundry.md).

Previews run in sandboxed frames. A page may load pinned libraries from cdnjs, jsdelivr and unpkg (an exact version such as `react@18.3.1`) and Google Fonts; every other request is blocked, so images are inline SVG or data URIs and nothing can phone home.

After building the app, run `bun scripts/check-foundry-chat.ts` to verify in-chat creation, the Foundry page, interaction, revisions and history replay in real Electron. Pass a packaged executable as the first argument to check an installed build.

## Commits and merges

In the chat trace, a failed file or Foundry edit and its retries share an expandable row. The row shows the latest outcome; expand it for earlier errors, the recorded change, or the Foundry page. A later edit after a successful save is a separate operation. Foundry comparison failures stay separate for each option.

When a chat successfully runs `git commit` or `git merge`, its step replays the repository's recent history across the full chat width in a subtle frame. The main line draws, commit nodes appear, branches unfold, and the new commit lands with a brief pulse. The tree uses Git's branch names, commit subjects, hashes and parent relationships; full names and messages wrap in expandable branch rows below the graph. Hash labels occupy a separate band above the paths and are spaced to avoid collisions. The result shows the actual committed diff (including merge changes), with up to 200 file paths in an expandable receipt and an explicit count for any omitted files. No files fly through the tree and no waiting state runs before success. Replay works by keyboard; resizing preserves open details, and history, reload and **Reduce motion** show the finished tree. Older saved steps use their available snapshot evidence. `bun scripts/check-repo-flow.ts` checks the real app, including label clearance throughout animation and resizing.

## Compacted conversation

After successful compaction, the conversation shows the saved summary in place of older turns. The retained recent turns and subsequent messages stay visible. Use **Expand full history** on the summary card to restore the complete chronological conversation, then **Collapse older conversation** to return to the summary. Expansion stays in effect during streaming updates; reopening a session or creating a new checkpoint starts collapsed. This changes only the view; the complete transcript remains saved. Failed or cancelled compaction does not create a new collapsed section.

## The window

The sidebar on the left has your projects and chats, the bar on top has the chats you have open, and the conversation is one column in the middle. A browser the chat is using, or a thread you opened from it, takes the other half of the window. Small cards on the right show what the chat is using, and go when it isn't.

### The sidebar

The left sidebar starts with **New chat** (⌘N) and **Search** (⌘K): Search is a row like New chat until you type into it, and the list narrows to matching chats and projects as you type; Escape clears it. Below them come **Pinned** chats, then one group per project, then **Chats** for chats with no folder. Each group heading is a row at chat size: a project shows a plain grey folder (or the project's own icon file when it has one), and Pinned and the date and status groups show their own mark. **Chats** is a small grey label like **Projects**, with no icon, and still folds its chats. Click the whole row to fold or unfold that group on its own; a group's chats hang from its heading on a thin guide, and the folds survive reopening the app. The project you are in starts open, other projects start folded, and switching to a project opens it. Drag a project name above or below another project to set your own order; the insertion line shows where it will land, and with a project name focused, Alt+↑ and Alt+↓ move it one position. Pointing at a project's line shows **+**, which starts a new chat in that project (switching to it), and Group and sort. Click a chat to switch directly to that conversation. Each project's line ends in its state: the face's ring shows when a chat asks you or one is working, a folded project says when one asks you or how many chats it holds, and the open project names its branch. Other agents working in a project (over Heartbeat) show as small marks on its line; see [Heartbeat](heartbeat.md#agents-nearby). A chat's threads hang under its row, each with its light and opening that thread's own chat. Each group shows six chats; **Show more** reveals the rest. ⌘O, or **Open a folder** under the composer, opens another folder.

### Group, sort and find old chats

Pointing at a group heading trades its count for **Group and sort** (⇅), which unfolds under the heading at reading size: group by **Project**, **Date** (Today, Yesterday, This week, This month, Earlier) or **Status** (Needs you, Working, Failed, New replies, Done), sort by **Recent** or **Name**, and **Archived chats** with how many there are. By date or status, each row names its project on the right. **Archived chats** opens **All chats** in place of the conversation, on its Archived tab; **Restore** on an archived chat puts it back in the list. Escape leaves the page.

### What's new

**What's new** lists every change you can see, newest first, each with a way to it: **Open** goes to its place, **Try it** starts a chat with the words ready for you to send, and **Read ↗** opens an article on the idea behind it. After an update the line above your name reads "What's new in" and the version until you look; a dot marks what you haven't opened. It is also under Settings › General › Updates. The entries are `apps/desktop/workspace/whats-new.ts`; a computer that never ran Demesne starts with none of them new. The idea is a [changelog kept for people](https://keepachangelog.com/en/2.0.0/).

### All chats

**All chats** (Settings › Chats and data › All conversations, or the archive at the foot of the list) shows every chat by day, with one line on what it waits for, does, or was last asked. Its field searches what was said in every chat that isn't archived, by you or by the model, not only the titles, and matches the last word while you type it. A result opens the chat at that message with the words marked for a few seconds. The search runs on this computer, over the [full-text index](https://sqlite.org/fts5.html) the daemon keeps beside the messages.

### A chat's row

A quiet chat's row is only its title; one with something to say ends in its word (working, asks you, finished, failed, back now), and a long title fades out at its end. Rest on a chat for a card with its time, branch, folder, last changes and last line. Pointing at a chat shows **Pin** and **Archive** at the end of its row; right-click it for Open, Rename, Pin, **Bring it back later**, Archive and Delete. A pinned chat moves to **Pinned** at the top, whichever project it is in, and the daemon keeps the pin. Archive takes the chat off the list at once; ⌘Z brings it back within a few seconds, and after that it is under **Archived**. Double-click a title to rename it. Arrow keys, Home and End move among visible chats; Delete or Backspace archives the focused one. Chat marks show waiting for approval or an answer, work in progress, a new reply, or failure; a pinned chat with nothing to show carries a pin. Thread chats sit under their orchestrator's row with their light; the card names their branch.

### Today

**Today**, above Scheduled, is a plain record of the day across every chat, thread and routine: what waits on you, what merged, what was worked on, what ran on its own and what Demesne learned. Each row opens its chat, **‹** goes back a day, and **Copy as a note** gives the day as text. It makes no model calls ([more](today.md)).

### Scheduled

**Scheduled**, under Search, opens a page in place of the conversation for chats that start on their own, and what came back. A routine is one sentence, when and then what: "Every weekday at 8:30, summarize what changed in the project overnight", "Fridays at 5, tidy merged branches", "Tomorrow at 3, check the deploy". Write it in the box at the top; as you write, the line under the box says how it is read ("Weekdays, every 2 hours, 9 am to 5 pm · first run today at 11:00 am · a chat in shop"), and Enter keeps it.

| When | For example |
| --- | --- |
| On days | "Every Monday, Wednesday and Friday at 9", "Monday to Friday at half past 8", "Every day except Sunday at noon", "Every weekday morning" |
| Two or more times a day | "Every weekday at 9 and 17:00", "Twice a day" |
| Every few hours | "Every 2 hours on weekdays from 9 to 5", "Every 30 minutes" (15 minutes is the shortest) |
| Once a month | "On the 1st of each month at 9", "The first Monday of the month at 10", "The last day of the month at 5pm" |
| Just once | "Tomorrow at 3", "In 2 hours", "Next Friday at 9", "On Dec 24 at 15:00", "Tonight" |

When can come first or last. What a routine can't keep (every other week, once a year) is refused in plain words, never run at some other time. At its time the daemon opens a chat in the project you wrote it in (or a plain chat, from a plain chat), with the what as the first message, whether or not a window is open. One that runs several times a day keeps that day's runs in one chat, and a run waits until the one before it is done. A project's routine runs on Auto, since nobody is there to approve; pushing and publishing still wait for you. A time missed while the computer slept still runs when it wakes, within 12 hours; one that was to run only once and missed it says so.

Each row shows the routine's last answer in a line and when it runs next. One that waits for you (amber) comes first, then one that stopped (red) with the reason. Click a row to open it in place: change its sentence (Enter keeps it, Esc puts it back), see what the last runs said and open their chats, **Run now**, **Turn off** or **Delete**, which you can undo. Chats can do the same with the `routine` tool. `xvfb-run -a bun scripts/check-scheduled.ts` checks the page in the real app. Read more: [Forgiving format, UI Patterns](https://ui-patterns.com/patterns/ForgivingFormat) (write it your way), [Duckling](https://github.com/facebook/duckling) (how a parser reads dates and times people write), [Distributed periodic scheduling, Google SRE](https://sre.google/sre-book/distributed-periodic-scheduling/) (what to do about a missed or a double run), [Visibility of system status, Nielsen Norman Group](https://www.nngroup.com/articles/visibility-system-status/).

### Customize

**Customize**, at the sidebar's foot, gathers what shapes how Demesne works in the project: its instructions file (`DEMESNE.md`, or `AGENTS.md`), its skills (`.demesne/skills`), its commands (`.demesne/commands`), yours from `~/.demesne` marked *yours, every project*, and the connectors with their state. **Edit** unfolds a file under its row; ⌘↵ or **Save** writes it where it lives, and the next turn reads it. **Write it** starts an instructions file when there is none. Type a name in the line under Skills or Commands and press Enter to start a new one from a short template. **Run** puts the command in the composer. In a plain chat the page shows only your own files. Customize edits nothing else: only those Markdown files, never through a symlink.

### The sidebar's foot

The sidebar's foot names you and what pays for the models (your Codex plan, ChatGPT credits, or the provider), then **Customize**, a sun or moon that swaps between your last light and dark themes, and **Settings** (⌘,).

### Tabs

The top bar holds your open chats as tabs. Opening a chat (from the sidebar, a link or ⌘T for a new one) gives it a tab next to the one you were on; Settings, Scheduled, Customize, Foundry, Home and the assistant show as the one tab you're on until you leave them. Each tab carries its chat's sidebar dot (amber when it needs you, breathing while it works, blue for a reply you haven't seen), and the open tab's tooltip says what it is doing. Pointing at another tab shows its glance. When a chat elsewhere needs you, an amber "*title* needs you" line on the bar takes you there (⇧⌘A). A thread's own chat is a tab like any other, with a light showing how the thread stands. Closing a tab (×, a middle click or ⌘W) only takes it off the bar: the chat keeps working and stays in the sidebar, and ⇧⌘T reopens it where it was. Drag a tab to move it, and double-click its title to rename the chat. When there are more tabs than fit, they scroll, and a chip says how many are out of sight. Ctrl+Tab and Ctrl+Shift+Tab step through them, and ⌘1 to ⌘9 go to one. The tabs are remembered between launches.

### The folded sidebar

The toolbar toggle folds the sidebar into a 60px rail (New chat, Search, Today, Scheduled, Foundry, open chats with a dot when one works or needs you, and Settings) and remembers the preference. Settings keeps its list of pages in the sidebar, so a folded one opens while Settings is open and folds again after it.

### Notifications

The Dock icon counts the chats that need you, so it shows from any app. Native system notifications on Linux, macOS and Windows say when a chat waits on your approval or answer, finishes, or stops with an error. They appear only while the app is out of focus; clicking one restores the window and opens that chat. **Settings › General › Tell me when** has a switch for each kind, all on by default; saved choices are preserved. The app must remain running (minimized or hidden is fine), and your OS must allow notifications for Demesne. Linux also needs a desktop notification service; Windows toasts use the installed app's identity.

### Home

A new chat opens with the weekday and a local-time greeting such as “Good evening, Mike”. The name comes from git’s `user.name` and is omitted when unavailable. Below the greeting are one short paragraph of what happened while you were away, and the composer. The paragraph is written from the app's own state, at most three sentences, what needs you first: a chat waiting on your yes (and what for) or with a question, other chats still working, a routine that ran, and how often it asked you this week. "Since you left" counts from the last time the window was in front of you. Each underlined phrase opens its thing right under the paragraph: a waiting chat's phrase unfolds its approval (**Allow**, **Always**, **Deny**, or **Open chat ›**) so you can answer it without leaving Home, while a routine's title opens its chat. The underline's colour says the kind: amber waits on you, blue is going on now. **Pick up** under it goes back to the chat you were last in and quotes the last thing you asked there. A model whose provider gives no name reads in words ("qwen3.8-27b" as "Qwen3.8 27B").

### A conversation

A conversation reads as one column. Your ask is a bubble on the right with its time under it. A turn shows its steps as one quiet line each on a thin guide (an icon, the verb, the target in monospace, and what came of it on the right); an edit's row unfolds its diff in place and a command's row unfolds its output. When a background command serves a page on this machine (it prints an address such as `http://localhost:5173/`), its row reads **Serving** with the address, and the live page unfolds under it: **Desktop** or **Phone** width, **Reload**, **Output** to see the command's log instead, and **Open ↗** for your browser. The preview loads only localhost addresses, and the page can't open windows or navigate the app. The answer sits beside a small **d.** mark, and the receipt under it says the model, the time, the speed, how many files changed, whether the checks passed and how many steps there were, with **Copy** and **Undo changes**. The last answer also has **Ask again** when it changed no files, on the same model or the one now in the composer, and ‹ › step between the answers. **Rewind to here** on a step puts the files and the chat back to just after it. Click **N files changed** in the receipt, or type `/diff`, to unfold every file the turn changed under the answer. Click any line to leave a note under it (Enter keeps it, Esc drops it); the composer shows how many notes are waiting, and your next message sends them first, one line per note, followed by anything you typed. A message can be only notes. A permission is one amber row above the composer: **Allow ↵**, **Always** and **Deny Esc**, with **diff** to unfold an edit; typing in the composer says what to do instead.

When something breaks in the project (a check that starts failing, CI on the default branch turning red, or failing CI on an open pull request), a pill says so with **Show**; it opens a small sheet under the right end of the top bar listing the signals, their exit codes and when they ran, with **Not now** and **Never for this**. The sheet's chevron folds the rows away again.

### Icons in a chat

Chat icons are one set drawn for Demesne on a 16px grid with a 1.5px line (`apps/desktop/workspace/chat-icons.ts`). A closed shape carries a faint fill of its own colour. A step's icon takes the colour of its kind: read blue, search violet, edit amber, run green, list teal, a question pink. Buttons and cards keep grey icons. An agent's step shows the agent's face (the d. mark, or the agent tool's own face), never a symbol. Code blocks copy with an icon that turns into a tick, folds use a chevron, and send is an arrow up.

### Settings

Settings (⌘,) is a page in place of the conversation, and the sidebar becomes its list while it is open: **Back to chats**, a search, then seven pages in one plain list. **General**: anything that needs you at the top (a restart waiting, a server that didn't start, a plan close to its limit, only when there is one), then open on Home or the last chat, *Tell me when* (a switch per kind of notification), keep the computer awake while a turn or check runs, update Demesne by itself, and the shortcuts you use most with **Show** for all of them. **Appearance** (the theme, glass, ink, the activity border, text size; **Make one…** starts `/themefy`). **Models and agents**: what you're signed in to, API keys, browser sign-ins and model servers, then the agent tools on this computer (each on or off, the model each runs on) and under *Side work* the model subagents run on. **Permissions** (this chat's mode; every rule it learned from Always, each with × to ask again; how often it asked this week). **Memory** (what Demesne remembers about you and each project). **Connections**: each MCP server with its state, the browser sign-ins brought in from your other browsers, and Heartbeat. **Chats and data**: the last 30 days by model (turns, how many finished, speed; your plan), all your chats, cleanup, archived chats with Restore, the daemon with **Restart**, where data and settings live, the image model, and a turn's limits on model rounds and tool calls. Every old section name still opens the page it joined. The chat's model is picked in the composer, not in Settings. Each row is a title, one quiet line and its control: a switch, segments, a word that unfolds its choices under the row, a typed number (Enter or leaving the field saves it), or a link. Changes go to `~/.demesne/config.toml`; the ones the daemon reads only when it starts say so until you restart it, which waits until nothing is working. Typing in the search looks through every section and marks the words; Esc clears it, and Esc again (or Back to chats) closes Settings. ↑↓ step through the sections while no field has the keyboard.

### Steps

A finished step opens in place: click its row and what it found unfolds under it, a file with its line numbers, a search with the words it matched marked, a folder's files, a git diff, or the tests with what each failing one wanted and what it got. Click again to fold it. A step that failed says why on a quiet line under it, without a click ("There's no file called discount.ts in src/checkout."). The chat keeps only each step's name and outcome; the rest is read from this computer when you open it. ([Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) is the idea: the short answer first, the detail one click away.)

A command too long for one line is written out whole before you allow it, one command per line, above the composer, on Home and beside a thread. Demesne breaks it at `&&`, `||` and `;` ([how a shell reads a list of commands](https://www.gnu.org/software/bash/manual/html_node/Lists.html)) and never rewords it; paste one into [explainshell](https://explainshell.com) to learn what each part does. A notification can't show all of a long command, so it offers only **Deny**; allow it in the chat.

### The cards on the right

On a wide window, small cards sit to the right of the conversation, each one quiet line that unfolds when you point at it and stays open after a click. The first says where the chat works: the computer, the branch with how far it is from its upstream and what isn't committed, and the model. The others show only while the chat uses them: **Sources** (files and links you keep with the chat), **Context** once the chat or your plan is half used, **Changes** (the files this chat changed that aren't committed yet, with **Commit & PR**), **Agents** (another agent working in the same project), **Preview** (what a running command serves), **Connectors** the chat called, routines it made, and the pictures and files it shows you. A chat that uses none of them keeps the full width.

### The composer

The composer is one box for what you type, with a faint ↵ in its corner that brightens once there is something to send. While a turn runs it is **Stop**; ↵ steers the turn (your words arrive after its next step) and ⌥↵ keeps the message for after it. Type `/` for [commands](commands.md) and `@` to mention files. In the same line, as plain words, are the chat's mode, the model with its thinking level, and how full the context is. On Home one more word says where the chat will live, a project or **Just a chat** (⌥P).

**Files and pictures** attach by **+**, by pasting them, or by dropping them anywhere on the window, up to six per message and 20 MB each. A picture shows as a thumbnail and reaches the model as an image when it can see ([images](images.md)); any other file shows as a chip with its kind and size. **Keep** on one puts it in the chat's Sources.

**The model picker** opens from the model's name: a search over every provider at once, the model you are on and the ones you use most with numbers to pick them, one row per tool or provider that opens in place, then **Thinking** for the model you point at, as a track with one stop per level. ←→ change the level, and clicking a stop switches to that model at that level. Thinking starts at medium where a model has it, until you pick a level.

**The context word** opens a card with what the chat holds (instructions, tools, your messages and replies, files and command output, what is kept free for the answer), about how many more turns fit, how much of it the provider read from its [cache](caching.md), and your plan's windows. **Compact now** shows once the chat is half full; `/compact` works at any size.

### Modes

The mode is one word under the box. Click it or press ⌥M (Alt+M) to step to the next one; it opens into all of them for a moment, the current one lit.

| Mode | What runs without asking |
|---|---|
| **Ask** | Reading. Every edit and command asks first. |
| **Accept edits** | File edits, new files and moves. Deletes and commands still ask. |
| **Plan** | Reading only. It proposes a plan and changes nothing. |
| **Auto** | Everything, including deletes, `git push` and pull requests. |
| **Orchestrate** | In a project: it plans and runs [threads](subagents.md), and never edits by itself. |

Each chat keeps its own mode, and **a new chat starts on Auto**. Switch it to Ask or Accept edits when you want to see each step first; what each mode does and doesn't protect you from is in [Security](../SECURITY.md#workspace-trust).

### How it looks

Surfaces are tones over the background, with hairlines where an edge is needed. Anything that appears, folds or moves eases in over a fraction of a second, and doesn't when your system asks for reduced motion. Inter and JetBrains Mono ship with the app: Inter for reading, monospace for code and diffs. Pick the look in **Settings › Appearance** ([themes](themes.md)). The rules behind it are in [Interface design](interface-design.md).
