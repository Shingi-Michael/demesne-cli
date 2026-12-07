import { expect, test } from "bun:test";
import { AGY_BRIDGE_RULE, agentArgs, agyBridgePlugin, parseAgentLine } from "../src/agent-cli.ts";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BRIDGE_TOOL, ComputerBridge } from "../src/computer-bridge.ts";

function bridge(turn: string | null = "t1") {
  const runs: { turnId: string; args: string }[] = [];
  const made = new ComputerBridge({
    definition: () => ({ name: "computer", description: "Use an app", inputSchema: { type: "object", properties: {} } }),
    turnOf: (chat) => chat === "c1" ? turn : null,
    run: async (turnId, _name, args) => { runs.push({ turnId, args }); return { text: "{\"did\":\"pressed [1]\"}", images: [{ data: new Uint8Array([1, 2, 3]), mimeType: "image/png" }] }; },
  }, "http://127.0.0.1:7337");
  return { made, runs };
}
const post = (url: string, body: unknown) => new Request(url, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

test("a Claude Code chat gets its own address, and the tool it may call", () => {
  const { made } = bridge();
  const one = made.forChat("c1")!, again = made.forChat("c1")!, other = made.forChat("c2")!;
  expect(one.url).toMatch(/^http:\/\/127\.0\.0\.1:7337\/v1\/mcp\/[0-9a-f]{48}$/);
  expect(again.url).toBe(one.url);
  expect(other.url).not.toBe(one.url);
  expect(one.allow).toEqual([BRIDGE_TOOL]);
  expect(made.owns(one.url.split("/").pop()!)).toBe(true);
  expect(made.owns("guess")).toBe(false);
});

test("it speaks MCP: initialize, list, call with the picture", async () => {
  const { made, runs } = bridge();
  const url = made.forChat("c1")!.url;
  const token = url.split("/").pop()!;
  const signal = () => undefined;
  const init = await (await made.handle(token, post(url, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }), signal)).json() as { result: { capabilities: unknown } };
  expect(init.result.capabilities).toEqual({ tools: {} });
  expect((await made.handle(token, post(url, { jsonrpc: "2.0", method: "notifications/initialized" }), signal)).status).toBe(202);
  const list = await (await made.handle(token, post(url, { jsonrpc: "2.0", id: 2, method: "tools/list" }), signal)).json() as { result: { tools: { name: string }[] } };
  expect(list.result.tools.map((tool) => tool.name)).toEqual(["computer"]);
  const call = await (await made.handle(token, post(url, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "computer", arguments: { app: "TextEdit", action: "look" } } }), signal)).json() as { result: { content: { type: string; data?: string }[]; isError?: boolean } };
  expect(runs).toEqual([{ turnId: "t1", args: "{\"app\":\"TextEdit\",\"action\":\"look\"}" }]);
  expect(call.result.content.map((part) => part.type)).toEqual(["text", "image"]);
  expect(call.result.content[1]!.data).toBe("AQID");
  expect(call.result.isError).toBeUndefined();
  expect((await made.handle(token, new Request(url), signal)).status).toBe(405);
});

test("no running turn: the call says so instead of acting", async () => {
  const { made, runs } = bridge(null);
  const url = made.forChat("c1")!.url;
  const reply = await (await made.handle(url.split("/").pop()!, post(url, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "computer", arguments: {} } }), () => undefined)).json() as { result: { isError: boolean } };
  expect(reply.result.isError).toBe(true);
  expect(runs).toEqual([]);
});

test("claude -p gets the config before its other flags; the bridged step isn't shown twice", () => {
  const args = agentArgs("claude", "do it", null, {}, [BRIDGE_TOOL], "http://127.0.0.1:7337/v1/mcp/abc");
  expect(args.slice(0, 5)).toEqual(["-p", "--allowedTools", BRIDGE_TOOL, "--mcp-config", "{\"mcpServers\":{\"demesne\":{\"type\":\"http\",\"url\":\"http://127.0.0.1:7337/v1/mcp/abc\"}}}"]);
  expect(args.at(-1)).toBe("do it");
  const line = JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", id: "x", name: BRIDGE_TOOL, input: { app: "TextEdit" } }] } });
  expect(parseAgentLine("claude", line, "/tmp")).toEqual([]);
});

test("codex exec gets the same address as config overrides, called without asking", () => {
  const args = agentArgs("codex", "do it", null, {}, [], "http://127.0.0.1:7337/v1/mcp/abc");
  expect(args).toContain("mcp_servers.demesne.url=\"http://127.0.0.1:7337/v1/mcp/abc\"");
  expect(args).toContain("mcp_servers.demesne.default_tools_approval_mode=\"approve\"");
  expect(args.at(-1)).toBe("do it");
  expect(agentArgs("codex", "do it", null)).not.toContain("-c");
});

test("Antigravity finds it as a plugin in Demesne's own folder, allowed by its one rule", () => {
  const data = mkdtempSync(join(tmpdir(), "agy-bridge-"));
  const dir = agyBridgePlugin(data, "chat/1", "http://127.0.0.1:7337/v1/mcp/abc");
  expect(dir.startsWith(join(data, "agy-bridge"))).toBe(true);
  expect(JSON.parse(readFileSync(join(dir, ".agents", "plugins", "demesne", "mcp_config.json"), "utf8"))).toEqual({ mcpServers: { demesne: { url: "http://127.0.0.1:7337/v1/mcp/abc" } } });
  const args = agentArgs("gemini", "do it", null, {}, ["read_file(/p)"], "http://127.0.0.1:7337/v1/mcp/abc", dir);
  expect(args[args.indexOf("--add-dir") + 1]).toBe(dir);
  expect(JSON.parse(args[args.indexOf("--settings") + 1]!)).toEqual({ permissions: { allow: ["read_file(/p)", AGY_BRIDGE_RULE] } });
  const line = JSON.stringify({ event: "step_update", step_update: { step_type: "tool", state: "DONE", tool_name: "call_mcp_tool", tool_info: { parameters: { ServerName: "demesne_demesne", ToolName: "computer" } } } });
  expect(parseAgentLine("gemini", line, "/tmp")).toEqual([]);
});
