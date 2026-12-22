import { app, crashReporter } from "electron";
import { homedir, release } from "node:os";
import { join } from "node:path";
import { CRASH_LOG_NAME, describeError, writeCrash } from "../../../packages/protocol/src/crash-log.ts";

/// The app's side of the crash log (packages/protocol/src/crash-log.ts): an
/// entry in ~/.demesne/crashes.log for each uncaught error in this process, a
/// window page or helper process that dies, and the backend dying on its own.
/// Native crashes also leave a minidump in the app's Crashpad folder
/// (app.getPath("crashDumps")); none is uploaded. The daemon writes to the
/// same file (apps/daemon/src/main.ts).

export const crashLogFile = () => join(process.env.DEMESNE_DATA_DIR?.trim() || join(homedir(), ".demesne"), CRASH_LOG_NAME);

/// Promise rejections nobody handled are logged too, but only this many a
/// run: one misbehaving loop mustn't fill the file.
const MAX_REJECTIONS = 20;

export function recordCrash(part: string, what: string, detail?: string) {
  return writeCrash(crashLogFile(), { part, what, detail, version: app.getVersion(), platform: process.platform, arch: process.arch, osRelease: release() });
}

/// What kind of page a web contents shows, without its address: the address
/// of a site the model browsed is yours, and this log gets pasted into issues.
function pageKind(contents: Electron.WebContents): string {
  let scheme = "";
  try { scheme = new URL(contents.getURL()).protocol.replace(/:$/, ""); } catch {}
  if (scheme === "demesne" || scheme === "file") return "the Demesne window";
  if (scheme === "foundry") return "a Foundry page";
  if (scheme === "http" || scheme === "https") return "a browser page";
  return `a ${contents.getType()} page`;
}

/// Starts the crash log for this process. Call as early as possible: Crashpad
/// only catches native crashes from processes started after it.
export function startCrashLog(log: (message: string) => void) {
  try {
    crashReporter.start({ uploadToServer: false, compress: true });
  } catch (error) { log(`Crash dumps are off: ${String(error)}`); }
  // The monitor sees an uncaught error without changing what Electron does with it.
  process.on("uncaughtExceptionMonitor", (error, origin) => { recordCrash("desktop", origin === "unhandledRejection" ? "unhandled promise rejection" : "uncaught exception", describeError(error)); });
  let rejections = 0;
  process.on("unhandledRejection", reason => {
    if (++rejections > MAX_REJECTIONS) return;
    log(`Unhandled promise rejection: ${describeError(reason)}`);
    recordCrash("desktop", "unhandled promise rejection", describeError(reason));
  });
  app.on("render-process-gone", (_event, contents, details) => {
    if (details.reason === "clean-exit") return;
    recordCrash("window", `${pageKind(contents)} stopped (${details.reason}, exit code ${details.exitCode})`, `Native crash dumps, if any: ${safeDumps()}`);
  });
  app.on("child-process-gone", (_event, details) => {
    if (details.reason === "clean-exit") return;
    const name = details.name || details.serviceName || details.type;
    recordCrash("desktop", `${name} process stopped (${details.reason}, exit code ${details.exitCode})`, `Native crash dumps, if any: ${safeDumps()}`);
  });
}

function safeDumps() {
  try { return app.getPath("crashDumps"); } catch { return "(unknown)"; }
}
