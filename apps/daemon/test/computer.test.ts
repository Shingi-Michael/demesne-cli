import { expect, test } from "bun:test";
import { computerAppKey, derivePersistedRule } from "@demesne/protocol";
import { allowRulesCover, parseAllowRule } from "../src/allowlist.ts";
import { appKind, COMPUTER_FILE, computerTool, parseComputer, type ComputerDriver } from "../src/computer.ts";
import { PermissionBroker } from "../src/permissions.ts";
import type { StructuredToolResult } from "../src/artifacts.ts";

/// A fake Mac: TextEdit's window at 100,50, 800×600 points, pictured at half size.
function fakeMac() {
  const calls: Record<string, unknown>[] = [];
  const pictures: unknown[] = [];
  let stop: ((by: string) => void) | undefined;
  const driver: ComputerDriver = {
    settleMs: 1,
    call: async (command) => {
      calls.push(command);
      if (command.app === "Locked") return { error: "LOCKED: the Mac is locked, so nothing on it can be seen or used; ask the person to unlock it" };
      if (command.do === "access") return { screen: true, accessibility: true };
      if (command.do === "look") return { app: "TextEdit", title: "Notes", window: 42, front: false, x: 100, y: 50, width: 800, height: 600, outline: ["[1] button \"Save\"", "[2] text area"],
        windows: ["1 window \"Notes\" (this one)", "2 window \"Todo\""], sheet: command.window === 2 };
      if (command.do === "open") return command.app === "Nowhere" ? { error: "there's no app called Nowhere on this Mac" } : { started: true, window: command.app !== "Empty", app: command.app, front: command.front === true };
      if (command.do === "screen") return { display: 1, displays: [{}, {}], x: 0, y: 0, width: 1600, height: 1000, in_front: "Finder",
        windows: [{ app: "CoreServicesUIAgent", title: "", layer: 8, x: 600, y: 300, width: 400, height: 200 }, { app: "TextEdit", title: "Notes", layer: 0, x: 100, y: 50, width: 800, height: 600 }] };
      if (command.do === "type") return { typed: true, how: command.front ? "keys" : "inserted", front: command.front === true };
      if (command.do === "key") return { pressed: true, how: command.front ? ["keys"] : command.keys === "escape" ? ["sheet button \"Cancel\""] : ["menu \"Save…\""], front: command.front === true };
      if (command.do === "press") return { how: "pressed" };
      if (command.do === "click" && Number(command.x) > 2000) return { error: "that point is over Finder, not TextEdit" };
      return { ok: true };
    },
    picture: async (bounds, _signal, window) => { pictures.push(window); return { png: new Uint8Array([1, 2]), width: bounds.width / 2, height: bounds.height / 2, scale: 0.5 }; },
    display: async (display, bounds) => { pictures.push({ display }); return { png: new Uint8Array([3]), width: bounds.width / 2, height: bounds.height / 2, scale: 0.5 }; },
    onStop: (listener) => { stop = listener; },
  };
  return { driver, calls, pictures, stop: (by = "esc") => stop?.(by) };
}

const active = new Set(["t1", "t2"]);
const stopped: string[] = [];
const options = { turnActive: (turnId: string) => active.has(turnId), stopTurn: (turnId: string) => { stopped.push(turnId); active.delete(turnId); } };
const context = (sessionId: string, turnId: string) => ({ workspaceRoot: "/tmp", signal: new AbortController().signal, sessionId, turnId });
const run = (tool: ReturnType<typeof computerTool>, input: unknown, ctx = context("s1", "t1")) => tool.executeWithArtifacts!(input, ctx) as Promise<StructuredToolResult>;

test("each app is asked for once: Always is that app", async () => {
  expect(computerAppKey({ app: "TextEdit", action: "look" })).toBe("textedit");
  expect(derivePersistedRule("computer", JSON.stringify({ app: "Figma", action: "click", x: 1, y: 2 }))).toBe("computer:figma");
  const rules = [parseAllowRule("computer:figma")!];
  expect(allowRulesCover(rules, "computer", { app: "Figma", action: "type", text: "hi" })).toBe(true);
  expect(allowRulesCover(rules, "computer", { app: "Finder", action: "look" })).toBe(false);
  const broker = new PermissionBroker();
  const waiter = broker.wait("p", "t", "s", "computer", JSON.stringify({ app: "Figma", action: "look" }), new AbortController().signal);
  broker.resolve("p", "allow_session");
  await waiter;
  expect(broker.preapproved("s", "computer", { app: "figma", action: "click", element: 2 })).toBe(true);
  expect(broker.preapproved("s", "computer", { app: "Notes", action: "look" })).toBe(false);
  const tool = computerTool(fakeMac().driver, options);
  expect(tool.permission({ app: "Finder", action: "look" })?.summary).toBe("Use Finder on your computer · Finder can open, move or delete any file");
});

