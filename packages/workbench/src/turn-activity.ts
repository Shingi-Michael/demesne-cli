
type TurnPhase = "inspect" | "change" | "verify";

const CHANGE_TOOLS = new Set(["edit_file", "write_file", "move_path", "delete_path"]);

export function classifyTurnPhase(
  name: string,
  input: Record<string, unknown> = {},
  hasChanges = false,
): TurnPhase {
  if (CHANGE_TOOLS.has(name)) return "change";
  if (name === "run_tests") return "verify";
  if (name === "run_command" && isValidationCommand(commandFrom(input) ?? "")) return "verify";
  if (hasChanges && (name === "git_diff" || name === "git_status")) return "verify";
  return "inspect";
}

function isValidationCommand(command: string): boolean {
  return /(^|\s)(test|typecheck|check|lint|build)(?=[:_-]|\s|$)/i.test(command) ||
    /(^|\s)(pytest|xcodebuild|tsc|eslint)(\s|$)/i.test(command);
}

function commandFrom(input: Record<string, unknown>): string | undefined {
  return Array.isArray(input.argv) && input.argv.every((value) => typeof value === "string")
    ? (input.argv as string[]).map(shellWord).join(" ")
    : undefined;
}

function shellWord(value: string): string {
  return /^[A-Za-z0-9_./:@%+=,-]+$/.test(value) ? value : `'${value.replaceAll("'", `'\\''`)}'`;
}

/// A step whose result says whether the work holds: a test run, or a test,
/// build, lint or type check command that ran to its end.
export function isCheck(tool: { name: string; phase: string; input: Record<string, unknown> }): boolean {
  return tool.phase === "verify" && (tool.name === "run_tests" || (tool.name === "run_command" && tool.input.background !== true));
}

/// The checks that count: one run again after a fix counts by its last run,
/// and a whole suite stands for the parts of it that ran before.
export function lastChecks<T extends { name: string; phase: string; input: Record<string, unknown>; detail?: string }>(tools: readonly T[]): T[] {
  const last = new Map<string, T>();
  for (const tool of tools.filter(isCheck)) {
    const { files, name } = tool.input, part = (Array.isArray(files) && files.length > 0) || Boolean(name);
    if (tool.name === "run_tests" && !part) for (const key of last.keys()) if (key.startsWith("run_tests ")) last.delete(key);
    const key = tool.name === "run_tests" ? `run_tests ${JSON.stringify([files ?? [], name ?? ""])}` : tool.detail ?? JSON.stringify(tool.input);
    last.delete(key);
    last.set(key, tool);
  }
  return [...last.values()];
}
