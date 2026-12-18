import packageJson from "../package.json" with { type: "json" };

/** The version of a build made outside the release workflow, from git tags:
 * the release tag itself when HEAD is exactly on one (e.g. "0.10.26"), else
 * that tag plus how far past it and the commit ("0.10.26+dev.3.7f4a8ab").
 * Tags are the source of truth; the release workflow tags each release and
 * never writes the version back to package.json. Null without git or tags. */
export function gitVersion(cwd = import.meta.dir): string | null {
  try {
    const result = Bun.spawnSync(["git", "describe", "--tags", "--long", "--match", "v[0-9]*", "--exclude", "*-*"], { cwd, stderr: "ignore" });
    if (result.exitCode !== 0) return null;
    return versionFromDescribe(result.stdout.toString());
  } catch {
    return null;
  }
}

/** "v0.10.26-3-g7f4a8ab" → "0.10.26+dev.3.7f4a8ab"; "v0.10.26-0-g…" → "0.10.26". */
export function versionFromDescribe(describe: string): string | null {
  const match = /^v(\d+\.\d+\.\d+)-(\d+)-g([0-9a-f]+)$/.exec(describe.trim());
  if (!match) return null;
  const [, version, ahead, commit] = match;
  return ahead === "0" ? version! : `${version}+dev.${ahead}.${commit!.slice(0, 7)}`;
}

/** The release workflow sets DEMESNE_BUILD_VERSION; any other build takes its
 * version from git tags, and package.json's version only when there is no git. */
export function resolveBuildVersion(env: Record<string, string | undefined> = process.env, fromGit: () => string | null = gitVersion): string {
  return env.DEMESNE_BUILD_VERSION || fromGit() || packageJson.version;
}

/** Which build this is: the commit and when it was built. The app and the
 * daemon it bundles share one, so the app can tell a daemon left running
 * from an older build (the version stays the same between releases). */
export function resolveBuildId(env: Record<string, string | undefined> = process.env): string {
  if (env.DEMESNE_BUILD_ID) return env.DEMESNE_BUILD_ID;
  let commit = "dev";
  try { commit = Bun.spawnSync(["git", "rev-parse", "--short", "HEAD"], { cwd: import.meta.dir }).stdout.toString().trim() || commit; } catch {}
  return `${commit}.${Date.now().toString(36)}`;
}

/** Standalone executables keep the release version and build after the build
 * environment disappears, and cannot have their identity changed by a runtime variable. */
export function buildVersionArgs(version = resolveBuildVersion(), build = resolveBuildId()): string[] {
  return ["--define", `process.env.DEMESNE_BUILD_VERSION=${JSON.stringify(version)}`, "--define", `process.env.DEMESNE_BUILD_ID=${JSON.stringify(build)}`];
}

if (import.meta.main) console.log(resolveBuildVersion());