test("browsers are looked at, shells clicked, password apps never", async () => {
  expect(appKind("Safari")).toBe("look");
  expect(appKind("Terminal")).toBe("click");
  expect(appKind("1Password")).toBe("never");
  expect(appKind("Demesne")).toBe("never");
  expect(appKind("TextEdit")).toBe("full");
  const tool = computerTool(fakeMac().driver, options);
  await expect(run(tool, { app: "Safari", action: "type", text: "x" })).rejects.toThrow("only looks");
  await expect(run(tool, { app: "Terminal", action: "type", text: "rm -rf ~" })).rejects.toThrow("run_command");
  await expect(run(tool, { app: "Keychain Access", action: "look" })).rejects.toThrow("never uses");
});

test("look returns the window's picture and its numbered outline, and lights the sign", async () => {
  const mac = fakeMac();
  const tool = computerTool(mac.driver, options);
  const result = await run(tool, { app: "TextEdit", action: "look" });
  const text = JSON.parse(result.text) as { outline: string; picture_size: { width: number } };
  expect(text.outline).toContain("[1] button \"Save\"");
  expect(text.picture_size.width).toBe(400);
  expect(result.images[0]!.filename).toBe(COMPUTER_FILE);
  expect(mac.calls.map((call) => call.do)).toEqual(["access", "sign", "look"]);
  expect(mac.calls[1]).toMatchObject({ on: true, app: "TextEdit" });
});

test("a point in the picture becomes a point on the screen; an element is pressed", async () => {
  const mac = fakeMac();
  const tool = computerTool(mac.driver, options);
  await expect(run(tool, { app: "TextEdit", action: "click", x: 10, y: 10 })).rejects.toThrow("look first");
  await run(tool, { app: "TextEdit", action: "look" });
  await run(tool, { app: "TextEdit", action: "click", x: 200, y: 100 });
  expect(mac.calls.find((call) => call.do === "click")).toMatchObject({ x: 500, y: 250 });
  const pressed = JSON.parse((await run(tool, { app: "TextEdit", action: "click", element: 1 })).text) as { did: string };
  expect(pressed.did).toBe("pressed [1]");
  await expect(run(tool, { app: "TextEdit", action: "click", x: 900, y: 10 })).rejects.toThrow("outside the last picture");
  await run(tool, { app: "TextEdit", action: "type", element: 2, text: "Hello\nthere" });
  expect(mac.calls.slice(-3).map((call) => call.do)).toEqual(["focus", "type", "look"]);
});

test("its own pointer works from behind; in_front borrows the person's", async () => {
  const mac = fakeMac();
  const tool = computerTool(mac.driver, options);
  await run(tool, { app: "TextEdit", action: "look" });
  // The window is pictured by its number, so it may sit behind other windows.
  expect(mac.pictures[0]).toEqual({ id: 42, front: false });
  const typed = JSON.parse((await run(tool, { app: "TextEdit", action: "type", text: "hi" })).text) as { did: string; next: string };
  expect(typed.did).toBe("typed 2 characters straight into the focused field");
  expect(typed.next).toContain("in_front: true");
  expect(mac.calls.find((call) => call.do === "type")).not.toHaveProperty("front");
  const saved = JSON.parse((await run(tool, { app: "TextEdit", action: "key", keys: "cmd+s" })).text) as { did: string };
  expect(saved.did).toBe("pressed cmd+s (through the app's menu \"Save…\")");
  const front = JSON.parse((await run(tool, { app: "TextEdit", action: "type", text: "hi", in_front: true })).text) as { did: string; next: string };
  expect(front.did).toBe("typed 2 characters in front, then your app and pointer came back");
  expect(front.next).not.toContain("in_front: true");
  expect(mac.calls.filter((call) => call.do === "type").at(-1)).toMatchObject({ front: true });
  expect(() => parseComputer({ app: "TextEdit", action: "look", in_front: true })).toThrow("no in_front");
  expect(() => parseComputer({ app: "TextEdit", action: "key", keys: "cmd+s", in_front: "yes" })).toThrow("true or false");
});

