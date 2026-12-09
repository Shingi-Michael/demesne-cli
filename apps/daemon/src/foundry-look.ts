import type { Observation } from "./foundry-compare.ts";
/// Foundry looks at its own page. After a page is saved, the desktop app is
/// started off screen (`--foundry-look`, apps/desktop/electron/foundry-look.ts)
/// to render it once at the width it is drawn for (1280px, or 390px for a
/// phone screen), measure layout faults and take a picture. The save's
/// result carries both, so the model sees what
/// it made and fixes what is off once, in the same turn. Without the desktop
/// app (the CLI alone, or Linux with no display) pages save as before.
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { isRecord, type TryStep } from "@demesne/protocol";
import type { ImageOutput } from "./artifacts.ts";

/// The look's pictures are named this way, so a model that sees gets them (engine.ts).
export const FOUNDRY_LOOK_PREFIX = "foundry-look-";

/// design: the page's design numbers (apps/desktop/electron/foundry-look-measure.ts DesignMeasure), shown to the model with targets and scored by eval-foundry-quality.
/// spec: what the page measures for a hand-off (foundry-spec-measure.ts SpecMeasure), only when the look asked for it.
export interface LookedPage { width: number; height: number; issues: string[]; png: string; design?: Record<string, number>; spec?: unknown }
export interface LookResult { pages: LookedPage[]; errors: string[] }
/// phone: the page is a phone screen (surface phone); it is looked at at a phone's width, everything else at the desktop's.
/// shots: the real pictures the page shows (<d-shot>, pass 240 A), by id, base64.
export interface PageShots { shots?: Record<string, { data: string; mimeType: string; width: number; height: number; scale: number }> }
/// option: draw only that option of the page (its index among the <d-compare>'s options), as Foundry stages it (pass 241 A: the pick, for comparing with a build).
/// spec: also measure the page for a hand-off, with these named parts (foundry-spec.ts).
export type FoundryLook = (page: { kind: string; source: string; title: string; phone?: boolean; option?: number; spec?: { parts: { name: string; at?: string }[] } } & PageShots, signal: AbortSignal) => Promise<LookResult | null>;

/// The app binary that can render a page: DEMESNE_ELECTRON (with
/// DEMESNE_ELECTRON_APP for an unpacked app folder), else the app this daemon
/// was bundled in (its backend folder sits inside the app).
export function lookCommand(env = process.env, execPath = process.execPath, platform = process.platform): string[] | null {
  if (env.DEMESNE_FOUNDRY_LOOK === "0") return null;
  if (env.DEMESNE_ELECTRON) return [env.DEMESNE_ELECTRON, ...(env.DEMESNE_ELECTRON_APP ? [env.DEMESNE_ELECTRON_APP] : [])];
  const backend = dirname(execPath);
  const app = platform === "darwin" ? join(backend, "..", "..", "MacOS", "Demesne")
    : platform === "win32" ? join(backend, "..", "..", "Demesne.exe") : join(backend, "..", "..", "demesne");
  return existsSync(app) ? [app] : null;
}

/// Renders pages one at a time with the given command; null when it can't.
export function electronLook(command: string[]): FoundryLook {
  return (page, signal) => queued(async () => {
    const parsed = await runJob(command, page, signal);
    if (!isRecord(parsed) || !Array.isArray(parsed.pages)) return null;
    const pages = parsed.pages.filter((p): p is LookedPage => isRecord(p) && typeof p.width === "number" && typeof p.png === "string" && Array.isArray(p.issues));
    return pages.length ? { pages, errors: strings(parsed.errors) } : null;
  });
}

/// Foundry tries its page (apps/desktop/electron/foundry-try.ts): the same
/// off-screen app runs the steps and reads the page's tree.
export interface TriedStep { step: string; ok: boolean; said: string }
export interface TryResult { observation?: { matches:boolean; value:string }; initialMatches?:boolean; width: number; steps: TriedStep[]; tree: string[]; errors: string[]; pictures: { after: string; png: string }[] }
export type FoundryTry = (page: { option?:number; kind: string; source: string; title: string } & PageShots, plan: { width: number; steps: TryStep[]; expect?: Observation }, signal: AbortSignal) => Promise<TryResult | null>;

