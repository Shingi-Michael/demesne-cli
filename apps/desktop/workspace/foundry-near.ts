/// A mockup loads when you come near it. A frame's own `loading="lazy"` only
/// waits for web addresses, and mockups are read from the app itself
/// (foundry://), so every version ever made used to load at once with the
/// page: slow to open, and a page's worth of memory for each. Here an empty
/// box of the same size stands in for a frame until it is within about two
/// screens of what you see; then the frame takes its place and stays.

/// How far ahead a mockup loads, so it is there by the time you reach it.
const AHEAD = 1600;

/// The address of a frame, or of what stands in for one.
export const frameSrc = (frame: Element) => frame.getAttribute("src") ?? frame.getAttribute("data-src") ?? "";

const frames = new WeakMap<Element, Element>();
let watching: IntersectionObserver | null = null, watchingIn: Element | null = null;
function watcher(): IntersectionObserver | null {
  const scroller = document.getElementById("stage");
  if (typeof IntersectionObserver === "undefined" || !scroller) return null;
  if (watching && watchingIn === scroller) return watching;
  watching?.disconnect();
  watchingIn = scroller;
  return watching = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting && target.isConnected) continue;
      watching!.unobserve(target);
      const frame = frames.get(target);
      if (frame && target.isConnected) target.replaceWith(frame);
    }
  }, { root: scroller, rootMargin: `${AHEAD}px 0px` });
}

/// Before `piece` goes into the window: its frames wait to be near what you see.
export function loadNear(piece: ParentNode) {
  const observer = watcher();
  if (!observer) return;
  for (const frame of piece.querySelectorAll('iframe[loading="lazy"]')) {
    const instead = document.createElement("i");
    instead.className = frame.className;
    instead.dataset.src = frameSrc(frame);
    frame.replaceWith(instead);
    frames.set(instead, frame);
    observer.observe(instead);
  }
}