test("select finds the words in the focused field, so they can be styled from behind", async () => {
  const mac = fakeMac();
  const tool = computerTool(mac.driver, options);
  await run(tool, { app: "TextEdit", action: "look" });
  const result = JSON.parse((await run(tool, { app: "TextEdit", action: "select", text: "from Claude Code" })).text) as { did: string };
  expect(result.did).toBe("selected \"from Claude Code\"");
  expect(mac.calls.find((call) => call.do === "select")).toMatchObject({ app: "TextEdit", text: "from Claude Code" });
  expect(() => parseComputer({ app: "TextEdit", action: "select" })).toThrow("needs the text");
  await expect(run(tool, { app: "Terminal", action: "select", text: "x" })).rejects.toThrow("only looks, clicks and scrolls");
});

test("one chat at a time; Esc stops the turn and the computer is let go", async () => {
  const mac = fakeMac();
  const tool = computerTool(mac.driver, options);
  await run(tool, { app: "TextEdit", action: "look" }, context("s1", "t1"));
  await expect(run(tool, { app: "TextEdit", action: "look" }, context("s2", "t2"))).rejects.toThrow("Another chat");
  mac.stop("esc");
  expect(stopped).toEqual(["t1"]);
  expect(mac.calls.at(-1)).toMatchObject({ do: "sign", on: false });
  await expect(run(tool, { app: "TextEdit", action: "look" }, context("s1", "t1"))).rejects.toThrow("pressed Esc");
  // The other chat may now have it.
  await run(tool, { app: "TextEdit", action: "look" }, context("s2", "t2"));
});

test("bad input is refused with a hint", () => {
  expect(() => parseComputer({ app: "TextEdit", action: "fly" })).toThrow("start with look");
  expect(() => parseComputer({ app: "TextEdit", action: "click" })).toThrow("element or x and y");
  expect(() => parseComputer({ app: "TextEdit", action: "drag", x: 1, y: 1 })).toThrow("to_x");
  expect(() => parseComputer({ app: "/Applications/x", action: "look" })).toThrow("application's name");
});

test("open starts the app behind your windows, or switches to it", async () => {
  const mac = fakeMac();
  const tool = computerTool(mac.driver, options);
  const opened = JSON.parse((await run(tool, { app: "TextEdit", action: "open" })).text) as { did: string; outline: string; next: string };
  expect(opened.did).toBe("started TextEdit behind your windows");
  expect(opened.outline).toContain("[1]");
  expect(opened.next).not.toContain("in_front: true");
  expect(mac.calls.slice(-2).map((call) => call.do)).toEqual(["open", "look"]);
  const front = JSON.parse((await run(tool, { app: "TextEdit", action: "open", in_front: true })).text) as { did: string };
  expect(front.did).toBe("started TextEdit and brought it to the front");
  await expect(run(tool, { app: "Nowhere", action: "open" })).rejects.toThrow("no app called");
  await expect(run(tool, { app: "Empty", action: "open" })).rejects.toThrow("no window open yet");
  // A browser may be opened to be looked at; a password app never.
  await run(tool, { app: "Safari", action: "open" });
  await expect(run(tool, { app: "1Password", action: "open" })).rejects.toThrow("never uses");
});

test("screen shows the whole display and lists every window by app; it is asked for on its own", async () => {
  const mac = fakeMac();
  const tool = computerTool(mac.driver, options);
  expect(computerAppKey({ action: "screen" })).toBe("screen");
  expect(tool.permission({ action: "screen" })?.summary).toBe("See your whole screen");
  const result = await run(tool, { action: "screen" });
  const text = JSON.parse(result.text) as { windows: string; displays: string; picture_size: { width: number } };
  expect(text.windows).toContain("CoreServicesUIAgent at 300,150 size 200×100 (floats above apps");
  expect(text.windows).toContain("TextEdit \"Notes\" at 50,25 size 400×300");
  expect(text.displays).toContain("2 displays");
  expect(mac.pictures.at(-1)).toEqual({ display: 1 });
  expect(mac.calls.find((call) => call.do === "sign")).toMatchObject({ app: "your screen" });
  // Points from the screen picture aren't used for acting: look at the app first.
  await expect(run(tool, { app: "TextEdit", action: "click", x: 10, y: 10 })).rejects.toThrow("look first");
  expect(() => parseComputer({ action: "screen", x: 1 })).toThrow("only display");
  expect(() => parseComputer({ app: "TextEdit", action: "look", display: 2 })).toThrow("only screen");
});

