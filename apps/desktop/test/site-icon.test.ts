import { expect, test } from "bun:test";
import { ICON_MAX, icoOne, iconData, iconKind, iconOrder } from "../electron/site-icon.ts";

const png = (fill = 0, long = 40) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, ...new Array(long).fill(fill)]);
/// An .ico holding these pictures: each [size, bytes].
const ico = (pictures: [number, Uint8Array][]) => {
  const head = 6 + pictures.length * 16, out = new Uint8Array(head + pictures.reduce((sum, [, one]) => sum + one.length, 0)), view = new DataView(out.buffer);
  out.set([0, 0, 1, 0, pictures.length, 0]);
  let from = head;
  pictures.forEach(([size, bytes], i) => {
    const entry = 6 + i * 16;
    out[entry] = out[entry + 1] = size % 256; view.setUint16(entry + 6, 32, true); view.setUint32(entry + 8, bytes.length, true); view.setUint32(entry + 12, from, true);
    out.set(bytes, from); from += bytes.length;
  });
  return out;
};

test("icons are tried smallest work first, and only web and data addresses", () => {
  expect(iconOrder(["https://a.com/favicon.ico", "https://a.com/i.svg?v=2", "https://a.com/i.png", "https://a.com/i.png", "file:///etc/passwd", "javascript:1"]))
    .toEqual(["https://a.com/i.png", "https://a.com/i.svg?v=2", "https://a.com/favicon.ico"]);
});

test("a picture is known by its bytes, and a page is not a picture", () => {
  const text = (words: string) => new TextEncoder().encode(words);
  expect(iconKind(png())).toBe("png");
  expect(iconKind(text('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBe("svg+xml");
  expect(iconKind(text("<!doctype html><title>Not found</title><svg></svg>"))).toBeNull();
  expect(iconKind(text(""))).toBeNull();
});

test("an .ico keeps the size a tab needs", () => {
  const bitmap = (fill: number) => new Uint8Array(60).fill(fill);
  const one = icoOne(ico([[16, bitmap(1)], [32, bitmap(2)], [48, bitmap(3)]]))!;
  expect(iconKind(one)).toBe("x-icon");
  expect([one[4], one[6], one.length, one[22]]).toEqual([1, 32, 82, 2]);
  expect(icoOne(ico([[16, bitmap(1)]]))![6]).toBe(16);
  expect(icoOne(ico([[16, bitmap(1)], [0, png(7)]]))).toEqual(png(7));
  // A broken one names bytes it does not have.
  expect(icoOne(ico([[32, bitmap(1)]]).subarray(0, 50))).toBeNull();
});

test("what reaches the window is a small picture, or nothing", () => {
  const same = (picture: Uint8Array) => picture;
  expect(iconData(png(), same)).toStartWith("data:image/png;base64,iVBOR");
  expect(iconData(png(0, ICON_MAX + 1), same)).toBeNull();
  expect(iconData(png(0, ICON_MAX + 1), () => png())).toStartWith("data:image/png;base64,");
  expect(iconData(png(), () => null)).toBeNull();
  expect(iconData(new TextEncoder().encode("<html></html>"), same)).toBeNull();
});
