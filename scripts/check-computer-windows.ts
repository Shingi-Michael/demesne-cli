/// Computer use on a real Windows PC: drives Demesne's Windows hands
/// (packages/screen/src/hands-windows.ts) through Notepad and Calculator the
/// way the computer tool does, from behind the person's windows, and prints
/// what happened at each step. Pictures go to the folder it prints, so a
/// person (or a model) can look at them.
///
///   bun scripts/check-computer-windows.ts [--keep]
///
/// Needs only bun: the helper is compiled with the .NET Framework's csc.exe.
/// It types into a new Notepad window and leaves it open with --keep;
/// otherwise it closes what it opened without saving.
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WindowsHands } from "../packages/screen/src/hands-windows.ts";

if (process.platform !== "win32") { console.error("This check runs on Windows."); process.exit(1); }
const keep = process.argv.includes("--keep");
const out = join(tmpdir(), `demesne-computer-check-${Date.now()}`);
await mkdir(out, { recursive: true });
const hands = new WindowsHands();
hands.onStop((by) => console.log(`STOPPED by ${by}`));
let failures = 0;
const step = async (name: string, command: Record<string, unknown>) => {
  const started = Date.now();
  const reply = await hands.call(command, undefined, 60_000).catch((error: Error) => ({ error: error.message }));
  const ms = Date.now() - started;
  const shown = { ...reply } as Record<string, unknown>;
  if (Array.isArray(shown.outline)) shown.outline = `${(shown.outline as string[]).length} lines: ${(shown.outline as string[]).slice(0, 14).join(" | ")}`;
  console.log(`${reply.error ? "FAIL" : "ok  "} ${name} (${ms} ms) ${JSON.stringify(shown).slice(0, 900)}`);
  if (reply.error) failures++;
  return reply as Record<string, unknown>;
};
const picture = async (name: string, look: Record<string, unknown>) => {
  if (!look.window) return;
  try {
    const shot = await hands.picture({ window: Number(look.window), front: look.front === true });
    const file = join(out, `${name}.png`);
    await writeFile(file, shot.png);
    console.log(`     picture ${name}: ${shot.width}x${shot.height} scale ${shot.scale.toFixed(2)} -> ${file}`);
  } catch (error) { failures++; console.log(`FAIL picture ${name}: ${(error as Error).message}`); }
};
const number = (look: Record<string, unknown>, pattern: RegExp) => {
  const line = (look.outline as string[] | undefined ?? []).find((l) => pattern.test(l));
  return line ? Number(/^\[(\d+)\]/.exec(line)?.[1]) : undefined;
};

console.log(`Pictures: ${out}`);
await step("access", { do: "access", ask: true });
await step("sign on (edge, tray dot, Esc)", { do: "sign", on: true, app: "Notepad" });

// Notepad: open behind, type from behind, select, select all.
await step("open Notepad behind", { do: "open", app: "Notepad" });
let look = await step("look at Notepad", { do: "look", app: "Notepad" });
await picture("notepad-1", look);
const area = number(look, /text (area|field)/);
if (area) await step(`focus the text [${area}]`, { do: "focus", app: "Notepad", element: area });
await step("type from behind", { do: "type", app: "Notepad", text: "Hello from Demesne on Windows.\nSecond line." });
await step("select a word", { do: "select", app: "Notepad", text: "Demesne" });
look = await step("look again", { do: "look", app: "Notepad", same: true });
await picture("notepad-2-typed", look);
await step("key ctrl+a (select all from behind)", { do: "key", app: "Notepad", keys: "ctrl+a" });
await step("key end (posted)", { do: "key", app: "Notepad", keys: "end" });

// Calculator: press buttons by number from behind, then read the display.
await step("sign names Calculator", { do: "sign", on: true, app: "Calculator" });
await step("open Calculator behind", { do: "open", app: "Calculator" });
look = await step("look at Calculator", { do: "look", app: "Calculator" });
await picture("calculator-1", look);
for (const name of ["Seven", "Plus", "Five", "Equals"]) {
  const n = number(look, new RegExp(`button "${name}"`, "i"));
  if (n) await step(`press ${name} [${n}]`, { do: "press", app: "Calculator", element: n });
  else { failures++; console.log(`FAIL no "${name}" button in the outline`); }
}
look = await step("look at the result", { do: "look", app: "Calculator", same: true });
await picture("calculator-2-result", look);
console.log(`     display: ${(look.outline as string[] | undefined ?? []).filter((l) => /display|12/i.test(l)).join(" | ")}`);
// A click by point from behind, on the middle of the Clear button.
const clear = number(look, /button "Clear"/i);
if (clear) await step("press Clear", { do: "press", app: "Calculator", element: clear });
await step("scroll the Calculator (posted wheel)", { do: "scroll", app: "Calculator", x: Number(look.x) + Number(look.width) / 2, y: Number(look.y) + Number(look.height) / 2, dx: 0, dy: 2 });

// The whole screen.
const screen = await step("screen", { do: "screen", display: 1 });
if (Array.isArray(screen.windows)) console.log(`     windows: ${(screen.windows as { app: string; title: string }[]).slice(0, 12).map((w) => `${w.app} "${w.title}"`).join(" | ")}`);
try { const shot = await hands.picture({ display: 1 }); await writeFile(join(out, "screen.png"), shot.png); console.log(`     picture screen: ${shot.width}x${shot.height} (the grey edge and pointer must NOT be in it)`); } catch (error) { failures++; console.log(`FAIL screen picture: ${(error as Error).message}`); }

// In front, borrowing the real keyboard for one shortcut, then giving it back.
await step("key ctrl+n in front (borrowed)", { do: "key", app: "Notepad", keys: "ctrl+n", front: true });

console.log("Press Esc within 6 seconds to check that it stops (optional).");
await new Promise((done) => setTimeout(done, 6_000));
await step("sign off", { do: "sign", on: false });
if (!keep) {
  for (const app of ["Notepad", "Calculator"]) await step(`close ${app}`, { do: "key", app, keys: "alt+f4", front: true }).catch(() => {});
  // Notepad asks to save: answer Don't save.
  const asked = await hands.call({ do: "look", app: "Notepad" }).catch(() => ({}) as Record<string, unknown>);
  const dont = number(asked as Record<string, unknown>, /button "Don.t save"/i);
  if (dont) await step("Don't save", { do: "press", app: "Notepad", element: dont });
}
hands.close();
console.log(failures ? `${failures} step(s) failed.` : "All steps passed.");
process.exit(failures ? 1 : 0);
