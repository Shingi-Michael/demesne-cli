/// The first sentence of an answer, without its Markdown. With `least`, a
/// short one ("Done.") brings the next along until there are that many letters.
export function firstSentence(text: string, least = 0): string | null {
  const plain = text
    .replace(/```[\s\S]*?(```|$)/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return null;
  let end = plain.search(/[.!?](\s|$)/);
  while (end >= 0 && end + 1 < least) {
    const next = plain.slice(end + 1).search(/[.!?](\s|$)/);
    end = next < 0 ? -1 : end + 1 + next;
  }
  const said = end >= 0 ? plain.slice(0, end + 1) : plain;
  return said.length > 140 ? `${said.slice(0, 139).trimEnd()}…` : said;
}
