import type { ProviderStreamLimits } from "./provider-limits.ts";
import type {
  ProviderAdapter,
  ProviderMessage,
  ProviderRequest,
  ProviderStreamEvent,
  ProviderToolDefinition,
} from "@demesne/providers";
import { resolveReasoningLevel, type ModelDescriptor, type PlanLimits, type RuntimeProfileStatus } from "@demesne/protocol";
import type { RuntimeProfileVerifier } from "./ollama-runtime.ts";
import type { InferenceOverrides, StreamOptions, TurnInference, TurnProcessor } from "./processor.ts";

type ProviderRequestDefaults = Pick<ProviderRequest, "maxOutputTokens" | "temperature" | "seed" | "reasoningLevel">;

/// A provider that just failed to list its models (a machine behind a tunnel
/// that's off, a key that was signed out) is remembered for this long: the
/// next lookup fails straight away instead of waiting for the same failure
/// again. After the window the provider is asked once more, so one that comes
/// back is found. Only the lookup is remembered; sending never is.
const LIST_MODELS_MEMORY_MS = 30_000;

export class ProviderTurnProcessor implements TurnProcessor {
  readonly providerId: string;
  private currentModelId: string;
  private currentReasoning: string | undefined;
  private modelGeneration = 0;
  private readonly discoveredModels = new Map<string, ModelDescriptor>();
  private readonly discoveredContextCapacities = new Map<string, number>();
  private readonly allowedModelIds: ReadonlySet<string> | undefined;
  private listModelsFailed: { at: number; error: unknown } | null = null;

  constructor(
    private readonly provider: ProviderAdapter,
    modelId: string,
    private readonly requestDefaults: ProviderRequestDefaults = {},
    private readonly runtimeVerifier?: RuntimeProfileVerifier,
    private readonly configuredContextCapacity?: number,
    allowedModelIds?: readonly string[],
    readonly preservesPromptCache = false,
    readonly streamLimits: Readonly<ProviderStreamLimits> = {},
  ) {
    this.providerId = provider.id;
    this.currentModelId = modelId;
    this.allowedModelIds = allowedModelIds ? new Set(allowedModelIds) : undefined;
    if (this.allowedModelIds && !this.allowedModelIds.has(modelId)) {
      throw new Error(`Configured model is not in DEMESNE_ALLOWED_MODELS: ${modelId}`);
    }
  }

  get modelId(): string {
    return this.currentModelId;
  }

  planLimits(): PlanLimits[] {
    const limits = this.provider.planLimits?.();
    return limits ? [limits] : [];
  }

  get reasoning(): string | undefined {
    return this.requestReasoning(this.currentModelId, undefined) ?? this.provider.configuredReasoning;
  }

  setModel(modelId: string, reasoning?: string): void {
    if (this.allowedModelIds && !this.allowedModelIds.has(modelId)) {
      throw new Error(`Model is not allowed by this daemon: ${modelId}`);
    }
    this.currentModelId = modelId;
    this.currentReasoning = reasoning;
    this.modelGeneration += 1;
    this.runtimeVerifier?.reset();
  }

  runtimeStatus(): RuntimeProfileStatus {
    return this.runtimeVerifier?.status() ?? {
      profile: null,
      state: "unconfigured",
      expected: null,
      observed: null,
      mismatches: [],
      observedAt: null,
    };
  }

  get contextCapacity(): number | undefined {
    return this.effectiveContextCapacity(this.currentModelId);
  }

  get maxOutputTokens(): number | undefined {
    return this.requestDefaults.maxOutputTokens;
  }

  get temperature(): number | undefined {
    return this.requestDefaults.temperature;
  }

  get seed(): number | undefined {
    return this.requestDefaults.seed;
  }

  async listModels(signal?: AbortSignal) {
    const remembered = this.listModelsFailed;
    if (remembered && Date.now() - remembered.at < LIST_MODELS_MEMORY_MS) throw remembered.error;
    let discovered;
    try {
      discovered = await this.provider.listModels(signal);
    } catch (error) {
      // A caller that gave up (its own timeout) says nothing about the
      // provider; only the provider's own failure is remembered.
      if (!signal?.aborted) this.listModelsFailed = { at: Date.now(), error };
      throw error;
    }
    this.listModelsFailed = null;
    const models = this.allowedModelIds
      ? discovered.filter((model) => this.allowedModelIds!.has(model.id))
      : discovered;
    for (const model of models) {
      this.discoveredModels.set(model.id, model);
      if (model.contextWindow) this.discoveredContextCapacities.set(model.id, model.contextWindow);
    }
    return models;
  }

