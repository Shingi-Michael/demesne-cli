# OpenCode's models

When [OpenCode](https://opencode.ai) is installed on this machine, Demesne's model picker lists every model OpenCode offers under one **OpenCode** row: the providers you've connected in OpenCode (OpenAI, OpenRouter, a model server on another computer) and OpenCode's own Zen models. Nothing is copied into Demesne's config: OpenCode keeps its own providers and sign-ins, and Demesne asks it for the list (`opencode api get /api/model`) when the picker opens, and asks again once the list is five minutes old.

- Only chat models that can use tools are listed; ones OpenCode has switched off or deprecated are left out, and so are Claude and Gemini models, which answer only as the Claude Code and Antigravity agents ([claude-and-gemini.md](claude-and-gemini.md)).
- A model's OpenCode variants (`low`, `high`, …) become the Thinking groove.
- When two providers offer a model of the same name, each row says whose it is ("GLM Helium · openrouter").
- The row has hundreds of models when OpenRouter is connected, so it opens onto its search. Search by name, provider or id.

## How a turn runs

Pick one in a chat and that chat's turns run `opencode run --format json -m <provider>/<model>#<variant>` in the chat's folder. OpenCode works with its own tools under your own OpenCode permissions. A headless run can't ask, so anything your OpenCode rules set to `ask` is turned down and the turn goes on without that step ("Ran git push (not allowed)"). Demesne's own tools (Foundry, the browser, threads, memory) are not in those turns.

The first turn hands OpenCode the chat so far; later turns carry on the same OpenCode session (`-s`), which you can also open in OpenCode itself. Demesne keeps which session belongs to which chat in `<data>/opencode-sessions.json`. Switch back to another model at any turn.

Model ids are `opencode/<provider>/<model>`, for example `opencode/home-qwen/qwen4-35b`. Picking one doesn't change the providers' own selection, so sub-agents, chat names and compaction keep using your provider.

## When the models don't show

- `opencode` has to be on PATH or in one of the usual install folders (`/opt/homebrew/bin`, `~/.local/bin`, `~/.bun/bin`, npm's global folder). Run `opencode models` in a terminal: what it lists is what Demesne lists.
- A model on another computer (llama.cpp over Tailscale, say) stays listed while that computer is off, since OpenCode's list comes from its config; its turns fail with OpenCode's error until the computer is back.
