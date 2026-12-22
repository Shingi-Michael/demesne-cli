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
    // Tables are named at the end, so the model knows extract can read them.
    for (const table of extractable().filter((one) => one.matches(TABLES)).slice(0, 4)) out.push("(table “" + (tableName(table) || "unnamed") + "”: " + Math.max(0, rowsOf(table).length - 1) + " rows; extract reads it)");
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
  // extract: a table or list as rows, so the model can answer from it or save it as a spreadsheet.
  const TABLES = "table,[role=table],[role=grid],[role=treegrid]", LISTS = "ul,ol,dl,[role=list]";
  const cell = (el) => cut(el.innerText || el.textContent || "", 200);
  const rowsOf = (table) => table.tagName === "TABLE" ? [...table.rows].filter((tr) => tr.closest("table") === table) : [...table.querySelectorAll("[role=row]")];
  const cellsOf = (row) => row.tagName === "TR" ? [...row.cells] : [...row.querySelectorAll("[role=cell],[role=gridcell],[role=columnheader],[role=rowheader]")];
  const itemsOf = (list) => list.tagName === "DL" ? [...list.querySelectorAll(":scope > dt, :scope > div > dt")] : [...list.children].filter((one) => one.tagName === "LI" || one.getAttribute("role") === "listitem");
  const size = (el) => el.matches(TABLES) ? rowsOf(el).reduce((n, row) => n + cellsOf(row).length, 0) : itemsOf(el).length;
  // A table's name: its caption or label, else the heading just before it.
  function tableName(el) {
    const own = (el.tagName === "TABLE" && el.caption ? el.caption.innerText : "") || el.getAttribute("aria-label") || (el.getAttribute("aria-labelledby") ? document.getElementById(el.getAttribute("aria-labelledby"))?.innerText : "");
    if (own) return cut(own, 60);
    const heads = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter((h) => h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
    return heads.length ? cut(heads[heads.length - 1].innerText, 60) : "";
  }
  const kindOf = (el) => el.matches(TABLES) ? "table" : "list";
  // What there is to extract, largest first: tables, then lists of three or more outside the page's menus.
  function extractable() {
    const tables = [...document.querySelectorAll(TABLES)].filter(shown).filter((t) => rowsOf(t).length > 1 && !t.parentElement.closest(TABLES));
    const lists = [...document.querySelectorAll(LISTS)].filter(shown).filter((l) => itemsOf(l).length >= 3 && !l.closest("nav,header,footer,[role=navigation],[role=menu],[role=menubar]") && !l.parentElement.closest(LISTS));
    return [...tables.sort((a, b) => size(b) - size(a)), ...lists.sort((a, b) => size(b) - size(a))];
  }
  function extract(ref, max) {
    const all = extractable();
    let el = null;
    if (ref === null || ref === undefined || ref === "") el = all[0];
    else if (typeof ref === "number" || /^\d+$/.test(String(ref))) { const got = byNumber.get(Number(ref))?.deref(); el = got && (got.matches(TABLES + "," + LISTS) ? got : got.closest(TABLES) || got.closest(LISTS)); }
    else { const want = String(ref).replace(/\s+/g, " ").trim().toLowerCase(); el = all.find((one) => tableName(one).toLowerCase() === want) || all.find((one) => tableName(one).toLowerCase().includes(want)); }
    const names = all.slice(0, 8).map((one) => kindOf(one) + " “" + (tableName(one) || "unnamed") + "”");
    if (!el) return { ok: false, said: all.length ? "no table or list like that; the page has " + names.join(", ") : "the page has no table or list; read its text instead" };
    let columns = [], rows = [];
    if (el.matches(TABLES)) {
      const grid = [];
      for (const row of rowsOf(el)) {
        const out = [];
        for (const one of cellsOf(row)) { const span = Math.min(Number(one.colSpan || one.getAttribute("aria-colspan")) || 1, 30); for (let i = 0; i < span; i++) out.push(cell(one)); }
        if (out.some(Boolean)) grid.push({ out, head: cellsOf(row).every((one) => one.tagName === "TH" || one.getAttribute("role") === "columnheader") || row.parentElement?.tagName === "THEAD" });
      }
      const first = grid.findIndex((row) => row.head);
      if (first === 0) { columns = grid[0].out; rows = grid.slice(1).filter((row) => !row.head).map((row) => row.out); }
      else rows = grid.map((row) => row.out);
      const width = Math.min(30, Math.max(columns.length, ...rows.map((row) => row.length)));
      if (!columns.length) columns = Array.from({ length: width }, (_, i) => "Column " + (i + 1));
      columns = columns.slice(0, width).map((name, i) => name || "Column " + (i + 1));
      rows = rows.map((row) => Array.from({ length: width }, (_, i) => row[i] ?? ""));
    } else if (el.tagName === "DL") {
      columns = ["Term", "Description"];
      rows = itemsOf(el).map((dt) => { let dd = dt.nextElementSibling; while (dd && dd.tagName !== "DD" && dd.tagName !== "DT") dd = dd.nextElementSibling; return [cell(dt), dd && dd.tagName === "DD" ? cell(dd) : ""]; });
    } else {
      const items = itemsOf(el), linked = items.some((li) => li.querySelector("a[href]"));
      columns = linked ? ["Item", "Link"] : ["Item"];
      rows = items.map((li) => { const a = li.querySelector("a[href]"); return linked ? [cell(li), a ? a.href : ""] : [cell(li)]; });
    }
    return { ok: true, kind: kindOf(el), name: tableName(el), columns, rows: rows.slice(0, max), total: rows.length, others: all.length > 1 ? names.filter((one) => one !== kindOf(el) + " “" + (tableName(el) || "unnamed") + "”") : [] };
  }
  // risky: on a site on the internet, the words of a press that sends, buys, posts or signs in, so the person is asked first.
  // A link only goes somewhere; a search form only looks. enter: Enter in that field (or the focused one) sends its form.
  const RISKY = /\b(buy|pay|purchase|order|checkout|check out|send|post|publish|submit|sign in|signin|log in|login|sign up|register|subscribe|delete|remove|confirm|transfer|donate|book|reserve|tweet|reply|comment|upload)\b/i;
  const sending = (form) => form && form.getAttribute("role") !== "search" && (String(form.method).toLowerCase() === "post" || !!form.querySelector("input[type=password]"));
  const submitOf = (form) => form && form.querySelector("button:not([type=button]):not([type=reset]),input[type=submit],input[type=image]");
  function risky(ref, enter) {
    let el = ref === null || ref === undefined || ref === "" ? document.activeElement : target(ref);
    if (!el || el === document.body) return "";
    if (el.tagName === "LABEL" && el.control) el = el.control;
    const words = (one) => cut(name(one) || one.value || "", 60);
    if (enter) {
      const form = el.form || el.closest("form");
      if (!sending(form)) return "";
      const button = submitOf(form);
      return button ? words(button) || "Send the form" : "Send the form";
    }
    const press = /^(BUTTON)$/.test(el.tagName) || (el.tagName === "INPUT" && /^(submit|button|image)$/.test(el.type)) || /^(button|menuitem)$/.test(el.getAttribute("role") || "");
    if (!press) return "";
    if (RISKY.test(words(el))) return words(el);
    const form = el.form || el.closest("form"), submits = el.tagName === "INPUT" ? el.type !== "button" : el.tagName === "BUTTON" && el.type === "submit";
    return submits && sending(form) ? words(el) || "Send the form" : "";
  }
  window.__demesneBrowser = { outline, locate, text, markFile, inspect, choose, option, extract, risky, dialogs: () => dialogs.splice(0),
    // The element behind a number, for app-state.ts.
    element: (n) => { const el = byNumber.get(Number(n))?.deref(); return el && el.isConnected ? el : null; } };
  return true;
})()`;
