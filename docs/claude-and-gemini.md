# Claude and Gemini, as agents only

Claude and Gemini reach Demesne one way: as agents, through their vendors' own command-line tools. **Claude Code** (`claude`) brings Claude and **Antigravity** (`agy`) brings Gemini. Each has its own chat in the sidebar's **Agents** list, can take side work as a sub-agent, can be handed a job, and races the others on a change ([agents.md](agents.md)). They run signed in as you, on your own Claude or Google plan.

They are not models in the model picker, and Demesne doesn't call Claude or Gemini itself:

- There is no Anthropic or Google AI Studio API key under **Settings › Models and agents**, and an OpenAI-compatible address can't be Anthropic's or Google's.
- Claude Code's and Antigravity's models aren't picker rows (`claude-code/…`, `antigravity/…`). Those rows ran a plain chat through the tool; the agent's own chat does that now.
- No provider lists a Claude or Gemini model: OpenRouter's catalog, a server of your own and OpenCode's list all leave out any model whose id names Claude or Gemini (`anthropic/claude-sonnet-5`, `google/gemini-4-argon`, `claude-opus-5-6`). Gemma and other open models stay.

## What happens to what you had

- **A chat on one of those models** carries on with the model that is selected now. Its earlier turns stay as they were.
- **A saved Anthropic or Google AI Studio key** stays in your config file, unused. **Settings › Models and agents** shows it under **No longer used** with **Remove saved key**, which takes it out of the config and its backup copy. Removing it doesn't revoke the key: do that at [Anthropic's console](https://console.anthropic.com/settings/keys) or [Google AI Studio](https://aistudio.google.com/apikey).

## Why through their own tools

Anthropic's Consumer Terms allow Claude Free, Pro and Max sign-ins only in Claude Code and claude.ai, and Google offers no plan sign-in for other apps. Running the vendors' own tools, as agents, keeps each one inside the harness it was built for, with its own tools, rules and sessions.

## Read more

- [Claude Code headless mode](https://code.claude.com/docs/en/headless): how an agent turn runs `claude -p` with streamed JSON and `--resume`
- [Using Claude Code with your Pro or Max plan](https://support.claude.com/en/articles/11145838-using-claude-code-with-your-pro-or-max-plan)
- [Google Antigravity](https://antigravity.google): the Gemini agent tool
- [The Register on the third-party sign-in rule](https://www.theregister.com/2026/02/20/anthropic_clarifies_ban_third_party_claude_access/)
- [OpenRouter models API](https://openrouter.ai/docs/api-reference/list-available-models): the catalog the filter reads
