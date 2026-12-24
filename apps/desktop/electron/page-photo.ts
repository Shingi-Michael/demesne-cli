import type { NativeImage, Rectangle, WebContents } from "electron";

const settle = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/// A picture of the page as drawn (or of one part), or null when there is none to have within `ms`. Chromium fails
/// one asked for just as the page changes size, as it does when the split opens beside it, and a moment later gives
/// it: so a failed one is asked for again. A window that is hidden or minimised may never answer: that isn't waited for.
/// Read more: https://www.electronjs.org/docs/latest/api/web-contents#contentscapturepagerect-opts
export async function photo(contents: Pick<WebContents, "capturePage" | "isDestroyed">, ms: number, part?: Rectangle): Promise<NativeImage | null> {
  const until = Date.now() + ms;
  for (let tries = 0; tries < 8 && Date.now() < until && !contents.isDestroyed(); tries++) {
    if (tries) await settle(60);
    const image = await Promise.race([(part ? contents.capturePage(part) : contents.capturePage()).catch(() => null), settle(until - Date.now()).then(() => "late" as const)]);
    if (image === "late") return null;
    if (image && !image.isEmpty()) return image;
  }
  return null;
}
