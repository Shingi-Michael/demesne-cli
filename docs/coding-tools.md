# Files, commands and tests

[Documentation index](README.md) · [Session tools](session-tools.md) · [Web, search and remember tools](web-and-memory-tools.md)

The tools a chat uses to change files, run commands and check its work, beyond reading and editing. How each one asks depends on the chat's mode: **Ask** asks for every change and command, **Accept edits** lets file edits and moves through but still asks for deletes and commands, **Plan** offers none of these tools, and **Auto**, where a new chat starts, runs them all.

## Files

- **`move_path`** moves or renames a file or folder, making the destination's parent folders. It won't replace something that is already there unless the call says `overwrite: true`, won't turn a file into a folder or the other way round, and won't move a folder into itself. It asks like an edit, so Accept edits covers it.
- **`delete_path`** deletes a file, or a folder when the call says `recursive: true`. It refuses protected files such as `.env` and keys. It asks even under Accept edits; only Auto deletes without asking.

## Type errors after an edit

When `edit_file` or `write_file` changes a TypeScript file (`.ts`, `.tsx`, `.mts`, `.cts`; not `.d.ts`), the result comes back with that file's type errors (up to 8), or "no errors", and up to 4 new errors the edit caused in other files. The first check in a project only notes what was already broken.

It uses the project's own TypeScript: a `tsconfig.json` between the file and the project root, and `typescript` in the project's `node_modules`. Without both there is no check, and nothing is installed. A check has 15 seconds; a project that takes longer isn't checked again for 10 minutes. One check runs per project at a time.

[type-check.ts](../apps/daemon/src/type-check.ts)

## Commands that keep running

`run_command` with `background: true` starts a command (a dev server, a watcher) and returns a handle at once. Three tools work on that handle, and none of them ask:

- **`wait_for`** waits until the command prints a line matching a pattern (a case-insensitive regular expression, or plain text), exits, or the wait runs out (default 60 seconds, at most 600). Output printed before the call counts. It returns the matching line and the last 12 lines.
- **`command_logs`** reads the command's output from an offset, up to 32 KB at a time.
- **`command_stop`** stops it: a polite signal first, then a forced one after 2 seconds.

At most 16 background commands run at once across the daemon, and each keeps the last 256 KB of each output stream.

[tools.ts](../apps/daemon/src/tools.ts) · [background.ts](../apps/daemon/src/background.ts)

## Running tests

**`run_tests`** runs some of the project's tests and returns the counts and each failure with its message (up to 12), not the whole log. It finds the runner itself by looking up from the first file: bun, vitest, jest, pytest, `go test` or `cargo test`. Give it test files or folders (up to 20), a test name to match, or neither to run the whole suite. The default time limit is 3 minutes (5 seconds to 10 minutes). When it can't read the output, or the run times out, it returns the last 60 lines instead. When it can't tell how the project runs tests, it says so and the model uses `run_command`.

It asks like a command does.

[test-run.ts](../apps/daemon/src/test-run.ts)
