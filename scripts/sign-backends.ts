import { existsSync, lstatSync, openSync, readSync, closeSync, readdirSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

/// Apple silicon kills a program whose signature doesn't match its contents:
/// the backend exits with SIGKILL the moment the app starts it, and the window
/// says "Desktop backend exited (SIGKILL)". Bun's compiled backends can come
/// out with a stale linker signature, so every place that makes them signs
/// them and checks the signature before the build counts as done.
export const BACKENDS = ["demesne-host", "demesne-desktop-host", "demesned"] as const;

/// Who signs. Releases set DEMESNE_SIGN_IDENTITY to the project's own
/// self-signed certificate (its SHA-1, see docs/macos-release-signing.md),
/// and DEMESNE_SIGN_KEYCHAIN to the keychain holding it (which must also be on
/// the keychain search list, or codesign can't find the key). macOS then knows
/// every release as the same app, so permissions such as Screen Recording
/// survive updates. Without it, "-" signs ad hoc: fine for this Mac, but
/// each build is a new app to macOS and its permissions start over.
///
/// A Developer ID release (DEMESNE_SIGN_HARDENED=1, set by the release
/// workflow when the Developer ID certificate is there) also turns on the
/// hardened runtime with a secure timestamp, which notarization requires, and
/// gives each program the entitlements it needs (apps/desktop/entitlements).
export function signWith(entitlements?: string): string[] {
  const identity = process.env.DEMESNE_SIGN_IDENTITY?.trim();
  if (!identity) return ["--sign", "-"];
  const keychain = process.env.DEMESNE_SIGN_KEYCHAIN?.trim();
  return ["--sign", identity, ...(keychain ? ["--keychain", keychain] : []),
    ...(hardened() ? ["--options", "runtime", "--timestamp", ...(entitlements ? ["--entitlements", entitlements] : [])] : [])];
}

/// Whether this build is signed for Developer ID and notarization (see signWith).
export function hardened(): boolean {
  return process.env.DEMESNE_SIGN_HARDENED === "1" && Boolean(process.env.DEMESNE_SIGN_IDENTITY?.trim());
}

const ENTITLEMENTS = resolve(import.meta.dir, "../apps/desktop/entitlements");
export const APP_ENTITLEMENTS = join(ENTITLEMENTS, "app.plist");
export const BACKEND_ENTITLEMENTS = join(ENTITLEMENTS, "backend.plist");

/// Mach-O's first four bytes: 64- and 32-bit, either byte order, and universal.
const MACHO = new Set(["feedfacf", "cffaedfe", "feedface", "cefaedfe", "cafebabe", "bebafeca"]);
function isMachO(file: string): boolean {
  let fd: number | undefined;
  try {
    fd = openSync(file, "r");
    const head = Buffer.alloc(4);
    return readSync(fd, head, 0, 4, 0) === 4 && MACHO.has(head.toString("hex"));
  } catch { return false; } finally { if (fd !== undefined) closeSync(fd); }
}

/// Everything inside an app that must carry its own signature, in the order
/// to sign it: deepest first, so a bundle is sealed only after what it holds.
/// Programs and libraries (by their Mach-O header), and nested bundles
/// (frameworks, helper apps). Links are skipped: they point at something
/// already in the list. Apple asks for this, not `codesign --deep`:
/// https://developer.apple.com/documentation/xcode/creating-distribution-signed-code-for-the-mac
export function signingOrder(app: string): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name), info = lstatSync(path);
      if (info.isSymbolicLink()) continue;
      if (info.isDirectory()) {
        walk(path);
        if (/\.(framework|app|xpc|appex)$/.test(name)) found.push(path);
      } else if (info.isFile() && isMachO(path)) found.push(path);
    }
  };
  walk(app);
  const depth = (path: string) => relative(app, path).split(sep).length;
  return found.sort((a, b) => depth(b) - depth(a) || a.localeCompare(b));
}

/// Signs a whole app for Developer ID: every nested program, library and
/// bundle from the inside out (signingOrder), then the app. Backends get
/// Bun's entitlements, apps and helpers Electron's, libraries none.
export async function signAppHardened(app: string) {
  const backends = new Set(BACKENDS.map(name => join(app, "Contents/Resources/backend", name)));
  for (const path of signingOrder(app)) {
    const entitlements = backends.has(path) ? BACKEND_ENTITLEMENTS
      : path.endsWith(".app") || isMainExecutable(path) ? APP_ENTITLEMENTS : undefined;
    await codesign(["--force", ...signWith(entitlements), path]);
  }
  await codesign(["--force", ...signWith(APP_ENTITLEMENTS), app]);
  await codesign(["--verify", "--deep", "--strict", app]);
}

/// An app's or helper's own program (Contents/MacOS/<name>), which runs under the app's entitlements.
function isMainExecutable(path: string): boolean {
  return path.split(sep).slice(-2, -1)[0] === "MacOS";
}

export async function codesign(args: string[]) {
  const run = Bun.spawn(["codesign", ...args], { stdout: "ignore", stderr: "pipe" });
  if (await run.exited !== 0) throw new Error(`codesign ${args.join(" ")} failed: ${(await new Response(run.stderr).text()).trim()}`);
}

/// Signs the named programs in a folder (signWith) and verifies each; does nothing off macOS.
export async function signBackends(folder: string, names: readonly string[] = BACKENDS) {
  if (process.platform !== "darwin") return;
  for (const name of names) {
    const file = join(folder, name);
    if (!existsSync(file)) throw new Error(`${folder} is missing ${name}`);
    await codesign(["--force", ...signWith(BACKEND_ENTITLEMENTS), file]);
    await codesign(["--verify", "--strict", file]);
  }
}
