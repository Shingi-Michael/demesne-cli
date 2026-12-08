/// Open it, and show it on the right (pass 210 A), given room (pass 286 A).
/// The newest thing the chat opened or showed in its last answer sits on the
/// right as just the picture: edge to edge, at its own shape, a small green
/// dot when it's live, and no buttons. Rest the pointer on it and a bigger
/// copy floats out over the chat, nothing in the column moves; a click fills
/// the window (a live page stays usable there, Esc comes back). Once you send
/// your next message it goes by itself, and a picture stays small on its step.
/// Nothing here takes the keyboard or moves the chat.

export interface Shown {
  /// The tool call that showed it, so a closed card stays closed.
  id: string;
  shown: "window" | "page" | "app" | "file";
  name: string;
  app?: string;
  title?: string;
  target?: string;
  path?: string;
  url?: string;
  kind?: string;
  live?: boolean;
  picture?: { id: string; width: number; height: number };
}

export const SHOWN_CARD = "shown";

interface ShownTool { name: string; state: string; toolCallId?: string; id?: string; message?: string }
interface ShownRun { entries: readonly { type: string }[] }

const h = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

/// One open or show result, read back from its step.
export function shownOf(tool: ShownTool): Shown | null {
  if ((tool.name !== "open" && tool.name !== "show") || tool.state !== "done" || !tool.message) return null;
  let value: Record<string, unknown>;
  try { const parsed = JSON.parse(tool.message) as unknown; if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null; value = parsed as Record<string, unknown>; } catch { return null; }
  const shown = value.shown;
  if (shown !== "window" && shown !== "page" && shown !== "app" && shown !== "file") return null;
  const text = (key: string) => typeof value[key] === "string" && value[key] ? value[key] as string : undefined;
  const picture = value.picture as Shown["picture"] | undefined;
  const ok = picture && typeof picture.id === "string" && typeof picture.width === "number" && typeof picture.height === "number";
  const id = tool.toolCallId ?? tool.id ?? "";
  if (!id) return null;
  const url = text("url");
  return {
    id, shown, name: text("name") ?? text("app") ?? "Preview",
    ...(text("app") ? { app: text("app") } : {}), ...(text("title") ? { title: text("title") } : {}),
    ...(text("target") ? { target: text("target") } : {}), ...(text("path") ? { path: text("path") } : {}),
    ...(url && /^https?:\/\//i.test(url) ? { url } : {}), ...(text("kind") ? { kind: text("kind") } : {}),
    ...(value.live === true && url ? { live: true } : {}), ...(ok ? { picture: picture! } : {}),
  };
}

/// Everything the chat opened or showed, oldest first.
export function chatShown(runs: readonly ShownRun[]): Shown[] {
  return runs.flatMap((run) => run.entries.filter((entry): entry is ShownTool & { type: "tool" } => entry.type === "tool").map(shownOf).filter((one): one is Shown => one !== null));
}

/// The card shows the newest from the chat's last answer: pass only those
/// (the card goes once you send your next message). A file goes to the file
/// preview card instead, and a window with no picture has nothing to show.
export function latestShown(lastAnswer: readonly Shown[]): Shown | null {
  const last = lastAnswer.at(-1);
  if (!last || last.shown === "file") return null;
  if (!last.picture && !last.live && last.shown === "window") return null;
  return last;
}

/// Its name: the window's title when it says more.
export const shownName = (shown: Shown) => shown.shown === "window" && shown.title && shown.title !== shown.app ? shown.title : shown.name;

/// The picture's shape, kept between square-ish and wide; a live page is 16:10.
export function shownRatio(shown: Shown): number {
  if (!shown.picture || shown.live) return 1.6;
  return Math.min(2, Math.max(1, shown.picture.width / shown.picture.height));
}

/// Just the picture (pass 286 A). A live page runs inside at four times the
/// card's size, shrunk to fit, and never takes the pointer or the keyboard.
export function shownCardHTML(shown: Shown, src: (id: string) => string | undefined): string {
  const name = shownName(shown);
  const url = shown.picture ? src(shown.picture.id) : undefined;
  const box = shown.live && shown.url
    ? `<iframe src="${h(shown.url)}" title="${h(name)}, live" tabindex="-1" sandbox="allow-scripts allow-same-origin allow-forms" referrerpolicy="no-referrer"></iframe>`
    : shown.picture
      ? `<img data-picture="${h(shown.picture.id)}" alt="" draggable="false"${url ? ` src="${h(url)}"` : ""}>`
      : `<div class="sh-empty">${h(shown.url ? new URL(shown.url).host : name)}</div>`;
  return `<section class="card sh" data-card="${SHOWN_CARD}" data-shown="${h(shown.id)}">`
    + `<div class="sh-box" role="button" tabindex="-1" data-action="shown-look" style="aspect-ratio:${shownRatio(shown).toFixed(3)}" title="${h(shown.url ?? shown.target ?? name)}" aria-label="Look at ${h(name)} full size"${shown.live && shown.url ? ` data-live="${h(shown.url)}"` : ""} data-name="${h(name)}">`
    + box + (shown.live ? '<span class="sh-live" aria-hidden="true"></span>' : "") + `<span class="sh-name">${h(name)}</span></div></section>`;
}

/// The page the bigger copies draw at, before they're shrunk to fit.
const PAGE = { width: 1280, height: 800 };
const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/// What a bigger copy shows: the same live page, or the same picture.
function copyOf(box: HTMLElement, scale: number, live: boolean): string {
  const url = box.dataset.live;
  if (url) return `<iframe src="${h(url)}" tabindex="-1" sandbox="allow-scripts allow-same-origin allow-forms" referrerpolicy="no-referrer" style="width:${PAGE.width}px;height:${PAGE.height}px;transform:scale(${scale})${live ? "" : ";pointer-events:none"}"></iframe>`;
  const src = box.querySelector("img")?.getAttribute("src");
  return src ? `<img src="${h(src)}" alt="" draggable="false">` : `<div class="sh-empty">${h(box.dataset.name ?? "")}</div>`;
}

/// Resting on the picture (pass 286 A): a bigger copy floats out over the
/// chat, its right edge on the card's, its top on the card's top while it
/// fits. It never takes the pointer, so the card underneath still gets the
/// click and the leave.
export function peekShown(box: HTMLElement, layer: HTMLElement = document.body): HTMLElement | null {
  layer.querySelector(".sh-peek")?.remove();
  const rect = box.getBoundingClientRect();
  if (!rect.width) return null;
  const ratio = rect.width / rect.height;
  const width = Math.round(Math.min(720, rect.right - 24, (innerHeight - 32) * ratio));
  if (width <= rect.width * 1.2) return null;
  const height = Math.round(width / ratio);
  const top = Math.max(16, Math.min(rect.top, innerHeight - height - 16));
  const peek = document.createElement("div");
  peek.className = "sh-peek";
  peek.setAttribute("aria-hidden", "true");
  peek.style.cssText = `left:${Math.round(rect.right - width)}px;top:${Math.round(top)}px;width:${width}px;height:${height}px`;
  peek.innerHTML = copyOf(box, width / PAGE.width, false) + (box.dataset.live ? '<span class="sh-live"></span>' : "") + `<span class="sh-name">${h(box.dataset.name ?? "")}</span>`;
  layer.append(peek);
  if (!reduced() && typeof peek.animate === "function") {
    const left = rect.right - width, dx = rect.left + rect.width / 2 - (left + width / 2), dy = rect.top + rect.height / 2 - (top + height / 2);
    const from = `translate(${Math.round(dx)}px,${Math.round(dy)}px) scale(${(rect.width / width).toFixed(3)})`;
    peek.animate([{ transform: from, opacity: 0.4 }, { transform: "none", opacity: 1 }], { duration: 180, easing: "cubic-bezier(.2,.7,.2,1)" });
  }
  return peek;
}

export function unpeekShown(layer: HTMLElement = document.body): void {
  layer.querySelector(".sh-peek")?.remove();
}

/// A click (pass 286 A): it fills the window. A live page is the real page,
/// usable at its own size; Esc, or a click outside it, comes back.
export function lookShown(box: HTMLElement, layer: HTMLElement = document.body): HTMLElement {
  unpeekShown(layer);
  layer.querySelector(".sh-look")?.remove();
  const view = document.createElement("div");
  view.className = "sh-look";
  view.setAttribute("role", "dialog");
  const name = box.dataset.name ?? "";
  view.setAttribute("aria-label", name);
  const live = Boolean(box.dataset.live);
  view.innerHTML = `<div class="sh-frame${live ? " live" : ""}">${live ? `<iframe src="${h(box.dataset.live!)}" title="${h(name)}, live" sandbox="allow-scripts allow-same-origin allow-forms" referrerpolicy="no-referrer"></iframe>` : copyOf(box, 1, true)}</div>`
    + `<small>${h(name)}${live ? " · live" : ""} · Esc to go back</small>`;
  const close = () => { view.remove(); document.removeEventListener("keydown", key, true); };
  const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); event.preventDefault(); close(); } };
  view.addEventListener("click", (event) => { if (!(event.target as HTMLElement).closest(".sh-frame")) close(); });
  document.addEventListener("keydown", key, true);
  layer.append(view);
  return view;
}
