# Foundry

[Documentation index](README.md) · [Desktop guide](desktop.md)

Foundry is where the model shows you something: a mockup, a prototype, a chart, a deck, a document. You look at it at full size, say what should change, and the chat that made it draws the next version.

![An opened mockup in Foundry with its variants as tabs](assets/demesne-mockup.webp)

**Start here:** ask for something to look at in any chat ("show me two ways the checkout could look"), or type `/foundry` and what you want. Then open **Foundry** in the sidebar.

| To | Read |
| --- | --- |
| Find what was made | [A front page for everything made](#a-front-page-for-everything-made), [variants as tabs](#variants-as-tabs-every-one-explained), [every mockup says why](#every-mockup-says-why) |
| Change a mockup | [Say it while you look at it](#say-it-while-you-look-at-it), [pinned notes](#notes-pinned-where-you-point), [sliders](#knobs), [edit decks and docs in place](#edit-docs-and-decks-in-place), [compare two versions](#compare-two-versions) |
| Make other kinds | [Sheets](#sheets), [whiteboards](#whiteboards), [React, diagrams, code](#more-kinds-react-diagrams-code), [pages of several files](#a-page-made-of-several-files), [pictures](#pictures-in-a-mockup) |
| Make it look like yours | [The design guide](#the-design-guide), [your project's look](#your-projects-look), [taste that carries over](#taste-that-carries-over), [point at the real app](#point-at-the-real-app) |
| Explore wider | [A range of styles](#a-range-of-styles), [whole flows](#whole-flows), [every model draws it](#every-model-draws-it) |
| Take it out | [Save as the right file](#out-in-the-right-file), [share a link](#share-outside-demesne), [a measured hand-off](#a-measured-hand-off), [check the build against your pick](#it-checks-what-was-built-against-your-pick) |

The rest of this page is how each part works and where it lives in the code.

## The design guide

Every page the model designs follows a design guide. It has three layers, and a later one wins over an earlier one:

1. **Demesne's rules.** Sixteen numbered rules ([design-guide.ts](../apps/daemon/src/design-guide.ts)): a direction first, one focal point, type and space from the kit's scales, a small palette, an even layout, rows with hairlines, real content, a mockup that works at real size, two or three options with a pick, quiet motion, no stock AI looks, every state designed, and plain words (a button starts with a verb, an error says what happened, why and how to fix it). Plus how Demesne itself looks, for a mockup of Demesne.
2. **Your guide for every chat**: `~/.demesne/design.md`.
3. **The project's guide**: `.demesne/design.md` in the project (a `DESIGN.md` at its root is read when that file is missing).

Your files are plain Markdown, up to 8 KB each. Write them however you like; short rules work best:

```markdown
# Design guide

## Rules

- Blue stays the accent. Pink only marks where you are.
- A list always has hairline dividers in one rounded box.
- No menus and no side panels.
```

**Say a rule once and it is kept.** Tell a chat "never use purple" or "lists always get dividers" as a standing preference and the model saves it with the `remember` tool (`design: true`). It lands under `## Rules` in the project's guide, or in `~/.demesne/design.md` when the chat is outside a project, and holds from the next mockup on. It asks before writing, like any file change. A one-off ask about the page in front of you is not saved.

The guide reaches the model as its own numbered block in its instructions, from the moment the chat has Foundry's tools, with your rules marked as winning. It used to be one long paragraph inside the `foundry_save` tool's description, with nowhere for your rules to go. The tool's description now only says how the tool is called.

The ready kinds (deck, doc, dashboard) are drawn by Demesne from content, so the guide applies to pages the model designs itself: `html` and `svg`.

## It starts from what you have

A mockup of something that exists (your app, your site, Demesne itself) is drawn from the real thing, not from memory.

- Before the first save, the model looks: it captures the window, looks at your app while it runs (its local server or file, `look_at_page`), reads the project's real stylesheet and that screen's markup, opens the page in its browser, or uses a picture you attached.
- Every new mockup says what it started from (`why.starts_from`): the thing it looked at, or "new" when nothing like it exists yet. A page that draws Demesne can never call itself new.
- When it names something real and the chat has not looked at it, the save is refused once with how to look. If it truly cannot look (no window, no files), it says "could not look" and tells you so in its answer. Such a proposal cannot present an unverified tab as “Today”.
- The page shows your screen as it is today first ("Today"), then the change, so the change is the only difference. Today is the comparison and does not count as one of the three options.
- **Once per screen, then reuse.** A capture already in the chat is the screen, even after the app restarts. The model captures again only when you ask or after it changed what the window shows. In one turn, the same window with nothing changed since is not captured again (it is told to use the picture it has), and your windows are captured at most twice.

What counts as looking is kept per chat (`apps/daemon/src/foundry-seen.ts`, and the chat's own captures, `windowCaptures` in `packages/storage/src/index.ts`); the check is `checkStart` in `apps/daemon/src/foundry.ts`. The capture limits are in `apps/daemon/src/window-capture.ts`.

## It reviews what you have, and mocks the parts that matter

Ask Foundry to look at something that exists and show what needs work ("look at my settings page and show me what most needs a redesign", "what in the sidebar needs work?"), for your app, a website or a picture you attach. It reviews before it draws:

1. It starts from **a real picture** of it: a capture of the window (`capture_window`, with application Demesne for Demesne itself), the browser's picture of a web page, or a picture you attach. When none can be had, it asks you for a screenshot instead of drawing the screen from what it read. Before that, every real review read the source and drew "Today" again, and the redraw was never the screen you see (a light window for a dark one, an empty chat, no cards).
2. It goes through the screen in the order it critiques its own pages (first impression, usability, hierarchy, consistency, accessibility), rates each problem, and keeps **the two or three parts** that most need work, most important first (one only when nothing else comes close). A part is the smallest piece that holds the problem (a bar, a card, a row), never the whole page. A review saved with one part is asked once whether a second piece needs work as much. The sheet and its sections are written as plain markup, never built by a script, so Foundry can read the parts before it saves; a sheet built by a script is sent back saying so.
3. It saves **one mockup**, a review sheet. On top is that picture, your screen exactly as it is, with each part outlined in pink and numbered. Under it is each part alone, at its own size, with one line on what is wrong: **Today**, cut from the picture, then Foundry's pick (edged), then one or two other options, which are drawn. Nothing else on the screen is redrawn.
4. The chat answer names the parts in order, the pick for each and why. You answer there ("1 and 3 as picked, try 2 again").

When you name the piece yourself ("the top bar feels busy"), it skips the ranking and mocks that piece the same way.

Options are the rule everywhere: unless you ask for one exact thing ("make this button blue"), a design question gets two or three different directions and a pick.

How it is built:

- The sheet is a kit part, `<d-review>` (`apps/desktop/foundry-kit/parts.js`). The model writes the screen (`<section data-today><d-shot src="IMAGE_ID" marks="x,y,w,h | x,y,w,h"></d-shot></section>`) and the parts (`<section data-part="Top bar" why="…">` holding a `<d-compare recommended="…">` whose Today is `<d-shot src="IMAGE_ID" box="x,y,w,h">`). Foundry draws the outlines, the numbers, the names and the pick, so the model writes no headings or captions.
- `<d-shot>` shows a picture the chat has, by its image artifact id, at its own size in points (a 2x capture of a 1440 point window shows 1440 wide, never stretched). Boxes are in the picture's own pixels, which the capture's result states; `marks` boxes the parts for the outlines, `box` shows one piece with 8 points of room (`pad`). The window capture says its size in points beside its pixels (`apps/daemon/src/window-capture.ts`); a picture you attach without one is taken as 2x when it is wider than 2400 pixels.
- The picture is **kept with the mockup** (the `foundry_shots` table: the picture's record, its bytes stay in the artifact folder by hash), so the review outlives the chat it was made in. The app serves it to the mockup's frame at `foundry://shot/<mockup>/<picture>` (`apps/desktop/electron/main.ts`; the frame's policy allows pictures from inside the app and still none from the web), and Foundry's own look gets it in its job.
- A save checks every `<d-shot>`: the picture is one this chat has (or one the mockup already keeps), and every box lies inside it; a miss names the chat's pictures. Pictures you attach now reach the model with their image artifact id.
- `<d-crop to="#desktop-toolbar">` shows one piece of something bigger at its own size: its inside is laid out at full width and everything but the piece is cut away. A part of Demesne is the real window, cropped, with one change. Wide pieces stack; small ones sit side by side.
- A save is held to that shape (`reviewProblem` in `packages/protocol/src/foundry-stage.ts`): a real picture of the screen as it is today, every part marked on it, one to three parts, each with a why, a Today cut from the picture, two or three options and a pick. A review is always looked at first, is saved as one growing sheet, and is not asked for a demo.
- Foundry's own look does not judge a review sheet as a poster, and ignores what a crop cuts away.
- `xvfb-run -a bun scripts/check-foundry-review.ts` checks the sheet in the real app, from a picture of the app pasted into the chat; `apps/desktop/test/foundry-review.dom.test.ts` and `foundry-shot.dom.test.ts` check the kit parts in a browser (`DEMESNE_DOM_TESTS=1`). The quality eval sends its two review asks with a picture from `scripts/shoot-desktop.ts` (`--pictures`).
- Not yet: for Demesne itself the app could name where its pieces sit in the capture, so outlines never depend on the model's boxes. The daemon has no way to ask the running window today, so the model gives the boxes.
- Until pass 223 Foundry's instructions called changes to the project's own interface "code work", which steered it away from mocking your app. Showing how it could look is now Foundry's job; building it is code work.

Read about it: [how to conduct a heuristic evaluation](https://www.nngroup.com/articles/how-to-conduct-a-heuristic-evaluation/) (the method), [design critiques](https://www.nngroup.com/articles/design-critiques/) (feedback on the real work, not a description of it), [devicePixelRatio](https://developer.mozilla.org/en-US/docs/Web/API/Window/devicePixelRatio) (why a 2x capture has twice the pixels of its points), [severity ratings for usability problems](https://www.nngroup.com/articles/how-to-rate-the-severity-of-usability-problems/) (how the three parts are chosen), [parallel and iterative design](https://www.nngroup.com/articles/parallel-and-iterative-design/) (why several options beat polishing one).

## It checks what was built against your pick

When you pick an option and say "build it" (or "build B", or @ the mockup), the chat writes the code and, before it says done, looks at what it built next to what you picked. It works for whatever you are building:

1. **It looks at the result** the way it looks at anything it built: a web app or site through its local server or file (`look_at_page`), a desktop app, a phone app in its simulator or Demesne itself through its window (`capture_window`), or the browser's picture.
2. **It sees your pick beside it.** `foundry_built` without differences shows the model the option you picked, drawn by Foundry alone the way the long page stages it (`?stack=1&option=N`), next to its own picture of the build.
3. **It names what differs, at most three things,** biggest first, each boxed on its picture; smaller ones are only counted ("and 4 more"). Something meant to differ, like sample words or made-up numbers, is left out.
4. **It fixes them and looks again,** three looks at most in one turn. What it leaves different, it names and says why.
5. **Foundry keeps a "Built" record** beside the mockup ("Plans page, built"): your pick beside the real result with "matches your pick" or what still differs, and the first look with its rings and each difference marked fixed. Every look in one turn lands on the same record; a later build is its next version. Demesne writes the record from the looks, so `foundry_save` and `foundry_edit` refuse to change one, and it takes no notes. The chat ends with one chip: "Built like the mockup · matches".

When the result can't be seen (no server running, the app not open), the chat says what it could not look at instead of guessing. `foundry_read` of a mockup reminds the model to check a build this way, and the tool goes only to chats in a project, since it follows a build. The check is `scripts/check-foundry-built.ts` (a web app's plans page, built twice, in the real app).

Read about it: [Visual comparisons](https://playwright.dev/docs/test-snapshots) (Playwright docs: a test that compares a screen with a picture of how it should look), and [Design critiques](https://www.nngroup.com/articles/design-critiques/) (Nielsen Norman Group: feedback on the real work, not on what should have made it).

## A mockup of Demesne is drawn with Demesne's own styles

Foundry used to keep a small hand-made copy of the app for mockups of Demesne, and the copy drifted: it still listed Assistant and Customize, had no right cards, and drew the composer differently. Now there is no copy of the look.

- `<d-demesne>` draws the window with the app's own markup and loads the app's own stylesheet, `foundry://kit/app.css`. That file is made at build time from the four sheets the window loads (`ui.css`, `live.css`, `desktop.css`, `workspace.css`) by `apps/desktop/foundry-kit/scope-app.ts`.
- The app's rules assume they own the page, so they are fenced in: everything sits in `@scope (d-app)`, `html` becomes the scope's root and `body` a `<d-body>` inside it, viewport units and width queries become container units and container queries, and the whole sheet is one cascade layer.
- Because it is a layer, a mockup changes the app by its real names (`.sidebar-new{…}`, `#composer .composer-box{…}`) and always wins, without out-weighing the app's selectors.
- The kit's own styles (`base.css`) stop at the window, so nothing from the kit leaks into the app's look.
- Messages, the composer and cards the author writes (`<d-message>`, `<d-composer>`, `<d-card slot="cards">`) become the app's own turns, composer and right cards.
- `scripts/check-foundry-app.ts` opens the real app and the part on the same chat at the same size and fails when a piece of the window sits somewhere else, has other type or colours, is missing, or is invented. When the app's markup changes, bring `SHELL` in `apps/desktop/foundry-kit/parts.js` along and run it.

The window is glass over your desktop; in a mockup a still grey backdrop stands in for what is behind it.

## A front page for everything made

Foundry opens on a front page, the way Claude's own artifacts page does. Before it, Foundry was one long page of versions you mostly reached from the chat that made them: there was no search, nothing to pin, and no quick way to see what you had made across projects.

- **A card for each mockup**, from every project, newest first, with a picture of its newest version. The picture is the page itself, drawn small: a phone screen in a phone, a part as a part, the rest as a window. It loads only near the screen, takes no input, plays no demo and shows no scrollbars. A Markdown document shows its first lines. Under it are its name, its kind, its project, and when it last changed.
- **Search** at the top ("Search everything made"), or just start typing anywhere on the page. It reads names, descriptions, kinds, projects and chats as you type, and a moment later the words on each page too (the daemon's `searchFoundry`, which also reads the asks and whys).
- **All, This project, Pinned, Shared.** "This project" is the project this window is in. "Shared" lists the mockups shared to a link on your GitHub Pages (see Share outside Demesne below).
- **Pin.** Rest on a card and press its pin, or use the pin beside the name on its own page. Pinned mockups sit at the top, in the order you pinned them. Pins are kept in the app's settings folder (`foundry-pins.json`).
- **Make something new.** A row of kinds under the title: Page, Deck, Doc, Sheet, Dashboard, Diagram and Whiteboard. A press opens a new chat in the project this window is in, with its first words ready ("/foundry Make a deck about "), and the cursor after them. You finish the sentence and send it; nothing runs until you do.
- **A card opens the long page at that mockup**: every mockup made, by day, newest first, so a new one adds to the page and never replaces what is there; the one you opened is grown and scrolled to (open it full width, notes, compare, share). "← Foundry" goes back to the front page. A mockup's link in the chat opens the long page the same way.

The rail of ticks on the long page's edge is gone: the front page and its search are how you find a past mockup now.

Read about it: [Recognition rather than recall](https://www.nngroup.com/articles/recognition-and-recall/) (Nielsen Norman Group: why a picture of each thing beats remembering which chat made it), and [Cards](https://m3.material.io/components/cards/overview) (Material Design: when a grid of cards is the right way to show a collection).

## The design has the screen

Every mockup on the long page runs edge to edge across the window, with no box, border or margin around it; only its words keep a margin. The day is a quiet heading in the flow, not a band that sticks over the mockups. The opened mockup gets one calm 40 px canvas bar holding its back/close chevron, title, version ("v3 of 3"), centered variant tabs (when it has options) and **Open chat ↗**; the design starts right below it with no icon row or sliders crowding the top edge. What you asked, its description, why it looks so, and the rare tools (View source, Compare, Edit text, Present, Branch, Save copy, Share link) wait quietly below the design as plain words, above its walkthrough. While the long page shows, the sidebar folds to its slim strip, so the design is about 210 px wider (1386 px on a MacBook Air full screen). Leaving the page unfolds it again; if you fold or unfold the sidebar yourself meanwhile, yours stands. The fold is never saved. On the front page the cards grow to fill each row (four across at that width).

Read more: [Fitts's law](https://www.nngroup.com/articles/fitts-law/) (why the controls stay together on one line), [Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) (the story waits under the design), [Sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars) (Apple: hiding the sidebar to give content room), [grid-template-columns](https://developer.mozilla.org/en-US/docs/Web/CSS/grid-template-columns) (how the cards fill a row).

## It stays put, and loads as you come near

Every mockup is a real page in a frame of its own, and a frame that is made again starts over: it flashes white, forgets where it was scrolled and what you typed in it, and the page under it jumps. Foundry used to make every frame again whenever anything on the page changed, and to load every version ever made at once.

- **Nothing loads twice.** Opening a mockup, sending a note, pinning a card or a new version arriving draws the page around the mockups that are already there, and what you are looking at stays where it is (`drawKept` in [foundry-keep.ts](../apps/desktop/workspace/foundry-keep.ts)). A frame is moved to its new place alive, with `moveBefore`.
- **Only what is near loads.** An empty box of the same size stands in for a mockup until it is within about two screens of what you see ([foundry-near.ts](../apps/desktop/workspace/foundry-near.ts)). A frame's own `loading="lazy"` does nothing here: the browser only waits for web addresses, and mockups are read from the app. With 73 mockups in 255 versions, opening one went from 2.3 seconds and 255 loaded pages to 0.3 seconds and 3.
- **A newer version takes the open one's place.** While a mockup is open at its newest, the version your notes, its sliders or its chat bring back opens in its place, on the variant you were looking at. An older version you chose to look at, and a page you are editing, stay as they are.

`DEMESNE_DOM_TESTS=1 bun test apps/desktop/workspace/test/foundry-keep.dom.test.ts` checks it.

Read about it: [Element: moveBefore()](https://developer.mozilla.org/en-US/docs/Web/API/Element/moveBefore) (moving a frame without it starting over), [Intersection Observer](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API) (knowing what is near the screen without asking on every scroll), [Lazy loading](https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/Lazy_loading) (why not to load what nobody looks at yet).

## Sheets

A table people sort, type into and add up (samples, a budget, a list of records) is kind `sheet`. The model writes CSV, with the first row naming the columns and one row per record, and Demesne draws it ([foundry-more-kinds.ts](../apps/desktop/electron/foundry-more-kinds.ts), `sheetPage`):

- **Sort**: press a column's name to sort by it. Press again for the other way, and a third time to go back. Numbers sort as numbers, words as words.
- **Type**: every cell takes typing. Enter moves down a row. **Add a row** adds one at the end.
- **Add up**: a column whose filled cells are all numbers ($18, 1,200, 12%, (40) all count) is right-aligned, and its total sits at the foot. The total follows what you type.
- **Kept**: what you type is saved with the mockup (`demesne.save`), and is still there after Foundry draws the sheet again. When the model makes a new version, its rows win.

A sheet that can't be drawn is sent back at save with what to fix: a column with no name, a row wider than the head (a comma not in quotes), or more than 40 columns or 2,000 rows. **Save a copy** gives the CSV. The front page offers **Sheet** under Make something new.

Read about it: [RFC 4180](https://www.rfc-editor.org/rfc/rfc4180) (the CSV format the model writes), and [Data tables](https://www.nngroup.com/articles/data-tables/) (Nielsen Norman Group: sorting, aligning numbers and keeping tables easy to scan).

## Whiteboards

Notes to move around, grouped and joined by arrows (a journey, a retro, ideas sorted into themes) are kind `board`. The model writes JSON and Demesne draws it ([foundry-board.ts](../packages/protocol/src/foundry-board.ts) reads it, `boardPage` in [foundry-more-kinds.ts](../apps/desktop/electron/foundry-more-kinds.ts) draws it):

```json
{ "groups": [{ "label": "Before the visit", "x": 20, "y": 20, "w": 460, "h": 220 }],
  "notes":  [{ "id": "find", "text": "Finds the clinic online", "x": 50, "y": 70, "tone": "sky" },
             { "id": "book", "text": "Books a time" }],
  "arrows": [{ "from": "find", "to": "book", "label": "same day" }] }
```

Places are optional: notes without one are laid out in rows of four. Tones are plain, sand, sky, mint, rose and lilac, soft in light and dark.

- **Move**: drag a note; its arrows follow. Drag a group's name and the notes inside it come along.
- **Write**: double-click empty space for a new note, or a note (or Enter on the chosen one) to change its words. Esc or a click away finishes; a note left empty goes away, and so does Delete on the chosen note.
- **Connect**: a note shows a small dot on its right edge when you point at it. Drag the dot to another note for an arrow.
- **Kept**: where things are and what you wrote is saved with the mockup (`demesne.save`). When the model makes a new version, its board wins.

A board that can't be drawn is sent back at save with what to fix: JSON that doesn't parse, a note with no words, two notes with one id, an arrow to an id no note has, a group without x, y, w and h, or more than 200 notes. **Save a copy** gives the JSON. The front page offers **Whiteboard** under Make something new.

Read about it: [Affinity diagramming](https://www.nngroup.com/articles/affinity-diagram/) (Nielsen Norman Group: sorting notes into groups), and [Customer journey maps](https://www.nngroup.com/articles/customer-journey-mapping/) (the before-and-after boards whiteboards are often used for).

## A mockup you can hold

Foundry's long page is for looking. The one mockup you open is for using, the way a Claude artifact is. A mockup's link in the chat, or its name on the long page, opens it where it sits: it grows to the full width the page has, as tall as the window, under one calm 40 px canvas bar.

- **v3 of 3** says which version it is. The others stand right under it, newest first, each at real size; press one's name and it comes up to the top.
- **Open chat ↗** opens the chat that made the mockup, in its own project if that is another one. A version you saved yourself, or a copy you started, has no chat of its own, so it is the chat of the version it came from.
- **View source**, **Compare**, **Edit text**, **Present**, **Branch**, **Save copy**, and **Share link** wait quietly as plain words below the design (never icons or menus). When you enter View source, Compare or Edit text, an exit button (**Show design**, **Stop comparing**, or **Done editing**) stays on the top bar so you can leave right away.
- **Save copy** writes it straight into Downloads, with no dialog, as the file that suits the kind: a prototype as an HTML file with the kit inlined so it stands on its own, a graphic as SVG, a document as Markdown, a deck as a PDF, a doc or a dashboard as the drawn page. The line at its foot says where it went, with **Show**, and for a deck, doc or dashboard the other format once. Saving never reloads the page, so what you did in it stays.
- **‹** goes back where you came from: the front page, where you left it, or the chat whose link opened it. **Esc** steps back one thing at a time: out of the words you are writing, then out of comparing or the source, then out of the mockup. It works with the keyboard inside the mockup too, unless the page has a use for it (a dialog of its own to close).

Every other mockup on the page stays as it was: nothing to press but links. `apps/desktop/workspace/foundry-page.ts` draws the opened one (`openHead`, `openFoot`, `savedLine`); `apps/desktop/electron/main.ts` saves the copy (`desktop-foundry-copy`, `exportedSource` and `copyName` in `policy.ts`). `xvfb-run -a bun scripts/check-foundry-open.ts` checks it in the real app.

Read more: [What are artifacts](https://support.claude.com/en/articles/9487310-what-are-artifacts-and-how-do-i-use-them) and [Artifacts in Claude Code](https://code.claude.com/docs/en/artifacts) (what this borrows), [CSS container queries](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries) (how it takes the page's full width), [Electron printToPDF](https://www.electronjs.org/docs/latest/api/web-contents#contentsprinttopdfoptions) (how a deck becomes a PDF).

## Say it while you look at it

A change used to be asked for somewhere else: you left the design for the chat, described which mockup and which variant you meant, waited there, and came back to look. Now an opened mockup has one line at its foot, and it already knows what you are looking at: "Change Week grid…".

- **Type anywhere.** With a mockup open, the first letter you type is written in the line, also when the keyboard is inside the mockup and its page has no use for the key. Enter sends, Shift and Enter begins a new line, Esc leaves it with your words kept. What you wrote for one mockup waits there while you look at another, and through a restart.
- **Everything goes together.** The notes you pinned and the sliders you moved gather in the same line, and one send carries your words, the notes and the sliders as one message, so they land as one version. Any of them alone is enough.
- **It says how far it is.** "Drawing v4", with your words beside it and a light going round its edge; "Waiting for “Booking page” to be free" when that chat still works on something else. You can write the next one meanwhile. When the version lands it takes the open one's place, and the line says "v4 is here", what changed, and **Compare with v3**.
- **Questions are asked where you are.** When the model wants to know something, its question is in the line with its suggestions; pick one or type your own. It stays until you answer or dismiss it, also when the model has drawn on or ended its turn. A command that needs your yes shows there with **Deny** and **Allow once**; one too long to read whole there is only linked to the chat. Something you only ask ("why is the gap 26px?") is answered in the line, and no version is made.
- **Nothing is lost.** What couldn't be sent comes back into the line, the notes to their pins, and it says why.
- **One place that speaks.** What a save, a share or an edit says is in the same line, never a second one under the page.

The words go to the chat that made the mockup, in any project, without opening it. The message reads as you wrote it; folded under it ("Booking page · Week grid" in the chat) is which mockup, version and variant you were looking at, and what to do with it ([foundry-change.ts](../apps/desktop/workspace/foundry-change.ts)). Asked for on an older version, the change starts from that one and becomes the newest.

The line is one element beside the page, never part of it, so the page can be drawn again under it without losing a word ([foundry-line.ts](../apps/desktop/workspace/foundry-line.ts)). Which questions are shown under which mockup is decided in [foundry-mail.ts](../apps/desktop/workspace/foundry-mail.ts) (`askAbout`): only those asked in a turn that made a version of it or that carried words from its page. `xvfb-run -a bun scripts/check-foundry-line.ts` checks it in the real app.

Read about it:
- [Direct manipulation](https://www.nngroup.com/articles/direct-manipulation/) (Nielsen Norman Group): why acting on the thing you see beats describing it from somewhere else.
- [The two UX gulfs: evaluation and execution](https://www.nngroup.com/articles/two-ux-gulfs-evaluation-execution/): the distance between wanting a change, asking for it and seeing that it worked, which is what the line shortens.
- [Visibility of system status](https://www.nngroup.com/articles/visibility-system-status/): why it always says what is being drawn, and what waits.
- [User control and freedom](https://www.nngroup.com/articles/user-control-and-freedom/): why Esc goes one step back, to where you came from.

## Errors come back

A mockup on the Foundry page that throws while you use it says so on one quiet line under it: "This page hit an error:", the error, how many more, and **Send to the chat**. Send puts the error in the chat that made the mockup (see Notes for how it gets there), asking the model to fix only that cause with `foundry_read`, one `foundry_edit` and a `foundry_try` of the path that broke. Like Claude artifacts' Try fixing.

The frame tells the page (`apps/desktop/foundry-kit/errors.js`, first of the scripts Foundry puts in front of a page on the Foundry page): uncaught errors, promises refused with nobody listening, and scripts or stylesheets that didn't load. The same error is told once, at most five, and each load of the frame starts clean. Nothing is drawn inside the mockup; the line is painted in place, so it never reloads the page (`apps/desktop/workspace/foundry-errors.ts`). No line number is shown, because Foundry's own scripts sit in front of the page and the browser's count is off by them. The model's own look and try before you see a page already catch console errors; this is for what breaks in your hands.

Read more: [Window: error event](https://developer.mozilla.org/en-US/docs/Web/API/Window/error_event) and [unhandledrejection](https://developer.mozilla.org/en-US/docs/Web/API/Window/unhandledrejection_event) (MDN), [Window.postMessage](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage) (how a walled-off frame talks to the page), [What are artifacts](https://support.claude.com/en/articles/9487310-what-are-artifacts-and-how-do-i-use-them) (Try fixing).

## Real data in the page

A mockup can show real numbers instead of made-up ones. With no script tag, a page (html or react) can call:

- `await demesne.read("data/sales.csv")`: a file in the mockup's project, as text (up to 2 MB). Only inside the project (symlinks are followed and checked), and never keys, tokens, `.env` files, `.git` or Demesne's own state.
- `await demesne.list("data")`: the names in a project folder (folders end in `/`, hidden files left out).
- `await demesne.fetch("https://…")`: live public data from the web, as `{ ok, status, type, text, json() }`. Only https, only public hosts (not this computer or the local network), text answers up to 2 MB, 15 seconds, no redirects. The first time a mockup asks for a site, one quiet line under it on the Foundry page says "This page wants live data from api.example.com" with **Allow** and **Not now**. Allow is kept for that mockup and that site (in the app's own settings folder, `foundry-sites.json`); Not now gives the page an error it can show. The model's own look at a page can't be asked, so it sees the error, not the data.

The runtime is `apps/desktop/foundry-kit/remember.js` (with save, load, ask and pick); the app answers at `foundry://read|list|fetch/<id>` with the page's own key (`electron/main.ts`, checks in `electron/foundry-data.ts`), using Electron's network so the system's proxy and certificates apply. The ask line is `apps/desktop/workspace/foundry-sites.ts`. `xvfb-run -a bun scripts/check-foundry-data.ts` checks it in the real app.

Read more: [Fetch API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API) (MDN), [CSV](https://en.wikipedia.org/wiki/Comma-separated_values), [Same-origin policy](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy) (why a walled-off page asks Demesne instead of the web directly), [Server-side request forgery](https://owasp.org/www-community/attacks/Server_Side_Request_Forgery) (why local and private addresses are refused).

## Variants as tabs, every one explained

A mockup can hold two to five variants of the same thing (`<d-compare>` with a `data-option` each; it used to be three). On Foundry they are tabs over one stage, the model's pick first with a small dot. A tab shows that variant in the stage and its walkthrough under it. The tabs only change what you look at; you still answer in the chat. A page of styles keeps its own row and stages.

Every html mockup comes with a walkthrough, one per variant (`why.walkthrough` on `foundry_save`): what it is and who it is for, its parts by number, why it is shaped so, how it differs from the other variants, and what the model would do next. Each part can name the piece of the page it is about (`at`, a CSS selector), and Foundry draws its number there (`foundry-kit/marks.js`); resting on a line rings that piece, and resting on the piece lights its line. A save without a walkthrough, or with a variant left out, is refused and told what is missing. A later fix that sends none keeps the one before while it still covers the variants, and `foundry_read` hands it back. When there is a walkthrough, the quiet why lines above the mockup keep only what was dropped and your taste.

On a comparison, each walkthrough entry's `option` identifies the matching `data-option`. If the entries are present but unlabeled, Foundry returns the missing labels and excerpts of the existing descriptions so the model can repair the mapping. When the existing paragraphs can cover the variants, the error includes a draft token. Call `foundry_save` with that token as `source` and a `walkthrough_options` object mapping each exact tab name to its matching paragraph number. Foundry rechecks the complete page before saving. The token only works in the same chat turn; a full corrected save also works. A second save of the same page with the same labels still missing stops the turn and reports what needs fixing. A follow-up can continue the work.

When it is done, the model writes a full answer in the chat, the way a designer hands work over: what it made and for whom, each variant in a line, its pick and why, and what to decide next. It no longer ends with two or three sentences.

The opened mockup runs edge to edge across Foundry, with no box around it; its name, words and walkthrough keep a margin.

`packages/protocol/src/foundry-walk.ts` holds the walkthrough's shape and its checks; `walkHTML` in `workspace/foundry-page.ts` draws it, `variantTabs` and `tabbed` in `workspace/foundry-stage.ts` make the tabs. `xvfb-run -a bun scripts/check-foundry-walk.ts` checks it in the real app.

Read more: [Parallel and iterative design](https://www.nngroup.com/articles/parallel-and-iterative-design/) (why several different takes beat polishing one), [Tabs, used right](https://www.nngroup.com/articles/tabs-used-right/) (tabs for things that are alike), [Design rationale](https://en.wikipedia.org/wiki/Design_rationale) (writing down why, next to the design), [Artifacts in Claude Code](https://code.claude.com/docs/en/artifacts) (what this borrows).

## Pictures in a mockup

A mockup can show your real logo, photo or product shot instead of a drawn stand-in. Two ways in:

- **Attach a picture to the chat** and ask for a mockup with it. The model puts it in any kind as `picture:IMAGE_ID` where an address goes: `<img src="picture:…">` or CSS `url(picture:…)` in a page, a Markdown image `![Logo](picture:…)` in a deck, doc or dashboard, a `src` prop in a React component.
- **Drop a picture on a mockup** on the Foundry page. It becomes a note pinned exactly where you dropped it, saying "Use this picture here" and naming the file. Type more if you like, then send it with the other notes: the picture goes to the chat under its own name, with the words to put it in at that pin. Anything that isn't a picture is refused on the notes line. A GIF or SVG is drawn again as a PNG, and a big photo is fitted, the same as attaching.

Foundry checks that every picture a mockup names is one its chat has, and keeps it with the mockup, so an edit from another chat still shows it. Demesne serves it to the page from `foundry://shot/<id>/<picture>` (the same store as a review's real screen), the model's own look gets it as data, and Save a copy puts it inside the file so the copy stands on its own.

`picturesOf` (`packages/protocol/src/foundry-stage.ts`) finds them, `checkShots` (`apps/daemon/src/foundry.ts`) checks and keeps them, `withPictures` (`apps/desktop/electron/policy.ts`) puts their addresses in; the drop is `apps/desktop/foundry-kit/note.js` and `watchFoundryNotes` in `apps/desktop/workspace/foundry-notes.ts`. `xvfb-run -a bun scripts/check-foundry-pictures.ts` checks it in the real app.

Read more: [HTML Drag and Drop API](https://developer.mozilla.org/en-US/docs/Web/API/HTML_Drag_and_Drop_API) (MDN), [Data URLs](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Schemes/data) (how a saved copy carries its pictures), [Images in Markdown](https://spec.commonmark.org/0.31.2/#images) (CommonMark).

## A page made of several files

A bigger prototype (kind html) can be more than one file, the way a small site is: `foundry_save` takes `files`, by name (`styles.css`, `app.js`, `data.json`; also `.mjs`, `.svg`, `.csv`, `.txt`, `.md`, up to 20, no folders, 512 KB with the page), and the page links them as it would on the web: `<link rel="stylesheet" href="styles.css">`, `<script src="app.js">`, data in `<script type="application/json" id="data" src="data.json">`, a drawing in `<img src="logo.svg">` or `url(logo.svg)`. A save without `files` keeps the ones before, and `foundry_edit` changes one with `file` on an edit, so a small change to the styles doesn't resend the page. `foundry_read` hands them back with the source.

Foundry puts each file in where it is linked (`withFoundryFiles`, `packages/protocol/src/foundry-stage.ts`), so the page runs the same in its frame, in the model's own look and try, and as a saved copy, which stands on its own. The code view on the Foundry page shows the page, then each file under its name. A link to a name the page doesn't keep stays as written. `xvfb-run -a bun scripts/check-foundry-files.ts` checks it in the real app.

Read more: [The script element](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script) (including data blocks), [The link element](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/link) (MDN).

## Start a new one from this

**Branch**, one of the plain words under an opened mockup, starts a new one from the version shown. Press it and Foundry makes a new mockup from the version shown: the same kind, page, files, pictures, surface and demo, named after the first with the next free number ("Orders 2"), in the same project, based on that version (the "based on" link under it goes back). It opens in place of the first, with a quiet line saying where it came from. From there it is a mockup like any other: pin notes on it, or name it in the chat (@Orders 2) to take it another way. The first one and its versions stay exactly as they were, so one good page can branch into a second idea without losing the first. No model is involved.

`copyFoundryArtifact` in `packages/storage/src/index.ts` makes it (through `POST /v1/foundry/<id>/copy`); the plain-word **Branch** link is in `openFoot` (`apps/desktop/workspace/foundry-page.ts`). `xvfb-run -a bun scripts/check-foundry-files.ts` checks it in the real app.

Read more: [Fork (software development)](https://en.wikipedia.org/wiki/Fork_(software_development)) (the idea it borrows), [What are artifacts](https://support.claude.com/en/articles/9487310-what-are-artifacts-and-how-do-i-use-them) (remixing an artifact).

## Share outside Demesne

**Share link**, one of the plain words under an opened mockup, puts the version shown at an address. The first time you press it on a mockup, the quiet line under it asks: "Publish vN to a link anyone can open, on your GitHub Pages?" with **Publish** and **Not now**. Nothing leaves the computer until you say Publish. Then Demesne puts the page, standing on its own the way Save a copy makes it (kit, libraries, files and pictures inside), in a repository named `demesne-shares` in your own GitHub account, which it makes the first time (public, with GitHub Pages on), at a folder named by 20 random letters and digits. The line shows the link with **Copy link**, **Open** and **Stop sharing**. A new site can take a minute to appear.

Pressing share again on the same mockup puts the version shown at the same link, without asking. **Stop sharing** takes the page down. Shared pages tell search engines to stay away (`noindex`), but anyone who has the link can open it, so share only what you would send. Every kind can be shared: a deck, doc or dashboard as its drawn page, a graphic, notes or code as Foundry draws them. A page that remembers keeps its saves in the visitor's browser; reading project files and asking the chat only work inside Demesne.

It uses the computer's own GitHub login (`gh auth login`, or `GH_TOKEN`), the same one updates use, and GitHub's REST API through Electron's network. What each mockup shares is kept in the app's settings folder (`foundry-shares.json`). `apps/desktop/electron/foundry-share.ts` publishes and takes down; `desktop-foundry-share` in `electron/main.ts` builds the page. `xvfb-run -a bun scripts/check-foundry-share.ts` checks it in the real app against a stand-in GitHub.

Read more: [What is GitHub Pages?](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages), [REST API endpoints for repository contents](https://docs.github.com/en/rest/repos/contents), [Robots meta tag](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name#robots) (why shared pages stay out of search), [Publishing artifacts](https://support.claude.com/en/articles/9487310-what-are-artifacts-and-how-do-i-use-them) (what this borrows).

## Compare two versions

Press **Compare with v2** under an opened mockup and the version before the one shown lies over it, on the same variant, cut by a line down the middle: the earlier one on the left, the shown one on the right, each named at the top. Drag the line (or focus it and use the arrow keys, Shift for bigger steps, Home and End) to sweep across and see exactly what changed where. A tab switches both sides to another variant. Nothing plays while you compare, and notes wait. A first version has nothing to compare with, so it has no such word.

Both versions are live pages in their own frames (`wipeHTML` and `earlierOf` in `apps/desktop/workspace/foundry-page.ts`); the cut is a CSS `clip-path` on the earlier one, moved in place by `live.ts` without reloading either page. While you drag, the frames let the pointer through so the line follows it. `xvfb-run -a bun scripts/check-foundry-open.ts` checks it in the real app.

Read more: [clip-path](https://developer.mozilla.org/en-US/docs/Web/CSS/clip-path) (MDN), [ARIA slider pattern](https://www.w3.org/WAI/ARIA/apg/patterns/slider/) (how the line works from the keyboard).

## Edit docs and decks in place

An opened deck, doc or dashboard has **Edit text** among the words under it (its newest version only). Press it and every piece of text becomes editable where it sits: headings, paragraphs, list items, table cells, stat tiles, captions. Leave a piece (click away, Enter) and the change goes into the content; Escape puts a piece back. The quiet line under it counts your changes, and **Done editing** on the top bar keeps them all as one new version, "Edited by you", and shows it. No model is involved, so it costs nothing and is instant. While you edit, the demo, the deck's own playing and notes are off, and Esc on the Foundry page doesn't close it.

How a change finds its place: the frame (`apps/desktop/foundry-kit/edit.js`, put in front of the page instead of the demo and notes) tells what the piece said and what it says now. `placeEdit` in `apps/desktop/workspace/foundry-edit.ts` takes the part that differs and finds it in the Markdown with as much of the text around it as matches, on either side, so the formatting around a change (bold, links) stays and only the words you changed move. Typed formatting characters are escaped. Text that is drawn from a chart, or that repeats so its place can't be told, goes back with a line saying to ask in the chat. Done saves with the version it was made on, so a newer one is never overwritten. `xvfb-run -a bun scripts/check-foundry-edit.ts` checks it in the real app.

Read more: [contenteditable](https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/contenteditable) (MDN, including plaintext-only), [Markdown backslash escapes](https://spec.commonmark.org/0.31.2/#backslash-escapes) (CommonMark), [Optimistic concurrency](https://en.wikipedia.org/wiki/Optimistic_concurrency_control) (why Done names its version), [Claude Docs](https://support.claude.com/en/articles/9487310-what-are-artifacts-and-how-do-i-use-them) (documents you edit in place).

## More kinds: React, diagrams, code

Besides pages (`html`), graphics, notes and the ready kinds, a mockup can be what the model would write anyway, the way Claude artifacts take React, Mermaid and code:

- **`react`**: one component in JSX or TSX with `export default`, styled with Tailwind classes, importing only `react`, `react-dom`, `lucide-react` (icons) and `recharts` (charts). Demesne compiles it with Sucrase and runs it with React 18, Tailwind 4 and those libraries from the app's own kit (`foundry://kit/react.js` and so on), so it works offline and nothing is fetched. `demesne.save` / `load` / `ask` / `pick` work in it as in a page.
- **`mermaid`**: a Mermaid diagram (flowchart, sequence, class, state, ER, gantt, journey, pie, mind map, timeline…), drawn in the page in calm greys, light or dark like the app.
- **`code`**: a file of code, highlighted with a row per line. The title's extension (`orders.ts`) picks the language, else it is guessed.

A component that doesn't compile, imports anything else or has no default export, and a diagram that doesn't start with its type, are refused at save with why, so the model fixes them before you see them (`checkKindSource` in `apps/daemon/src/foundry.ts`). A diagram that still doesn't parse says so on the error line under it. On the Foundry page they read **App**, **Diagram** and **Code**; Save a copy writes an App or a Diagram as a page that runs on its own with its libraries inlined (then **Also as the .jsx** / **.mmd** for the source), and Code as the file itself. The pages are drawn in `apps/desktop/electron/foundry-more-kinds.ts`; `xvfb-run -a bun scripts/check-foundry-kinds.ts` checks all three in the real app.

Read more: [React: your first component](https://react.dev/learn/your-first-component), [Writing markup with JSX](https://react.dev/learn/writing-markup-with-jsx), [Tailwind: styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes), [Lucide icons](https://lucide.dev/icons/), [Recharts](https://recharts.github.io/en-US/guide/getting-started/), [Mermaid syntax](https://mermaid.js.org/intro/syntax-reference.html), [Sucrase](https://github.com/alangpierce/sucrase) (the compiler), [highlight.js](https://highlightjs.org/), [What are artifacts](https://support.claude.com/en/articles/9487310-what-are-artifacts-and-how-do-i-use-them) (the kinds Claude makes).

## The page holds only the thing

A mockup used to carry controls that were not part of the design: Foundry's own option strip and deck buttons were drawn inside it, and since Foundry could not play a demo, models wrote Replay and Next step buttons into the page. Every page also sat in the same tall white box. Now Foundry owns the surface and the demo, and the page holds only what is being made.

- **Surface.** `foundry_save` and `foundry_edit` take `surface: {frame, width, height, backdrop, title}`. The frame is `window`, `browser`, `phone`, `part` (just the piece, at its own size) or `page`; the backdrop is `desk`, `paper`, `dark` or `white`. The Foundry page draws that frame and backdrop around the page at real size and only shrinks it to fit. A part or a page with no height grows to its content (the page tells the Foundry page its height). Without a surface a page sits in the plain stage as before.
- **Demo.** They also take `demo`: the steps `foundry_try` uses (`click`, `type`, `key`, `hover`, `scroll`, `wait`), each with an optional `say`. While the mockup is on screen the Foundry page plays it on the page itself with a drawn pointer, and the `say` lines appear under the stage, never on the drawing. Hover styles work because each `:hover` rule in the page gets a twin the pointer can set. Moving into the stage stops the demo and the page is yours to use; a moment after you leave it starts again on a fresh page, unless you pressed something in it or typed: then it is yours, and stays as you left it. What a demo types is never saved to the page's memory. `foundry_try {id, demo: true}` runs the saved demo, so the model checks it before you see it. A step that finds nothing ends the demo quietly.
- **Kept until changed.** A surface or a demo stays on later versions until a save gives a new one; `foundry_edit` with only `surface` or `demo` changes them without a new version.
- **Options** in `<d-compare>` get a stage each on the Foundry page, named on the line above it with the recommended one first; nothing is drawn inside them.
- **Decks** draw no strip or arrows on the Foundry page: they play their slides, with the slide count under the stage, and the arrow keys still move.
- **Demo-only buttons are sent back.** A save whose page draws a button whose whole text is Replay, Play demo, Next step, Previous step or the like is refused once per ask with the reason (`[demo_control]`); saved again unchanged, it goes through, for the rare design that really has one.

The player is `apps/desktop/foundry-kit/demo.js`, put in front of pages on the Foundry page with the try runtime (`foundry-try.ts`); the stages are `apps/desktop/workspace/foundry-stage.ts`. `xvfb-run -a bun scripts/check-foundry-demo.ts` checks it in the real app.

## Notes, pinned where you point

A correction used to mean going back to the chat and describing where the thing was ("the second row, the button on the right"). Then you could say it on the mockup, part by part, but a pink box snapped to the nearest part and a note could only ask for a change. Now nothing outlines your design: you pin a note exactly where you point, like a comment, and a note can say what you like as well as what to change. At rest the Foundry page shows nothing new, and no pink frame sits around a mockup or its recommended option; "recommended" is said in words on its line.

- **Rest, then click.** When the pointer rests on the newest version of a mockup, a small grey + sits beside it; moving puts it away. A click anywhere drops a pin exactly there, and a one-line note opens beside it. The pin is held by the smallest piece under it (a control, a row, a card, a heading; a word belongs to the piece that holds it) at that spot on the piece, so it moves with the page; on bare page it is held by the page itself. A control in the mockup (a button, a link, a field, a switch, a deck's arrows) still works when clicked, so a page that is a tool to keep stays one; to pin a note on a control, rest on it and click the +, and the pin goes where the pointer rested.
- **Change or keep.** The note reads its own words: "keep this tag, it reads warm" is a keep, "less orange" is a change. Tab flips it while you type, and the note says which it is. A change's pin is numbered; a keep's has a small heart, the one bit of colour. Enter adds the note; Esc lets it go. A pin opens its note again, and clearing the words removes it.
- **Sent together.** They wait in the line at the opened mockup's foot ("2 notes") and go with whatever you write there, as one message to the chat that made the mockup, so one new version holds every correction ([Say it while you look at it](#say-it-while-you-look-at-it)). ⌘↵ (Ctrl ↵ off the Mac) sends them from anywhere on the page, also from an open note. Under a mockup you have not opened, a quiet line says what waits ("2 to change, 1 to keep") and sends it. You stay on Foundry, and the chat you have open stays open, with what you typed there: the notes go straight to the other one, in any project, and wait in line there behind a turn that still runs.
- **Never lost.** A note you have not sent is kept by the daemon, so closing the app, a restart or an update does not lose it. While notes wait, the chats of that mockup's project show a chip in the composer ("1 note on “Plans page”"; a click shows them on Foundry), and whatever you write next in such a chat carries them after your words, as if sent from Foundry. And the model can always see them: reading the mockup (`foundry_read`) lists the notes still waiting (`waiting_notes`), so "did you see my comment?" has an answer even before they are sent.
- **What the model gets.** The message reads as you wrote it ("1 · Daily card: less orange", "♥ · Most chosen tag: keep it"), and on a mockup with options each note says which option. Folded under it ("Pinned notes · N" in the chat) are the mockup's id and version, and for each pin: change or keep, the piece's place in the markup, where on it the pin sits, and its few lines of markup. The model is told to change only what the numbered notes say and to keep the liked parts exactly as they are; notes that are all keeps make no new version. A picture of the place around each pin rides along, cut from the window with nothing of Demesne's over it, with where the pin is in it (up to ten pictures a message).
- **Keeps stay.** Every later read of the mockup hands back what you liked (`liked`, the newest eight), so a version made weeks later still keeps them unless a newer note changes one (`foundryLikes` in `packages/storage/src/index.ts`).
- **What comes back.** While the model works the line says so. The new version arrives on top with the changed parts outlined for a few seconds, and its "You asked" line is your notes. If the model answered in words instead, the line says them.

How words get to a chat that isn't open: the app's backend sends them as a turn there, or keeps them in line until the running one ends ([foundry-mail.ts](../apps/desktop/workspace/foundry-mail.ts)), and the page follows each on its own until its version comes back ([foundry-out.ts](../apps/desktop/workspace/foundry-out.ts)). Sliders and errors go the same way. `xvfb-run -a bun scripts/check-foundry-own-chat.ts` checks it in the real app.

The mockup's frame only reports: `apps/desktop/foundry-kit/note.js` says where the pointer is, turns a click into a pin with the piece under it, says where the noted pieces are, and draws nothing. The +, the pins and the note are the page's (`apps/desktop/workspace/foundry-notes.ts`), over the frame at real size. Waiting notes are kept in the `foundry_notes` table (`waitingFoundryNotes` in `packages/storage/src/index.ts`, `PUT /v1/foundry/:id/notes`). Pictures are `desktop-crop` in `apps/desktop/electron/main.ts`. `xvfb-run -a bun scripts/check-foundry-notes.ts` checks it in the real app.

Read about it:
- [Add comments to files, Figma Learn](https://help.figma.com/hc/en-us/articles/360041068574): a comment is pinned to the spot you click on the canvas. Notes here work the same way, with no comment mode to enter.
- [I Like, I Wish, I Wonder, SessionLab](https://www.sessionlab.com/methods/i-like-i-wish-i-wonder): feedback that names what works as well as what to change, which is why a note can be a keep.

## It remembers the course

A page's source leaves the chat once its turn is old (with the old reads, when the provider's cache has gone cold, see [Prompt caching](caching.md)), so a later ask used to start from a title alone. Now reading a mockup (`foundry_read`) hands back its brief with the source: for each ask so far, what you asked, the direction taken, what leads, what was dropped and what it started from. The first ask and the newest five are kept. The model is told to answer the newest ask, keep every earlier decision you did not change, and never bring back what was dropped unless you ask. (`briefOf` in `apps/daemon/src/foundry.ts`.)

## Every mockup says why

Each version of a page the model designs (`html` or `svg`) carries a short **why**, written when it is saved:

- **Direction**: who it is for and the mood it went for.
- **Look at**: what leads, and so what to look at first.
- **Dropped**: what it tried or considered and left out. Left empty when nothing was.

On the Foundry page the why sits under the description as three quiet lines, one per version, so the history reads as a line of decisions. The model's answer in the chat says the same thing in plain words, so you never have to open Foundry to learn it.

`foundry_save` and `foundry_edit` take it as `why: {direction, look_at, dropped}`. A save that makes a new page version without it is turned back with a hint. The model fixing its own page in the same ask (after a look or a try) keeps the why it already gave. A later ask is a new version, so it says what changed and why. `foundry_edit` with only `id` and `why` sets the why of the latest version without making a new one. Versions saved before this, and the ready kinds, have none. It is stored per version in the `why` column of `foundry_versions`.

## Your project's look

A mockup for a project should look like that project, not like Foundry. So Foundry reads the project's own look from its code and draws in it. Nothing is set up and nothing is written: the look is read from the code each time, so it is never out of date.

- **What is read** ([project-look.ts](../apps/daemon/src/project-look.ts)). Colours, fonts and corners from a Tailwind config (`tailwind.config.ts`) and from the custom properties of the project's stylesheets (`globals.css`, `tokens.css`, `theme.css` and the like, in the usual folders; shadcn's bare `173 77% 26%` triplets count). Component names from `components/` or `src/components/`. The kit the project is built on (shadcn/ui, MUI, Chakra and others) from `components.json` or `package.json`.
- **Where you see it.** One quiet line under Make something new on the front page: the project's colours as small swatches, its fonts, its corners, how many components, and the files it was read from. There is nothing to press.
- **How a mockup uses it.** The look rides in the design guide the model reads, after the rules: the colours by name, the fonts, the corners, the components. A page for the project sets `--accent`, `--ink` and `--paper` from them and uses the project's fonts.
- **Checked before you see it.** At save, the page's colours and fonts are compared with the look (`offLook`). A colour whose hue is far from every hue of the palette, or a font the project doesn't use, goes back to the model once per ask with what to use instead ("nearest: primary #0f766e"). Greys, whites and blacks always pass. The version then carries a "Project look" why line: "Checked against tailwind.config.ts: 2 things fixed before you saw it", or "Drawn in the project's own look".
- **A new look on purpose.** Ask for one ("try it in purple") and the second save goes through as it is; the line then reads "1 thing off the project's look, kept on purpose". A style you picked for the project (below) and your own design rules still win over the look.
- **Sharing it.** A `DESIGN.md` at the project's root was already read as the project's design guide. Ask a chat to "write our look to DESIGN.md" and it writes the values there, in the plain format other design tools read.

One fix came with this. The kit's styles are scoped (so they stop at a drawn Demesne window), and a scoped rule beats an unscoped one of the same weight. A page's own `:root { --accent: … }` or `h1 { font-family: … }` was therefore losing to the kit's defaults. The kit now sits in a cascade layer (`@layer kit`), so whatever a page writes wins.

Read about it:
- [Design tokens, the W3C community group format](https://www.designtokens.org/tr/drafts/format/): colours, type and radii as named values, which is what Foundry reads out of the code.
- [Theme variables, Tailwind CSS docs](https://tailwindcss.com/docs/theme): where a Tailwind project names its colours, fonts and radii.
- [Using CSS custom properties, MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Using_CSS_custom_properties): the `--name: value` lines read from stylesheets.
- [Cascade layers, MDN](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Styling_basics/Cascade_layers) and [@scope, MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@scope): why a scoped rule was beating the page's own, and how a layer fixes it.
- [HSL and hue, MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/hsl): the check compares hues, the angle on the colour wheel.

## Whole flows

A sign-up, a checkout or a booking is several screens, and one screen alone doesn't show whether the journey works. An ask that spans screens now comes back as one mockup holding all of them.

- **How it is written.** The screens sit in a `<d-flow>`, each a place with a name (`data-view="Find a time"`), in the order a person meets them. A control that moves on says where (`data-go="Your details"`). This is the same "places" mechanism tabs in a mockup already used; a flow adds the map.
- **The map.** Over the mockup, in the middle of its bar once it is open and never on the design itself, Foundry draws one quiet line: every screen by name with an arrow to the next, the one you are on marked. On the long page, before you open it, it also says where this screen's own controls lead: "Screen 2 of 4 · from here: Back → Find a time · Continue → Confirm". The page only says what its screens are ([parts.js](../apps/desktop/foundry-kit/parts.js), `d-flow`); the map is Foundry's (`flowMap` in [foundry-stage.ts](../apps/desktop/workspace/foundry-stage.ts)), so the model draws no steps bar of its own. A saved copy, on its own outside Demesne, draws the map itself.
- **It works.** Press the button in the screen and you are on the next one, at real size. Press a name in the map to jump. Notes pin to the screen you are on, as on any mockup.
- **Nothing is dead.** At save a flow is checked (`flowProblem` in [foundry.ts](../apps/daemon/src/foundry.ts)): two to twelve screens, each named once, every `data-go` leading to a screen that exists, and at least one control that leads somewhere. What is wrong goes back to the model with the fix.

Read about it:
- [User flows, Nielsen Norman Group](https://www.nngroup.com/articles/user-journeys-vs-user-flows/): what a flow is, and how it differs from a journey.
- [Wizards: definition and design recommendations, Nielsen Norman Group](https://www.nngroup.com/articles/wizards/): one decision per screen, and telling people where they are.
- [Using custom elements, MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_custom_elements): how a tag like `<d-flow>` draws itself.

## Every model draws it

Demesne runs every model you have connected, so one design ask can go to several of them at once. Ask for it in words: "have every model draw the booking page", "what would another model make of this". It is never done unasked, because it costs a full model run for each model.

- **What happens.** The chat's model draws its own take, then calls `foundry_models` with that take and a brief. Up to three other models, by default one from each other provider you have connected, each draw one take at the same time. They see the brief and the design guide and nothing of the chat, so their answers are their own.
- **What comes back.** One mockup, with a tab per model, named by the model and the shape of its take ("GPT-6.2 · Slots first"). Each tab has its walkthrough. A model that failed or answered with something unusable is left out and named in the result; the mockup is saved with whoever drew.
- **Why the takes don't bleed into each other.** Each model writes a page of its own with its own stylesheet. Foundry wraps every stylesheet in `@scope` under its tab (`scopedCSS` in [foundry-models.ts](../apps/daemon/src/foundry-models.ts)), so one model's `:root{--accent}` or `h1` rule can't reach another's tab.
- **The same checks.** The assembled mockup is saved through `foundry_save`, so the project's look, your taste and the walkthrough rules apply to it like to any mockup.
- **Where it runs.** The engine runs the other models itself (`executeFoundryModels` in [engine.ts](../apps/daemon/src/engine.ts)), each with no tools. Command-line agents in the sidebar are not asked; only models Demesne calls directly.

Read about it:
- [@scope, MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@scope): how a stylesheet is kept to one part of a page.
- [Parallel and iterative design, Nielsen Norman Group](https://www.nngroup.com/articles/parallel-and-iterative-design/): why several independent takes on one brief beat refining a single one.
- [Promise.allSettled(), MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/allSettled): how several asks run at once and one failure doesn't sink the rest.

## Point at the real app

A mockup is one way to say what you want; the running app is the other. With your app open in the browser beside the chat, press the crosshair in the bar and click any part of the page. Your next message then carries, for that part:

- **What it is and where it is written.** The element, its selector and markup, and on a page served from this computer the file and line behind it (`findSource` in [point.ts](../apps/desktop/workspace/point.ts)).
- **What it measures.** One line read off the page as drawn: "600 14px/20px Inter · #ffffff on #0f766e · 120 × 40 · padding 11px 18px · radius 10px" (`lookLine`). A change like "a little larger" or "match the header" starts from the real numbers.
- **A picture of it.** The part with a little of the page around it, attached to the message and shown small on the chip, so the model sees what you see.

Then say what should change in plain words. Several parts can be picked before you send. The whole of pointing (Esc, public pages, what never leaves the page) is in [the browser's page](browser.md).

Read about it:
- [Window.getComputedStyle(), MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/getComputedStyle): how a page says what an element really measures.
- [Document.elementFromPoint(), MDN](https://developer.mozilla.org/en-US/docs/Web/API/Document/elementFromPoint): how a click becomes "this element".
- [Source maps, web.dev](https://web.dev/articles/source-maps): how a running page leads back to the file and line it was written in.

## Knobs

Some changes are easier to feel than to describe: a little more room, softer corners, a warmer colour. A mockup can now carry two to four knobs for exactly those values, chosen by the model for that page.

- **Where they are.** Open a mockup and its knobs sit in the line at its foot: a name, a slider and the value ("Room 14px"); more than two get a row of their own there. A mockup that isn't opened shows none, so the long page stays a page for looking.
- **What moving one does.** The page changes at once. No model runs and no version is made; you are trying values on the page you have.
- **Keeping what you like.** Where you leave the sliders goes with what you ask for in the line, or on its own with a press of its arrow: only the values you moved ("Room to 26px"), and the model keeps them as the next version.
- **How a page gets them.** A knob is one line in the page's head, bound to a value the page declares and uses: `<meta name="knob" content="Room | --pad | 8 | 24 | px">` with `:root{--pad:14px}` and `padding: var(--pad)`. At save each knob is checked (`knobProblem` in [foundry-knobs.ts](../packages/protocol/src/foundry-knobs.ts)): the value is declared as a number inside the knob's range and something on the page uses it, so no slider is ever dead.
- **What the page can and can't do.** The script that reads the knobs ([knobs.js](../apps/desktop/foundry-kit/knobs.js)) only sets a knob's own value, to a number in its unit. Foundry draws the sliders itself and keeps only sound knobs, four at most.

They appear only on a mockup you opened, and only when its page names knobs.

Read about it:
- [Using CSS custom properties, MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Using_CSS_custom_properties): the page values a knob turns.
- [Window.postMessage(), MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage): how the slider on Foundry reaches the page in its frame.
- [Slider design: rules of thumb, Nielsen Norman Group](https://www.nngroup.com/articles/gui-slider-controls/): when a slider is the right control, and why it shows its value.

## Out in the right file

A mockup is rarely the end of the road: a deck gets presented from PowerPoint, a report gets sent as a Word file, a budget gets opened in Excel. Save a copy now gives each kind the file the rest of the world opens, with no menu.

| Kind | Save a copy gives | Then offered on the line after |
| --- | --- | --- |
| Deck | PowerPoint (.pptx), with speaker notes | PDF, a web page |
| Doc | Word (.docx) | PDF, a web page |
| Sheet | Excel (.xlsx), totals as real formulas | CSV |
| Page | HTML that stands on its own | a picture (.png) of the whole page at real size |
| Dashboard | HTML | PDF, a picture |

- **The words stay words.** A slide's title, bullets and tables are text you can edit in PowerPoint, in the deck's own colours; a doc's headings are real heading styles, so Word's outline and contents work; lists are lists, links are links. A chart comes along as its numbers in a table, not as a drawing.
- **Totals are formulas.** Under every number column of a sheet sits `=SUM(…)`, so the total follows when someone changes a row. Money and percentages keep their format.
- **Speaker notes.** A deck's slide can carry what to say: `<!-- notes: Open with the phone queue. -->`. Notes never show on the slide. They land in PowerPoint's notes pane.
- **Present.** An opened deck has **Present** among the words under it: the deck takes the whole window, one slide at a time. The arrow keys move, N shows the slide's notes under it, Esc gives the window back.
- **Nothing is installed and nothing leaves the computer.** The files are written by Demesne itself ([foundry-files.ts](../apps/desktop/electron/foundry-files.ts)) as plain Office Open XML in a zip.

Read about it:
- [Office Open XML, Wikipedia](https://en.wikipedia.org/wiki/Office_Open_XML): what a .pptx, .docx and .xlsx file is inside.
- [About the Open XML SDK, Microsoft Learn](https://learn.microsoft.com/office/open-xml/about-the-open-xml-sdk): the parts each file is made of.
- [ZIP file format, Wikipedia](https://en.wikipedia.org/wiki/ZIP_(file_format)): the container all three share.
- [webContents.capturePage, Electron](https://www.electronjs.org/docs/latest/api/web-contents#contentscapturepagerect-opts): how the picture of a page is taken.

## A measured hand-off

"Build it" used to hand the chat a picture and the mockup's source, and the build came out close: a button a little short, a gap of 20 where the mockup had 24, the project's green typed again as a hex. Now a build starts from numbers. Before it writes any code, the chat reads the mockup's **spec**: Foundry draws the mockup once more off screen, at the width it was designed for, and measures it.

What the spec holds, for the page or for the one option you picked:

- **The page**: its size, ground, text colour and body type.
- **Colours**, each with what it is used for (ground, surface, button, text, line). A colour your project already has a name for is given by that name: `#0b6e4f (= brand)`, or `≈ brand` when it is a shade off, so the build uses the project's token and not a new hex.
- **Type**: every style in use (family, size, weight, line height) with a sample of the words set in it.
- **Spacing and corners**: the steps the page keeps to.
- **Each part the walkthrough names**: where it sits, how big it is, its words, type, colours, padding, corners, gap and layout. `Book button: <button> 133×44 at 96,230, 600 16px/24px Georgia, ground #0b6e4f (= brand), padding 10px 20px, corners 10px`.
- **The words**, in reading order, so copy is carried over and not retyped from a picture.
- **How it moves**: every transition and animation the page's own rules set, with what changes, how long and which easing, and every kit move (Motion, below).
- **Places not showing yet**: a flow is measured with its first screen up, so the later screens and any sheet not opened are listed with their words.
- **Your project's parts**: the components the project already has (Button, SlotPicker, …), with the rule to build with those and write a new one only where none fits.

There is nothing to press: say "build it" or "build the second one" in the chat. Once the build runs, the chat still looks at it and puts it beside the mockup, as before (Built like the mockup, above).

For the curious: the chat calls `foundry_read` with `spec: true` (and `option` when the mockup has several). The measuring runs in the drawn page ([foundry-spec-measure.ts](../apps/desktop/electron/foundry-spec-measure.ts)) and the daemon words it and names the tokens ([foundry-spec.ts](../apps/daemon/src/foundry-spec.ts)). Without the desktop app nothing can be drawn, so the read says so and the build goes from the source.

- `bun test apps/daemon/test/foundry-spec.test.ts` checks the wording, the token names and the refusals; `apps/desktop/test/foundry-spec.dom.test.ts` measures a page in a browser (`DEMESNE_DOM_TESTS=1`); `xvfb-run -a bun scripts/check-foundry-spec.ts` does the whole thing through the real app.

Read about it:
- [Design handoff, Figma](https://www.figma.com/resource-library/design-handoff/): what a hand-off is and what goes wrong without measurements.
- [Window.getComputedStyle, MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/getComputedStyle): how a page's real sizes and colours are read after it is drawn.
- [Element.getBoundingClientRect, MDN](https://developer.mozilla.org/en-US/docs/Web/API/Element/getBoundingClientRect): how a part's place and size are measured.
- [Design tokens, W3C community group](https://www.designtokens.org/): why a named colour beats a hex typed again.

## Motion

A mockup that stands still leaves half the design unsaid: does the confirmation appear, or rise? How fast? A builder ends up guessing, and the build feels different from what you approved. Now a mockup says how its parts move, plays it when you use it, and hands the build the numbers.

- **A part says how it arrives.** `data-move` on any part: `rise` (a sheet or toast, up from below), `slide` (a drawer, in from the right), `pop` (a dialog or menu), `lift` (cards and rows, a short way up while fading in), `fade` (everything else). It plays once whenever the part appears: when the page opens, or when its place is shown.
- **You see it by using the mockup.** Press Book on a booking page and the "Booked" sheet rises. Close it and press again, and it plays again. There is no play button and no timeline.
- **The timing is the page's.** Three values, on `:root` or on one part: `--move` (how long, 240ms unless set), `--ease` (the curve, fast at first and settling) and `--move-after` (a wait, so a row of cards can arrive one after another). Since they are plain values, a [knob](#knobs) on `--move` lets you drag the speed.
- **The hand-off carries it.** The measured spec lists each move by part: `div.sheet "Booked for Tuesday, 10:30": animation rise (from transform: translateY(100%) → at rest), 240ms, cubic-bezier(.2,.8,.2,1), each time it appears`. A control's own CSS transition (a hover, a press) is listed the same way.
- **Still when it should be.** With "reduce motion" on in the system settings nothing moves, and Foundry's own look at a page is taken with motion off. Every move ends at the part's resting place, so the still page is the finished page.

```html
<button data-go="Booked">Book 10:30</button>
<div data-view="Closed"></div>
<div class="sheet" data-view="Booked" data-move="rise">Booked for Tuesday, 10:30</div>
```

- `xvfb-run -a bun scripts/check-foundry-motion.ts` presses Book in the real app and watches the sheet rise, rest, and rise again; `apps/desktop/test/foundry-spec.dom.test.ts` checks the kit's moves against what the hand-off says about them.

Read about it:
- [Using CSS animations, MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_animations/Using_CSS_animations): keyframes, duration, delay and fill mode, which is all a move is.
- [Easing functions, MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/easing-function): what `cubic-bezier(.2,.8,.2,1)` means and why "fast, then settling" feels right for things arriving.
- [prefers-reduced-motion, MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion): the system setting that turns motion off.
- [Easing and duration, Material Design](https://m3.material.io/styles/motion/easing-and-duration/tokens-specs): how long things should take, by size and distance.

## Taste that carries over

What you liked on one mockup used to stay with that mockup. A heart on the Plans page was kept for later versions of the Plans page, a pick lived in the chat, and the next chat that drew a checkout page started from the stock rules again. Now Foundry learns your taste per project and the next mockup starts from it. It never asks, and there is nothing to press.

- **What counts.** A ♥ keep counts at once, and so does a pick you had built. A change counts when the same kind of note comes on a second mockup of the project: "less orange" on the Plans page and "too orange" on the Gift page is taste, one of them alone is a fix to one page.
- **Where it is kept.** Each one becomes a short line in the project's design guide, `.demesne/design.md`, under "Learned from your notes", and each line says where it came from:

  ```markdown
  ## Learned from your notes

  Foundry adds these from what you keep, pick and ask for twice on mockups here. Edit or delete any line.

  - Serif headings on warm paper (♥ on Plans page)
  - One accent colour, on the main button only (noted twice: Plans page, Gift page)
  - Prices set in the body face, never bold (picked on Plans page)
  ```

  It is the same file your own rules live in, so every Foundry page reads it. (In a chat with no project the lines go to your own guide, `~/.demesne/design.md`.) At most twelve lines: past that the oldest goes. A newer note that goes against a line takes its place. To drop one, say "forget that one" in a chat, or delete the line in the file.
- **What you see.** A new mockup that follows some of them gets a fourth quiet why line, "Your taste", naming which, and the answer in the chat says it in a sentence. In the chat the step reads "Taste learned" when a line is added.

How it works. The model words the rule; the daemon keeps it. Reading a mockup (`foundry_read`) hands back what you liked on it and the changes you asked for on the project's other mockups (`changes_elsewhere`, from `foundryChangesElsewhere` in `packages/storage/src/index.ts`), and notes with a ♥ and a build that matches its pick (`foundry_built`) say the same. The model keeps a line with `remember {design: true, learned_from}`, which never asks because it only records your own notes (`replaces` names the older line a newer note overrules; `forget: true` drops one). `withLearnedRule` in `apps/daemon/src/design-guide.ts` writes the section. When the guide holds learned lines, a new `html` or `svg` version says which it follows in `why.followed` ("none" when none apply); a save without it is turned back once with the lines listed.

Read about it:
- [How Claude remembers your project, Claude Code docs](https://code.claude.com/docs/en/memory): preferences kept as plain lines in a project file that every later session reads. The learned lines work the same way.
- [I Like, I Wish, I Wonder, SessionLab](https://www.sessionlab.com/methods/i-like-i-wish-i-wonder): what someone likes is feedback as much as what they want changed, which is why a keep counts at once.

## A range of styles

Options used to be three takes on one look. They all follow one design guide and one kit of colours and type, so they differed in a button or an order, never in style, and nothing said what a style was made of. Now you can ask for a range: "show me the checkout page in a few styles" gives the same screen in two or three clearly different styles.

- **One page, drawn in each style.** A style is a short list of values: the paper, the ink, one accent, the heading typeface, the body typeface and the corners (plus any more the page needs). The model writes the styles and the page once; Foundry draws that one page in each style. The words and the layout cannot differ, so what you compare is the style and nothing else, and three styles cost little more than one.
- **They have to differ.** A save is turned back when two styles share their paper and their heading typeface (one style twice), when a style has no name or does not say what it is made of, when there is one style or more than three, or when there is no pick among them.
- **Shown to compare.** On the Foundry page a row of small ones comes first, the same page in each style side by side, because three full screens down a page cannot be compared without scrolling. Under it each style gets a stage at full size. The line above a stage has the style's name, "recommended" in words on the pick, its colours as small dots, and one line on what it is made of ("Georgia and Inter · round corners"). Nothing in the row or on a line is a control.
- **Your pick is the project's style.** Say which in the chat ("go with Roastery label") and it is kept in the project's design guide, `.demesne/design.md`, under "Style": its name, where you picked it, its colours, type and corners in words, and its exact values. Every later mockup there is drawn in it and says so on its "Your taste" line. One style per project: a newer pick replaces it, and you can edit any line. Building a style ("build the second one") keeps it the same way.
- **Your taste still holds.** What Foundry learned about words and order is followed in every style. What it learned about colour and type holds only in the style that is yours today, because the others are there to be different. When the project already has a look, that look is one of the styles shown.
- **When it happens.** When you ask for styles or looks, and on a project's first page when there is no look to start from. A mockup of something that exists still starts from the real thing.

How it works. The page holds `<d-styles recommended="Clean counter">` with a `<d-style name made vars>` for each style; `vars` is a list of CSS custom properties and nothing else (`styleVars` in `packages/protocol/src/foundry-styles.ts` drops anything that is not a `--name: value` pair). The names `--paper`, `--ink`, `--accent`, `--font` and `--radius` are the kit's own, so a page built on the kit follows a style without more work; `--head` is the heading typeface. The kit (`apps/desktop/foundry-kit/parts.js`) sets one style's values on the page's root (`?option=N`, else the pick), works out the text colour on the accent and the larger corner when a style does not say, and draws nothing itself. Each style is an option of the mockup, so the Foundry page splits it into stages the way it does options (`apps/desktop/workspace/foundry-stage.ts`: `optionHead`, `glanceRow`), and `foundry_built` can compare a build with a style. `stylesProblem` is the gate in `foundry_save` and `foundry_edit`. The pick is kept with `remember {design: true, style_of: "<mockup id>", rule: "<style name>"}`, which reads the values from the mockup itself and never asks (`saveStyle` in `apps/daemon/src/design-guide.ts`). `xvfb-run -a bun scripts/check-foundry-demo.ts` checks it in the real app.

Read about it:
- [Style Tiles and How They Work, A List Apart](https://alistapart.com/article/style-tiles-and-how-they-work): showing a few distinct styles as colours, type and pieces before committing to one. Here the styles are shown on your real screen instead of on a tile.
- [Design tokens explained, Atlassian Design](https://atlassian.design/foundations/tokens/design-tokens/): a style kept as a short list of named values. That is what lets one page be drawn in three styles.

## A critic before you see it

After a page is saved, Foundry renders it off screen once, at 1280 pixels wide (a phone screen, surface `phone`, at 390 instead), and the model gets the picture back ([foundry-look.ts](../apps/daemon/src/foundry-look.ts)). Besides layout faults, the look now carries the page's **design numbers** against targets, each tied to the design guide rule it checks:

| Number | Target | Rule |
| --- | --- | --- |
| Text sizes | 3 to 6 | 3, type from the scale |
| Lead | biggest text 2.8× the body or more | 2, one focal point |
| Rhythm | 90% of spacing from six steps | 4, space from the scale |
| Aligned | 85% of text blocks share a left edge | 6, an even layout |
| Colours | 3 to 8 | 5, a small palette |
| Surface | a third of the first screen is more than blank paper | 8, depth where it earns it |

These are the same numbers the quality eval scores (`scripts/foundry-quality.ts`); until now only the eval saw them. They judge pages the model designs (`html`); the ready kinds are drawn by Demesne.

Not every page is a poster, so not every number judges every page:

- A mockup of the app itself (`<d-demesne>`) is not judged on Lead or Surface: no headline leads a window, and its surfaces are the app's own.
- A small thing saved on the `part` surface (a button, a row, a toast) is not judged on Lead or Surface either, and it may hold one text size and two colours. Told that "nothing leads" and "the screen is mostly blank", a model grows a small ask into a page.

After a look, the model tries the path the ask is about once with `foundry_try`. Controls off that path are drawn, not built, and may stay still: the model is told never to add a dialog, a form, a screen or data to make one work. (It used to be told to click every control and make each dead one do something, which is how "a little dashboard" came back with two dialogs and saved data.)

The quality eval (`scripts/eval-foundry-quality.ts`) has twelve whole-page asks, three small ones (`small-pin`, `small-toast`, `small-toggle`) and two reviews. Beside the look score it prints **As asked**: for the asks that fix something, the share of those points the page keeps (the surface the ask names, how many versions it asked for, and no more dialogs, forms, controls or bytes than the ask needs), with each miss in words. Open design questions are owed two or three options and a pick, and two review asks (`review-settings`, `review-sidebar`) are owed a review sheet that holds.

When the look finds a fault or a number off target, the fix has to say what it is fixing first. `foundry_edit` takes a `critique`: the rules the page breaks, by number, and what will change. A fix without one is turned back, and a whole new source through `foundry_save` is pointed to `foundry_edit`. A number can stay off target on purpose, with the reason in the critique. The critique is the model's own working: it is not kept and never shown to you. One fix per ask, as before.

The critique runs in a fixed order, so nothing is skipped: first impression (what the eye lands on in two seconds), usability, hierarchy, consistency with the guide and the numbers, then accessibility. Each problem is marked critical, moderate or minor, the fix goes to the first two, and one thing that works is named so the fix doesn't undo it.

The look also holds pages to the accessibility standard (WCAG 2.1 AA): text needs 4.5:1 contrast against what is behind it, or 3:1 from 24px up (18.66px when bold), and on a phone screen anything to tap must be at least 44 by 44 pixels. A link inside a sentence, a tick box with its label, a switched-off control and a desktop app drawn inside a frame are exempt. The kit's own muted text, status colours and phone-width buttons were adjusted to meet the same numbers.

The order of the critique, the states rule and the wording rules come from the checklists in Anthropic's design plugin for Claude ([knowledge-work-plugins](https://github.com/anthropics/knowledge-work-plugins)).

## A mockup you can trace

Each version keeps the trail back to why it exists and forward to what came of it:

- **The ask that made it.** The message you sent is kept with the version and quoted under the name ("You asked …"), cut to a line, in full on hover. It is a copy, so it stays after the chat is deleted. What the app folded under the message (pasted text, the marked parts of a mockup) is left out.
- **Based on.** When the model read another mockup in the same ask before making a new one, the new one is based on it, even if the model didn't say so. Naming `based_on` still wins.
- **Built in #N.** When the chat that made a mockup opened a pull request that has merged, the newest version of each mockup it made before opening that pull request says "built in #N", a link to the pull request on GitHub.
- **A name that says what it is.** `foundry_save` and `foundry_edit` turn back names like "Mockup", "Option B", "New design" or "v2", and names over six words. Options keep their letter in the version's note.
- **Search.** `foundry_read` with `query` lists the mockups whose name, description, version names, whys or asks hold every word, not only the newest fifty.

### Verified comparisons against Today

When a chat saves an HTML comparison containing Today, every proposed option needs a successful `foundry_compare` before the turn can complete. Saving the draft and running its ordinary demo are still separate operations. The verifier renders Today and all proposals at the same viewport and rejects a proposal whose rendered pixels match another panel. It then runs the same steps on Today and the selected option, and checks an explicit visible result. The proposal must pass and Today must not. For a multi-step path ending in a click, the final click alone must not produce the claimed outcome in a fresh proposal.

For example, to prove an overflow picker, use `option: "A · Overflow picker"`, `claim: "Open a hidden chat through the overflow picker"`, `steps: [{"click":"+5 chats"},{"click":"Research"}]` and `expect: {"selector":"h2.current-chat","text":"Research"}`. For a visual-only claim, use an empty step list and assert visible text or a computed CSS property with `style` and `equals`. The selector identifies the result inside the staged panel. The comparison returns both previews and the observed outcome on each side. Editing the source or walkthrough invalidates previous evidence. The final chat response includes one evidence line per option; unavailable rendering leaves the comparison unverified.
