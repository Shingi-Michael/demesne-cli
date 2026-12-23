# Direct Anthropic API access

In the desktop app, open **Settings › Models and agents › Add a key › Anthropic**. Paste the key, choose **Check key**, select a Claude model to start with, agree to save the key locally, then choose **Save & connect**. Every Claude model the key can use then shows in the chat model picker (Claude Fable 5.2, Opus 5.6, Sonnet 5.6, Haiku 5.5 and the older ones still served), read live from Anthropic's [Models API](https://platform.claude.com/docs/en/api/models/list) with each model's own name, context window, longest answer and thinking levels. New models appear without an update. Use **Manage** to replace the key and **Remove saved key** to forget it locally without revoking it at Anthropic.

### Optional manual setup

Set `ANTHROPIC_API_KEY` in the environment of the Demesne daemon, then add this section to your user TOML config and reload or restart the daemon. A desktop app launched from Finder may not inherit your terminal environment; alternatively set `api_key` in the private user config, never in a shared project. This uses Anthropic API billing, not a Claude Code subscription or OpenRouter balance.

```toml
[additional_providers.anthropic]
id = "Anthropic"
url = "https://api.anthropic.com/v1"
model = "claude-opus-5-6"
context_window = 200000
max_output_tokens = 8192
```

Leave out `allowed_models` to offer every model the key can use, or list the ones you want. A provider saved before this change with only its default model in `allowed_models` is treated as if it had none. To use Anthropic as the primary provider, use `[provider]` instead of `[additional_providers.anthropic]`.

The native Messages adapter asks for automatic five-minute prompt caching. Anthropic matches the unchanged prefix (tools, system, then message history); eligibility depends on the model’s minimum prompt length. A short first request may show neither reads nor writes. Demesne counts cache reads and writes separately and includes both in total input tokens. See [Anthropic’s prompt caching guide](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) for thresholds and pricing.

### Why an API key and not a Claude plan

Claude Free, Pro and Max sign-ins are only for Claude Code and claude.ai: Anthropic's Consumer Terms don't allow other tools to use them, so Demesne can't bill a Claude plan the way it bills a Codex plan. To use your Claude plan inside Demesne, pick a Claude Code model in the model picker (see [plan-models.md](plan-models.md)).

### Read more

- [Models overview](https://platform.claude.com/docs/en/about-claude/models/overview): the current lineup and model IDs
- [Models API](https://platform.claude.com/docs/en/api/models/list): how the picker learns each model's limits and capabilities
- [Adaptive thinking](https://platform.claude.com/docs/en/build-with-claude/thinking) and [effort](https://platform.claude.com/docs/en/build-with-claude/effort): what the thinking slider sends
- [Getting an API key](https://platform.claude.com/docs/en/get-started)
- [The Register on the third-party sign-in rule](https://www.theregister.com/2026/02/20/anthropic_clarifies_ban_third_party_claude_access/)
