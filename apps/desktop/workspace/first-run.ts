/// The first run, on Home: nothing is connected to answer yet, so Home asks
/// what should. What this computer already has comes first, one press each;
/// then what you can sign in to or add. Once something answers, the composer
/// takes this place. Read more:
/// https://www.nngroup.com/articles/empty-state-interface-design/
import type { ModelDescriptor } from "@demesne/protocol";

const h = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

export interface FirstRunFound {
  /// Tools on this computer whose models answer with no key: `model` is the one a press picks.
  tools: { name: string; line: string; model: string }[];
  /// The Codex app is here; its plan needs one browser sign-in of Demesne's own.
  codex: boolean;
  /// Model servers running on this computer.
  servers: { id: string; name: string; line: string }[];
}

/// The tools that bring their own models, and whose plan each one uses.
const TOOLS: readonly { name: string; line: string; prefer: RegExp }[] = [
  { name: "Claude Code", line: "Uses your Claude plan, no key needed", prefer: /opus/i },
  { name: "Antigravity", line: "Uses your Google plan, no key needed", prefer: /pro/i },
  { name: "OpenCode", line: "Uses the models it has, no key needed", prefer: /./ },
];
export function foundTools(models: readonly ModelDescriptor[]): FirstRunFound["tools"] {
  return TOOLS.flatMap(({ name, line, prefer }) => {
    const own = models.filter((model) => model.provider === name);
    const pick = own.find((model) => prefer.test(model.displayName ?? model.id)) ?? own[0];
    return pick ? [{ name, line, model: pick.id }] : [];
  });
}

const ICONS = {
  spark: '<path d="M8 2.5v11M2.5 8h11M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6"/>',
  term: '<path d="M4 5l4 3.5L4 12M9 12h4"/>',
  server: '<rect x="2.5" y="3" width="11" height="4" rx="1.2"/><rect x="2.5" y="9" width="11" height="4" rx="1.2"/><path d="M5 5h.01M5 11h.01"/>',
  globe: '<circle cx="8" cy="8" r="5.5"/><path d="M2.5 8h11M8 2.5c2 2 2 9 0 11M8 2.5c-2 2-2 9 0 11"/>',
  key: '<circle cx="5.5" cy="10.5" r="2.5"/><path d="M7.3 8.7 13 3M11 5l1.5 1.5"/>',
  folder: '<path d="M2.5 4.5h4l1.2 1.5h5.8v6.5h-11z"/>',
} as const;
interface Row { icon: keyof typeof ICONS; title: string; line: string; action: string; args: Record<string, unknown>; label: string; quiet?: boolean; off?: boolean }
const row = ({ icon, title, line, action, args, label, quiet, off }: Row) =>
  `<div class="fr-row"><span class="fr-ico" aria-hidden="true"><svg viewBox="0 0 16 16">${ICONS[icon]}</svg></span><div class="fr-tx"><b>${h(title)}</b><small>${h(line)}</small></div>` +
  `<button type="button" class="fr-go${quiet ? " quiet" : ""}" data-action="${action}" data-args="${h(JSON.stringify(args))}" aria-label="${h(`${label}: ${title}`)}"${off ? " disabled" : ""}>${label}</button></div>`;
const group = (name: string, rows: string[]) => rows.length ? `<h2 class="fr-head">${h(name)}</h2><div class="fr-group">${rows.join("")}</div>` : "";

export interface FirstRunView {
  /// Null while it looks around this computer.
  found: FirstRunFound | null;
  /// The provider whose browser sign-in is open.
  signingIn: string | null;
  /// The row being connected ("tool:Claude Code", "server:ollama").
  busy: string;
  /// Why the last try didn't work.
  error: string;
  /// "Mac", or "computer".
  computer: string;
}

export function firstRunHtml(view: FirstRunView): string {
  const { found, signingIn, busy } = view, waiting = Boolean(busy);
  const signIn = (key: string, icon: Row["icon"], title: string, line: string, quiet: boolean) => signingIn === key
    ? row({ icon, title, line: "Finish in your browser…", action: "provider-cancel", args: {}, label: "Cancel", quiet: true })
    : row({ icon, title, line, action: "provider-signin", args: { key }, label: "Sign in", quiet, off: waiting });
  const use = (id: string, icon: Row["icon"], title: string, line: string, args: Record<string, unknown>) =>
    row({ icon, title, line: busy === id ? "Connecting…" : line, action: "first-run-use", args: { id, ...args }, label: "Use it", off: waiting });
  const here = found ? [
    ...found.tools.map((tool) => use(`tool:${tool.name}`, "spark", tool.name, tool.line, { model: tool.model })),
    ...(found.codex ? [signIn("new:codex", "term", "Codex", "Uses your ChatGPT plan, after one browser sign-in", false)] : []),
    ...found.servers.map((server) => use(`server:${server.id}`, "server", server.name, server.line, { server: server.id })),
  ] : [];
  return `<p class="fr-lead">What should answer you? Pick one now and add others whenever you like.</p>` +
    (found ? group(`Found on this ${view.computer}`, here) : `<p class="fr-looking" role="status">Looking for what this ${h(view.computer)} already has…</p>`) +
    group(here.length ? "Or connect" : "Connect one to start", [
      ...(found?.codex ? [] : [signIn("new:codex", "globe", "ChatGPT", "Uses your ChatGPT plan · signs in with your browser", true)]),
      signIn("new:openrouter", "globe", "OpenRouter", "One account for many labs' models · signs in with your browser", true),
      row({ icon: "key", title: "An API key or your own server", line: "Anthropic, Google, OpenAI, or any server by its address", action: "first-run-key", args: {}, label: "Add", quiet: true, off: waiting }),
    ]) +
    (view.error ? `<p class="fr-error" role="alert">${h(view.error)}</p>` : "");
}

/// Something answers now, and no folder is open yet.
export const openProjectRow = () =>
  `<div class="fr-group">${row({ icon: "folder", title: "Open a project", line: "Pick a folder and Demesne reads and edits the code in it", action: "first-run-project", args: {}, label: "Choose a folder" })}</div>`;
