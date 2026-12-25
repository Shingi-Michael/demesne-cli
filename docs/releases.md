# Releases

Mac releases are signed with the project's certificate, and with Developer ID plus notarization once those secrets are set; see [macOS release signing](macos-release-signing.md).

Every merge to `main` makes a release (`.github/workflows/release.yml`): it picks the next version, builds the apps, uploads them to a draft release and publishes it. Installed apps update themselves from the latest release.

## Versions

Git tags are the source of truth for the version. Each release is tagged `vX.Y.Z`; nothing writes the version back to `package.json`, since a commit to `main` would cut another release.

- **The next version** (`scripts/version.ts`): the newest `v*` tag, bumped by the commits since it. A commit whose subject starts with `feat:` or `Add ` bumps the minor version; `BREAKING CHANGE:` in a commit, or a `type!:` subject, bumps the major; anything else is a patch. Only subjects count, so a line in a squash-merge's body doesn't. Run by hand to pick one: **Actions › Release › Run workflow** with a bump or an explicit version.
- **A build's version** (`scripts/build-version.ts`): a release build gets the release's version through `DEMESNE_BUILD_VERSION`. Any other build reads the tags: exactly on a tag it is that version (`0.10.26`); past one it is that version plus how far past and the commit (`0.10.26+dev.3.7f4a8ab`). `bun scripts/build-version.ts` prints it.
- **`package.json`'s `version`** is only a fallback for a copy with no git history or tags (a source tarball). It was set to the latest tag when tags became the source of truth and is not kept up to date.

Running the daemon straight from source (`bun run daemon`) reports `package.json`'s version, or `DEMESNE_BUILD_VERSION` when set.

## Where it builds

The repository is public, so GitHub's machines build every release for free (standard runners cost a public repository nothing), and `RELEASE_RUNNER` stays unset. It matters again only for a private copy: there, Actions minutes come out of the account's monthly budget, GitHub's macOS machines bill ten minutes for each minute they run, and once the budget is spent GitHub starts no job at all ("The job was not started because an Actions budget is preventing further use").

For that case releases can build on your own Mac instead. A self-hosted runner costs no minutes.

| `RELEASE_RUNNER` variable | Jobs run on | Builds |
| --- | --- | --- |
| unset | GitHub's machines | Mac, Linux, Windows |
| `mac` | your Mac (self-hosted runner) | Mac only |

With `mac`, a release waits while the Mac is asleep or offline and builds when it is back. The release is still marked latest, though it has only the Mac app. An installed Linux or Windows app that finds no file for itself in the latest release looks through the 100 most recent releases and takes the newest one that has its file and is newer than it (`apps/desktop/electron/updater.ts`), checked against its checksum as usual; until a newer one is built it stays as it is. To build Linux and Windows, unset the variable for one run when the budget allows.

Two things don't look further back: `install.sh` without `--version` uses the latest release, so on Linux while the latest is Mac-only it builds from source when git, Bun and Node.js are there and stops otherwise (pass `--version vX.Y.Z` of a full release instead), and apps older than this lookup stay on their version until a full release is latest again.

CI (`ci.yml`) runs on pull requests only, on GitHub's machines. It no longer runs again on the push to `main`. The same checks on macOS (`ci-macos.yml`) run once a week and when started by hand from the Actions tab, since a Mac minute bills as ten.

## Old releases

Each release removes the older ones once it is published, so GitHub keeps the newest five releases and their tags (the repository variable `KEEP_RELEASES` changes the number). A tag goes only after its release does, since removing a release's tag turns the release back into a draft. Nothing needs the old ones: the next version number is the newest tag plus one, local builds name themselves from the nearest tag, the app updates from the latest release, and a rollback uses the copy kept on the computer. `install.sh --version` can only install a version that is still there. A clone made before keeps its old tags until `git fetch --prune --prune-tags`.

## Setting up the runner on the Mac

Once, with the `gh` login that can administer the repo:

```sh
mkdir -p ~/actions-runner && cd ~/actions-runner
curl -fsSL -o runner.tgz "$(gh api repos/actions/runner/releases/latest --jq '.assets[] | select(.name | test("osx-arm64-.*tar.gz$")) | .browser_download_url')"
tar xzf runner.tgz && rm runner.tgz
./config.sh --unattended --url https://github.com/Shingi-Michael/demesne-cli \
  --token "$(gh api -X POST repos/Shingi-Michael/demesne-cli/actions/runners/registration-token --jq .token)" \
  --name "$(scutil --get LocalHostName)" --replace
./svc.sh install && ./svc.sh start      # starts at login, keeps running
gh variable set RELEASE_RUNNER --body mac -R Shingi-Michael/demesne-cli
gh workflow run release.yml -R Shingi-Michael/demesne-cli   # release what is waiting
```

To go back to GitHub's machines: `gh variable delete RELEASE_RUNNER -R Shingi-Michael/demesne-cli`. To remove the runner: `./svc.sh uninstall` and `./config.sh remove --token "$(gh api -X POST repos/Shingi-Michael/demesne-cli/actions/runners/remove-token --jq .token)"`.

The runner checks out the repo into `~/actions-runner/_work`, never your own checkout, and needs `gh` on its `PATH` (Homebrew's `/opt/homebrew/bin` is picked up when it is configured from a normal shell).

## How the changelog is kept

Every release gets its notes from GitHub (`gh release create --generate-notes`), which lists the pull requests merged since the last tag. That is the per-release record.

What's new in the app (`apps/desktop/workspace/whats-new.ts`) is the short version for the person using it. A pull request that adds or changes something people can see or use adds one entry at the top: a title, one line on what it does for them, where it is or an ask that shows it, and an article to read. Fixes stay out of it.

`CHANGELOG.md` is the curated summary. Entries go under `## [Unreleased]` as plain sentences, grouped as Added, Changed, Fixed and Removed. It is cut once per minor line (when the minor version moves, or when it has grown long): the Unreleased entries become `## [X.Y.Z] - date` for the latest tag, using that tag's commit date, and Unreleased starts empty again. When cutting, keep only the latest word on anything that changed more than once.
