# Repository visuals

[Documentation index](../README.md) · [Project README](../../README.md)

`wordmark-dark.svg` and `wordmark-light.svg` are the README's hero: the d. mark with its ringed-planet full stop (the same symbol the app draws), the name, and the release name (Milky Way) in starlight. The README picks one with `<picture>` by the reader's colour scheme. They have no external fonts, scripts or remote resources.

The eight `demesne-*.webp` pictures (home, ask, threads, foundry, mockup, browser, models, memory) are the real app, photographed while it works. To retake them:

```sh
bun scripts/prepare-desktop.ts
bun scripts/shoot-readme.ts                      # all eight, about a minute
bun scripts/shoot-readme.ts --only=home,threads  # just these
```

On Linux without a screen, put `xvfb-run -a -s "-screen 0 1600x1000x24"` in front. [shoot-readme.ts](../../scripts/shoot-readme.ts) opens the real Electron window at 1440 × 900 and saves it at 2x as WebP, about 150 KB each.

**What is real and what is staged.** The app, the daemon, the edits, the test run, the threads, the browser page and the saved mockups are real: they happen while the script runs. The words are staged: a scripted model answers, so nothing here is a claim about how well or how fast some model works. The project is a made-up coffee subscription shop in [scripts/readme-stage](../../scripts/readme-stage), copied to a temporary folder. No personal chats, keys or files are used.

Look at every full frame before publishing it, for readability and for anything private. Update the README's alt text when a scene changes. `bun scripts/shoot-desktop.ts` is the other one: it captures every view of the app into `test-results/shots`, for reviewing a change.
