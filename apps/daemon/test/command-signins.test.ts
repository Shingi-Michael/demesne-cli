import { expect, test } from "bun:test";
import { lstatSync, mkdirSync, mkdtempSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { linkKeychain, signinEnv, toolArguments, ToolRegistry } from "../src/tools.ts";
import { commandPath } from "../src/tool-dirs.ts";

const scratch = () => mkdtempSync(join(tmpdir(), "demesne-signins-"));

test("commands read your own gh config and global git config, not the scratch home's", () => {
  const home = scratch();
  try {
    mkdirSync(join(home, ".config", "gh"), { recursive: true });
    writeFileSync(join(home, ".gitconfig"), "[user]\n\tname = Someone\n");
    expect(signinEnv(home, { SSH_AUTH_SOCK: "/tmp/agent.sock" })).toEqual({
      GH_CONFIG_DIR: join(home, ".config", "gh"),
      GIT_CONFIG_GLOBAL: join(home, ".gitconfig"),
      SSH_AUTH_SOCK: "/tmp/agent.sock",
    });
    // Explicit settings win; nothing is invented when there is nothing there.
    expect(signinEnv(home, { GH_CONFIG_DIR: "/elsewhere/gh", GIT_CONFIG_GLOBAL: "/elsewhere/git" })).toEqual({ GH_CONFIG_DIR: "/elsewhere/gh", GIT_CONFIG_GLOBAL: "/elsewhere/git" });
    expect(signinEnv(scratch(), {})).toEqual({});
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test("on Linux commands reach the Secret Service, where gh and git keep the token", () => {
  const home = scratch();
  try {
    const env = { DBUS_SESSION_BUS_ADDRESS: "unix:path=/run/user/1000/bus", XDG_RUNTIME_DIR: "/run/user/1000", DISPLAY: ":0" };
    expect(signinEnv(home, env, "linux")).toEqual({ DBUS_SESSION_BUS_ADDRESS: "unix:path=/run/user/1000/bus", XDG_RUNTIME_DIR: "/run/user/1000" });
    expect(signinEnv(home, { XDG_RUNTIME_DIR: "/run/user/1000" }, "linux")).toEqual({ XDG_RUNTIME_DIR: "/run/user/1000" });
    expect(signinEnv(home, env, "darwin")).toEqual({});
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test("commands get a fixed PATH: system folders first, then where bun, cargo, nvm and Linuxbrew install", () => {
  const home = scratch();
  try {
    mkdirSync(join(home, ".nvm", "versions", "node", "v22.1.0", "bin"), { recursive: true });
    const path = commandPath(home, "linux").split(":");
    expect(path.slice(0, 4)).toEqual(["/usr/bin", "/bin", "/usr/sbin", "/sbin"]);
    for (const dir of [join(home, ".local", "bin"), join(home, ".bun", "bin"), join(home, ".cargo", "bin"), join(home, ".nvm", "versions", "node", "v22.1.0", "bin"), "/home/linuxbrew/.linuxbrew/bin", "/opt/homebrew/bin", "/usr/local/bin"]) expect(path).toContain(dir);
    // The daemon's own PATH doesn't leak in, so a command sees the same programs from the Dock or a terminal.
    const saved = process.env.PATH;
    process.env.PATH = "/somewhere/odd/bin";
    try { expect(commandPath(home, "linux")).not.toContain("/somewhere/odd/bin"); } finally { process.env.PATH = saved; }
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test("on a Mac the scratch home links to your keychain folder once; elsewhere it doesn't", () => {
  const home = scratch(), tool = scratch(), other = scratch();
  try {
    mkdirSync(join(home, "Library", "Keychains"), { recursive: true });
    linkKeychain(tool, home, "darwin");
    linkKeychain(tool, home, "darwin");
    const link = join(tool, "Library", "Keychains");
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(readlinkSync(link)).toBe(join(home, "Library", "Keychains"));
    linkKeychain(other, home, "linux");
    expect(lstatSync(join(other, "Library"), { throwIfNoEntry: false })).toBeUndefined();
  } finally { for (const dir of [home, tool, other]) rmSync(dir, { recursive: true, force: true }); }
});

test("a tool called with empty arguments (git_status) runs as if given {}", async () => {
  expect(toolArguments("")).toEqual({});
  expect(toolArguments("  \n")).toEqual({});
  expect(toolArguments('{"staged":true}')).toEqual({ staged: true });
  expect(() => toolArguments("{oops")).toThrow();
  const status = new ToolRegistry().get("git_status")!;
  const result = JSON.parse(await status.execute(toolArguments(""), { workspaceRoot: process.cwd(), signal: new AbortController().signal })) as { branch: string };
  expect(typeof result.branch).toBe("string");
});
