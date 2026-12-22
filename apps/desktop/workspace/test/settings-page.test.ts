import { expect, test } from "bun:test";
import { DEFAULT_AGENT_LIMITS } from "@demesne/config";
import { AGENT_DEFAULTS, ruleGroups, glassAlphas, GLASS_DEFAULT, homeWords, notifyKinds, parseNumber, ruleWords, settingsNav, settingsPage, settingsSearch, shortNumber, SETTINGS_ORDER, tidyWords, type SettingsInfo, type SettingsView } from "../settings-page.ts";
import { HOME_SKIES, PIECES } from "../milkyway.ts";

const info: SettingsInfo = {
  home: "/Users/mike",
  configPath: "/Users/mike/.demesne/config.toml",
  dataDirectory: "/Users/mike/.demesne",
  server: "http://127.0.0.1:4317",
  allow: [{ rule: "run_command:bun test", mine: true }, { rule: "edit_file:apps/desktop", mine: false }],
  trusted: ["/Users/mike/projects/demesne-cli"],
  subagent: { model: null, models: [{ id: "gpt-6.1-sol", provider: "ChatGPT" }] },
  agent: { maxModelRounds: 64, maxToolCalls: 256 },
  images: null,
  heartbeat: true,
  mcp: [{ name: "github", command: "npx server-github", mine: true }],
  restart: [],
};
const view = (patch: Partial<SettingsView> = {}): SettingsView => ({
  section: "general", query: "", mac: true, glass: true, desktop: true, home: info.home, info, error: "", fold: "",
  browser: { project: "slowpour", root: "/Users/mike/projects/slowpour", data: null, picked: [], busy: "", said: "" },
  general: { openOn: "home", awake: true },
  notify: { wait: true, error: true, done: false, social: true },
  appearance: { theme: "demesne", themes: [{ name: "demesne", label: "Demesne" }, { name: "demesne-light", label: "Demesne Light" }], canUndo: false, zoom: 1, glass: 25, ink: "neutral", homeSky: "flagship", activityBorder: true },
  archived: [], usage: [], modelWords: (model) => model.id,
  permissions: { mode: "ask", asks: { thisWeek: 12, lastWeek: 31 } },
  model: { words: "GPT-6.1 Sol", provider: "ChatGPT", reasoning: "low", chatgpt: "" },
  providers: { items: [], signingIn: null, message: null },
  connectors: { servers: [{ name: "github", state: "ready", tools: 26 }], heartbeat: true },
  agents: [], chats: { here: 4, all: 9 }, online: true, plans: [],
  ...patch,
});

test("notifications carry over the old single choice", () => {
  expect(notifyKinds(null, null)).toEqual({ wait: true, error: true, done: true, social: true });
  expect(notifyKinds('{"done":false}', null)).toEqual({ wait: true, error: true, done: false, social: true });
  expect(notifyKinds('{"wait":false}', null)).toEqual({ wait: false, error: true, done: true, social: true });
  expect(notifyKinds(null, "always")).toEqual({ wait: true, error: true, done: true, social: true });
  expect(notifyKinds(null, "never")).toEqual({ wait: false, error: false, done: false, social: false });
  expect(notifyKinds('{"done":true}', "never")).toEqual({ wait: true, error: true, done: true, social: true });
  expect(notifyKinds("not json", null).wait).toBe(true);
});

test("notification settings describe native delivery on every desktop platform", () => {
  for (const mac of [true, false]) {
    const html = settingsPage(view({ section: "notifications", mac }));
    expect(html).toContain('<h1 class="cp-title">Notifications</h1>');
    expect(html).not.toContain('class="nt-banner"');
    expect(html).toContain("Linux, macOS and Windows");
    expect(html).toContain("out of focus");
    expect(html).toContain("A chat waits on you");
    expect(html).toContain("A chat finishes");
    expect(html).not.toContain("Mac banners");
  }
});

test("every limit shows its default, and Reset once it's changed", () => {
  const changed = settingsPage(view({ section: "models", info: { ...info, agent: { maxModelRounds: 100, maxToolCalls: AGENT_DEFAULTS.maxToolCalls } } }));
  expect(changed).toContain("default 64");
  expect(changed).toContain('data-action="settings-config" data-args="{&quot;key&quot;:&quot;agent.max_model_rounds&quot;,&quot;value&quot;:null}"');
  expect(changed.match(/st-reset/g)).toHaveLength(1);
  expect(AGENT_DEFAULTS).toEqual(DEFAULT_AGENT_LIMITS);
});