  createTurnInference(thinkingEnabled: boolean | undefined, overrides?: InferenceOverrides): TurnInference {
    const model = overrides?.model ?? this.currentModelId;
    if (this.allowedModelIds && !this.allowedModelIds.has(model)) throw new Error(`Model is not allowed by this daemon: ${model}`);
    const modelGeneration = this.modelGeneration;
    const profile = this.runtimeVerifier?.status().profile ?? null;
    const requestDefaults = { ...this.requestDefaults };
    // The chosen thinking level belongs to the selected model; another model
    // (a sub-agent's) runs at its own default.
    requestDefaults.reasoningLevel = overrides?.light && this.discoveredModels.get(model)?.reasoningLevels?.includes("low") ? "low"
      : this.requestReasoning(model, thinkingEnabled, overrides?.reasoning);
    // A cap only ever lowers the configured output limit.
    if (overrides?.maxOutputTokens) requestDefaults.maxOutputTokens = Math.min(requestDefaults.maxOutputTokens ?? overrides.maxOutputTokens, overrides.maxOutputTokens);
    const contextCapacity = this.effectiveContextCapacity(model);
    const descriptor = this.discoveredModels.get(model);
    if (descriptor && !overrides?.maxOutputTokens && !overrides?.light && thinkingEnabled !== false) {
      const preferred = this.provider.chatOutputBudget?.(descriptor, requestDefaults.reasoningLevel);
      // The planner reserves the same budget we send. Keep at least half of
      // a smaller configured context available for the conversation.
      if (preferred && preferred >= 32_000) requestDefaults.maxOutputTokens = Math.min(preferred,
        Math.max(requestDefaults.maxOutputTokens ?? 0, Math.min(preferred, contextCapacity ? Math.floor(contextCapacity / 2) : preferred)));
    }
    if (contextCapacity && requestDefaults.maxOutputTokens && requestDefaults.maxOutputTokens >= contextCapacity) {
      throw new Error("The model output limit must be smaller than the effective context capacity");
    }
    return Object.freeze({
      providerId: this.providerId,
      streamLimits: Object.freeze({ ...this.streamLimits }),
      modelId: model,
      profile,
      thinkingEnabled,
      preservesPromptCache: this.preservesPromptCache,
      vision: this.provider.vision === true,
      contextCapacity,
      cacheLifeMs: this.provider.cacheLifeMs?.(model),
      maxOutputTokens: requestDefaults.maxOutputTokens,
      temperature: requestDefaults.temperature,
      seed: requestDefaults.seed,
      release: (cacheKey?: string) => this.provider.release?.(cacheKey) ?? Promise.resolve(),
      stream: (messages: ProviderMessage[], tools: ProviderToolDefinition[], signal: AbortSignal, options?: StreamOptions) => (
        this.streamModel(model, modelGeneration, requestDefaults, messages, tools, signal, thinkingEnabled, undefined, options?.cacheKey)
      ),
    });
  }

  private requestReasoning(model: string, thinkingEnabled: boolean | undefined, override?: string | null): string | undefined {
    const chosen = override !== undefined ? override : model === this.currentModelId ? this.currentReasoning : undefined;
    if (chosen) return resolveReasoningLevel(this.discoveredModels.get(model), chosen);
    // A null per-chat override means reset to this model's default, not the
    // effort of another chat currently selected on the same provider.
    if (override !== null && this.requestDefaults.reasoningLevel) return this.requestDefaults.reasoningLevel;
    if (thinkingEnabled !== undefined) return undefined;
    // Leave explicit adapter configuration to the adapter, including its
    // precedence for the per-turn thinking flag. Discovery must not override it.
    if (override !== null && this.provider.configuredReasoning) return undefined;
    return resolveReasoningLevel(this.discoveredModels.get(model));
  }

  private effectiveContextCapacity(model: string): number | undefined {
    const limits = [
      this.configuredContextCapacity,
      this.discoveredContextCapacities.get(model),
      this.runtimeVerifier?.status().expected?.contextWindow,
    ].filter((value): value is number => value !== undefined);
    return limits.length > 0 ? Math.min(...limits) : undefined;
  }

  async *stream(
    messages: ProviderMessage[],
    tools: ProviderToolDefinition[],
    signal: AbortSignal,
    thinkingEnabled: boolean | undefined,
    onFirstProviderEvent?: () => void,
  ): AsyncGenerator<ProviderStreamEvent> {
    const inference = this.createTurnInference(thinkingEnabled);
    yield* this.streamModel(
      inference.modelId,
      this.modelGeneration,
      { maxOutputTokens: inference.maxOutputTokens, temperature: inference.temperature, seed: inference.seed,
        ...(this.requestReasoning(inference.modelId, thinkingEnabled) ? { reasoningLevel: this.requestReasoning(inference.modelId, thinkingEnabled) } : {}) },
      messages,
      tools,
      signal,
      thinkingEnabled,
      onFirstProviderEvent,
    );
  }

  private async *streamModel(
    model: string,
    modelGeneration: number,
    requestDefaults: ProviderRequestDefaults,
    messages: ProviderMessage[],
    tools: ProviderToolDefinition[],
    signal: AbortSignal,
    thinkingEnabled: boolean | undefined,
    onFirstProviderEvent?: () => void,
    cacheKey?: string,
  ): AsyncGenerator<ProviderStreamEvent> {
    const runtimeBaseline = this.runtimeVerifier?.capture();
    const stream = this.provider.stream({
      ...requestDefaults,
      model,
      messages,
      tools,
      ...(thinkingEnabled !== undefined ? { thinkingEnabled } : {}),
      ...(cacheKey ? { cacheKey } : {}),
    }, signal);
    const iterator = stream[Symbol.asyncIterator]();
    try {
      const first = await iterator.next();
      if (!first.done) onFirstProviderEvent?.();
      try {
        if (this.runtimeVerifier) await this.runtimeVerifier.verify(model, runtimeBaseline ?? null, signal);
      } catch (error) {
        if (modelGeneration !== this.modelGeneration) this.runtimeVerifier?.reset();
        throw error;
      }
      if (modelGeneration !== this.modelGeneration) this.runtimeVerifier?.reset();
      if (!first.done) yield first.value;
      while (true) {
        const next = await iterator.next();
        if (next.done) break;
        yield next.value;
      }
    } finally {
      await iterator.return?.();
    }
  }
}
