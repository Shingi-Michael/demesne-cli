/// New interactive sessions are called `Session 10:00:04 AM` until something
/// better is known. The first request names them, so Recent and History read
/// as the work done rather than clock times (Figma 1:2).

import { splitPageRide } from "./browser-split.ts";

const PLACEHOLDER = /^Session \d{1,2}[:.]\d{2}([:.]\d{2})?(\s?[AaPp]\.?[Mm]\.?)?$/;

export function isPlaceholderTitle(title: string): boolean {
  return PLACEHOLDER.test(title.trim());
}

/// The request's first line, with `@path` mentions shortened to file names,
/// whitespace collapsed, and at most `limit` characters on a word boundary. The page you
/// had open in the browser, which goes ahead of your words, is not what you asked.
export function titleFromRequest(text: string, limit = 60): string {
  const line = (splitPageRide(text)?.rest.trim() || text).split("\n").map((part) => part.trim()).find(Boolean) ?? "";
  const clean = line.replace(/(^|\s)@(\S+)/g, (_, space: string, path: string) => `${space}${path.slice(path.lastIndexOf("/") + 1)}`).replace(/\s+/g, " ").trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space >= limit / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, "")}…`;
}
