/// How the window looks before the app is up. It runs in <head>, ahead of the
/// first paint, so opening, switching projects and Try again all start in the
/// theme, glass and ink you left (live.ts keeps them) instead of passing
/// through another one. A first run follows the system.
const root = document.documentElement, native = (window as { demesneDesktop?: { glass?: boolean } }).demesneDesktop;
// The Mac window has no title bar. The window is translucent under the shell
// wherever the desktop blurs what shows through (the Mac, Hyprland).
if (/Mac/i.test(navigator.platform)) root.classList.add("mac-chrome");
if (native?.glass) root.classList.add("glass");
let look: { theme?: string; appearance?: string; ink?: string; style?: string } = {};
try { look = JSON.parse(localStorage.getItem("demesne-look") ?? "{}") ?? {}; } catch { /* none kept, or storage is off */ }
const light = look.theme ? look.appearance === "light" : matchMedia("(prefers-color-scheme: light)").matches;
root.dataset.theme = look.theme ?? (light ? "demesne-light" : "demesne");
root.dataset.appearance = light ? "light" : "dark";
if (look.ink) root.dataset.ink = look.ink;
if (look.style) root.style.cssText = look.style;
