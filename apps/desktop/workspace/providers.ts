import { editableEndpoint } from "./compatible-settings.ts";
import { ChatGPTAuth } from "@demesne/chatgpt-auth";
import { isAnthropicEndpoint } from "../../../packages/providers/src/index.ts";
import { scrubProviderBackup, GOOGLE_AI_LABEL, isGoogleAI, scrubGoogleBackup } from "./google-ai.ts";
import { CodexAuth } from "@demesne/codex-auth";
import { loadConfig, updateUserConfig, type ProviderConfig } from "@demesne/config";
import { configureChatGPT, connectChatGPT } from "@demesne/setup/chatgpt-auth.ts";
import { CODEX_ACCOUNT_LABEL, configureCodex, connectCodex, type CodexAccountAuth } from "@demesne/setup/codex-auth.ts";
import { beginOpenRouterLogin, configureOpenRouter, DEFAULT_OPENROUTER_MODEL, OPENROUTER_URL } from "@demesne/setup/openrouter-auth.ts";

/// Settings › Models and agents: each provider with its sign-in state, and signing in
/// or out of the ones that have accounts (Codex, ChatGPT, OpenRouter). Signing out
/// keeps the provider's configuration, so signing back in is one step; the
/// daemon then reloads its providers without a restart.

export interface ProviderEntry {
  /// "provider" for the primary, an additional_providers key, or "new:codex"
  /// / "new:chatgpt" / "new:openrouter" for a provider not configured yet.
  key: string;
  label: string;
  kind: "codex" | "chatgpt" | "openrouter" | "google" | "anthropic" | "local" | "api-key";
  status: "signed-in" | "signed-out" | "local" | "key";
  detail: string;
  /// The provider serving the selected model.
  active: boolean;
  endpoint?: string;
  model?: string;
}

const isOpenRouter = (settings: ProviderConfig) => (settings.url ?? "").replace(/\/$/, "") === OPENROUTER_URL;
const isLocal = (settings: ProviderConfig) => {
  try {
    const host = new URL(settings.url ?? "http://127.0.0.1:1234/v1").hostname;
    return host === "localhost" || host.endsWith(".local") || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(host) || host === "[::1]";
  } catch { return false; }
};

export class ProviderAccounts {
  /// The key being signed in, while its browser flow is open.
  signingIn: string | null = null;
  private abort: AbortController | null = null;
  constructor(private readonly options: { configPath: string; dataDirectory: string; accountDataDirectory?: string; open: (url: string) => Promise<void>; fetch?: typeof fetch; codexAuth?: () => CodexAccountAuth; scrubGoogleBackup?: typeof scrubGoogleBackup }) {}

  private config() { return loadConfig({ userConfigPath: this.options.configPath, includeProject: false, env: {} }).config; }
  private auth() { return new ChatGPTAuth(this.options.accountDataDirectory ?? this.options.dataDirectory, { fetch: this.options.fetch }); }
  /// Codex's sign-in lives in the machine's data directory, next to ChatGPT's.
  private codexAuth() { return this.options.codexAuth?.() ?? new CodexAuth(this.options.accountDataDirectory ?? this.options.dataDirectory, { fetch: this.options.fetch }); }
  private configured() {
    const config = this.config();
    return [["provider", config.provider] as const, ...Object.entries(config.additionalProviders ?? {})]
      .filter(([, settings]) => settings.model) as Array<readonly [string, ProviderConfig]>;
  }

