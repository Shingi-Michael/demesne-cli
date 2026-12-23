import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { scopeAppStyles } from "../apps/desktop/foundry-kit/scope-app.ts";

/// The window's page: frontend.ts bundled with its styles, fonts and KaTeX.
/// prepare-desktop.ts builds it into the app; `--out` builds the page alone.
const root = resolve(import.meta.dir, ".."), desktop = join(root, "apps/desktop"), workspace = join(desktop, "workspace");

export async function prepareUi(out: string) {
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  // DEMESNE_NO_MINIFY=1 keeps names readable in a renderer CPU profile.
  const bundle = await Bun.build({ entrypoints: [join(desktop, "frontend.ts")], outdir: out, target: "browser", format: "esm", external: ["electron"], minify: !process.env.DEMESNE_NO_MINIFY, splitting: true });
  if (!bundle.success) throw new Error(bundle.logs.map(String).join("\n"));
  // The look comes first, as a plain script in <head>: a module would run after the first paint.
  const look = await Bun.build({ entrypoints: [join(desktop, "look.ts")], outdir: out, target: "browser", format: "iife", minify: true });
  if (!look.success) throw new Error(look.logs.map(String).join("\n"));
  writeFileSync(join(out, "ui.css"), readFileSync(join(workspace, "ui.css"), "utf8").replaceAll(/node_modules\/@fontsource\/[a-z-]+\/files\//g, "vendor/fonts/"));
  cpSync(join(workspace, "live.css"), join(out, "live.css"));
  writeFileSync(join(out, "index.html"), readFileSync(join(desktop, "index.html"), "utf8").replaceAll("node_modules/katex/dist/katex.min.css", "vendor/katex/katex.min.css"));
  cpSync(join(desktop, "desktop.css"), join(out, "desktop.css"));
  cpSync(join(desktop, "workspace.css"), join(out, "workspace.css"));
  cpSync(join(workspace, "assets"), join(out, "assets"), { recursive: true });
  mkdirSync(join(out, "vendor/fonts"), { recursive: true });
  for (const weight of [400, 500]) cpSync(join(desktop, "node_modules/@fontsource/jetbrains-mono/files", `jetbrains-mono-latin-${weight}-normal.woff2`), join(out, "vendor/fonts", `jetbrains-mono-latin-${weight}-normal.woff2`));
  for (const weight of [400, 500, 600]) cpSync(join(desktop, "node_modules/@fontsource/inter/files", `inter-latin-${weight}-normal.woff2`), join(out, "vendor/fonts", `inter-latin-${weight}-normal.woff2`));
  // anime.js is part of the Foundry kit (foundry://kit/anime.js).
  cpSync(join(desktop, "node_modules/animejs/dist/bundles/anime.umd.min.js"), join(out, "vendor/anime.umd.min.js"));
  // The Foundry kit: what every page the agent makes starts from (served as foundry://kit/…, policy.ts FOUNDRY_KIT).
  mkdirSync(join(out, "kit"), { recursive: true });
  cpSync(join(desktop, "foundry-kit/base.css"), join(out, "kit/base.css"));
  cpSync(join(desktop, "foundry-kit/motion.js"), join(out, "kit/motion.js"));
  cpSync(join(desktop, "foundry-kit/parts.js"), join(out, "kit/parts.js"));
  cpSync(join(desktop, "foundry-kit/kinds.css"), join(out, "kit/kinds.css"));
  cpSync(join(desktop, "foundry-kit/kinds.js"), join(out, "kit/kinds.js"));
  cpSync(join(desktop, "foundry-kit/remember.js"), join(out, "kit/remember.js"));
  cpSync(join(desktop, "foundry-kit/demo.js"), join(out, "kit/demo.js"));
  cpSync(join(desktop, "foundry-kit/note.js"), join(out, "kit/note.js"));
  cpSync(join(desktop, "foundry-kit/marks.js"), join(out, "kit/marks.js"));
  cpSync(join(desktop, "foundry-kit/knobs.js"), join(out, "kit/knobs.js"));
  cpSync(join(desktop, "foundry-kit/errors.js"), join(out, "kit/errors.js"));
  cpSync(join(desktop, "foundry-kit/edit.js"), join(out, "kit/edit.js"));
  // More kinds (electron/foundry-more-kinds.ts): React, its icons and charts, Tailwind and Mermaid, from the app so they work offline.
  for (const [from, to] of [["react/umd/react.production.min.js", "react.js"], ["react-dom/umd/react-dom.production.min.js", "react-dom.js"], ["prop-types/prop-types.min.js", "prop-types.js"], ["lucide-react/dist/umd/lucide-react.min.js", "lucide.js"], ["recharts/umd/Recharts.js", "recharts.js"], ["@tailwindcss/browser/dist/index.global.js", "tailwind.js"], ["mermaid/dist/mermaid.min.js", "mermaid.js"]]) cpSync(join(desktop, "node_modules", from!), join(out, "kit", to!));
  // Demesne's own styles for a mockup of Demesne (pass 220 A): the four sheets the window loads, scoped to <d-app>.
  writeFileSync(join(out, "kit/app.css"), scopeAppStyles(["workspace/ui.css", "workspace/live.css", "desktop.css", "workspace.css"].map((file) => readFileSync(join(desktop, file), "utf8"))));
  mkdirSync(join(out, "vendor/katex"), { recursive: true });
  cpSync(join(desktop, "node_modules/katex/dist/katex.min.css"), join(out, "vendor/katex/katex.min.css"));
  cpSync(join(desktop, "node_modules/katex/dist/fonts"), join(out, "vendor/katex/fonts"), { recursive: true });
}

if (import.meta.main) {
  const at = process.argv.indexOf("--out"), out = at >= 0 ? process.argv[at + 1] : undefined;
  if (!out) throw new Error("Usage: bun scripts/prepare-ui.ts --out <dir>");
  await prepareUi(resolve(out));
  console.log(`Prepared the window's page in ${resolve(out)}.`);
}
