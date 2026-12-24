/// Runs one task through Demesne with no window and no person: starts the
/// daemon in a private home, opens a chat on Auto in the task folder, sends
/// the task, allows anything still asked, and exits when the turn ends.
/// Used by the Harbor (Terminal-Bench) adapter in scripts/bench/harbor_demesne.py.
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { DemesneClient } from "../../packages/client/src/index.ts";

const instruction = readFileSync(process.argv[2] ?? "/dev/stdin", "utf8");
const workspace = process.env.DEMESNE_BENCH_WORKSPACE || process.cwd();
const daemon = process.env.DEMESNE_BENCH_DAEMON || join(dirname(process.execPath), "demesned");
const logs = process.env.DEMESNE_BENCH_LOGS || "/logs/agent";
const url = process.env.DEMESNE_BENCH_URL ?? "";
const model = process.env.DEMESNE_BENCH_MODEL!;
const key = process.env.DEMESNE_BENCH_KEY ?? "";
const context = Number(process.env.DEMESNE_BENCH_CONTEXT || 131072);
const output = Number(process.env.DEMESNE_BENCH_OUTPUT || 16384);
const limit = Number(process.env.DEMESNE_BENCH_MINUTES || 0);
mkdirSync(logs, { recursive: true });
const eventsFile = join(logs, "demesne-events.jsonl");
const say = (line: string) => { process.stdout.write(line + "\n"); };

const home = mkdtempSync(join(tmpdir(), "demesne-bench-"));
const config = join(home, "config.toml");
const toml = (value: string) => JSON.stringify(value);
// A Codex plan run: the model is codex/<slug> and the sign-in is a copy of the
// person's Codex vault, given as DEMESNE_BENCH_CODEX_VAULT (a file path).
const codexVault = process.env.DEMESNE_BENCH_CODEX_VAULT;
if (codexVault) { mkdirSync(join(home, "data/auth"), { recursive: true, mode: 0o700 }); chmodSync(join(home, "data"), 0o700); writeFileSync(join(home, "data/auth/codex.json"), readFileSync(codexVault), { mode: 0o600 }); }
writeFileSync(config, [
  "[daemon]", 'auto_start = "never"', "",
  "[provider]", ...(codexVault ? ['id = "Codex"', 'auth = "codex"'] : ['id = "bench"', `url = ${toml(url)}`]), `model = ${toml(model)}`,
  ...(key ? [`api_key = ${toml(key)}`] : []),
  `context_window = ${context}`, `max_output_tokens = ${output}`, "",
  "[agent]", "max_model_rounds = 400", "max_tool_calls = 1000", "",
].join("\n"), { mode: 0o600 });

const reservation = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
const port = reservation.port; await reservation.stop(true);
const child = Bun.spawn([daemon], {
  env: { ...process.env, HOME: home, DEMESNE_CONFIG_FILE: config, DEMESNE_DATA_DIR: join(home, "data"),
    DEMESNE_HOST: "127.0.0.1", DEMESNE_PORT: String(port), DEMESNE_BROWSER: "hidden",
    DEMESNE_NATIVE_RUNTIME_DIR: dirname(daemon) },
  stdout: Bun.file(join(logs, "daemon.log")), stderr: Bun.file(join(logs, "daemon.err.log")),
});
const server = `http://127.0.0.1:${port}`;
const ready = Date.now() + 30_000;
while (Date.now() < ready) {
  try { if ((await fetch(`${server}/healthz`)).ok && existsSync(join(home, "data/daemon.token"))) break; } catch {}
  if (child.exitCode !== null) { say(`daemon exited ${child.exitCode}`); process.exit(1); }
  await Bun.sleep(100);
}
const client = new DemesneClient({ server, token: readFileSync(join(home, "data/daemon.token"), "utf8").trim() });
const { session } = await client.createSession({ title: "bench", workspacePath: workspace, trustWorkspace: true, autoApprove: true });
const note = "\n\nYou are running unattended: no person can answer questions or approve anything. Work in the terminal until the task is fully done, then stop.";
const { turn, eventId } = await client.submitTurn(session.id, { content: instruction + note, permissionMode: "allow" });
say(`demesne: session ${session.id} turn ${turn.id} model ${model}`);

let status = "unknown";
const stop = limit > 0 ? setTimeout(() => { void client.cancelTurn(turn.id).catch(() => {}); }, limit * 60_000) : null;
let text = "";
for await (const event of client.streamEvents(session.id, eventId - 1)) {
  appendFileSync(eventsFile, JSON.stringify(event) + "\n");
  const payload = (event as { payload?: Record<string, unknown> }).payload ?? {};
  switch (event.type) {
    case "permission.requested": {
      const id = String(payload.permissionId ?? payload.id ?? "");
      if (id) await client.resolvePermission(id, "allow_session").catch((e) => say(`allow failed: ${e}`));
      break;
    }
    case "question.requested": {
      const id = String(payload.questionId ?? payload.id ?? "");
      const revision = Number((payload as { revision?: number }).revision ?? 0);
      if (id) await client.questionAction(id, { action: "cancel", revision }).catch((e) => say(`question cancel failed: ${e}`));
      break;
    }
    case "tool.call_started": say(`tool: ${String(payload.toolName ?? payload.name ?? "")}`); break;
    case "message.delta": text += String(payload.delta ?? payload.text ?? ""); break;
    case "message.completed": if (text) say(`model: ${text.slice(0, 2000)}`); text = ""; break;
    case "model.request_failed": case "turn.failed": say(`${event.type}: ${JSON.stringify(payload).slice(0, 1500)}`); break;
  }
  if (["turn.completed", "turn.failed", "turn.cancelled", "turn.interrupted"].includes(event.type)) { status = event.type; break; }
}
if (stop) clearTimeout(stop);
say(`demesne: ${status}`);
child.kill("SIGTERM"); await child.exited;
process.exit(0);
