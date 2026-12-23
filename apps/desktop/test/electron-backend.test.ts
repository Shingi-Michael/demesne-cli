import { expect, test } from "bun:test";
import { Backend, stoppedWords } from "../electron/backend.ts";
function backend(script: string, native = async (_method: string, _args: Record<string, unknown>) => {}) {
  return new Backend({ executable: process.execPath, args: ["-e", script], env: process.env, emit() {}, native, log() {} });
}
test("Electron host bridge correlates responses and native actions over private pipes", async () => {
  let copied = "";
  const bridge = backend(`let input='';process.stdin.on('data', chunk=>{input+=chunk;let i;while((i=input.indexOf('\\n'))>=0){const m=JSON.parse(input.slice(0,i));input=input.slice(i+1);if(m.kind==='request'){process.stdout.write(JSON.stringify({kind:'native',id:m.id,method:'copy',args:{text:m.args.text}})+'\\n');}else{process.stdout.write(JSON.stringify({kind:'response',id:m.id,ok:true,value:m.ok})+'\\n');}}});process.stdin.on('end',()=>process.exit(0));`, async (_method, args) => { copied = String(args.text); });
  try { expect(await bridge.request("copy", { text: "hello" })).toBe(true); expect(copied).toBe("hello"); }
  finally { await bridge.close(); }
});
test("host failure rejects pending requests and EOF closes only the UI host", async () => {
  const bridge = backend("process.stdin.on('data',()=>process.exit(7));");
  try { await expect(bridge.request("desktop-bootstrap")).rejects.toThrow("stopped (7)"); }
  finally { await bridge.close(); }
  const graceful = backend("process.stdin.on('data',()=>{});process.stdin.on('end',()=>process.exit(0));");
  const pending = graceful.request("desktop-bootstrap").catch(error => String(error));
  await graceful.close();
  expect(await pending).toContain("stopped (0)");
});
test("a backend that stopped says why in its own last words", async () => {
  const bridge = backend("process.stdin.on('data',()=>{process.stderr.write('Demesne desktop: That folder is gone\\n',()=>process.exit(1));});");
  try { await expect(bridge.request("desktop-bootstrap")).rejects.toThrow("That folder is gone."); }
  finally { await bridge.close(); }
  expect(stoppedWords("noise\nDemesne desktop: Use --server only once.\n", 1)).toBe("Use --server only once.");
  expect(stoppedWords("Demesne desktop: config.toml has two mistakes:\n  line 3\n  line 9\n", 1)).toBe("config.toml has two mistakes:\n  line 3\n  line 9.");
  expect(stoppedWords("Bun crashed", "SIGKILL")).toContain("stopped (SIGKILL)");
});
test("a backend that dies on its own is reported with its last lines; a quit is not", async () => {
  const crashes: Array<[string, string]> = [];
  const dying = new Backend({ executable: process.execPath, args: ["-e", "process.stdin.on('data',()=>{console.error('loading the database');console.error('out of memory');process.exit(9);});"], env: process.env, emit() {}, native: async () => {}, log() {}, crashed: (what, recent) => { crashes.push([what, recent]); } });
  try { await expect(dying.request("desktop-bootstrap")).rejects.toThrow("stopped (9)"); }
  finally { await dying.close(); }
  expect(crashes).toEqual([["backend exited (9)", "loading the database\nout of memory"]]);
  const quitting = new Backend({ executable: process.execPath, args: ["-e", "process.stdin.on('data',()=>{});process.stdin.on('end',()=>process.exit(3));"], env: process.env, emit() {}, native: async () => {}, log() {}, crashed: (what, recent) => { crashes.push([what, recent]); } });
  const pending = quitting.request("desktop-bootstrap").catch(() => {});
  await quitting.close();
  await pending;
  expect(crashes.length).toBe(1);
});