test("learned rules read as words", () => {
  expect(ruleWords("run_command:bun test")).toEqual({ what: "bun test", how: "This command, exactly" });
  expect(ruleWords("run_command:git log *")).toEqual({ what: "git log", how: "This command, with any arguments" });
  expect(ruleWords("edit_file:apps/desktop")).toEqual({ what: "apps/desktop", how: "Edits in this folder and below" });
  expect(ruleWords("mcp__github__create_issue").what).toBe("github · create issue");
});

test("numbers are typed as you would say them", () => {
  expect(parseNumber("400k")).toBe(400_000);
  expect(parseNumber("2M")).toBe(2_000_000);
  expect(parseNumber("1,500")).toBe(1_500);
  expect(parseNumber("lots")).toBeNull();
  expect(shortNumber(2_000_000)).toBe("2M");
  expect(shortNumber(64)).toBe("64");
  expect(homeWords("/Users/mike/projects/x", "/Users/mike")).toBe("~/projects/x");
});

test("every section draws, in four categories with Overview first, and Models joins Data and daemon", () => {
  expect(SETTINGS_ORDER).toEqual(["overview", "general", "notifications", "appearance", "keys", "providers", "agents", "memory", "permissions", "connectors", "browser", "usage", "archived", "data"]);
  for (const section of SETTINGS_ORDER) expect(settingsPage(view({ section }))).toContain('class="cp-title"');
  expect(settingsPage(view({ section: "providers" }))).toContain('<h1 class="cp-title">Accounts</h1>');
  expect(settingsPage(view({ section: "heartbeat" }))).toContain('<h1 class="cp-title">Connections</h1>');
  // Chats: your chats first, then the archived ones; the daemon has its card.
  const chats = settingsPage(view({ section: "archived" }));
  expect(chats).toContain('<h1 class="cp-title">Chats</h1>');
  expect(chats.indexOf("Your chats")).toBeLessThan(chats.indexOf("Archived"));
  const data = settingsPage(view({ section: "data" }));
  expect(data).toContain('<h1 class="cp-title">Data and daemon</h1>');
  expect(data).toContain('class="dm-card"');
  expect(data).not.toContain("All conversations");
  // Usage is its own page; the Overview keeps its tiles.
  expect(settingsPage(view({ section: "overview" }))).not.toContain("Turns by model");
  expect(settingsPage(view({ section: "usage" }))).toContain('<h1 class="cp-title">Usage</h1>');
  const list = settingsNav({ section: "notifications", query: "", archived: [], info });
  expect(list).toMatch(/st-nav on"[^>]*>.*Notifications<\/span>/);
  for (const name of ["Personal", "How it works", "Integrations", "This computer"]) expect(list).toContain(`<div class="st-nav-group">${name}</div>`);
  const nav = settingsNav({ section: "permissions", query: "", archived: [], info });
  expect(nav).toContain("Back to chats");
  expect(nav).toMatch(/st-nav on"[^>]*>.*Permissions<\/span><span class="st-nav-n">2</);
});

test("permissions list the mode and the rules, kept short", () => {
  const html = settingsPage(view({ section: "permissions" }));
  expect(html).toContain(">bun test</code>");
  expect(html).toContain("in the project&#39;s config");
  // Only your own rule can be taken back; the project's has no ×.
  expect(html.match(/Ask again about/g)).toHaveLength(1);
  expect(html).toContain('pm-mode on" aria-pressed="true"');
  expect(html).toContain("asked you 12 times this week");
  // Many rules sit in groups by program, one short line each; a group unfolds its rules.
  const long682 = `grep -rn ${"apps/cli/src/main.ts ".repeat(32)}`.trim();
  const many = { ...info, allow: [
    ...Array.from({ length: 15 }, (_, i) => ({ rule: `run_command:git log -${i}`, mine: true })),
    ...Array.from({ length: 11 }, (_, i) => ({ rule: `run_command:grep -n x${i} apps/cli/src/main.ts`, mine: true })),
    { rule: `run_command:${long682}`, mine: true }, { rule: "run_command:pwd", mine: true },
    { rule: "edit_file:apps/desktop", mine: true }, { rule: "edit_file:.github/workflows", mine: true },
  ], trusted: Array.from({ length: 9 }, (_, i) => `/Users/mike/p${i}`) };
  expect(ruleGroups(many.allow).map((group) => [group.head, group.rules.length])).toEqual([["git", 15], ["grep", 12], ["edits", 2], ["pwd", 1]]);
  const short = settingsPage(view({ section: "permissions", info: many }));
  expect(short.match(/class="pm-chip pm-group/g)).toHaveLength(3);
  expect(short).toContain("<code>git</code><small>15</small>");
  expect(short).toContain(">pwd</code>");
  expect(short).not.toContain("log -14");
  // Trusted folders aren't managed here: opening a folder trusts it, removing the project takes it back.
  expect(short).not.toContain("Trusted folders");
  expect(short).not.toContain("pm-folder");
  const open = settingsPage(view({ section: "permissions", info: many, fold: "rules:grep" }));
  expect(open.match(/class="pm-rule"/g)).toHaveLength(12);
  expect(open).toContain('aria-expanded="true"');
  // Past three one-offs, they share one "other" group; file rules say what they let it do.
  const oneOffs = [...many.allow, ...["awk NR==FNR", "diff -u a b", "date"].map((command) => ({ rule: `run_command:${command}`, mine: true })), { rule: "delete_path:donkeys.py", mine: true }, { rule: "edit_file:donkeys.py", mine: true }];
  expect(ruleGroups(oneOffs).map((group) => [group.head, group.rules.length])).toEqual([["git", 15], ["grep", 12], ["edits", 3], ["other", 5]]);
  const others = settingsPage(view({ section: "permissions", info: { ...info, allow: oneOffs }, fold: "rules:other" }));
  expect(others).toContain("<em>delete</em><code");
  expect(others.match(/class="pm-rule"/g)).toHaveLength(5);
  // Search still finds a rule.
  expect(settingsSearch(view({ query: "log -14", info: many })).found.map(({ page }) => page.id)).toEqual(["permissions"]);
});

test("a setting the daemon reads at start says so until it restarts", () => {
  expect(settingsPage(view({ section: "models" }))).not.toContain("Restart now");
  expect(settingsPage(view({ section: "models", info: { ...info, restart: ["agent.max_tool_calls"] } }))).toContain("Restart now");
});

test("search looks through every section and marks the words", () => {
  const { found } = settingsSearch(view({ query: "awake" }));
  expect(found.map(({ page }) => page.id)).toEqual(["general"]);
  const html = settingsPage(view({ query: "palette" }));
  expect(html).toContain("<mark>palette</mark>");
  expect(settingsPage(view({ query: "zzzz" }))).toContain("Nothing matches");
});

test("searching api key puts the accounts with Add key first, not the keyboard shortcuts", () => {
  const providers = { items: [
    { key: "new:codex", label: "Codex · ChatGPT account", kind: "codex" as const, status: "signed-out" as const, detail: "Not set up · uses your Codex plan" },
    { key: "new:chatgpt", label: "ChatGPT", kind: "chatgpt" as const, status: "signed-out" as const, detail: "Not set up · metered as credits" },
    { key: "new:openrouter", label: "OpenRouter", kind: "openrouter" as const, status: "signed-out" as const, detail: "Not set up · hosted models" },
    { key: "new:google", label: "Google AI Studio", kind: "google" as const, status: "signed-out" as const, detail: "Gemini models · test a key without saving it" },
    { key: "new:anthropic", label: "Anthropic", kind: "anthropic" as const, status: "signed-out" as const, detail: "Claude models · API billing" },
    { key: "new:compatible", label: "OpenAI or compatible endpoint", kind: "api-key", status: "signed-out", detail: "Connect with an API key" },
  ], signingIn: null, message: null };
  const { found } = settingsSearch(view({ query: "api key", providers }));
  expect(found.map(({ page }) => page.id)).toEqual(["providers"]);
  expect(found[0]!.rows.map((row) => row.title)).toEqual(["Google AI Studio", "Anthropic", "OpenAI or compatible endpoint"]);
  expect(settingsSearch(view({ query: "add api key", providers })).found[0]!.rows.map((row) => row.title)).toEqual(["Google AI Studio", "Anthropic", "OpenAI or compatible endpoint"]);
  const accounts = settingsPage(view({ section: "providers", providers }));
  expect(accounts.indexOf("<span>API keys</span>")).toBeGreaterThan(-1);
  expect(accounts.indexOf("<span>API keys</span>")).toBeLessThan(accounts.indexOf("<span>Sign in with your browser</span>"));
  expect(accounts.match(/>Add API key<\/button>/g)).toHaveLength(3);
  expect(settingsPage(view({ section: "providers", fold: "compatible:new:compatible", providers }))).toContain('data-compatible-provider="new:compatible"');
  const html = settingsPage(view({ query: "api key", providers }));
  expect(html).toContain("3 settings match");
  expect(html).toContain("Get a key ↗");
  expect(html).not.toContain('data-action="setup"');
  expect(html).toContain('data-action="google-ai-open"');
  expect(html).not.toContain("New chat");
  // One word still finds everything with it; the shortcuts are among them.
  expect(settingsSearch(view({ query: "key", providers })).found.map(({ page }) => page.id)).toContain("keys");
});

test("themes are cards drawn in their own colours, with a live preview above", () => {
  const html = settingsPage(view({ section: "appearance", appearance: { ...view().appearance, themes: [{ name: "demesne", label: "Demesne", colors: { bg: "#111111", surface: "#222222", accent: "#3366ff", text: "#eeeeee" } }, { name: "demesne-light", label: "Demesne Light", light: true }] } }));
  expect(html).toContain("ap-preview");
  expect(html).toContain('ap-card on" aria-pressed="true"');
  expect(html).toContain("--ac:#3366ff");
  expect(html).toContain("Demesne Light");
  expect(html).toContain("Make one…");
});

test("the overview says how it's set up, what's worth a look and what the plan has left, without tiles", () => {
  const plan = { provider: "ChatGPT", plan: "plus", at: new Date().toISOString(), primary: { usedPercent: 82, windowMinutes: 300, resetsAt: new Date(Date.now() + 3_600_000).toISOString() }, secondary: { usedPercent: 18, windowMinutes: 10_080, resetsAt: null } };
  const usage = [{ provider: "ChatGPT", model: "gpt-6.1-sol", local: false, turns: 3, finished: 3, failed: 0, toolCalls: 0, toolErrors: 0, tokensPerSecond: 50, firstTokenMs: 800, checkedTurns: 0, passingTurns: 0, lastUsed: "", daily: [...Array(29).fill(0), 3] }];
  const html = settingsPage(view({ section: "overview", plans: [plan], usage, info: { ...info, restart: ["app.update"] }, connectors: { servers: [{ name: "linear", state: "failed", tools: 0 }], heartbeat: false } }));
  expect(html).toContain("Answers come from");
  expect(html).toContain("on your ChatGPT Plus plan");
  expect(html).toContain("asks before edits and commands");
  expect(html).not.toContain("ov-tile");
  expect(html).toContain("82%");
  expect(html).toContain("A newer daemon came with this app");
  expect(html).toContain("The linear connector didn&#39;t start");
  expect(html).toContain("is 82% used");
  expect(settingsPage(view({ section: "overview" }))).toContain("Nothing needs you");
});

test("usage draws each day stacked by model", () => {
  const usage = [{ provider: "ChatGPT", model: "a", local: false, turns: 2, finished: 2, failed: 0, toolCalls: 0, toolErrors: 0, tokensPerSecond: null, firstTokenMs: null, checkedTurns: 0, passingTurns: 0, lastUsed: "", daily: [1, 0, 1] }];
  const html = settingsPage(view({ section: "usage", usage }));
  expect(html.match(/class="us-day"/g)).toHaveLength(3);
  expect(html).toContain("2 in 3 days");
});

test("glass runs from nearly clear to solid, with text backing only while it is clear", () => {
  expect(glassAlphas(GLASS_DEFAULT)).toEqual({ shell: 0.193, panel: 0.218, back: 0.202 });
  expect(glassAlphas(0)).toEqual({ shell: 0.05, panel: 0.08, back: 0.34 });
  expect(glassAlphas(100)).toEqual({ shell: 1, panel: 1, back: 0 });
  expect(glassAlphas(140)).toEqual(glassAlphas(100));
  expect(glassAlphas(-10)).toEqual(glassAlphas(0));
  for (let glass = 0; glass <= 100; glass++) {
    const { shell, panel } = glassAlphas(glass);
    expect(shell).toBeLessThanOrEqual(panel);
    expect(panel - shell).toBeLessThanOrEqual(0.231);
  }
});

test("Glass shows where the window is glass (the Mac, Hyprland), Ink only for Demesne's own themes", () => {
  const page = settingsPage(view({ section: "appearance", appearance: { ...view().appearance, glass: 40, ink: "warm" } }));
  expect(page).toContain('value="40" data-glass');
  expect(page).toMatch(/class="on"[^>]*title="Warm"/);
  expect(settingsPage(view({ section: "appearance", mac: false, glass: false }))).not.toContain("data-glass");
  expect(settingsPage(view({ section: "appearance", mac: false, glass: true }))).toContain("data-glass");
  expect(settingsPage(view({ section: "appearance", appearance: { ...view().appearance, theme: "custom-sunset" } }))).not.toContain("st-inks");
});

test("Home's sky offers every piece as a picture, marks the chosen one, and saves the next on this computer (pass 276)", () => {
  const page = settingsPage(view({ section: "appearance", appearance: { ...view().appearance, homeSky: "station" } }));
  const row = page.match(/<div class="ap-cards sky-cards"[^]*?<\/div>/)?.[0] ?? "";
  expect(page).toContain("Home’s sky");
  for (const [id, label] of HOME_SKIES) {
    expect(row).toContain(`&quot;key&quot;:&quot;homeSky&quot;,&quot;value&quot;:&quot;${id}&quot;`);
    expect(row).toContain(`>${label}</span>`);
  }
  // each piece is drawn as itself; the plain sky has no picture
  for (const path of Object.values(PIECES)) expect(row).toContain(`src="${path}"`);
  expect(row.match(/<img /g)).toHaveLength(5);
  expect(row.match(/class="ap-card on"[^>]*/g)).toEqual([expect.stringContaining("&quot;station&quot;")]);
  expect(row.match(/aria-pressed="true"/g)).toHaveLength(1);
});

test("Activity border switch reflects its local preference and toggles the next value", () => {
  for (const activityBorder of [true, false]) {
    const html = settingsPage(view({ section: "appearance", appearance: { ...view().appearance, activityBorder } }));
    const control = html.match(/<button[^>]*aria-label="Activity border"[^>]*>/)?.[0];
    expect(control).toContain(`aria-checked="${activityBorder}"`);
    expect(control).toContain(`&quot;value&quot;:${!activityBorder}`);
  }
});

test("Appearance offers an opt-in external System palette and a separate saved path",()=>{
  const html=settingsPage(view({section:"appearance",appearance:{...view().appearance,theme:"system",systemSource:{enabled:false,path:"/home/me/.local/state/kuru/theme/demesne.json"}}}));
  expect(html).toContain("Use an external System palette");
  expect(html).toContain('role="switch" aria-checked="false"');
  expect(html).toContain('data-action="system-theme-toggle"');
  expect(html).toContain('id="system-theme-source"');
  expect(html).toContain('value="/home/me/.local/state/kuru/theme/demesne.json"');
  expect(html).toContain("Save path");
  expect(html).toContain("does not enable it");
});
test("System palette errors and paths are safely escaped in Settings",()=>{
  const html=settingsPage(view({section:"appearance",appearance:{...view().appearance,theme:"system",systemSource:{enabled:true,path:'/tmp/"<palette>.json',error:"<script>bad</script>"}}}));
  expect(html).toContain('role="switch" aria-checked="true"');
  expect(html).toContain("Could not reload");
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain("<script>");
  expect(html).toContain("&quot;&lt;palette&gt;");
});
test("composer shortcuts: Tab takes a suggestion, Shift+Tab moves focus back, Alt+M changes mode", () => {
  for (const mac of [true, false]) {
    const html = settingsPage(view({ section: "keys", mac }));
    expect(html).toContain(mac ? "⌥M" : "Alt+M");
    expect(html).toContain(mac ? "⌥→" : "Alt+→");
    expect(html).toContain("Shift+Tab moves focus backward");
    expect(html).toMatch(/Accept a suggestion.*?<kbd>Tab<\/kbd>/s);
    expect(html).not.toContain("⇧⇥");
  }
  expect(settingsPage(view({ section: "permissions" }))).toContain("Alt+M in the composer changes it");
});
test("General labels the awake switch without assuming a Mac", () => {
  for (const mac of [true, false]) {
    const html = settingsPage(view({ section: "general", mac }));
    expect(html).toContain("Keep this computer awake while something runs");
    expect(html).toContain('aria-label="Keep this computer awake"');
    expect(html).not.toContain("Keep this Mac awake");
  }
  expect(settingsPage(view({ desktop: false }))).not.toContain("Keep this computer awake");
  expect(settingsPage(view({ section: "keys" }))).toContain("Enter or Space opens the focused chat");
});
test("Google API key setup stays separate from browser sign-in and never interpolates a key", () => {
  const html = settingsPage(view({ section: "providers", fold: "google:new:google", providers: { items: [{ key: "new:google", label: "Google AI Studio", kind: "google", status: "signed-out", detail: "No saved key" }], signingIn: null, message: null } }));
  expect(html).toContain('data-action="google-ai-open"');
  expect(html).toContain('data-google-provider="new:google"');
  expect(html).not.toContain('data-action="provider-signin"');
  expect(html).not.toContain('type="password"'); // mounted stable DOM, never cached in page HTML
  expect(html).toContain("aistudio.google.com/apikey");
  expect(html).toContain("does not revoke");
  const connected = settingsPage(view({ section: "providers", providers: { items: [{ key: "google", label: "Google AI Studio", kind: "google", status: "signed-in", detail: "API key saved locally" }], signingIn: null, message: null } }));
  expect(connected).toContain(">Manage API key</button>");
  expect(connected).toContain('data-action="google-ai-disconnect"');
  expect(connected).toContain("Remove saved key");
});
test("Agents › Side work keeps where subagents run, without How often", () => {
  const page = settingsPage(view({ section: "agents" }));
  expect(page).toContain("Side work");
  expect(page).toContain("Subagents run on");
  expect(page).not.toContain("How often");
});

test("Settings › Agents: one switch, then each agent everywhere, some projects or off", () => {
  const agents = { off: false, agents: [
    { id: "claude", name: "Claude Code", mode: "every" as const, projects: [] },
    { id: "codex", name: "Codex", mode: "some" as const, projects: ["/Users/mike/projects/demesne-cli"] },
    { id: "gemini", name: "Gemini", mode: "off" as const, projects: [] },
  ] };
  const html = settingsPage(view({ section: "agents", info: { ...info, trusted: ["/Users/mike/projects/demesne-cli", "/Users/mike/projects/acme-web"], agents } }));
  expect(html).toContain('<h1 class="cp-title">Agents</h1>');
  expect(html).toContain("On: Claude Code, Codex and Gemini were found on this computer");
  expect(html).toContain("In every project");
  expect(html).toContain("In demesne-cli");
  expect(html).toContain("Off everywhere");
  // Some projects unfolds the projects to tick; ticking acme-web adds it.
  expect(html).toContain("✓ demesne-cli");
  expect(html).toContain(h('{"agent":"codex","mode":"some","projects":["/Users/mike/projects/demesne-cli","/Users/mike/projects/acme-web"]}'));
  const off = settingsPage(view({ section: "agents", info: { ...info, agents: { ...agents, off: true } } }));
  expect(off).toContain("Off: no agent chats, side work, hand-offs or Today posts");
  expect(off).not.toContain("Some projects");
  expect(settingsPage(view({ section: "agents", info: { ...info, agents: { off: false, agents: [] } } }))).toContain("No agent tools found");
});
const h = (text: string) => text.replace(/"/g, "&quot;");

test("Settings › Agents › Models: each agent's model, and Codex's thinking, change here", () => {
  const claude = { model: null, effort: null, label: "Sonnet", options: [{ id: "", label: "Tool default", note: "Sonnet, from your Claude Code settings" }, { id: "opus", label: "Opus", note: "" }], efforts: null };
  const codex = { model: "gpt-5.5", effort: "high", label: "gpt-5.5 · High", options: [{ id: "", label: "Tool default", note: "Codex picks" }, { id: "gpt-5.5", label: "gpt-5.5", note: "on your Codex plan" }], efforts: ["low", "medium", "high"] };
  const agents = { off: false, agents: [
    { id: "claude", name: "Claude Code", mode: "every" as const, projects: [], runs: claude },
    { id: "codex", name: "Codex", mode: "every" as const, projects: [], runs: codex },
    { id: "gemini", name: "Gemini", mode: "off" as const, projects: [], runs: { ...claude, label: "Gemini" } },
  ] };
  const shut = settingsPage(view({ section: "agents", info: { ...info, agents } }));
  expect(shut).toContain("Models");
  expect(shut).toContain("Sonnet, from your Claude Code settings");
  expect(shut).toContain("Your pick, on your Codex plan");
  expect(shut).toContain(h('{"fold":"agent-model:codex"}'));
  // An agent that is off has no model to pick.
  expect(shut).not.toContain(h('{"fold":"agent-model:gemini"}'));
  const open = settingsPage(view({ section: "agents", fold: "agent-model:codex", info: { ...info, agents } }));
  expect(open).toContain(h('{"agent":"codex","model":"","effort":"high"}'));
  expect(open).toMatch(/st-choice on" aria-pressed="true" data-action="agent-model" data-args="[^"]*gpt-5.5[^"]*high/);
  expect(open).toContain(h('{"agent":"codex","model":"gpt-5.5","effort":""}'));
});

test("Settings › Browser lists the sites to bring in, greys out email and money, and lists what the project has", () => {
  const data = {
    sources: [{ id: "chrome", label: "Chrome", state: "ready" as const }, { id: "firefox", label: "Firefox", state: "ready" as const }, { id: "safari", label: "Safari", state: "disk" as const }],
    from: "chrome", kept: [{ site: "github.com", from: "chrome", at: Date.now() }],
    sites: [{ site: "vercel.com", lastUsed: Date.now(), cookies: 4 }, { site: "github.com", lastUsed: Date.now(), cookies: 9 }, { site: "chase.com", lastUsed: Date.now(), cookies: 3, never: true as const }],
  };
  const html = settingsPage(view({ section: "browser", browser: { project: "slowpour", root: "/Users/mike/projects/slowpour", data, picked: ["vercel.com"], busy: "", said: "" } }));
  expect(html).toContain("Signed in, in Chrome");
  expect(html).toContain("Bring in 1 sign-in");
  expect(html).toContain('data-action="signins-bring"');
  // A site already in the project isn't offered again; it is listed with Remove.
  expect(html).not.toContain("Bring in github.com");
  expect(html).toContain('data-action="signins-remove"');
  // Email and money show, with no switch.
  expect(html).toContain("Email and money sites never come in");
  expect(html).not.toContain("Bring in chase.com");
  expect(html).toContain("Full Disk Access");
  expect(settingsPage(view({ section: "browser", browser: { project: "", root: null, data: null, picked: [], busy: "", said: "" } }))).toContain("Open a project first");
});

test("Memory shows the last tidy in one line, then both halves newest first with where each came from", () => {
  const at = new Date(Date.now() - 3 * 3_600_000).toISOString();
  const tidy = { at, changes: [
    { kind: "merged" as const, before: ["Keep PRs small", "One change per PR"], after: "Prefers small PRs" },
    { kind: "dropped" as const, before: ["Tests run with vitest"], why: "package.json runs bun test" },
  ] };
  expect(tidyWords(tidy.changes)).toBe("Merged 2 lines, dropped 1 that no longer held");
  const memory = { data: { you: { lines: [{ text: "Skip the summary", from: "Tidy the styles", day: "2026-12-02" }, { text: "Ask before pushing", from: "", day: "2026-12-04" }], tidy: null }, project: { name: "slow-pour", lines: [], tidy } }, editing: "", error: "" };
  const html = settingsPage(view({ section: "memory", memory }));
  expect(html).toContain("Last night");
  expect(html).toContain("Merged 2 lines, dropped 1 that no longer held");
  expect(html.indexOf("Ask before pushing")).toBeLessThan(html.indexOf("Skip the summary"));
  expect(html).toContain("“Tidy the styles” · 2 Dec");
  expect(html).toContain("Nothing learned yet");
  expect(html).toContain("slow-pour · 0 lines");
  expect(html).not.toContain("mem-changes");
  expect(settingsPage(view({ section: "memory", memory, fold: "tidy:project" }))).toContain("<s>Tests run with vitest</s><small>package.json runs bun test</small>");
  const editing = settingsPage(view({ section: "memory", memory: { ...memory, editing: "you:Skip the summary" } }));
  expect(editing).toContain('class="mem-edit" data-scope="you" data-text="Skip the summary" value="Skip the summary"');
  expect(settingsPage(view({ section: "memory", memory: { data: null, editing: "", error: "" } }))).toContain("Reading your memory…");
});
