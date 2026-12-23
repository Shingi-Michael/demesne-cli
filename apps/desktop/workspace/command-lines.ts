/// A command you are asked to allow, whole (pass 297): each part on its own
/// line, so a delete or a push at the end of a long one is there to read.
/// Only line breaks and indents are added; what runs is never reworded, and
/// a script this can't follow is shown exactly as written.
/// Read more: https://www.gnu.org/software/bash/manual/html_node/Lists.html

/// The words a shell is started with around a script: `sh -c "…"`.
const SHELL = /^(?:\/(?:usr\/|opt\/homebrew\/|usr\/local\/)?bin\/)?(?:sh|bash|zsh|dash)$/;
/// The script itself, when a command is one handed to a shell.
export const scriptOf = (argv: readonly string[]) => argv.length === 3 && SHELL.test(argv[0]!) && /^-l?c$/.test(argv[1]!) ? argv[2]! : null;
/// One argument as a shell would need it written.
const quoted = (arg: string) => /^[\w@%+=:,./~^-]+$/.test(arg) ? arg : `'${arg.replaceAll("'", `'\\''`)}'`;

export interface CommandLines { lines: string[]; words: string }

/// The command laid out, and what to call it: "a script of 4 commands".
export function commandLines(argv: readonly string[] | string): CommandLines {
  const script = typeof argv === "string" ? argv : scriptOf(argv);
  const lines = script === null ? [(argv as readonly string[]).map(quoted).join(" ")] : shellLines(script);
  const count = lines.filter((line) => line.trim() && !KEYWORDS_ONLY.test(line.trim())).length;
  return { lines, words: script !== null && count > 1 ? `a script of ${count} commands` : "a long command" };
}
/// Lines that hold no command of their own: a loop's head and tail.
const KEYWORDS_ONLY = /^(?:#.*|(?:for|select|case)\b.*|(?:do|done|then|else|fi|esac|[{}()])\s*[;&]*)$/;

/// A shell script, broken before && and ||, after ; and inside loops.
export function shellLines(script: string): string[] {
  // What a here-document holds is text, not commands: leave it alone.
  if (/<<-?\s*['"\\]?\w/.test(script)) return script.replace(/\n+$/, "").split("\n");
  const out: string[] = [];
  let line = "", depth = 0, quote = "", nest = 0, comment = false;
  const push = () => {
    const text = line.trim();
    line = "";
    if (!text) return;
    if (/^(?:done|fi|else|elif)\b/.test(text)) depth = Math.max(0, depth - 1);
    out.push("  ".repeat(depth) + text);
    if (/(?:^|[\s;])(?:do|then|else)$/.test(text)) depth++;
  };
  for (let at = 0; at < script.length; at++) {
    const char = script[at]!, two = script.slice(at, at + 2);
    if (comment) { if (char === "\n") { comment = false; push(); } else line += char; continue; }
    if (quote) {
      line += char;
      if (char === "\\" && quote !== "'" && at + 1 < script.length) line += script[++at]!;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "\\" && at + 1 < script.length) { line += char + script[++at]!; continue; }
    if (char === "'" || char === '"' || char === "`") { quote = char; line += char; continue; }
    if (char === "(" || char === "{") nest++;
    if ((char === ")" || char === "}") && nest) nest--;
    if (nest) { line += char; continue; }
    if (char === "#" && (!line || /\s$/.test(line))) { comment = true; line += char; continue; }
    if (char === "\n") { push(); continue; }
    if (two === "&&" || two === "||") { push(); line = two; at++; continue; }
    if (char === ";" && script[at + 1] !== ";" && script[at - 1] !== ";") {
      line += char;
      // "for x in y; do" stays one line.
      if (!/^\s*(?:do|then)\b/.test(script.slice(at + 1))) push();
      continue;
    }
    line += char;
    if (/(?:^|[\s;])(?:do|then|else)$/.test(line) && /^\s/.test(script.slice(at + 1)) && /^\s*(?:for|while|until|if|elif|else|do|then)\b/.test(line)) push();
  }
  push();
  // Nothing may go missing or change on the way.
  const bare = (text: string) => text.replace(/\s+/g, "");
  return quote || bare(out.join("")) !== bare(script) ? script.replace(/\n+$/, "").split("\n") : out;
}
