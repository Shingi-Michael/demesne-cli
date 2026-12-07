/// Demesne's computer tool for Claude Code chats (computer use, step 4). A
/// chat on a Claude Code model runs `claude -p`, which only uses its own
/// tools, so Demesne serves its computer tool to it as a small local MCP
/// server: Claude Code calls `mcp__demesne__computer`, the daemon runs it as a
/// step of that chat's turn, with the same per-app asks, the same soft edge
/// and Esc, and sends back the picture. Each chat gets its own unguessable
/// address; it only works while that chat has a turn running.
import { randomBytes } from "node:crypto";
import type { ProviderToolDefinition } from "@demesne/providers";
import type { ImageOutput } from "./artifacts.ts";
import { MCP_PROTOCOL_VERSION } from "./mcp.ts";

export const BRIDGE_SERVER = "demesne";
export const BRIDGE_TOOL = `mcp__${BRIDGE_SERVER}__computer`;

export interface BridgeHost {
  /// The tool as Demesne's own models see it.
  definition(): ProviderToolDefinition | null;
  /// The chat's running turn, if it has one.
  turnOf(chatId: string): string | null;
  /// Runs Demesne's tool as a step of that turn: the ask, the step in the
  /// chat, the picture.
  run(turnId: string, name: string, args: string, signal: AbortSignal): Promise<{ text: string; images: ImageOutput[] }>;
}

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

export class ComputerBridge {
  private readonly chats = new Map<string, string>();
  private readonly tokens = new Map<string, string>();

  constructor(private readonly host: BridgeHost, private readonly baseUrl: string) {}

  /// What a Claude Code run in this chat is started with: its MCP config and
  /// the tool it may use without asking (Demesne asks, per app, itself).
  forChat(chatId: string): { config: string; allow: string[] } | null {
    if (!this.host.definition()) return null;
    let token = this.chats.get(chatId);
    if (!token) {
      token = randomBytes(24).toString("hex");
      this.chats.set(chatId, token);
      this.tokens.set(token, chatId);
    }
    return { config: JSON.stringify({ mcpServers: { [BRIDGE_SERVER]: { type: "http", url: `${this.baseUrl}/v1/mcp/${token}` } } }), allow: [BRIDGE_TOOL] };
  }

  /// Is this a bridge address? (Checked before the daemon's own sign-in: the token is the key.)
  owns(token: string): boolean { return this.tokens.has(token); }

  async handle(token: string, request: Request, turnSignal: (turnId: string) => AbortSignal | undefined): Promise<Response> {
    const chatId = this.tokens.get(token);
    if (!chatId) return new Response("Not found", { status: 404 });
    if (request.method === "DELETE") return new Response(null, { status: 200 });
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: { allow: "POST, DELETE" } });
    let body: unknown;
    try { body = await request.json(); } catch { return Response.json(failure(null, -32700, "Parse error"), { status: 400 }); }
    const messages = Array.isArray(body) ? body as Rpc[] : [body as Rpc];
    const replies: unknown[] = [];
    for (const message of messages) {
      const reply = await this.answer(chatId, message, request.signal, turnSignal);
      if (reply) replies.push(reply);
    }
    if (!replies.length) return new Response(null, { status: 202 });
    return Response.json(Array.isArray(body) ? replies : replies[0]);
  }

  private async answer(chatId: string, message: Rpc, requestSignal: AbortSignal, turnSignal: (turnId: string) => AbortSignal | undefined): Promise<unknown> {
    if (!message || typeof message !== "object" || typeof message.method !== "string") return failure(message?.id ?? null, -32600, "Invalid request");
    // A notification (initialized, cancelled) wants no answer.
    if (message.id === undefined || message.id === null) return null;
    const id = message.id;
    switch (message.method) {
      case "initialize": {
        const asked = typeof message.params?.protocolVersion === "string" ? message.params.protocolVersion : MCP_PROTOCOL_VERSION;
        return ok(id, { protocolVersion: asked, capabilities: { tools: {} }, serverInfo: { name: "demesne", version: "1" },
          instructions: "Demesne's computer tool: use an app on this Mac. Demesne asks the person before each new app, and Esc stops it." });
      }
      case "ping": return ok(id, {});
      case "tools/list": {
        const definition = this.host.definition();
        return ok(id, { tools: definition ? [{ name: "computer", description: definition.description, inputSchema: definition.inputSchema }] : [] });
      }
      case "tools/call": {
        const name = message.params?.name;
        if (name !== "computer") return failure(id, -32602, `Unknown tool ${String(name)}`);
        const turnId = this.host.turnOf(chatId);
        if (!turnId) return ok(id, { content: [{ type: "text", text: "This chat has no Demesne turn running, so the computer can't be used now." }], isError: true });
        const signals = [requestSignal, turnSignal(turnId)].filter((signal): signal is AbortSignal => Boolean(signal));
        try {
          const result = await this.host.run(turnId, "computer", JSON.stringify(message.params?.arguments ?? {}), AbortSignal.any(signals));
          const failed = /^Error:|^Permission denied/.test(result.text);
          return ok(id, { content: [{ type: "text", text: result.text },
            ...result.images.map((image) => ({ type: "image", data: Buffer.from(image.data).toString("base64"), mimeType: image.mimeType }))],
          ...(failed ? { isError: true } : {}) });
        } catch (error) {
          return ok(id, { content: [{ type: "text", text: `Stopped: ${error instanceof Error ? error.message : String(error)}` }], isError: true });
        }
      }
      default: return failure(id, -32601, `Method not found: ${message.method}`);
    }
  }
}

const ok = (id: string | number, result: unknown) => ({ jsonrpc: "2.0", id, result });
const failure = (id: string | number | null, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });
