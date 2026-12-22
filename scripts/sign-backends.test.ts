import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { APP_ENTITLEMENTS, hardened, signingOrder, signWith } from "./sign-backends.ts";

const saved = { ...process.env };
afterEach(() => { for (const key of ["DEMESNE_SIGN_IDENTITY", "DEMESNE_SIGN_KEYCHAIN", "DEMESNE_SIGN_HARDENED"]) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; } });

test("no identity signs ad hoc; the self-signed release adds no hardened runtime", () => {
  delete process.env.DEMESNE_SIGN_IDENTITY; process.env.DEMESNE_SIGN_HARDENED = "1";
  expect(signWith(APP_ENTITLEMENTS)).toEqual(["--sign", "-"]);
  expect(hardened()).toBe(false);
  process.env.DEMESNE_SIGN_IDENTITY = "ABC"; process.env.DEMESNE_SIGN_KEYCHAIN = "/tmp/k"; delete process.env.DEMESNE_SIGN_HARDENED;
  expect(signWith(APP_ENTITLEMENTS)).toEqual(["--sign", "ABC", "--keychain", "/tmp/k"]);
});

test("a Developer ID release signs hardened, timestamped, with the program's entitlements", () => {
  process.env.DEMESNE_SIGN_IDENTITY = "ABC"; process.env.DEMESNE_SIGN_HARDENED = "1"; delete process.env.DEMESNE_SIGN_KEYCHAIN;
  expect(hardened()).toBe(true);
  expect(signWith(APP_ENTITLEMENTS)).toEqual(["--sign", "ABC", "--options", "runtime", "--timestamp", "--entitlements", APP_ENTITLEMENTS]);
  expect(signWith()).toEqual(["--sign", "ABC", "--options", "runtime", "--timestamp"]);
});

test("everything in the app is signed from the inside out, links and plain files left alone", () => {
  const root = mkdtempSync(join(tmpdir(), "sign-order-"));
  try {
    const app = join(root, "Demesne.app"), macho = Buffer.from("cffaedfe00000000", "hex");
    const file = (path: string, bytes: Buffer | string = macho) => { mkdirSync(join(app, path, ".."), { recursive: true }); writeFileSync(join(app, path), bytes); };
    file("Contents/MacOS/Demesne");
    file("Contents/Frameworks/Electron Framework.framework/Versions/A/Electron Framework");
    file("Contents/Frameworks/Electron Framework.framework/Versions/A/Libraries/libffmpeg.dylib");
    file("Contents/Frameworks/Demesne Helper.app/Contents/MacOS/Demesne Helper");
    file("Contents/Resources/backend/demesned");
    file("Contents/Resources/backend/node_modules/sharp/lib/sharp.node", Buffer.from("cafebabe00000000", "hex"));
    file("Contents/Resources/app.asar", "not code");
    file("Contents/Info.plist", "<plist/>");
    symlinkSync("Versions/A/Electron Framework", join(app, "Contents/Frameworks/Electron Framework.framework/Electron Framework"));
    const order = signingOrder(app).map(path => path.slice(app.length + 1));
    expect(order).toHaveLength(8);
    expect(order).not.toContain("Contents/Resources/app.asar");
    expect(order).not.toContain("Contents/Frameworks/Electron Framework.framework/Electron Framework");
    const before = (inner: string, outer: string) => expect(order.indexOf(inner)).toBeLessThan(order.indexOf(outer));
    before("Contents/Frameworks/Electron Framework.framework/Versions/A/Libraries/libffmpeg.dylib", "Contents/Frameworks/Electron Framework.framework");
    before("Contents/Frameworks/Electron Framework.framework/Versions/A/Electron Framework", "Contents/Frameworks/Electron Framework.framework");
    before("Contents/Frameworks/Demesne Helper.app/Contents/MacOS/Demesne Helper", "Contents/Frameworks/Demesne Helper.app");
    expect(order.at(-1)).toBe("Contents/MacOS/Demesne");
  } finally { rmSync(root, { recursive: true, force: true }); }
});
