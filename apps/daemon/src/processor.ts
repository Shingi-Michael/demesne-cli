import { withoutNotes } from "./chat-notes.ts";
import type { ProviderStreamLimits } from "./provider-limits.ts";
import { NOTHING_CONNECTED, type ModelDescriptor, type PlanLimits, type RuntimeProfileStatus } from "@demesne/protocol";
import type { ProviderMessage, ProviderStreamEvent, ProviderToolDefinition } from "@demesne/providers";

export interface TurnInference {
  readonly streamLimits?: Readonly<ProviderStreamLimits>;
  readonly providerId: string;
  readonly modelId: string;
  readonly profile: string | null;
  readonly thinkingEnabled: boolean | undefined;
  readonly preservesPromptCache: boolean;
  /// The provider takes images (attachments and tool screenshots).
  readonly vision?: boolean;
  readonly contextCapacity?: number;
  /// How long the provider says it keeps a prompt cache after a request (cache-clock.ts).
  readonly cacheLifeMs?: number;
  readonly maxOutputTokens?: number;
  readonly temperature?: number;
  readonly seed?: number;
  /// An agent tool that runs on its own (agent-cli.ts): it never names chats,
  /// and its turn never moves to another provider.
  readonly external?: boolean;
  /// Close provider-owned state when this conversation's turn ends or fails.
  release?(cacheKey?: string): Promise<void>;
  stream(
    messages: ProviderMessage[],
    tools: ProviderToolDefinition[],
    signal: AbortSignal,
    options?: StreamOptions,
  ): AsyncIterable<ProviderStreamEvent>;
}

/// Per-request details that do not change the model's settings.
export interface StreamOptions { cacheKey?: string }

export interface TurnProcessor {
  readonly streamLimits?: Readonly<ProviderStreamLimits>;
  readonly providerId: string;
  readonly modelId: string;
  readonly contextCapacity?: number;
  /// How long the provider says it keeps a prompt cache after a request (cache-clock.ts).
  readonly cacheLifeMs?: number;
  readonly maxOutputTokens?: number;
  readonly temperature?: number;
  readonly seed?: number;
  readonly preservesPromptCache?: boolean;
  readonly vision?: boolean;
  createTurnInference?(thinkingEnabled: boolean | undefined, overrides?: InferenceOverrides): TurnInference;
  /// Another provider's call for the same turn, when the one serving it
  /// dropped out mid-turn; null when every provider has been tried.
  createFallbackInference?(thinkingEnabled: boolean | undefined, tried: string[]): TurnInference | null;
  /// The model's thinking level, chosen with the model (none: its default).
  readonly reasoning?: string;
  setModel?(modelId: string, reasoning?: string): void;
  /// Every model this processor can route a call to, with its provider.
  availableModels?(): { id: string; provider: string }[];
  /// Each subscription provider's usage windows, as last reported.
  planLimits?(): PlanLimits[];
  runtimeStatus?(): RuntimeProfileStatus;
  listModels(signal?: AbortSignal): Promise<ModelDescriptor[]>;
  stream(
    messages: ProviderMessage[],
    tools: ProviderToolDefinition[],
    signal: AbortSignal,
    thinkingEnabled: boolean | undefined,
    onFirstProviderEvent?: () => void,
  ): AsyncIterable<ProviderStreamEvent>;
}

/// Per-call adjustments: an output cap, or the model a sub-agent runs on
/// (any configured provider's model).
export interface InferenceOverrides { maxOutputTokens?: number; model?: string; reasoning?: string | null;
  /// A side job (social posts, chat names, quick Foundry answers): it runs
  /// at "low" effort when the model lists it, never at the
  /// effort chosen for your chats, which can be xhigh.
  light?: boolean }

export function snapshotTurnInference(
  processor: TurnProcessor,
  thinkingEnabled: boolean | undefined,
  overrides?: InferenceOverrides,
): TurnInference {
  const inference = processor.createTurnInference?.(thinkingEnabled, overrides);
  if (inference) return inference;
  // A fixed-model processor serves only its own model: never substitute it.
  if (overrides?.model && overrides.model !== processor.modelId) throw new Error(`Unknown model: ${overrides.model}`);
  if (processor.setModel) {
    throw new Error("A model-switching turn processor must implement createTurnInference");
  }
  const providerId = processor.providerId;
  const modelId = processor.modelId;
  const profile = processor.runtimeStatus?.().profile ?? null;
  const contextCapacity = processor.contextCapacity;
  const maxOutputTokens = processor.maxOutputTokens;
  const temperature = processor.temperature;
  const seed = processor.seed;
  const preservesPromptCache = processor.preservesPromptCache === true;
  return Object.freeze({
    providerId,
    modelId,
    streamLimits: Object.freeze({ ...processor.streamLimits }),
    profile,
    thinkingEnabled,
    preservesPromptCache,
    vision: processor.vision === true,
    contextCapacity,
    cacheLifeMs: processor.cacheLifeMs,
    maxOutputTokens,
    temperature,
    seed,
    stream: (messages: ProviderMessage[], tools: ProviderToolDefinition[], signal: AbortSignal) => {
      const activeProfile = processor.runtimeStatus?.().profile ?? null;
      if (
        processor.providerId !== providerId
        || processor.modelId !== modelId
        || activeProfile !== profile
        || processor.contextCapacity !== contextCapacity
        || processor.maxOutputTokens !== maxOutputTokens
        || processor.temperature !== temperature
        || processor.seed !== seed
      ) {
        throw new Error("Turn processor configuration changed after inference was snapshotted");
      }
      return processor.stream(messages, tools, signal, thinkingEnabled);
    },
  });
}

/// A new computer: nothing is connected yet. The window reads this provider
/// name and shows the first run on Home; a turn sent anyway says what to do.
export class NothingConnected implements TurnProcessor {
  readonly providerId = NOTHING_CONNECTED;
  readonly modelId = NOTHING_CONNECTED;
  async listModels(): Promise<ModelDescriptor[]> { return []; }
  async *stream(): AsyncGenerator<ProviderStreamEvent> {
    throw new Error("Nothing is connected to answer yet. Pick one on Home, or under Settings › Models and agents.");
  }
}

export class PlaceholderTurnProcessor implements TurnProcessor {
  readonly providerId = "placeholder";
  readonly modelId = "deterministic";

  async listModels(): Promise<ModelDescriptor[]> {
    return [{ id: this.modelId, provider: this.providerId, ownedBy: "demesne" }];
  }

  async *stream(
    messages: ProviderMessage[],
    _tools: ProviderToolDefinition[],
    signal: AbortSignal,
    _thinkingEnabled: boolean | undefined,
  ): AsyncGenerator<ProviderStreamEvent> {
    await Bun.sleep(10);
    if (signal.aborted) throw signal.reason;
    const lastUser = messages.findLast((message) => message.role === "user");
    yield { type: "text_delta", delta: `Request accepted: ${withoutNotes(lastUser?.content ?? "")}` };
  }
}
