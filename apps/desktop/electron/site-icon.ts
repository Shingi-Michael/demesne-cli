/// A site's own small picture (its favicon), for the browser's tabs (pass 300 A). The page names it, the
/// browser host fetches it, and it reaches the window as a small data: URL: no page address is ever loaded by
/// the app's own window. Pure parts here; browser-host.ts does the fetching.
/// Read more: https://developer.mozilla.org/docs/Web/HTML/Attributes/rel#icon and
/// https://www.electronjs.org/docs/latest/api/web-contents#event-page-favicon-updated

/// The most a fetched icon may weigh, and what one tab's may weigh once made small.
export const ICON_FETCH_MAX = 512 * 1024, ICON_MAX = 16 * 1024;

/// The page's icons in the order to try them: a picture we can make small first, then a drawing, then an .ico.
export function iconOrder(urls: readonly string[]): string[] {
  const rank = (url: string) => /^data:image\//i.test(url) ? 0 : /\.(png|jpe?g|webp)(\?|#|$)/i.test(url) ? 0 : /\.svg(\?|#|$)/i.test(url) ? 1 : 2;
  return [...new Set(urls)].filter((url) => /^(https?:|data:image\/)/i.test(url)).sort((a, b) => rank(a) - rank(b)).slice(0, 3);
}

/// What the bytes really are, whatever the server called them; null for anything that is not a picture.
export function iconKind(bytes: Uint8Array): "png" | "jpeg" | "gif" | "webp" | "x-icon" | "svg+xml" | null {
  const at = (from: number, ...want: number[]) => want.every((byte, i) => bytes[from + i] === byte);
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "png";
  if (at(0, 0xff, 0xd8, 0xff)) return "jpeg";
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return "gif";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "webp";
  if (at(0, 0, 0, 1, 0) && bytes.length > 22) return "x-icon";
  const start = new TextDecoder().decode(bytes.subarray(0, 1024)).replace(/^\uFEFF/, "").trimStart();
  return /^(<\?xml|<!--|<!doctype svg|<svg)/i.test(start) && /<svg[\s>]/i.test(new TextDecoder().decode(bytes)) ? "svg+xml" : null;
}

/// An .ico holds the same picture at several sizes: this keeps the smallest one that is sharp in a tab (32
/// pixels or more, else the largest), as an .ico of its own, or as the PNG it already is.
export function icoOne(bytes: Uint8Array): Uint8Array | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), count = view.getUint16(4, true);
  const all: { entry: number; size: number; from: number; long: number; bits: number }[] = [];
  for (let i = 0; i < count && 6 + (i + 1) * 16 <= bytes.length; i++) {
    const entry = 6 + i * 16, long = view.getUint32(entry + 8, true), from = view.getUint32(entry + 12, true);
    if (long > 0 && from + long <= bytes.length) all.push({ entry, size: bytes[entry] || 256, from, long, bits: view.getUint16(entry + 6, true) });
  }
  all.sort((a, b) => a.size - b.size || b.bits - a.bits);
  const best = all.find((one) => one.size >= 32) ?? all.filter((one) => one.size === all.at(-1)?.size)[0];
  if (!best) return null;
  const picture = bytes.subarray(best.from, best.from + best.long);
  if (iconKind(picture) === "png") return picture;
  const out = new Uint8Array(22 + best.long);
  out.set([0, 0, 1, 0, 1, 0]);
  out.set(bytes.subarray(best.entry, best.entry + 12), 6);
  new DataView(out.buffer).setUint32(18, 22, true);
  out.set(picture, 22);
  return out;
}

/// The fetched bytes as the tab shows them, or null when they are not a picture or stay too heavy.
/// `small` draws a PNG or JPEG at 32 pixels (Electron's nativeImage).
export function iconData(bytes: Uint8Array, small: (picture: Uint8Array) => Uint8Array | null): string | null {
  let kind = iconKind(bytes), picture: Uint8Array | null = bytes;
  if (kind === "x-icon") { picture = icoOne(bytes); kind = picture && iconKind(picture); }
  if (picture && (kind === "png" || kind === "jpeg")) { picture = small(picture); kind = "png"; }
  if (!picture?.length || !kind || picture.length > ICON_MAX) return null;
  return `data:image/${kind};base64,${Buffer.from(picture).toString("base64")}`;
}
