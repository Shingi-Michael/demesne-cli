import { expect, test } from "bun:test";
import { AnthropicProvider } from "@demesne/providers";
import { ProviderTurnProcessor } from "../src/provider-processor.ts";

test.each([[1_000_000, 128_000], [128_000, 64_000]])("Claude chat plans and sends the expanded budget for context %i", async (context, expected) => {
  let sent = 0;
  const provider = new AnthropicProvider("test", "Claude", (async (url, init) => {
    if (String(url).endsWith("/models")) return Response.json({ data: [{ id: "model", max_tokens: 128_000, max_input_tokens: context,
      capabilities: { effort: { supported: true, medium: { supported: true } }, thinking: { types: { adaptive: { supported: true } } } } }], has_more: false });
    sent = JSON.parse(String(init?.body)).max_tokens;
    return new Response('event: message_stop\ndata: {"type":"message_stop"}\n\n', { headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch);
  const processor = new ProviderTurnProcessor(provider, "model", { maxOutputTokens: 8192 });
  await processor.listModels();
  const turn = processor.createTurnInference(undefined);
  expect(turn.maxOutputTokens).toBe(expected);
  for await (const _ of turn.stream([{ role: "user", content: "Hello" }], [], new AbortController().signal)) {}
  expect(sent).toBe(expected);
});
