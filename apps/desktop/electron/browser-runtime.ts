/// The model's browser reads a page as an outline (browser-host.ts): its
/// headings, and every control on a numbered line, like `[12] button "Save"`.
/// The model acts on a control by its number, which stays the same for as
/// long as that element is on the page. Installed after TRY_RUNTIME
/// (foundry-try.ts), whose helpers it uses. Kept free of Electron so a test
/// can run it in any Chromium.

export const OUTLINE_MAX_LINES = 120;
export const PAGE_TEXT_CHARS = 6_000;

export const BROWSER_RUNTIME = String.raw`(() => {
  if (window.__demesneBrowser) return true;
  const { CONTROLS, shown, name, role, cut, place } = window.__demesneTry.kit;
  const numbers = new WeakMap(), byNumber = new Map();
  let next = 1;
  const numberOf = (el) => {
    let n = numbers.get(el);
    if (!n) { n = next++; numbers.set(el, n); byNumber.set(n, new WeakRef(el)); }
    return n;
  };
  const NATIVE = /^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY)$/;
  function outline(max) {
    const all = [...document.querySelectorAll("h1,h2,h3,h4,dialog[open],[role=dialog]," + CONTROLS)].filter(shown);
    const controls = new Set(all.filter((el) => el.matches(CONTROLS)));
    // A wrapper around a real control (a label, a clickable card) is left out: the control inside is the line.
    const kept = all.filter((el) => !controls.has(el) || NATIVE.test(el.tagName) || ![...controls].some((other) => other !== el && el.contains(other)));
    const out = [];
    for (const el of kept) {
      if (out.length >= max) { out.push("… and " + (kept.length - max) + " more; scroll, or narrow down with text"); break; }
      const r = role(el);
      if (/^H[1-4]$/.test(el.tagName)) { out.push("#".repeat(Number(el.tagName[1])) + " " + cut(name(el), 80)); continue; }
      if (!controls.has(el)) { const label = cut(el.getAttribute("aria-label") || "", 40); out.push("(" + r + (label ? ' "' + label + '"' : "") + " is open)"); continue; }
      const bits = ["[" + numberOf(el) + "] " + r + ' "' + cut(name(el), 60) + '"'];
      if (el.tagName === "A" && el.getAttribute("href") && !el.getAttribute("href").startsWith("#")) bits.push("→ " + cut(el.getAttribute("href"), 60));
      if (el.checked === true || el.getAttribute("aria-checked") === "true" || el.getAttribute("aria-selected") === "true" || el.getAttribute("aria-pressed") === "true") bits.push("on");
      if (el.getAttribute("aria-expanded") === "true") bits.push("open");
      if (el.disabled === true || el.getAttribute("aria-disabled") === "true") bits.push("disabled");
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !/^(checkbox|radio|button|submit|reset|password)$/.test(el.type) && el.value) bits.push('value "' + cut(el.value, 40) + '"');
      // A date, time, colour or slider says so: choose sets it.
      if (el.tagName === "INPUT" && /^(date|time|datetime-local|month|week|color|number)$/.test(el.type)) bits.push(el.type);
      if (el.tagName === "INPUT" && el.type === "range") bits.push((el.min || "0") + " to " + (el.max || "100"));
      if (el.tagName === "SELECT") bits.push("options: " + [...el.options].slice(0, 8).map((o) => cut(o.text, 20)).join(" | "));
      if (el === document.activeElement) bits.push("focused");
      out.push(bits.join("  "));
    }
    return out;
  }
  function locate(n) {
    const el = byNumber.get(Number(n))?.deref();
    if (!el || !el.isConnected) return { found: false, gone: true };
    if (!shown(el)) return { found: false, hidden: true, what: role(el) + ' "' + cut(name(el), 30) + '"' };
    return place(el, 1);
  }
  function text(from, max) {
    const all = String(document.body ? document.body.innerText : "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    return { text: all.slice(from, from + max), from, total: all.length };
  }
  // A page that asks or tells with a dialog: nobody is there to press OK, so it is answered and noted.
  const dialogs = [];
  window.alert = (message) => { dialogs.push("alert: " + cut(message, 120)); };
  window.confirm = (message) => { dialogs.push("confirm (answered OK): " + cut(message, 120)); return true; };
  window.prompt = (message) => { dialogs.push("prompt (left empty): " + cut(message, 120)); return null; };
  // The file field an upload goes to: the control itself, one inside it or named by its label, else the page's only one.
  function markFile(n) {
    document.querySelectorAll("[data-demesne-upload]").forEach((el) => el.removeAttribute("data-demesne-upload"));
    const el = n === null || n === undefined || n === "" ? null : byNumber.get(Number(n))?.deref();
    const isFile = (one) => one && one.tagName === "INPUT" && one.type === "file";
    let field = isFile(el) ? el : el && (el.querySelector && el.querySelector("input[type=file]") || (el.htmlFor && document.getElementById(el.htmlFor)) || (el.closest && el.closest("label")?.querySelector("input[type=file]")));
    if (!isFile(field)) { const all = [...document.querySelectorAll("input[type=file]")]; field = all.length === 1 || !el ? all[0] : null; }
    if (!isFile(field)) return { ok: false, said: el ? "there is no file field there" : "the page has no file field" };
    field.setAttribute("data-demesne-upload", "1");
    return { ok: true, what: "file field " + JSON.stringify(cut(name(field) || field.getAttribute("name") || "", 40)), multiple: field.multiple === true };
  }
  // How a control is drawn: its box and the styles that decide where and how it shows.
  const STYLES = ["display", "position", "top", "left", "z-index", "width", "height", "margin", "padding", "border", "box-sizing", "color", "background-color", "font-family", "font-size", "font-weight", "line-height", "text-align", "opacity", "visibility", "overflow", "transform", "flex-direction", "justify-content", "align-items", "gap", "grid-template-columns", "cursor", "pointer-events"];
  function inspect(n) {
    const el = byNumber.get(Number(n))?.deref();
    if (!el || !el.isConnected) return { found: false };
    const r = el.getBoundingClientRect(), css = getComputedStyle(el), styles = {};
    for (const key of STYLES) { const value = css.getPropertyValue(key); if (value && value !== "normal" && value !== "auto" && value !== "none" && value !== "0px" && value !== "static") styles[key] = value; }
    const parent = el.parentElement ? getComputedStyle(el.parentElement) : null;
    return { found: true, what: role(el) + ' "' + cut(name(el), 40) + '"', tag: el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).slice(0, 3).join(".") : ""),
      box: { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }, styles,
      ...(parent ? { parent: { display: parent.display, ...(parent.display.includes("flex") ? { "flex-direction": parent.flexDirection, "align-items": parent.alignItems, "justify-content": parent.justifyContent } : {}) } } : {}) };
  }
  // choose: a dropdown, a date, a slider or a checkbox set the way a person's pick would set it.
  // Native controls are set here and told (input, change) so the page's code hears it;
  // a checkbox is clicked for real, and a custom list is opened and its option clicked (browser-host.ts).
  const target = (ref) => typeof ref === "number" || /^\d+$/.test(String(ref)) ? byNumber.get(Number(ref))?.deref() : window.__demesneTry.kit.candidates(String(ref))[0];
  const said = (el) => role(el) + ' "' + cut(name(el), 30) + '"';
  const tell = (el) => { el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
  const matching = (items, text, of) => {
    const want = String(text).replace(/\s+/g, " ").trim().toLowerCase();
    for (const test of [(n) => n === want, (n) => n.startsWith(want), (n) => n.includes(want)]) { const hit = items.find((one) => of(one).some(test)); if (hit) return hit; }
    return null;
  };
  const YES = /^(true|on|yes|checked|1)$/i, NO = /^(false|off|no|unchecked|0)$/i;
  function choose(ref, value) {
    let el = target(ref);
    if (!el || !el.isConnected) return { ok: false, said: typeof ref === "number" || /^\d+$/.test(String(ref)) ? ref + " is no longer on the page; read it again" : "nothing matches " + JSON.stringify(String(ref)) };
    // A label stands for its control.
    if (el.tagName === "LABEL" && el.control) el = el.control;
    if (el.disabled === true || el.getAttribute("aria-disabled") === "true") return { ok: false, said: said(el) + " is disabled" };
    const tag = el.tagName, type = (el.type || "").toLowerCase(), r = role(el);
    if (tag === "SELECT") {
      const options = [...el.options].filter((o) => !o.disabled);
      const hit = matching(options, value, (o) => [o.text, o.value, o.label].map((t) => String(t || "").replace(/\s+/g, " ").trim().toLowerCase()));
      if (!hit) return { ok: false, said: said(el) + " has no option like " + JSON.stringify(String(value)) + "; its options are " + options.slice(0, 20).map((o) => "“" + cut(o.text, 30) + "”").join(", ") };
      if (el.multiple) hit.selected = true; else el.value = hit.value;
      tell(el);
      return { ok: true, said: said(el) + " → “" + cut(hit.text, 40) + "”" };
    }
    const checkable = (tag === "INPUT" && (type === "checkbox" || type === "radio")) || /^(checkbox|switch|radio|menuitemcheckbox|menuitemradio)$/.test(r);
    if (checkable) {
      const text = String(value).trim(), want = YES.test(text) ? true : NO.test(text) ? false : null;
      if (want === null) return { ok: false, said: said(el) + " is " + r + ": choose true or false" };
      const on = tag === "INPUT" ? el.checked : el.getAttribute("aria-checked") === "true";
      if ((type === "radio" || r === "radio") && !want && on) return { ok: false, said: "a radio button turns off by choosing another one in its group" };
      if (on === want) return { ok: true, said: said(el) + " was already " + (want ? "on" : "off"), done: true };
      return { ok: true, click: true, want, said: said(el) + " → " + (want ? "on" : "off") };
    }
    if (tag === "INPUT" && /^(date|time|datetime-local|month|week|range|number|color)$/.test(type)) {
      const text = String(value).trim();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, text);
      if (el.value === "" && text !== "") {
        const shape = { date: "2026-12-24", time: "14:30", "datetime-local": "2026-12-24T14:30", month: "2026-12", week: "2026-W52", color: "#336699", number: "a number", range: "a number" }[type];
        return { ok: false, said: said(el) + " did not take " + JSON.stringify(text) + "; write it as " + shape };
      }
      tell(el);
      const bounds = type === "range" ? " (" + (el.min || "0") + " to " + (el.max || "100") + ")" : "";
      return { ok: true, said: said(el) + " → " + el.value + bounds };
    }
    // A custom dropdown (role combobox, a button that opens a listbox): the host opens it, then picks.
    if (r === "combobox" || r === "listbox" || el.getAttribute("aria-haspopup") === "listbox" || el.getAttribute("aria-haspopup") === "true" || el.getAttribute("aria-haspopup") === "menu") {
      if (r === "listbox") { const n = option(value, el); return n.ok ? { ok: true, pick: n.n, said: said(el) + " → “" + n.text + "”" } : n; }
      return { ok: true, open: true, typing: tag === "INPUT" || tag === "TEXTAREA" || el.isContentEditable === true, said: said(el) };
    }
    return { ok: false, said: said(el) + " is not something to choose in; use click or type" };
  }
  // The option a list shows once open: its number, to click like any control.
  const OPTIONS = "[role=option],[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox],[role=listbox] li,[role=menu] li";
  function option(value, within) {
    const all = [...(within || document).querySelectorAll(OPTIONS)].filter(shown).filter((one) => one.getAttribute("aria-disabled") !== "true");
    const hit = matching(all, value, (one) => [name(one), one.getAttribute("data-value") || "", one.getAttribute("value") || ""].map((t) => String(t).replace(/\s+/g, " ").trim().toLowerCase()));
    if (!hit) return { ok: false, said: all.length ? "no option like " + JSON.stringify(String(value)) + "; the options are " + all.slice(0, 20).map((one) => "“" + cut(name(one), 30) + "”").join(", ") : "no list of options opened" };
    return { ok: true, n: numberOf(hit), text: cut(name(hit), 40) };
  }
  window.__demesneBrowser = { outline, locate, text, markFile, inspect, choose, option, dialogs: () => dialogs.splice(0) };
  return true;
})()`;