export function electronTry(command: string[]): FoundryTry {
  return (page, plan, signal) => queued(async () => {
    const parsed = await runJob(command, { ...page, try: plan }, signal);
    if (!isRecord(parsed) || !Array.isArray(parsed.steps)) return null;
    return {
      width: typeof parsed.width === "number" ? parsed.width : plan.width,
      steps: parsed.steps.filter((s): s is TriedStep => isRecord(s) && typeof s.step === "string" && typeof s.ok === "boolean" && typeof s.said === "string"),
      ...(isRecord(parsed.observation) && typeof parsed.observation.matches === "boolean" && typeof parsed.observation.value === "string"
        ? {observation:{matches:parsed.observation.matches,value:parsed.observation.value},initialMatches:parsed.initialMatches===true} : {}),
      tree: strings(parsed.tree), errors: strings(parsed.errors),
      pictures: Array.isArray(parsed.pictures) ? parsed.pictures.filter((p): p is { after: string; png: string } => isRecord(p) && typeof p.after === "string" && typeof p.png === "string").slice(0, 2) : [],
    };
  });
}

const strings = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
/// One off-screen app at a time, for looks and tries alike.
let queue: Promise<unknown> = Promise.resolve();
export function queued<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work);
  queue = run.catch(() => {});
  return run;
}

/// At most `limit` jobs at once; the rest wait their turn, first come first
/// served. Each off-screen app has its own profile, so they can run side by
/// side; the limit keeps a burst of them from eating the Mac's memory.
export function pool(limit: number) {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async function run<T>(work: () => Promise<T>): Promise<T> {
    if (running >= limit) await new Promise<void>((resolve) => waiting.push(resolve));
    running++;
    try { return await work(); }
    finally { running--; waiting.shift()?.(); }
  };
}

