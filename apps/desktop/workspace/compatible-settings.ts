import { assertProviderUrl, loadConfig, updateUserConfig, type ProviderConfig } from "@demesne/config";
import { isAnthropicEndpoint, OpenAICompatibleProvider } from "../../../packages/providers/src/index.ts";
import { OPENROUTER_URL } from "@demesne/setup/openrouter-auth.ts";
import { GOOGLE_AI_URL, scrubProviderBackup } from "./google-ai.ts";

/** The URL shown to the person is the only destination allowed to receive this key. */
export function compatibleEndpoint(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > 2048) throw new Error("Enter a provider base URL, including its API path.");
  assertProviderUrl(value.trim(), "Base URL");
  const url = new URL(value.trim());
  if (url.search || url.hash || /[?#]/.test(value)) throw new Error("Remove the query and fragment from the base URL. Enter the key in the password field.");
  const base = url.href.replace(/\/+$/, "");
  if (isAnthropicEndpoint(base) || base === GOOGLE_AI_URL || base === OPENROUTER_URL) throw new Error("Use this provider’s own row in Accounts.");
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
  if (!secret || secret.length > 4096 || /[^\x21-\x7e]/.test(secret)) throw new Error("Enter an API key without spaces or control characters.");
  if (base.includes(secret) || decodeURI(base).includes(secret)) throw new Error("Enter the key only in the API key field, not in the endpoint.");
  if (save && args.remember !== true) throw new Error("Choose whether to save this key locally first.");
  const target = () => {
    const cfg = loadConfig({ userConfigPath: path, includeProject: false, env: {} }).config;
    const profiles = new Map([["provider", cfg.provider], ...Object.entries(cfg.additionalProviders ?? {})] as [string, ProviderConfig][]);
    let name = String(args.key);
    const existing = profiles.get(name);
    if (name === "new:compatible") {
      if ([...profiles.values()].some(p => editableEndpoint(p) === base)) throw new Error("This endpoint already has a row in Accounts. Add or replace its key there.");
      const occupied = cfg.provider.model || cfg.provider.url || cfg.provider.apiKey || cfg.provider.auth;
      name = occupied ? "compatible" : "provider";
      // A primary without a model cannot coexist with additional providers.
      if (occupied && !cfg.provider.model) throw new Error("Finish setting up the primary provider before adding another endpoint.");
      for (let n = 2; name !== "provider" && profiles.has(name); n++) name = `compatible${n}`;
    } else if (!existing || editableEndpoint(existing) !== base) throw new Error("The provider changed. Reopen its row in Accounts.");
    if (name === "provider" && (process.env.DEMESNE_API_KEY || process.env.DEMESNE_PROVIDER_URL && compatibleEndpoint(process.env.DEMESNE_PROVIDER_URL) !== base)) throw new Error("The primary provider is overridden by the environment. Remove its API key or URL override before saving a key here.");
    return { name, existing, profiles };
  };
  target();
  signal.throwIfAborted();
  // The production adapter already restricts cleartext and never follows redirects. Do not forward response bodies to UI or diagnostics.
  const catalog = await new OpenAICompatibleProvider({ baseUrl: base, apiKey: secret, fetch: transport }).listModels(signal).catch(() => {
    throw new Error("Could not list models. Check the base URL, API key, and whether this endpoint supports /models.");
  });
  signal.throwIfAborted();
  const models = catalog.filter(m => m.id.length <= 256 && !/[\s\x00-\x1f]/.test(m.id) && !m.id.includes(secret));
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
  const label = host === "api.openai.com" ? "OpenAI" : host;
  const ids = new Set([...profiles.values()].map(p => p.id));
  let id = label;
  for (let n = 2; ids.has(id); n++) id = `${label} ${n}`;
  const profile = existing ? { api_key: secret, model: model.id, ...(existing.allowedModels && !existing.allowedModels.includes(model.id) ? { allowed_models: [...existing.allowedModels, model.id] } : {}) }
    : { auth: "api-key", id, url: base, api_key: secret, model: model.id, allowed_models: [model.id], context_window: context, max_output_tokens: maxOutput };
  let backup;
  try { ({backup} = updateUserConfig(path, name === "provider" ? {provider:profile} : {additional_providers:{[name]:profile}})); }
  catch { throw new Error("Could not save this connection. Check your local configuration permissions."); }
  let message = `Saved. Choose ${model.id} in the model picker.`;
  try { scrubProviderBackup(backup, name); } catch { message += " An old key may remain in the local configuration backup."; }
  return { message };
}
