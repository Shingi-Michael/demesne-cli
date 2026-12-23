/// Foundry's page redraws without loading its mockups again. Every mockup is
/// a page of its own in a frame, and a frame that is made again starts over:
/// it flashes white, forgets where it was scrolled and what was typed in it,
/// and loses the height it had grown to, so the page under it jumps. Opening
/// a mockup, pinning a card or a new version arriving only changes a few
/// words around the frames, so the new page is drawn around the old frames:
/// a mockup whose words did not change stays as it is, whole; one whose words
/// did keeps its stage; and a card keeps its picture.

import { frameSrc, loadNear } from "./foundry-near.ts";

/// What a mockup and its stage were drawn from, before anything came alive in them.
const drawn = new WeakMap<Element, string>();

/// What stands around a stage once its page has spoken: its tabs, the styles at a glance, one stage per style, the demo's words.
const ALONGSIDE = ".fd-tabs,.fd-flow,.fd-glance,.fd-opt,.fd-stage,.fd-demo";

/// Moves a node without its frames noticing (`moveBefore`); a window that can't loads them again, as any move used to.
function move(parent: Node, node: Node, before: Node) {
  const at = parent as Node & { moveBefore?: (node: Node, before: Node | null) => void };
  try { if (at.moveBefore) { at.moveBefore(node, before); return; } } catch { /* it can't be moved as it is */ }
  parent.insertBefore(node, before);
}

const direct = (section: Element, selector: string) => [...section.children].filter((child) => child.matches(selector));

/// Draws `html` into `root`, keeping every mockup, stage and picture that is the same.
export function drawKept(root: HTMLElement, html: string) {
  const next = document.createElement("template");
  next.innerHTML = html;
  const old = [...root.childNodes], sections = new Map<string, Element>(), pictures = new Map<string, Element>();
  for (const section of root.querySelectorAll<HTMLElement>(".fd-item[data-fd]")) if (!sections.has(section.dataset.fd!)) sections.set(section.dataset.fd!, section);
  for (const picture of root.querySelectorAll(".fg-frame")) pictures.set(frameSrc(picture), picture);
  // Frames can only be kept while they stay in the window, so what is kept is moved to its slot once the new page is there.
  const moves: { slot: Element; nodes: Element[] }[] = [];
  const keep = (instead: Element, nodes: Element[]) => { const slot = document.createElement("i"); slot.hidden = true; instead.replaceWith(slot); moves.push({ slot, nodes }); };
  for (const section of next.content.querySelectorAll<HTMLElement>(".fd-item[data-fd]")) {
    const was = sections.get(section.dataset.fd!), words = section.outerHTML;
    drawn.set(section, words);
    if (was && drawn.get(was) === words) { sections.delete(section.dataset.fd!); keep(section, [was]); continue; }
    const stage = direct(section, ".fd-stage")[0], stageWords = stage?.outerHTML ?? "";
    if (!stage) continue;
    drawn.set(stage, stageWords);
    const stageWas = was && direct(was, ".fd-stage").find((item) => drawn.get(item) === stageWords);
    if (!was || !stageWas) continue;
    sections.delete(section.dataset.fd!);
    if (stage.nextElementSibling?.matches(".fd-demo")) stage.nextElementSibling.remove();
    keep(stage, direct(was, ALONGSIDE));
    // The sliders you moved stay where you left them.
    const knobs = section.matches(".fd-open") ? was.querySelector(":scope > .fd-story > .fd-knobs") : null, tools = section.querySelector(":scope > .fd-story > .fd-utils");
    if (knobs && tools) { const slot = document.createElement("i"); slot.hidden = true; tools.before(slot); moves.push({ slot, nodes: [knobs] }); }
  }
  for (const picture of next.content.querySelectorAll("iframe.fg-frame")) {
    const src = frameSrc(picture), was = pictures.get(src);
    if (was) { pictures.delete(src); keep(picture, [was]); }
  }
  loadNear(next.content);
  root.append(next.content);
  const kept = new Set<Node>();
  for (const { slot, nodes } of moves) { for (const node of nodes) { kept.add(node); move(slot.parentNode!, node, slot); } slot.remove(); }
  for (const node of old) if (!kept.has(node)) node.remove();
}
