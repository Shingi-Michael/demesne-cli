/// Why a step didn't work, for a person: the tool's own message without what
/// was written for the model (the code in brackets, the hint after it).
const KNOWN: Record<string, string> = {
  EDIT_NOT_FOUND: "The words it meant to change aren't in the file.",
  EDIT_NOT_UNIQUE: "The words it meant to change are in the file more than once.",
};
export function failReason(message: string, fallback = "failed"): string {
  const said = message.trim().replace(/^(?:[A-Z]\w*)?Error: /, "");
  const code = /^\[(\w+)\]\s*/.exec(said);
  if (code && KNOWN[code[1]!.toUpperCase()]) return KNOWN[code[1]!.toUpperCase()]!;
  const words = said.slice(code?.[0].length ?? 0).split(/\s*\bHint: /)[0]!.split("\n")[0]!.trim();
  return words ? words.replace(/^./, (c) => c.toUpperCase()) : fallback;
}
