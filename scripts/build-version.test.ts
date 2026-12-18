import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import packageJson from "../package.json" with { type: "json" };
import { buildVersionArgs, gitVersion, resolveBuildId, resolveBuildVersion, versionFromDescribe } from "./build-version.ts";

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });

for (const override of ["9.9.9", undefined]) {
  test(`compiled version keeps ${override ? "the release override" : "the version from git tags"} without runtime build settings`, () => {
    const root = mkdtempSync(join(tmpdir(), "demesne version-"));
    roots.push(root);
    const entry = join(root, "version-check.ts"), executable = join(root, process.platform === "win32" ? "version-check.exe" : "version-check");
    const versionModule = fileURLToPath(new URL("../apps/daemon/src/version.ts", import.meta.url));
    writeFileSync(entry, `import { BUILD, VERSION } from ${JSON.stringify(versionModule)};\nconsole.log(VERSION + " " + BUILD);\n`);
    const version = resolveBuildVersion({ DEMESNE_BUILD_VERSION: override });
    expect(version).toBe(override ?? gitVersion() ?? packageJson.version);
    const env = { ...process.env };
    delete env.DEMESNE_BUILD_VERSION;
    const build = Bun.spawnSync([process.execPath, "build", entry, "--compile", ...buildVersionArgs(version, "abc1234.test"), "--outfile", executable], { env });
    if (build.exitCode !== 0) throw new Error(build.stderr.toString());
    for (const runtime of [env, { ...env, DEMESNE_BUILD_VERSION: "8.8.8", DEMESNE_BUILD_ID: "other" }]) {
      const result = Bun.spawnSync([executable], { env: runtime });
      expect(result.exitCode).toBe(0);
      expect(result.stdout.toString().trim()).toBe(`${version} abc1234.test`);
    }
  }, 30_000);
}

test("a build id names the commit and the moment of the build, unless one is given", () => {
  expect(resolveBuildId({ DEMESNE_BUILD_ID: "given" })).toBe("given");
  const first = resolveBuildId({});
  expect(first).toMatch(/^[0-9a-z]+\.[0-9a-z]+$/);
  expect(buildVersionArgs("1.0.0", "b")).toEqual(["--define", 'process.env.DEMESNE_BUILD_VERSION="1.0.0"', "--define", 'process.env.DEMESNE_BUILD_ID="b"']);
});

test("a build outside the release workflow takes its version from the git tags", () => {
  expect(versionFromDescribe("v0.10.26-0-g7f4a8ab6\n")).toBe("0.10.26");
  expect(versionFromDescribe("v0.10.26-3-g7f4a8ab6")).toBe("0.10.26+dev.3.7f4a8ab");
  expect(versionFromDescribe("7f4a8ab")).toBeNull();
  expect(resolveBuildVersion({ DEMESNE_BUILD_VERSION: "1.2.3" }, () => "0.10.26")).toBe("1.2.3");
  expect(resolveBuildVersion({}, () => "0.10.26+dev.3.7f4a8ab")).toBe("0.10.26+dev.3.7f4a8ab");
  expect(resolveBuildVersion({}, () => null)).toBe(packageJson.version);
});

test("the version from git names the newest release tag reachable from a commit", () => {
  const repo = mkdtempSync(join(tmpdir(), "demesne git-version-"));
  roots.push(repo);
  const git = (...args: string[]) => { const run = Bun.spawnSync(["git", "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", ...args], { cwd: repo }); if (run.exitCode !== 0) throw new Error(run.stderr.toString()); };
  git("init", "-q");
  expect(gitVersion(repo)).toBeNull();
  git("commit", "-q", "--allow-empty", "-m", "one");
  git("tag", "v0.3.0");
  git("tag", "v0.3.1-test");
  expect(gitVersion(repo)).toBe("0.3.0");
  git("commit", "-q", "--allow-empty", "-m", "two");
  expect(gitVersion(repo)).toMatch(/^0\.3\.0\+dev\.1\.[0-9a-f]{7}$/);
});