test("a look lists the app's windows; window N is used until another is picked; a sheet is looked at", async () => {
  const mac = fakeMac();
  const tool = computerTool(mac.driver, options);
  const first = JSON.parse((await run(tool, { app: "TextEdit", action: "look" })).text) as { windows: string };
  expect(first.windows).toContain("2 window \"Todo\"");
  const second = JSON.parse((await run(tool, { app: "TextEdit", action: "look", window: 2 })).text) as { sheet?: string };
  expect(mac.calls.at(-1)).toMatchObject({ do: "look", window: 2 });
  expect(second.sheet).toContain("sheet is open");
  const escaped = JSON.parse((await run(tool, { app: "TextEdit", action: "key", keys: "escape" })).text) as { did: string };
  expect(escaped.did).toBe("pressed escape (the sheet's button \"Cancel\")");
  expect(mac.calls.at(-1)).toMatchObject({ do: "look", same: true });
  expect(() => parseComputer({ app: "TextEdit", action: "click", element: 1, window: 2 })).toThrow("only look takes window");
});

test("a locked Mac says so instead of no window", async () => {
  const tool = computerTool(fakeMac().driver, options);
  await expect(run(tool, { app: "Locked", action: "look" })).rejects.toThrow("the Mac is locked");
});

test("on Windows the tool speaks of a PC, Ctrl and the Start menu", async () => {
  const pc = fakeMac();
  const tool = computerTool({ ...pc.driver, system: "windows" }, options);
  expect(tool.definition.description).toContain("person's PC");
  expect(tool.definition.description).toContain("ctrl+b");
  expect(tool.definition.description).not.toContain("cmd+");
  expect(JSON.stringify(tool.definition.inputSchema)).toContain("Start menu");
  const mac = computerTool(fakeMac().driver, options);
  expect(mac.definition.description).toContain("person's Mac");
  expect(mac.definition.description).toContain("cmd+b");
  await expect(run(tool, { app: "Locked", action: "look" })).rejects.toThrow("unlock their PC");
});

test("another build of an app, or its file name, is kept to the same rules", async () => {
  for (const app of ["chrome.exe", "msedge.exe", "Google Chrome Canary", "Safari Technology Preview", "Firefox Developer Edition", "Brave Browser Beta", "Safari.app"]) expect(`${app}: ${appKind(app)}`).toBe(`${app}: look`);
  for (const app of ["cmd.exe", "WindowsTerminal.exe", "Visual Studio Code - Insiders", "Visual Studio 2022", "IntelliJ IDEA CE", "Android Studio Preview", "PowerShell 7"]) expect(`${app}: ${appKind(app)}`).toBe(`${app}: click`);
  for (const app of ["1Password 8", "1Password.exe", "KeePassXC.exe", "Keychain Access.app", "Proton Pass"]) expect(`${app}: ${appKind(app)}`).toBe(`${app}: never`);
  // Names that only look like a build stay themselves.
  for (const app of ["Preview", "Numbers", "TextEdit 1.2", "Microsoft Word"]) expect(`${app}: ${appKind(app)}`).toBe(`${app}: full`);
  // The name the app gives itself counts too, once it was looked at.
  const mac = fakeMac(), tool = computerTool({ ...mac.driver, call: async (command, signal) => ({ ...await mac.driver.call(command, signal), ...(command.do === "look" ? { app: "Terminal" } : {}) }) }, options);
  await run(tool, { app: "Konsole", action: "look" });
  await expect(run(tool, { app: "Konsole", action: "type", text: "rm -rf ~" })).rejects.toThrow("can run commands");
});

test("Windows apps are sorted like Mac ones", () => {
  expect(appKind("Microsoft Edge")).toBe("look");
  expect(appKind("Windows Terminal")).toBe("click");
  expect(appKind("PowerShell")).toBe("click");
  expect(appKind("KeePass")).toBe("never");
  expect(appKind("Credential Manager")).toBe("never");
  expect(appKind("Notepad")).toBe("full");
  expect(computerTool(fakeMac().driver, options).permission({ app: "File Explorer", action: "look" })?.summary).toBe("Use File Explorer on your computer · File Explorer can open, move or delete any file");
});
