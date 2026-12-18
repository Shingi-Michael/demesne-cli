import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";

/// What in a folder can steer the agent: its instructions, design guide and
/// `.demesne` (config with MCP servers, commands, skills, workflows, memory).
export const STEERING_FILES = ["DEMESNE.md", "AGENTS.md", "DESIGN.md", ".demesne"] as const;

/// Runs git in a folder and gives its output, or null when it fails.
export type GitRunner = (cwd: string, args: string[]) => string | null;
const runGit: GitRunner = (cwd, args) => {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", timeout: 5_000, stdio: ["ignore", "pipe", "ignore"] });
  return result.status === 0 ? result.stdout.trim() : null;
};

/// A folder the person opened themselves is trusted without asking when
/// nothing in it can steer the agent, or when it is a git repository they
/// have committed to. Anything else (a fresh clone with an AGENTS.md, a
/// folder someone sent with a .demesne) still asks once.
export function trustsWithoutAsking(root: string, git: GitRunner = runGit): boolean {
  if (!STEERING_FILES.some((name) => existsSync(join(root, name)))) return true;
  const email = git(root, ["config", "user.email"]);
  if (!email) return false;
  return Boolean(git(root, ["log", "-1", "--format=%H", "--fixed-strings", `--author=<${email}>`]));
}

/// Folders the user has said they trust. Opening a workspace lets its
/// instruction files, project commands and config steer the agent, so each
/// canonical root is confirmed once; trusting a folder covers its subfolders.
export class WorkspaceTrust {
  constructor(private readonly path: string) {}

  private read(): string[] {
    if (!existsSync(this.path)) return [];
    try {
      const value = JSON.parse(readFileSync(this.path, "utf8"));
      return Array.isArray(value?.trusted) ? value.trusted.filter((root: unknown): root is string => typeof root === "string") : [];
    } catch {
      return [];
    }
  }

  isTrusted(root: string): boolean {
    return this.read().some((trusted) => {
      const path = relative(trusted, root);
      return path === "" || (path !== ".." && !path.startsWith(`..${sep}`) && !path.startsWith(sep));
    });
  }

  list(): string[] {
    return this.read();
  }

  trust(root: string): void {
    const trusted = this.read();
    if (trusted.includes(root)) return;
    this.write([...trusted, root]);
  }

  /// Takes a folder back: a new chat there asks again, unless it is one
  /// trustsWithoutAsking lets in.
  forget(root: string): boolean {
    const trusted = this.read();
    if (!trusted.includes(root)) return false;
    this.write(trusted.filter((item) => item !== root));
    return true;
  }

  private write(trusted: string[]) {
    mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 });
    const temporary = `${this.path}.${process.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify({ trusted: [...trusted].sort() }, null, 2) + "\n", { mode: 0o600 });
    renameSync(temporary, this.path);
  }
}
