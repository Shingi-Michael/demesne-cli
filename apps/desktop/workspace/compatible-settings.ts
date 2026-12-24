import { assertProviderUrl, loadConfig, updateUserConfig, type ProviderConfig } from "@demesne/config";
import { isDirectClaudeOrGemini, isOwnMachine, OpenAICompatibleProvider } from "../../../packages/providers/src/index.ts";
import { OPENROUTER_URL } from "@demesne/setup/openrouter-auth.ts";
import { probeTargets, targetForUrl, type ProbeResult } from "@demesne/setup/provider-probe.ts";
import { scrubProviderBackup } from "./config-backup.ts";

/** The URL shown to the person is the only destination allowed to receive this key. */
export function compatibleEndpoint(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > 2048) throw new Error("Enter a provider base URL, including its API path.");
  assertProviderUrl(value.trim(), "Base URL");
  const url = new URL(value.trim());
  if (url.search || url.hash || /[?#]/.test(value)) throw new Error("Remove the query and fragment from the base URL. Enter the key in the password field.");
  const base = url.href.replace(/\/+$/, "");
  // Claude and Gemini answer only as the Claude Code and Antigravity agents.
  if (isDirectClaudeOrGemini(base)) throw new Error("Claude and Gemini answer as the Claude Code and Antigravity agents, not by API key.");
  if (base === OPENROUTER_URL) throw new Error("Use this provider’s own row instead.");
  return base;
}

/** Never copy credentials from config into the renderer, including ones embedded in an invalid URL. */
export function editableEndpoint(p: ProviderConfig): string | undefined {
  if (!p.model || (p.auth && p.auth !== "api-key")) return;
  try {
    const url = compatibleEndpoint(p.url ?? "http://127.0.0.1:1234/v1");
    if (!p.apiKey || !decodeURIComponent(url).includes(p.apiKey)) return url;
  } catch { /* Not suitable for display or key entry. */ }
}

export async function compatibleSettings(path: string, args: Record<string, unknown>, save: boolean, signal: AbortSignal, transport?: typeof fetch) {
  const base = compatibleEndpoint(args.url);
  const secret = typeof args.apiKey === "string" ? args.apiKey.trim() : "";
  // A server on your own machines (Ollama, LM Studio, vLLM) often takes no key.
  const own = isOwnMachine(new URL(base).hostname);
  if ((!secret && !own) || secret.length > 4096 || /[^\x21-\x7e]/.test(secret)) throw new Error("Enter an API key without spaces or control characters.");
  if (secret && (base.includes(secret) || decodeURI(base).includes(secret))) throw new Error("Enter the key only in the API key field, not in the endpoint.");
  if (save && secret && args.remember !== true) throw new Error("Choose whether to save this key locally first.");
  const target = () => {
    const cfg = loadConfig({ userConfigPath: path, includeProject: false, env: {} }).config;
    const profiles = new Map([["provider", cfg.provider], ...Object.entries(cfg.additionalProviders ?? {})] as [string, ProviderConfig][]);
    let name = String(args.key);
    const existing = profiles.get(name);
    if (name === "new:compatible") {
      if ([...profiles.values()].some(p => editableEndpoint(p) === base)) throw new Error("This endpoint already has a row. Add or replace its key there.");
      const occupied = cfg.provider.model || cfg.provider.url || cfg.provider.apiKey || cfg.provider.auth;
      name = occupied ? "compatible" : "provider";
      // A primary without a model cannot coexist with additional providers.
      if (occupied && !cfg.provider.model) throw new Error("Finish setting up the primary provider before adding another endpoint.");
      for (let n = 2; name !== "provider" && profiles.has(name); n++) name = `compatible${n}`;
    } else if (!existing || editableEndpoint(existing) !== base) throw new Error("The provider changed. Reopen its row.");
    if (name === "provider" && (process.env.DEMESNE_API_KEY || process.env.DEMESNE_PROVIDER_URL && compatibleEndpoint(process.env.DEMESNE_PROVIDER_URL) !== base)) throw new Error("The primary provider is overridden by the environment. Remove its API key or URL override before saving a key here.");
    return { name, existing, profiles };
  };
  target();
  signal.throwIfAborted();
  // The production adapter already restricts cleartext and never follows redirects. Do not forward response bodies to UI or diagnostics.
  const catalog = await new OpenAICompatibleProvider({ baseUrl: base, ...(secret ? { apiKey: secret } : {}), fetch: transport }).listModels(signal).catch(() => {
    throw new Error(own && !secret ? "Could not list models. Check that the server is running and its base URL, or enter its API key." : "Could not list models. Check the base URL, API key, and whether this endpoint supports /models.");
  });
  signal.throwIfAborted();
  const models = catalog.filter(m => m.id.length <= 256 && !/[\s\x00-\x1f]/.test(m.id) && !(secret && m.id.includes(secret)));
  if (!models.length) throw new Error("The endpoint returned no selectable models. Check the endpoint and the key’s model access.");
  if (!save) return { models: models.map(({id}) => ({id})) };
  const model = models.find(m => m.id === args.model);
  if (!model) throw new Error("Check the key again and choose a listed chat model.");
  const { name, existing, profiles } = target();
  if ([...profiles].some(([k,p]) => k !== name && (p.model === model.id || p.allowedModels?.includes(model.id)))) throw new Error("That model ID is already configured on a different provider. Choose another model.");
  const context = existing?.contextWindow ?? model.contextWindow ?? 32768;
  const maxOutput = existing?.maxOutputTokens ?? Math.min(model.maxOutputTokens ?? 1536, Math.max(1, Math.floor(context / 4)));
  if (maxOutput >= context) throw new Error("This model does not have enough context for the output reserve.");
  const host = new URL(base).host;
  const known = targetForUrl(base), label = host === "api.openai.com" ? "OpenAI" : known.id === "openai-compatible" ? host : known.label;
  const ids = new Set([...profiles.values()].map(p => p.id));
  let id = label;
  for (let n = 2; ids.has(id); n++) id = `${label} ${n}`;
  const profile = !secret ? (existing ? { model: model.id } : { id, url: base, model: model.id, context_window: context, max_output_tokens: maxOutput })
    : existing ? { api_key: secret, model: model.id, ...(existing.allowedModels && !existing.allowedModels.includes(model.id) ? { allowed_models: [...existing.allowedModels, model.id] } : {}) }
    : { auth: "api-key", id, url: base, api_key: secret, model: model.id, allowed_models: [model.id], context_window: context, max_output_tokens: maxOutput };
  let backup;
  try { ({backup} = updateUserConfig(path, name === "provider" ? {provider:profile} : {additional_providers:{[name]:profile}})); }
  catch { throw new Error("Could not save this connection. Check your local configuration permissions."); }
  let message = `Saved. Choose ${model.id} in the model picker.`;
  try { scrubProviderBackup(backup, name); } catch { message += " An old key may remain in the local configuration backup."; }
  return { message };
}

/// The model servers running on this computer that aren't connected yet: the
/// first run on Home offers them.
export async function foundServers(path: string, transport?: typeof fetch): Promise<ProbeResult[]> {
  const cfg = loadConfig({ userConfigPath: path, includeProject: false, env: {} }).config;
  const taken = new Set([cfg.provider, ...Object.values(cfg.additionalProviders ?? {})].filter((p) => p.model).map((p) => editableEndpoint(p)));
  return (await probeTargets(undefined, { fetch: transport, timeoutMs: 1_200 })).filter((found) => found.reachable && chatModels(found).length && !taken.has(found.target.url));
}
const chatModels = (found: ProbeResult) => found.models.filter((model) => !/embed|rerank|whisper|tts/i.test(model.id));
export const serverLine = (found: ProbeResult) => { const n = chatModels(found).length; return `Running here with ${n} ${n === 1 ? "model" : "models"}, no key needed`; };

/// Connects one of them on the model with the most room. The rest are in the picker.
export async function useServer(path: string, id: string, signal: AbortSignal, transport?: typeof fetch): Promise<{ message: string; model: string }> {
  const found = (await foundServers(path, transport)).find((item) => item.target.id === id);
  if (!found) throw new Error("That server stopped answering. Start it, then try again.");
  const model = [...chatModels(found)].sort((a, b) => (b.contextWindow ?? 0) - (a.contextWindow ?? 0))[0]!.id;
  await compatibleSettings(path, { key: "new:compatible", url: found.target.url, model }, true, signal, transport);
  return { message: `Connected ${found.target.label}.`, model };
}
