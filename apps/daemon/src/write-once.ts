import type { ProviderMessage } from "@demesne/providers";

/// Ask the writer once; a slow or failed call writes nothing. Used by the
/// nightly memory tidy (dream.ts) for its one short call.
export async function writeOnce(stream: (messages: ProviderMessage[], signal: AbortSignal) => AsyncIterable<{ type: string; delta?: string }>, messages: ProviderMessage[], timeoutMs = 25_000, maxChars = 1200): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("Writing took too long")), timeoutMs);
  let text = "";
  try {
    for await (const event of stream(messages, controller.signal)) {
      if (event.type === "text_delta" && typeof event.delta === "string") text += event.delta;
      if (text.length > maxChars || event.type === "tool_call_delta") break;
    }
  } catch { return null; } finally { clearTimeout(timer); }
  return text.trim() || null;
}
