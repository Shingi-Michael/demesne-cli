# Claude and Gemini on your own plans

Demesne's model picker lists Claude Code's and Antigravity's models next to your providers' (pass 281):

- **Claude Code**: Claude Fable 5.2, Opus 5.6, Sonnet 5.6 and Haiku 5.5. A chat started on an older Claude model keeps it. The Thinking groove sets Claude Code's effort (`--effort low … max`).
- **Antigravity**: every Gemini model `agy models` lists, one row per model; the levels Antigravity bakes into its ids (`gemini-4-argon-high`) become the Thinking groove.

They show when the tool is installed on this machine and Settings › Models and agents allows it. Pick one in any chat and that chat's turns run through the tool in the chat's folder (a chat with no project uses `<data dir>/chats`, a folder of Demesne's own, never your home folder), signed in as you, so they count against your Claude or Google plan, not an API key. The tool works with its own tools and rules, as an agent chat does: it may edit files in the project (`--permission-mode acceptEdits` for Claude Code, `--mode accept-edits` with the project's folder allowed for Antigravity). Demesne's own tools (Foundry, the browser, threads, memory) are not in those turns. The first turn hands the tool the chat so far; later turns carry on the tool's own session. Switch back to a provider's model at any turn.

Model ids are `claude-code/<model>` and `antigravity/<model>`. Picking one doesn't change the providers' own selection, so sub-agents, chat names and compaction keep using your provider.

OpenCode's models run the same way through `opencode run`; see [opencode.md](opencode.md).

## Why through their own tools

Anthropic's Consumer Terms allow Claude Free, Pro and Max sign-ins only in Claude Code and claude.ai, not in other harnesses or the Agent SDK, and Google offers no plan sign-in for other apps. Running the vendors' own command-line tools is the way a plan reaches Demesne. For Demesne's own tools on Claude or Gemini, add an API key under Settings › Models and agents instead (see [anthropic.md](anthropic.md)).

## Read more

- [Claude Code headless mode](https://code.claude.com/docs/en/headless): `claude -p`, stream-json output, `--resume`
- [Claude Code CLI reference](https://code.claude.com/docs/en/cli-reference): `--model`, `--effort`, `--permission-mode`
- [Effort](https://platform.claude.com/docs/en/build-with-claude/effort) and [the Claude models overview](https://platform.claude.com/docs/en/about-claude/models/overview)
- [Using Claude Code with your Pro or Max plan](https://support.claude.com/en/articles/11145838-using-claude-code-with-your-pro-or-max-plan)
- [The Register on the third-party sign-in rule](https://www.theregister.com/2026/02/20/anthropic_clarifies_ban_third_party_claude_access/)
- [Gemini models](https://ai.google.dev/gemini-api/docs/models)
