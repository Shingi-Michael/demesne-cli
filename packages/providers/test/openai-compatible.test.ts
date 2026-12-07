import { describe, expect, test } from "bun:test";
import { OpenAICompatibleProvider, ProviderError } from "../src/index.ts";

describe("OpenAICompatibleProvider", () => {
  test("discovers models and decodes streamed UTF-8 across chunk boundaries", async () => {
    let requestBody: unknown;
    let authorization: string | null = null;
    const server = Bun.serve({
      port: 0,
      async fetch(request) {
        const url = new URL(request.url);
        authorization = request.headers.get("authorization");
        if (url.pathname === "/v1/models") {
          return Response.json({ data: [{ id: "local-model", owned_by: "local", max_context_length: 32_768 }] });
        }
        if (url.pathname === "/v1/chat/completions") {
          requestBody = await request.json();
          const source = [
            `data: ${JSON.stringify({ choices: [{ delta: { reasoning: "brief thought" } }] })}\n\n`,
            `data: ${JSON.stringify({ choices: [{ delta: { content: "hé" } }] })}\r\n\r\n`,
            `data: ${JSON.stringify({ choices: [{ delta: { content: "llo" } }] })}\n\n`,
            `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\n`,
            `data: ${JSON.stringify({ choices: [], usage: {
              prompt_tokens: 4,
              completion_tokens: 2,
              total_tokens: 6,
              prompt_tokens_details: { cached_tokens: 3, cache_write_tokens: 1 },
            } })}\n\n`,
            "data: [DONE]\n\n",
          ].join("");
          const bytes = new TextEncoder().encode(source);
          const split = bytes.indexOf(0xc3) + 1;
          return new Response(new ReadableStream({
            start(controller) {
              controller.enqueue(bytes.slice(0, split));
              controller.enqueue(bytes.slice(split, split + 7));
              controller.enqueue(bytes.slice(split + 7));
              controller.close();
            },
          }), { headers: { "Content-Type": "text/event-stream" } });
        }
        return new Response(null, { status: 404 });
      },
    });

    try {
      const provider = new OpenAICompatibleProvider({
        baseUrl: new URL("/v1/", server.url).href,
        apiKey: "secret",
        providerId: "lm-studio",
        reasoningEffort: "none",
      });
      const models = await provider.listModels();
      const events = [];
      for await (const event of provider.stream(
        {
          model: "local-model",
          messages: [{ role: "user", content: "Hello" }],
          maxOutputTokens: 128,
          temperature: 0,
          seed: 42,
        },
        new AbortController().signal,
      )) events.push(event);

      expect(models).toEqual([{
        id: "local-model",
        provider: "lm-studio",
        ownedBy: "local",
        contextWindow: 32_768,
      }]);
      expect(events).toEqual([
        { type: "reasoning_delta", delta: "brief thought" },
        { type: "text_delta", delta: "hé" },
        { type: "text_delta", delta: "llo" },
        { type: "finish", reason: "stop" },
        { type: "usage", usage: { inputTokens: 4, outputTokens: 2, totalTokens: 6, cachedInputTokens: 3, cacheWriteTokens: 1 } },
      ]);
      expect(String(authorization)).toBe("Bearer secret");
      expect(requestBody).toEqual({
        model: "local-model",
        messages: [{ role: "user", content: "Hello" }],
        stream: true,
        reasoning_effort: "none",
        max_tokens: 128,
        temperature: 0,
        seed: 42,
        stream_options: { include_usage: true },
      });
    } finally {
      await server.stop(true);
    }
  });

  test("OpenAI chat uses the completion token cap and scrubs echoed keys from errors", async () => {
    const key = "fixture-never-log";
    let body: Record<string, unknown> = {};
    const provider = new OpenAICompatibleProvider({ baseUrl: "https://api.openai.com/v1", apiKey: key, fetch: (async (_url, init) => {
      body = JSON.parse(String(init?.body));
      return Response.json({ error: { message: `Rejected ${key}`, code: key } }, { status: 401 });
    }) as typeof fetch });
    const consume = async () => { for await (const _ of provider.stream({ model: "fixture-chat", messages: [], maxOutputTokens: 128 }, AbortSignal.timeout(2000))) {} };
    await expect(consume()).rejects.toMatchObject({ code: "[redacted]", message: expect.stringContaining("Rejected [redacted]") });
    expect(body.max_completion_tokens).toBe(128); expect(body.max_tokens).toBeUndefined();
  });

  test("prefers Ollama's loaded runtime context length", async () => {
    let showRequest: unknown;
    const server = Bun.serve({
      port: 0,
      async fetch(request) {
        const url = new URL(request.url);
        if (url.pathname === "/v1/models") return Response.json({ data: [{ id: "qwen3:14b" }] });
        if (url.pathname === "/api/ps") {
          return Response.json({ models: [{ name: "qwen3:14b", context_length: 8_192 }] });
        }
        if (url.pathname === "/api/show") {
          showRequest = await request.json();
          return Response.json({ model_info: { "qwen3.context_length": 40_960 } });
        }
        return new Response(null, { status: 404 });
      },
    });
    try {
      const provider = new OpenAICompatibleProvider({
        baseUrl: new URL("/v1/", server.url).href,
        providerId: "ollama",
      });

      expect(await provider.listModels()).toEqual([{
        id: "qwen3:14b",
        provider: "ollama",
        contextWindow: 8_192,
        reasoningLevels: ["off", "on"],
        defaultReasoningLevel: "off",
      }]);
      expect(showRequest).toBeUndefined();
    } finally {
      await server.stop(true);
    }
  });

  test("falls back to Ollama model capacity when the model is not loaded", async () => {
    const provider = new OpenAICompatibleProvider({
      baseUrl: "http://localhost:11434/v1",
      providerId: "ollama",
      fetch: (async (input: string | URL | Request) => {
        const path = new URL(input instanceof Request ? input.url : input).pathname;
        if (path === "/v1/models") return Response.json({ data: [{ id: "qwen3:14b" }] });
        if (path === "/api/ps") return Response.json({ models: [] });
        if (path === "/api/show") return Response.json({ model_info: { "qwen3.context_length": 40_960 } });
        return new Response(null, { status: 404 });
      }) as unknown as typeof fetch,
    });

    expect(await provider.listModels()).toEqual([{
      id: "qwen3:14b",
      provider: "ollama",
      contextWindow: 40_960,
      reasoningLevels: ["off", "on"],
      defaultReasoningLevel: "off",
    }]);
  });

  test("rejects unbounded model inventories", async () => {
    const provider = new OpenAICompatibleProvider({
      baseUrl: "http://localhost:1234/v1",
      fetch: (() => Promise.resolve(Response.json({
        data: Array.from({ length: 1_001 }, (_, index) => ({ id: `model-${index}` })),
      }))) as unknown as typeof fetch,
    });
    await expect(provider.listModels()).rejects.toThrow("1000 model limit");
  });

  test.each(["http", "stream"])("surfaces OpenRouter upstream rate limits from %s errors", async (transport) => {
    const error = { message: "Provider returned error", code: 429, metadata: { provider_name: "ModelRun",
      raw: "qwen/qwen3.8-27b:free is temporarily rate-limited upstream. Please retry shortly." } };
    const provider = new OpenAICompatibleProvider({ baseUrl: "https://openrouter.ai/api/v1", providerId: "OpenRouter",
      fetch: (async () => transport === "http" ? Response.json({ error }, { status: 429 })
        : new Response(`data: ${JSON.stringify({ error })}\n\ndata: [DONE]\n\n`)) as unknown as typeof fetch });
    let caught: unknown;
    try {
      for await (const _event of provider.stream({ model: "qwen/qwen3.8-27b:free", messages: [] }, AbortSignal.timeout(2000))) { /* consume */ }
    } catch (error) { caught = error; }
    expect(caught).toBeInstanceOf(ProviderError);
    expect(caught).toMatchObject({ status: 429, code: "429",
      message: "OpenRouter / ModelRun (HTTP 429): qwen/qwen3.8-27b:free is temporarily rate-limited upstream. Please retry shortly." });
  });

  test("extracts nested upstream messages without exposing the surrounding metadata envelope", async () => {
    const provider = new OpenAICompatibleProvider({ baseUrl: "https://openrouter.ai/api/v1", providerId: "OpenRouter",
      fetch: (async () => Response.json({ error: { message: "Provider returned error", code: "context_length_exceeded",
        metadata: { provider_name: "Upstream", raw: JSON.stringify({ error: { message: "Maximum context length exceeded" }, request: "must not appear" }) } } },
      { status: 400 })) as unknown as typeof fetch });
    await expect(provider.listModels()).rejects.toMatchObject({ status: 400, code: "context_length_exceeded",
      message: "OpenRouter / Upstream (HTTP 400): Maximum context length exceeded" });
  });

  test("rejects a stream that ends without a completion marker", async () => {
    const provider = new OpenAICompatibleProvider({
      baseUrl: "http://localhost:1234/v1",
      fetch: (() => Promise.resolve(new Response(
        `data: ${JSON.stringify({ choices: [{ delta: { content: "partial" } }] })}\n\n`,
        { status: 200 },
      ))) as unknown as typeof fetch,
    });

    const consume = async () => {
      for await (const _event of provider.stream(
        { model: "model", messages: [{ role: "user", content: "test" }] },
        new AbortController().signal,
      )) {
        // Consume the full stream to validate its terminal marker.
      }
    };
    await expect(consume()).rejects.toBeInstanceOf(ProviderError);
    await expect(consume()).rejects.toThrow("completion marker");
  });

  test("preserves a length stop and the trailing usage instead of treating DONE as normal completion", async () => {
    const provider = new OpenAICompatibleProvider({
      baseUrl: "http://localhost:1234/v1",
      fetch: (async () => new Response([
        { choices: [{ delta: { reasoning_content: "Working through the problem" }, finish_reason: null }] },
        { choices: [{ delta: {}, finish_reason: "length" }] },
        { choices: [], usage: { prompt_tokens: 76664, completion_tokens: 1536, total_tokens: 78200 } },
      ].map((value) => `data: ${JSON.stringify(value)}\n\n`).join("") + "data: [DONE]\n\n")) as unknown as typeof fetch,
    });
    const events = [];
    for await (const event of provider.stream({ model: "qwen", messages: [{ role: "user", content: "Continue" }], maxOutputTokens: 1536 }, AbortSignal.timeout(2000))) events.push(event);
    expect(events).toEqual([
      { type: "reasoning_delta", delta: "Working through the problem" },
      { type: "finish", reason: "length" },
      { type: "usage", usage: { inputTokens: 76664, outputTokens: 1536, totalTokens: 78200 } },
    ]);
  });

  test("allows a turn to disable configured thinking", async () => {
    let body: Record<string, unknown> | undefined;
    const provider = new OpenAICompatibleProvider({
      baseUrl: "http://localhost:1234/v1",
      providerId: "ollama",
      reasoningEffort: "high",
      fetch: (async (_input: string | URL | Request, init?: RequestInit) => {
        body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return new Response([
          `data: ${JSON.stringify({ choices: [{ delta: { reasoning: "leaked thought" } }] })}\n\n`,
          "data: [DONE]\n\n",
        ].join(""));
      }) as unknown as typeof fetch,
    });

    const events = [];
    for await (const _event of provider.stream({
      model: "model",
      messages: [{ role: "user", content: "Be concise" }],
      thinkingEnabled: false,
    }, new AbortController().signal)) {
      events.push(_event);
    }

    expect(body?.reasoning_effort).toBe("none");
    expect(body?.think).toBe(false);
    expect(events).toEqual([]);
  });

  test.each(["stop", "tool_calls"])("normalizes OpenRouter's repeated %s finish reason while retaining final usage", async (reason) => {
    const provider = new OpenAICompatibleProvider({ baseUrl: "https://openrouter.ai/api/v1", fetch: (async () => new Response([
      { choices: [{ delta: { content: "Ready" }, finish_reason: reason }] },
      { choices: [{ delta: {}, finish_reason: reason }], usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 } },
    ].map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("") + "data: [DONE]\n\n")) as unknown as typeof fetch });
    const events = [];
    for await (const event of provider.stream({ model: "qwen/test", messages: [{ role: "user", content: "Check" }] }, AbortSignal.timeout(2000))) events.push(event);
    expect(events).toEqual([{ type: "text_delta", delta: "Ready" }, { type: "finish", reason },
      { type: "usage", usage: { inputTokens: 100, outputTokens: 20, totalTokens: 120 } }]);
  });

  test("contradictory stream finish reasons still fail", async () => {
    const provider = new OpenAICompatibleProvider({ baseUrl: "https://openrouter.ai/api/v1", fetch: (async () => new Response([
      { choices: [{ delta: {}, finish_reason: "stop" }] }, { choices: [{ delta: {}, finish_reason: "length" }] },
    ].map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("") + "data: [DONE]\n\n")) as unknown as typeof fetch });
    await expect((async () => {
      for await (const _event of provider.stream({ model: "qwen/test", messages: [] }, AbortSignal.timeout(2000))) { /* consume */ }
    })()).rejects.toThrow("conflicting finish reasons");
  });

  test("allows a turn to enable thinking over a disabled daemon default", async () => {
    let body: Record<string, unknown> | undefined;
    const provider = new OpenAICompatibleProvider({
      baseUrl: "http://localhost:1234/v1",
      reasoningEffort: "none",
      fetch: (async (_input: string | URL | Request, init?: RequestInit) => {
        body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return new Response("data: [DONE]\n\n");
      }) as unknown as typeof fetch,
    });

    for await (const _event of provider.stream({
      model: "model",
      messages: [{ role: "user", content: "Think carefully" }],
      thinkingEnabled: true,
    }, new AbortController().signal)) {
      // Consume the request.
    }

    expect(body?.reasoning_effort).toBe("low");
  });

  test("a chosen thinking level maps to each server's switch", async () => {
    const send = async (baseUrl: string, reasoningLevel: string, providerId?: string) => {
      let body: Record<string, unknown> = {};
      const provider = new OpenAICompatibleProvider({ baseUrl, ...(providerId ? { providerId } : {}), fetch: (async (_input: string | URL | Request, init?: RequestInit) => {
        body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return new Response("data: [DONE]\n\n");
      }) as unknown as typeof fetch });
      for await (const _event of provider.stream({ model: "qwen3.8-27b", messages: [{ role: "user", content: "Hi" }], reasoningLevel }, new AbortController().signal)) { /* consume */ }
      return body;
    };
    // llama.cpp / LM Studio: Qwen's template switch.
    expect((await send("http://localhost:8081/v1", "off")).chat_template_kwargs).toEqual({ enable_thinking: false });
    expect((await send("http://localhost:8081/v1", "on")).chat_template_kwargs).toEqual({ enable_thinking: true });
    // Ollama: its think flag.
    const ollama = await send("http://localhost:11434/v1", "off", "ollama");
    expect(ollama.think).toBe(false); expect(ollama).not.toHaveProperty("chat_template_kwargs");
    // OpenRouter: the effort, or reasoning off.
    expect((await send("https://openrouter.ai/api/v1", "high")).reasoning).toEqual({ effort: "high" });
    expect((await send("https://openrouter.ai/api/v1", "off")).reasoning).toEqual({ effort: "none" });
  });

  test("models list their thinking levels: Qwen-style off/on, OpenRouter efforts when it supports reasoning", async () => {
    const list = async (baseUrl: string, data: unknown[]) => new OpenAICompatibleProvider({ baseUrl, fetch: (async () => Response.json({ data })) as unknown as typeof fetch }).listModels();
    expect(await list("http://localhost:8081/v1", [{ id: "qwen3.8-27b" }, { id: "llama-3" }])).toEqual([
      { id: "qwen3.8-27b", provider: "openai-compatible", reasoningLevels: ["off", "on"], defaultReasoningLevel: "off" },
      { id: "llama-3", provider: "openai-compatible" },
    ]);
    const routed = await list("https://openrouter.ai/api/v1", [{ id: "a/think", supported_parameters: ["tools", "reasoning"] }, { id: "b/plain", supported_parameters: ["tools"] }]);
    expect(routed.map((model) => [model.id, model.reasoningLevels, model.defaultReasoningLevel])).toEqual([["a/think", ["off", "low", "medium", "high"], "medium"], ["b/plain", undefined, undefined]]);
  });

  test("rejects cleartext non-loopback endpoints", () => {
    expect(() => new OpenAICompatibleProvider({ baseUrl: "http://192.168.1.10:1234/v1" }))
      .toThrow("restricted to loopback");
  });

  test.each([true, false, undefined])("OpenRouter authenticates model discovery and streams with its reasoning controls (%s)", async (thinkingEnabled) => {
    const bodies: Record<string, unknown>[] = [];
    const provider = new OpenAICompatibleProvider({ baseUrl: "https://openrouter.ai/api/v1", apiKey: "private-key", providerId: "OpenRouter",
      fetch: (async (input, init) => {
        const headers = new Headers(init?.headers);
        expect(headers.get("authorization")).toBe("Bearer private-key");
        expect(headers.get("x-openrouter-title")).toBe("Demesne");
        if (String(input).endsWith("/models")) return Response.json({ data: [{ id: "qwen/test", context_length: 262144,
          top_provider: { max_completion_tokens: 131072 } }] });
        bodies.push(JSON.parse(String(init?.body)));
        return new Response('data: {"choices":[{"delta":{"content":"Ready"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
      }) as typeof fetch });
    expect((await provider.listModels())[0]).toMatchObject({ contextWindow: 262144, maxOutputTokens: 131072 });
    const events = [];
    for await (const event of provider.stream({ model: "qwen/test", messages: [{ role: "user", content: "Hello" }], thinkingEnabled,
      maxOutputTokens: 131072 }, AbortSignal.timeout(2000))) events.push(event);
    expect(bodies[0]?.max_tokens).toBe(131072);
    expect(bodies[0]?.reasoning_effort).toBeUndefined();
    expect(bodies[0]?.reasoning).toEqual(thinkingEnabled === undefined ? undefined : thinkingEnabled ? { enabled: true } : { effort: "none" });
    expect(events).toEqual([{ type: "text_delta", delta: "Ready" }, { type: "finish", reason: "stop" }]);
  });

  test.each([
    { baseUrl: "https://openrouter.ai/api/v1", ignored: ["reka"], expected: { ignore: ["reka"] } },
    { baseUrl: "https://openrouter.ai/api/v1", ignored: [], expected: undefined },
    { baseUrl: "http://localhost:1234/v1", ignored: ["reka"], expected: undefined },
  ])("routing exclusions apply only to OpenRouter and preserve the model, budget and reasoning ($baseUrl/$ignored)", async ({ baseUrl, ignored, expected }) => {
    let body: Record<string, unknown> | undefined;
    const provider = new OpenAICompatibleProvider({ baseUrl, openRouterIgnore: ignored,
      fetch: (async (_input, init) => {
        body = JSON.parse(String(init?.body));
        return new Response('data: {"choices":[{"delta":{"content":"Ready"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
      }) as typeof fetch });
    for await (const _event of provider.stream({ model: "qwen/qwen3.8-27b", messages: [{ role: "user", content: "Hello" }],
      maxOutputTokens: 131072 }, AbortSignal.timeout(2000))) { /* consume the response */ }
    expect(body?.provider).toEqual(expected);
    expect(body?.model).toBe("qwen/qwen3.8-27b");
    expect(body?.max_tokens).toBe(131072);
    // An unlisted model keeps its own default on OpenRouter; a local Qwen
    // starts with thinking off.
    expect(body?.reasoning).toBeUndefined();
    expect(body?.reasoning_effort).toBe(baseUrl.includes("openrouter") ? undefined : "none");
  });

  test("does not follow provider redirects", async () => {
    let redirectMode: RequestRedirect | undefined;
    const provider = new OpenAICompatibleProvider({
      baseUrl: "http://localhost:1234/v1",
      fetch: ((_input: string | URL | Request, init?: RequestInit) => {
        redirectMode = init?.redirect;
        return Promise.resolve(new Response(null, {
          status: 307,
          headers: { Location: "http://192.168.1.10:1234/v1/models" },
        }));
      }) as unknown as typeof fetch,
    });

    await expect(provider.listModels()).rejects.toBeInstanceOf(ProviderError);
    expect(redirectMode).toBe("manual");
  });

  test("Google's catalog keeps the Gemini models you can chat with", async () => {
    const provider = new OpenAICompatibleProvider({
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      fetch: (async () => Response.json({ object: "list", data: [
        "models/gemini-4-argon", "models/gemini-3.8-flash", "models/gemini-3.8-flash-tts", "models/gemini-3.8-live",
        "models/gemini-embedding-001", "models/gemini-3.1-flash-image", "models/imagen-4.0-generate", "models/veo-3.1-generate-preview",
        "models/gemini-3.5-transcribe", "models/gemini-omni-1.1-flash", "models/gemini-3.1-pro-preview",
      ].map(id => ({ id, object: "model", owned_by: "google" })) })) as unknown as typeof fetch,
    });
    expect((await provider.listModels()).map(model => model.id)).toEqual(["gemini-4-argon", "gemini-3.8-flash", "gemini-3.1-pro-preview"]);
  });

  test("Gemini's whole calls without an index, and their thought signature going back", async () => {
    const bodies: Record<string, any>[] = [];
    const provider = new OpenAICompatibleProvider({
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      fetch: (async (_input: string | URL | Request, init?: RequestInit) => {
        bodies.push(JSON.parse(String(init?.body)));
        return new Response([
          `data: ${JSON.stringify({ choices: [{ delta: { role: "assistant", tool_calls: [{ id: "c1", type: "function", function: { name: "check", arguments: JSON.stringify({ value: "ready" }) }, extra_content: { google: { thought_signature: "sig" } } }] }, finish_reason: "tool_calls" }] })}\n\n`,
          "data: [DONE]\n\n",
        ].join(""));
      }) as unknown as typeof fetch,
    });
    const events = [];
    for await (const event of provider.stream({ model: "gemini-3-pro", messages: [
      { role: "assistant", content: null, toolCalls: [{ id: "p", name: "check", arguments: "{}", extra: { google: { thought_signature: "old" } } }] },
      { role: "tool", toolCallId: "p", content: "ok" },
    ] }, new AbortController().signal)) events.push(event);
    expect(events[0]).toEqual({ type: "tool_call_delta", index: 0, idDelta: "c1", nameDelta: "check", argumentsDelta: JSON.stringify({ value: "ready" }), extra: { google: { thought_signature: "sig" } } });
    expect(bodies[0]!.messages[0].tool_calls[0].extra_content).toEqual({ google: { thought_signature: "old" } });
  });

  test("serializes tools and assembles streamed tool call fragments", async () => {
    let body: Record<string, unknown> | undefined;
    const provider = new OpenAICompatibleProvider({
      baseUrl: "http://localhost:1234/v1",
      fetch: (async (_input: string | URL | Request, init?: RequestInit) => {
        body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        const stream = [
          `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: "call-", function: { name: "read_", arguments: "{\"path\":" } }] } }] })}\n\n`,
          `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: "1", function: { name: "file", arguments: "\"a.txt\"}" } }] } }] })}\n\n`,
          `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "tool_calls" }] })}\n\n`,
          "data: [DONE]\n\n",
        ].join("");
        return new Response(stream);
      }) as unknown as typeof fetch,
    });

    const events = [];
    for await (const event of provider.stream({
      model: "model",
      messages: [
        { role: "assistant", content: null, toolCalls: [{ id: "prior", name: "read_file", arguments: "{}" }] },
        { role: "tool", toolCallId: "prior", content: "result" },
      ],
      tools: [{ name: "read_file", description: "Read", inputSchema: { type: "object" } }],
    }, new AbortController().signal)) events.push(event);

    expect(events).toEqual([
      { type: "tool_call_delta", index: 0, idDelta: "call-", nameDelta: "read_", argumentsDelta: "{\"path\":" },
      { type: "tool_call_delta", index: 0, idDelta: "1", nameDelta: "file", argumentsDelta: "\"a.txt\"}" },
      { type: "finish", reason: "tool_calls" },
    ]);
    expect(body?.tools).toEqual([{
      type: "function",
      function: { name: "read_file", description: "Read", parameters: { type: "object" } },
    }]);
    expect(body?.messages).toEqual([
      { role: "assistant", content: null, tool_calls: [{ id: "prior", type: "function", function: { name: "read_file", arguments: "{}" } }] },
      { role: "tool", tool_call_id: "prior", content: "result" },
    ]);
  });
});

test("OpenRouter sends medium by default only for known reasoning models", async () => {
  const bodies: Record<string, any>[] = [];
  const provider = new OpenAICompatibleProvider({ baseUrl: "https://openrouter.ai/api/v1", fetch: (async (url, init) => {
    if (String(url).endsWith("/models")) return Response.json({ data: [{ id: "think", supported_parameters: ["reasoning"] }, { id: "plain" }] });
    bodies.push(JSON.parse(String(init?.body))); return new Response("data: [DONE]\n\n");
  }) as typeof fetch });
  await provider.listModels();
  for (const request of [{ model: "think" }, { model: "plain" }, { model: "think", reasoningLevel: "high" }, { model: "think", reasoningLevel: "off" }])
    for await (const _ of provider.stream({ ...request, messages: [] }, new AbortController().signal)) { /* consume */ }
  expect(bodies.map(body => body.reasoning)).toEqual([{ effort: "medium" }, undefined, { effort: "high" }, { effort: "none" }]);
});

test("Google's models/ ids are listed by their plain chat name", async () => {
  const provider = new OpenAICompatibleProvider({
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    apiKey: "fixture",
    fetch: (async () => Response.json({ data: [{ id: "models/gemini-test-flash" }, { id: "gemini-test-flash" }, { id: "models/gemini-test-pro" }] })) as unknown as typeof fetch,
  });
  expect((await provider.listModels()).map((model) => model.id)).toEqual(["gemini-test-flash", "gemini-test-pro"]);
});

test("running usage on several chunks is reported once, as the last total", async () => {
  const chunk = (value: unknown) => `data: ${JSON.stringify(value)}\n\n`;
  const body = chunk({ choices: [{ delta: { content: "He" } }], usage: { prompt_tokens: 10, completion_tokens: 1, total_tokens: 11 } })
    + chunk({ choices: [{ delta: { content: "llo" }, finish_reason: "stop" }], usage: { prompt_tokens: 10, completion_tokens: 3, total_tokens: 13 } })
    + "data: [DONE]\n\n";
  const provider = new OpenAICompatibleProvider({
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    apiKey: "fixture",
    fetch: (async () => new Response(body, { headers: { "Content-Type": "text/event-stream" } })) as unknown as typeof fetch,
  });
  const events = [];
  for await (const event of provider.stream({ model: "gemini-test-flash", messages: [{ role: "user", content: "hi" }] }, new AbortController().signal)) events.push(event);
  const usage = events.filter((event) => event.type === "usage");
  expect(usage).toEqual([{ type: "usage", usage: { inputTokens: 10, outputTokens: 3, totalTokens: 13 } }]);
});

 test("thinking controls follow each discovered model and refresh without stale capabilities", async () => {
  let data: unknown[] = [
    { id: "gemma-4-31b" }, { id: "gemma-3-27b" }, { id: "qwen3.8-27b" },
    { id: "custom-alias", supported_reasoning_levels: [{effort: "off"}, {effort: "on"}], default_reasoning_level: "on" },
    { id: "effort-model", reasoning_levels: ["low", "medium", "high", "max"] },
  ];
  const bodies: Record<string, any>[] = [];
  const provider = new OpenAICompatibleProvider({baseUrl: "http://localhost:8081/v1", fetch: (async (input, init) => {
    if (String(input).endsWith("/models")) return Response.json({data});
    bodies.push(JSON.parse(String(init?.body)));
    return new Response("data: [DONE]\n\n");
  }) as typeof fetch});
  const models = await provider.listModels();
  expect(models.map(m => [m.id, m.reasoningLevels, m.defaultReasoningLevel])).toEqual([
    ["gemma-4-31b", ["off", "on"], "on"], ["gemma-3-27b", undefined, undefined],
    ["qwen3.8-27b", ["off", "on"], "off"], ["custom-alias", ["off", "on"], "on"],
    ["effort-model", ["low", "medium", "high", "max"], "medium"],
  ]);
  const send = async (model: string, extra = {}) => {
    for await (const _ of provider.stream({model, messages: [], ...extra}, new AbortController().signal)) {}
    return bodies.at(-1)!;
  };
  expect((await send("gemma-4-31b")).chat_template_kwargs).toEqual({enable_thinking: true});
  expect((await send("gemma-4-31b", {thinkingEnabled: false})).chat_template_kwargs).toEqual({enable_thinking: false});
  expect((await send("qwen3.8-27b", {thinkingEnabled: true})).chat_template_kwargs).toEqual({enable_thinking: true});
  expect((await send("custom-alias")).chat_template_kwargs).toEqual({enable_thinking: true});
  expect((await send("effort-model")).reasoning_effort).toBe("medium");
  expect((await send("effort-model", {reasoningLevel: "max"})).reasoning_effort).toBe("max");
  const plain = await send("gemma-3-27b");
  expect(plain).not.toHaveProperty("reasoning_effort");
  expect(plain).not.toHaveProperty("chat_template_kwargs");
  data = [{id: "custom-alias"}];
  await provider.listModels();
  expect(await send("custom-alias")).not.toHaveProperty("chat_template_kwargs");
});

test.each(["gemma-4-31b", "google/gemma-4-26B-A4B-it", "gemma4:31b"])("Gemma 4 defaults to thinking on even before discovery: %s", async model => {
  let body: any;
  const provider = new OpenAICompatibleProvider({baseUrl: "http://localhost:8081/v1", fetch: (async (_input, init) => {
    body = JSON.parse(String(init?.body)); return new Response("data: [DONE]\n\n");
  }) as typeof fetch});
  for await (const _ of provider.stream({model, messages: []}, new AbortController().signal)) {}
  expect(body.chat_template_kwargs).toEqual({enable_thinking: true});
  expect(body).not.toHaveProperty("reasoning_effort");
});