  async list(activeProvider: string): Promise<ProviderEntry[]> {
    const accounts = await this.auth().accounts().catch(() => []);
    const configured = this.configured();
    const codex = await this.codexAuth().status().catch(() => ({ signedIn: false } as Awaited<ReturnType<CodexAccountAuth["status"]>>));
    const entries: ProviderEntry[] = configured.map(([key, settings]) => {
      if (settings.auth === "codex") {
        const active = activeProvider === "Codex";
        return codex.signedIn
          ? { key, label: CODEX_ACCOUNT_LABEL, kind: "codex", status: "signed-in", detail: `Signed in${codex.email ? ` as ${codex.email}` : ""}${codex.planType ? ` · ${codex.planType}` : ""} · uses your Codex plan`, active }
          : { key, label: CODEX_ACCOUNT_LABEL, kind: "codex", status: "signed-out", detail: "Signed out · uses your Codex plan", active };
      }
      const label = settings.auth === "chatgpt" ? "ChatGPT" : settings.id ?? (isGoogleAI(settings) ? GOOGLE_AI_LABEL : isOpenRouter(settings) ? "OpenRouter" : "OpenAI-compatible");
      const active = label === activeProvider;
      if (settings.auth === "chatgpt") {
        const account = accounts.find((item) => item.id === settings.authProfile);
        return account?.signedIn
          ? { key, label, kind: "chatgpt", status: "signed-in", detail: `Signed in as ${account.email ?? account.label}`, active }
          : { key, label, kind: "chatgpt", status: "signed-out", detail: "Signed out", active };
      }
      if (isAnthropicEndpoint(settings.url)) return { key, label: settings.id ?? "Anthropic", kind: "anthropic", status: settings.apiKey ? "signed-in" : "signed-out", detail: settings.apiKey ? "Saved key · every Claude model it can use" : "No saved API key", active: (settings.id ?? "Anthropic") === activeProvider };
      if (isGoogleAI(settings)) return { key, label: settings.id ?? GOOGLE_AI_LABEL, kind: "google", status: settings.apiKey ? "signed-in" : "signed-out", detail: settings.apiKey ? "API key saved locally · every Gemini model it can use" : "No saved API key", active };
      if (isOpenRouter(settings)) return settings.apiKey
        ? { key, label, kind: "openrouter", status: "signed-in", detail: "Signed in", active }
        : { key, label, kind: "openrouter", status: "signed-out", detail: "Signed out", active };
      const endpoint = editableEndpoint(settings);
      if (endpoint && (!isLocal(settings) || settings.apiKey || settings.auth === "api-key")) return { key, label, kind: "api-key", endpoint, model: settings.model, status: settings.apiKey ? "signed-in" : "signed-out", detail: `${settings.apiKey ? "Saved key" : "No saved key"} · ${settings.model}`, active };
      if (isLocal(settings)) return { key, label, kind: "local", status: "local", ...(endpoint ? { endpoint, model: settings.model } : {}), detail: `Local · ${settings.model} · no sign-in needed`, active };
      return { key, label, kind: "api-key", status: "key", detail: settings.apiKey ? "API key in config" : "No sign-in", active };
    });
    if (!entries.some((entry) => entry.kind === "codex"))
      entries.push({ key: "new:codex", label: CODEX_ACCOUNT_LABEL, kind: "codex", status: "signed-out", detail: "Not set up · uses your Codex plan", active: false });
    if (!entries.some((entry) => entry.kind === "chatgpt"))
      entries.push({ key: "new:chatgpt", label: "ChatGPT", kind: "chatgpt", status: "signed-out", detail: "Not set up · metered as credits", active: false });
    if (!entries.some((entry) => entry.kind === "openrouter"))
      entries.push({ key: "new:openrouter", label: "OpenRouter", kind: "openrouter", status: "signed-out", detail: "Not set up · hosted models", active: false });
    if (!entries.some(entry => entry.kind === "google"))
      entries.push({ key: "new:google", label: GOOGLE_AI_LABEL, kind: "google", status: "signed-out", detail: "Gemini models · test a key without saving it", active: false });
    if (!entries.some(entry => entry.kind === "anthropic")) entries.push({ key: "new:anthropic", label: "Anthropic", kind: "anthropic", status: "signed-out", detail: "Claude models · API billing", active: false });
    entries.push({ key: "new:compatible", label: "OpenAI or compatible endpoint", kind: "api-key", status: "signed-out", detail: "Use an OpenAI API key or connect another model server by URL", active: false });
    return entries;
  }