/// Starts the app on one job file and reads the JSON line it prints; null when it can't.
export async function runJob(command: string[], job: unknown, signal: AbortSignal): Promise<unknown> {
  if (signal.aborted) return null;
  const dir = await mkdtemp(join(tmpdir(), "demesne-look-job-"));
  const path = join(dir, "job.json");
  try {
    await writeFile(path, JSON.stringify(job));
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = Bun.spawn([...command, `--foundry-look=${path}`], { stdout: "pipe", stderr: "ignore", stdin: "ignore", env });
    const kill = () => child.kill();
    signal.addEventListener("abort", kill, { once: true });
    const timer = setTimeout(kill, 30_000);
    try {
      const output = await new Response(child.stdout).text();
      await child.exited;
      const line = output.trim().split("\n").at(-1);
      return line ? JSON.parse(line) : null;
    } catch { return null; }
    finally { clearTimeout(timer); signal.removeEventListener("abort", kill); }
  } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

/// What a try says to the model, and its pictures (named so a model that sees gets them).
export function tryReport(result: TryResult): { report: Record<string, unknown>; images: ImageOutput[] } {
  const bad = result.steps.filter((step) => !step.ok);
  const next = bad.length || result.errors.length
    ? "Fix what went wrong (unless a step was meant to change nothing) with one foundry_edit, then try the same steps again once."
    : "Every step did something. Answer.";
  return {
    report: { width: `${result.width}px`, steps: result.steps.map((step) => `${step.ok ? "✓" : "✕"} ${step.step}: ${step.said}`),
      tree_after: result.tree, ...(result.errors.length ? { console_errors: result.errors } : {}), pictures: result.pictures.map((p) => `after ${p.after}`), next },
    images: result.pictures.map((p, index) => ({ data: Buffer.from(p.png, "base64"), mimeType: "image/png", filename: `${FOUNDRY_LOOK_PREFIX}try-${index + 1}.png` })),
  };
}

/// Step 3 of the Foundry plan: the design numbers the quality eval scores
/// (scripts/foundry-quality.ts), shown to the model with their targets and
/// the design guide rule each one checks (design-guide.ts DESIGN_RULES), so
/// taste is measured while the page is made and not only afterwards.
export const DESIGN_TARGETS: readonly { key: string; rule: number; ok: (value: number) => boolean; say: (value: number) => string }[] = [
  { key: "sizes", rule: 3, ok: (n) => n >= 3 && n <= 6, say: (n) => `${n} text sizes; aim for 3 to 6 from the kit's scale` },
  { key: "lead", rule: 2, ok: (n) => n >= 2.8, say: (n) => `the biggest text is ${n}x the body; one thing should lead at 2.8x or more` },
  { key: "rhythm", rule: 4, ok: (n) => n >= 0.9, say: (n) => `${Math.round(n * 100)}% of spacing comes from six steps; aim for 90% from the kit's scale` },
  { key: "aligned", rule: 6, ok: (n) => n >= 0.85, say: (n) => `${Math.round(n * 100)}% of text blocks share a left edge; aim for 85% on one grid` },
  { key: "colours", rule: 5, ok: (n) => n >= 3 && n <= 8, say: (n) => `${n} colours; aim for a palette of 3 to 8` },
  { key: "surface", rule: 8, ok: (n) => n >= 0.35, say: (n) => `${Math.round(n * 100)}% of the first screen is more than blank paper; aim for a third or more` },
];

/// The desktop picture's numbers as lines the model can act on: what is off
/// target, by rule. Empty when none were measured.
/// An app window (<d-demesne>) is not a poster: no headline leads it and its
/// surfaces are the app's own, which the numbers leave out. Those two
/// targets do not judge it. Nor do they judge a part (surface part: a button,
/// a row, a toast at its own size): told that nothing leads and the screen is
/// mostly blank, a model grows the small thing into a page. Both may also
/// hold one text size and two colours: the app's own look is quiet, and told
/// to add colours a model paints a mockup of it.
export const APP_WINDOW = /<d-demesne\b/i, NOT_FOR_APP_WINDOWS = ["lead", "surface"], SMALL_IS_FINE = ["sizes", "colours"];
export type Judged = "page" | "app" | "part";
export function designReport(design: Record<string, number> | undefined, judged: Judged | boolean = "page"): { off: string[]; ok: string[] } {
  const as: Judged = judged === true ? "app" : judged === false ? "page" : judged;
  const off: string[] = [], ok: string[] = [];
  if (!design) return { off, ok };
  for (const target of DESIGN_TARGETS) {
    if (as !== "page" && NOT_FOR_APP_WINDOWS.includes(target.key)) continue;
    const value = design[target.key];
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    if (as !== "page" && SMALL_IS_FINE.includes(target.key) && value < 3) continue;
    (target.ok(value) ? ok : off).push(`rule ${target.rule}: ${target.say(value)}`);
  }
  return { off, ok };
}

/// How the model critiques its own page before a fix: a fixed order, so
/// nothing is skipped, a severity on each problem, so the fix goes to what
/// matters, and what works, so the fix doesn't undo it.
export const CRITIQUE_HOW = "Critique before you fix, looking at the pictures in this order: "
  + "1 first impression (what the eye lands on in two seconds, and whether that is the point of the page); "
  + "2 usability (can the person do the main thing, is every control obvious); "
  + "3 hierarchy (reading order, emphasis, whitespace, type); "
  + "4 consistency (the Design guide rule by rule, and the numbers off target); "
  + "5 accessibility (contrast, tap sizes, text size). "
  + "Mark each problem critical, moderate or minor with the rule it breaks, and name one thing that works and must stay. "
  + "Pass that critique and what you will change to one foundry_edit that fixes the critical and moderate ones, then answer. "
  + "Leave a number off target only on purpose, and say why in the critique. The critique is for you: never repeat it to the person.";

/// A turn looks at one artifact at most this many times: the first save and
/// one fix. Later saves in the turn go without, so a page can't loop.
export const LOOKS_PER_TURN = 2;

/// What a look says about trying the page: the asked path and nothing more.
export const TRY_THE_ASK = "If the page has controls, run the path the ask is about once with foundry_try before you answer. "
  + "A control off that path is drawn, not built: it may stay still. Never add a dialog, a form, a screen or data to make one work.";

/// What the save's result says about the look, and the pictures it carries.
/// designed: a page the model designed itself (html), the only kind its design numbers judge; Demesne draws the ready kinds.
export function lookReport(look: LookResult, last: boolean, designed = true, judged: Judged | boolean = "page"): { look: Record<string, unknown>; images: ImageOutput[]; found: boolean } {
  const name = (width: number) => width >= 800 ? `desktop ${width}px` : `phone ${width}px`;
  const problems = Object.fromEntries(look.pages.map((page) => [name(page.width), page.issues.length ? page.issues : "no layout problems found"]));
  const design = designReport(designed ? look.pages[0]?.design : undefined, judged);
  const found = look.pages.some((page) => page.issues.length) || look.errors.length > 0 || design.off.length > 0;
  const next = last
    ? "This was the last look this turn. Report remaining visual issues."
    : found
      ? CRITIQUE_HOW
      : "Glance at the pictures; if nothing is off, answer without saving again.";
  // The path the ask is about gets tried once (foundry_try) before the answer.
  // Only that path: "click every control and make the dead ones do something"
  // (pass 164) is what grew a small ask into dialogs, forms and saved data.
  const tryIt = ` ${TRY_THE_ASK} Describe a control as working only after observing the expected change.`;
  return {
    look: { ...problems, ...(look.errors.length ? { console_errors: look.errors } : {}),
      ...(design.off.length || design.ok.length ? { design: { ...(design.off.length ? { off_target: design.off } : {}), ...(design.ok.length ? { on_target: design.ok } : {}) } } : {}),
      pictures: look.pages.map((page) => name(page.width)), next: next + tryIt },
    /// Whether the next save of this page in the turn owes a critique.
    found: found && !last,
    images: look.pages.map((page) => ({ data: Buffer.from(page.png, "base64"), mimeType: "image/png", filename: `${FOUNDRY_LOOK_PREFIX}${page.width}.png` })),
  };
}