  async signOut(key: string): Promise<{ label: string; revoked?: boolean; warning?: string }> {
    const settings = this.configured().find(([name]) => name === key)?.[1];
    if (!settings) throw new Error("That provider isn't configured.");
    if (settings.auth === "codex") { await this.codexAuth().logout(); return { label: "Codex" }; }
    if (settings.auth === "chatgpt") {
      if (!settings.authProfile) throw new Error("This ChatGPT provider has no account.");
      const { revoked } = await this.auth().logout(settings.authProfile);
      return { label: "ChatGPT", revoked };
    }
    if (isAnthropicEndpoint(settings.url)) {
      const patch = { api_key: null };
      const { backup } = updateUserConfig(this.options.configPath, key === "provider" ? { provider: patch } : { additional_providers: { [key]: patch } });
      const label = settings.id ?? "Anthropic";
      try { scrubProviderBackup(backup, isAnthropicEndpoint); } catch { return { label, warning: "The old key may remain in a config backup. Revoke it at Anthropic if needed." }; }
      return { label };
    }
    if (isGoogleAI(settings)) {
      let backup: string | null = null;
      try {
        backup = updateUserConfig(this.options.configPath, key === "provider" ? { provider: { api_key: null } } : { additional_providers: { [key]: { api_key: null } } }).backup;
      } catch { throw new Error("Could not finish removing the Google key. Check file permissions and refresh Providers."); }
      let warning: string | undefined;
      try { (this.options.scrubGoogleBackup ?? scrubGoogleBackup)(backup); }
      catch { warning = "The key was removed from active configuration, but may remain in its backup (.bak). Remove that backup's Google key or revoke it in AI Studio."; }
      return { label: settings.id ?? GOOGLE_AI_LABEL, ...(warning ? { warning } : {}) };
    }
    if (isOpenRouter(settings)) {
      // null removes the key; the rest of the provider stays for signing back in.
      updateUserConfig(this.options.configPath, key === "provider" ? { provider: { api_key: null } } : { additional_providers: { [key]: { api_key: null } } });
      return { label: settings.id ?? "OpenRouter" };
    }
    const endpoint = editableEndpoint(settings);
    if (endpoint && settings.apiKey) {
      const patch = { api_key: null };
      const { backup } = updateUserConfig(this.options.configPath, key === "provider" ? { provider: patch } : { additional_providers: { [key]: patch } });
      const label = settings.id ?? "OpenAI-compatible";
      try { scrubProviderBackup(backup, key); }
      catch { return { label, warning: "The old key may remain in the local configuration backup." }; }
      return { label };
    }
    throw new Error("This provider has no account to sign out of.");
  }

  /// Runs the provider's browser sign-in and saves its credentials, adding
  /// the provider when it isn't configured. Never replaces your primary
  /// provider with another.
  async signIn(key: string): Promise<{ label: string }> {
    this.cancel();
    const abort = this.abort = new AbortController();
    this.signingIn = key;
    try {
      const settings = this.configured().find(([name]) => name === key)?.[1];
      if (key === "new:codex" || settings?.auth === "codex") {
        const { models } = await connectCodex({ auth: this.codexAuth(), signal: abort.signal, fetch: this.options.fetch, reauthorize: !!settings, onLogin: url => this.options.open(url) });
        abort.signal.throwIfAborted();
        const model = settings?.model && models.some(item => item.id === settings.model) ? settings.model : undefined;
        configureCodex({ configPath: this.options.configPath, models, model, contextWindow: settings?.contextWindow, key: settings ? key : undefined });
        return { label: "Codex" };
      }
      const chatgpt = key === "new:chatgpt" || settings?.auth === "chatgpt";
      if (chatgpt) {
        const auth = this.auth();
        const { account, provider } = await connectChatGPT({ auth, accountId: settings?.authProfile, reauthorize: true, signal: abort.signal, fetch: this.options.fetch,
          onLogin: (url) => this.options.open(url) });
        abort.signal.throwIfAborted();
        // The row said signing in uses your ChatGPT plan; that's the acknowledgement.
        if (!account.acknowledged) await auth.acknowledge(account.id);
        abort.signal.throwIfAborted();
        if (!settings || settings.authProfile !== account.id)
          configureChatGPT({ configPath: this.options.configPath, account: { ...account, acknowledged: true }, models: provider.models, model: settings?.model });
        return { label: "ChatGPT" };
      }
      if (key === "new:openrouter" || (settings && isOpenRouter(settings))) {
        const login = beginOpenRouterLogin({ fetch: this.options.fetch, signal: abort.signal });
        try {
          await this.options.open(login.url);
          const apiKey = await login.key;
          // An existing entry gets its key back where it is; a new one is added.
          if (settings) updateUserConfig(this.options.configPath, key === "provider" ? { provider: { api_key: apiKey } } : { additional_providers: { [key]: { api_key: apiKey } } });
          else await configureOpenRouter({ apiKey, configPath: this.options.configPath, model: DEFAULT_OPENROUTER_MODEL, fetch: this.options.fetch, signal: abort.signal });
        } finally { await login.close(); }
        return { label: settings?.id ?? "OpenRouter" };
      }
      throw new Error("This provider has no account to sign in to.");
    } finally {
      if (this.abort === abort) { this.abort = null; this.signingIn = null; }
    }
  }

  cancel() { this.abort?.abort(new Error("Sign-in cancelled.")); this.abort = null; this.signingIn = null; }
}
