/// Live app state: what a running web app holds, read from inside the page
/// the model's browser has open (browser action `state`). Screenshots and the
/// outline show what a page draws; this shows why: the components that drew
/// it, their props, state and hooks, and the stores they read from.
///
/// It reads what the framework itself leaves on the page in development:
///  - React: each element's fiber (`__reactFiber$…`), whose props, hooks and
///    owner chain are what React DevTools shows; stores in a Redux
///    `<Provider store>` and the queries in a TanStack `QueryClientProvider`.
///  - Vue 3: the app on its mount element (`__vue_app__`), each component's
///    props, setup state and data, and Pinia's stores.
/// Nothing on the page changes and nothing it reads leaves the page except the
/// short description it returns. Values are cut to a few levels and lengths,
/// and functions only give their names.
///
/// Read more:
///  - React DevTools, the same view for people: https://react.dev/learn/react-developer-tools
///  - React's fiber architecture: https://github.com/acdlite/react-fiber-architecture
///  - Hooks, the values kept per component: https://react.dev/reference/react/hooks
///  - Vue's component instance: https://vuejs.org/api/component-instance.html
///
/// Kept free of Electron so a test can run it in any Chromium.

export const STATE_TREE_MAX_LINES = 150;

export const APP_STATE_RUNTIME = String.raw`(() => {
  if (window.__demesneState) return true;
  const SECRET = /pass(word)?|secret|token|api[-_]?key|auth|cookie|session|credential|private/i;
  // A value as a short, plain description: a few levels deep, long text and lists cut.
  function b(value, depth, seen) {
    seen = seen || new WeakSet();
    if (value === null || value === undefined || typeof value === "boolean" || typeof value === "number") return value === undefined ? "undefined" : value;
    if (typeof value === "bigint") return value.toString() + "n";
    if (typeof value === "string") return value.length > 160 ? value.slice(0, 159) + "…" : value;
    if (typeof value === "symbol") return value.toString();
    if (typeof value === "function") return "ƒ " + (value.displayName || value.name || "anonymous") + "()";
    if (typeof value !== "object") return String(value);
    if (seen.has(value)) return "(circular)";
    if (value.$$typeof && (value.type !== undefined)) return "<" + (typeof value.type === "string" ? value.type : (value.type && (value.type.displayName || value.type.name)) || "Element") + " />";
    if (typeof Node !== "undefined" && value instanceof Node) return value.nodeType === 1 ? "<" + value.tagName.toLowerCase() + (value.id ? "#" + value.id : "") + ">" : "(" + value.nodeName + ")";
    if (value instanceof Date) return isNaN(value) ? "Invalid Date" : value.toISOString();
    if (value instanceof RegExp) return String(value);
    if (value instanceof Error) return value.name + ": " + value.message;
    if (typeof Promise !== "undefined" && value instanceof Promise) return "Promise";
    if (depth <= 0) return Array.isArray(value) ? "[… " + value.length + " items]" : value instanceof Map || value instanceof Set ? value.constructor.name + "(" + value.size + ")" : "{…}";
    seen.add(value);
    if (Array.isArray(value)) {
      const out = value.slice(0, 12).map((one) => b(one, depth - 1, seen));
      if (value.length > 12) out.push("… " + (value.length - 12) + " more");
      return out;
    }
    if (value instanceof Map) {
      const out = {}; let n = 0;
      for (const [key, one] of value) { if (n++ >= 15) { out["…"] = (value.size - 15) + " more"; break; } out[String(key)] = b(one, depth - 1, seen); }
      return { Map: out };
    }
    if (value instanceof Set) return { Set: b([...value], depth, seen) };
    const out = {}; let keys;
    try { keys = Object.keys(value); } catch { return "{…}"; }
    for (const key of keys.slice(0, 20)) {
      if (key.startsWith("__") || key === "_owner" || key === "_store") continue;
      let one; try { one = value[key]; } catch { one = "(unreadable)"; }
      out[key] = SECRET.test(key) && typeof one === "string" && one ? "(hidden)" : b(one, depth - 1, seen);
    }
    if (keys.length > 20) out["…"] = (keys.length - 20) + " more keys";
    return out;
  }
  // Everything a reply describes goes through here; a reply too long is read again shallower.
  let shrink = 0;
  const brief = (value, depth) => b(value, Math.max(0, depth - shrink));
  const cut = (text, n) => { text = String(text || ""); return text.length > n ? text.slice(0, n - 1) + "…" : text; };

  // ——— React ———
  const fiberKey = (el) => el && Object.keys(el).find((k) => k.startsWith("__reactFiber$") || k.startsWith("__reactInternalInstance$"));
  const fiberOf = (el) => { for (let at = el; at; at = at.parentElement) { const key = fiberKey(at); if (key) return at[key]; } return null; };
  const nameOf = (fiber) => {
    const type = fiber && fiber.type;
    if (!type || typeof type === "string") return null;
    const named = (t) => t && (t.displayName || t.name);
    return named(type) || named(type.render) || named(type.type) || (type._context ? (named(type._context) || "Context") + ".Provider" : null);
  };
  const composite = (fiber) => { const name = nameOf(fiber); return !!name && /^[A-Z_$]/.test(name); };
  const sourceOf = (fiber) => {
    const s = fiber._debugSource;
    if (s && s.fileName) return s.fileName.replace(/^.*?\/(src|app|pages|components)\//, "$1/") + (s.lineNumber ? ":" + s.lineNumber : "");
    return undefined;
  };
  // The roots React rendered into: the containers it marked.
  function reactRoots() {
    const roots = [];
    for (const el of [document.documentElement, ...document.querySelectorAll("body, body *")]) {
      const key = Object.keys(el).find((k) => k.startsWith("__reactContainer$"));
      if (key && el[key]) roots.push(el[key]);
      else if (el._reactRootContainer) { const r = el._reactRootContainer; const root = r._internalRoot || r; if (root.current) roots.push(root.current); }
      if (roots.length >= 4) break;
    }
    // A page whose root mark is missing still has fibers on its elements: climb from the first.
    if (!roots.length) { const first = [...document.querySelectorAll("body *")].find((el) => fiberKey(el)); if (first) { let f = fiberOf(first); while (f && f.return) f = f.return; if (f) roots.push(f); } }
    return roots;
  }
  // A value a library keeps for itself (an observer, a subscription) rather than the app's data.
  const machinery = (v) => { if (!v || typeof v !== "object") return false; const proto = Object.getPrototypeOf(v); return proto !== null && proto !== Object.prototype && proto !== Array.prototype && !(v instanceof Map) && !(v instanceof Set) && !(v instanceof Date); };
  const onlyFunctions = (v) => v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length > 0 && Object.keys(v).every((k) => typeof v[k] === "function");
  // Hooks in the order the component called them, told apart by what React keeps for each:
  // state and reducers with their values, what it reads from stores, and memoized values. Effects, refs and callbacks are left out.
  function hooksOf(fiber) {
    const out = [];
    if (typeof fiber.type !== "function" || (fiber.type.prototype && fiber.type.prototype.isReactComponent)) return out;
    for (let hook = fiber.memoizedState, n = 0; hook && typeof hook === "object" && "memoizedState" in hook && n < 40; hook = hook.next, n++) {
      const v = hook.memoizedState, queue = hook.queue;
      let kind = null, value = v;
      if (queue && typeof queue === "object" && "getSnapshot" in queue) kind = "store";
      else if (queue && typeof queue === "object" && "dispatch" in queue) kind = queue.lastRenderedReducer && queue.lastRenderedReducer.name && queue.lastRenderedReducer.name !== "basicStateReducer" ? "reducer" : "state";
      else if (Array.isArray(v) && v.length === 2 && (Array.isArray(v[1]) || v[1] === null)) { kind = "memo"; value = v[0]; }
      if (!kind || typeof value === "function" || machinery(value) || onlyFunctions(value)) continue;
      out.push({ [kind]: brief(value, 3) });
    }
    return out;
  }
  function contextsOf(fiber) {
    const out = [];
    for (let dep = fiber.dependencies && fiber.dependencies.firstContext, n = 0; dep && n < 12; dep = dep.next, n++) {
      const ctx = dep.context, name = ctx && (ctx.displayName || (ctx.Provider && ctx.Provider.displayName)), v = dep.memoizedValue;
      // Unnamed contexts and ones that only hand down functions or a store are a library's plumbing.
      if (!name || typeof v === "function" || machinery(v) || onlyFunctions(v) || (v && typeof v === "object" && v.store && typeof v.store.getState === "function")) continue;
      out.push({ [name]: brief(v, 2) });
    }
    return out;
  }
  const propsOf = (fiber) => { const p = Object.assign({}, fiber.memoizedProps || {}); delete p.children; return brief(p, 3); };
  // A component in full: its props, state, hooks, the contexts it reads, and who rendered it.
  function describe(fiber) {
    const owners = [];
    for (let at = fiber._debugOwner || fiber.return, n = 0; at && owners.length < 6 && n < 60; at = at._debugOwner || at.return, n++) if (composite(at)) owners.push(nameOf(at));
    const instance = fiber.stateNode && typeof fiber.stateNode === "object" && !(typeof Node !== "undefined" && fiber.stateNode instanceof Node) ? fiber.stateNode : null;
    const hooks = hooksOf(fiber), contexts = contextsOf(fiber);
    return { framework: "react", component: nameOf(fiber), ...(sourceOf(fiber) ? { source: sourceOf(fiber) } : {}), ...(fiber.key ? { key: fiber.key } : {}),
      props: propsOf(fiber), ...(instance && instance.state ? { state: brief(instance.state, 3) } : {}),
      ...(hooks.length ? { hooks } : {}), ...(contexts.length ? { contexts } : {}), ...(owners.length ? { inside: owners.join(" ‹ ") } : {}) };
  }
  // A line per component, indented by how deep it sits among components, with its simple props.
  function reactTree(max, depthLimit) {
    const lines = [], counts = new Map();
    const short = (fiber) => {
      const p = fiber.memoizedProps || {}, bits = [];
      for (const key of Object.keys(p)) {
        if (key === "children" || bits.length >= 4) continue;
        const v = p[key];
        if (typeof v === "string") bits.push(key + "=" + JSON.stringify(cut(v, 30)));
        else if (typeof v === "number" || typeof v === "boolean") bits.push(key + "=" + v);
        else if (Array.isArray(v)) bits.push(key + "=[" + v.length + "]");
        else if (typeof v === "function") bits.push(key + "=ƒ");
        else if (v && typeof v === "object") bits.push(key + "={…}");
      }
      return bits.join(" ");
    };
    const walk = (fiber, depth) => {
      for (let child = fiber, guard = 0; child && guard < 5000; child = child.sibling, guard++) {
        if (lines.length >= max) return;
        let next = depth;
        if (composite(child)) {
          const name = nameOf(child), n = (counts.get(name) || 0) + 1; counts.set(name, n);
          if (depth < depthLimit) lines.push("  ".repeat(depth) + name + (n > 1 ? " #" + n : "") + (child.key ? " key=" + JSON.stringify(cut(child.key, 20)) : "") + (short(child) ? "  " + short(child) : ""));
          next = depth + 1;
        }
        if (child.child) walk(child.child, next);
      }
    };
    for (const root of reactRoots()) walk(root.child, 0);
    if (lines.length >= max) lines.push("… more; ask for one component by name, or lower depth");
    return lines;
  }
  // A component by name ("TodoItem", or "TodoItem#3" for the third in the tree).
  function reactFind(wanted) {
    const m = /^(.*?)(?:#(\d+))?$/.exec(String(wanted).trim()), name = m[1].trim().toLowerCase(), nth = Number(m[2] || 1);
    let seen = 0, found = null, near = new Set();
    const walk = (fiber) => {
      for (let child = fiber, guard = 0; child && !found && guard < 5000; child = child.sibling, guard++) {
        if (composite(child)) { const own = nameOf(child); if (own.toLowerCase() === name && ++seen === nth) { found = child; return; } if (near.size < 40 && own.toLowerCase().includes(name.slice(0, 4))) near.add(own); }
        if (child.child) walk(child.child);
      }
    };
    for (const root of reactRoots()) { walk(root.child); if (found) break; }
    return { fiber: found, near: [...near].slice(0, 12) };
  }
  // The app's stores: a Redux store given to a Provider, and TanStack Query's cache.
  function reactStores() {
    const stores = {};
    const walk = (fiber) => {
      for (let child = fiber, guard = 0; child && guard < 5000; child = child.sibling, guard++) {
        const p = child.memoizedProps;
        if (p && typeof p === "object") {
          if (!stores.redux && p.store && typeof p.store.getState === "function" && typeof p.store.dispatch === "function") { try { stores.redux = brief(p.store.getState(), 4); } catch {} }
          if (!stores.queries && p.client && typeof p.client.getQueryCache === "function") {
            try { stores.queries = p.client.getQueryCache().getAll().slice(0, 20).map((q) => ({ key: brief(q.queryKey, 3), status: q.state.status, ...(q.state.fetchStatus && q.state.fetchStatus !== "idle" ? { fetching: q.state.fetchStatus } : {}), ...(q.state.error ? { error: brief(q.state.error, 1) } : {}), ...(q.state.dataUpdatedAt ? { updated: new Date(q.state.dataUpdatedAt).toISOString() } : {}), data: brief(q.state.data, 2) })); } catch {}
          }
        }
        if (child.child) walk(child.child);
      }
    };
    for (const root of reactRoots()) walk(root.child);
    return stores;
  }

  // ——— Vue 3 ———
  const vueApp = () => { const el = [...document.querySelectorAll("[data-v-app], body > *, #app, #root")].find((one) => one.__vue_app__); return el ? el.__vue_app__ : null; };
  const vueName = (instance) => instance && instance.type && (instance.type.name || instance.type.__name || (instance.type.__file && instance.type.__file.split("/").pop().replace(/\.vue$/, ""))) || "Anonymous";
  const vueChildren = (instance) => {
    const out = [], visit = (vnode) => {
      if (!vnode) return;
      if (vnode.component) { out.push(vnode.component); return; }
      if (Array.isArray(vnode.children)) vnode.children.forEach((one) => one && typeof one === "object" && visit(one));
      if (vnode.suspense && vnode.suspense.activeBranch) visit(vnode.suspense.activeBranch);
    };
    visit(instance.subTree);
    return out;
  };
  const vueRaw = (state) => { const out = {}; if (state) for (const key of Object.keys(state)) { if (key.startsWith("_") || key.startsWith("$")) continue; out[key] = state[key]; } return out; };
  function vueDescribe(instance) {
    const owners = [];
    for (let at = instance.parent; at && owners.length < 6; at = at.parent) owners.push(vueName(at));
    const setup = vueRaw(instance.setupState), data = vueRaw(instance.data);
    return { framework: "vue", component: vueName(instance), ...(instance.type && instance.type.__file ? { source: instance.type.__file } : {}),
      props: brief(instance.props, 3), ...(Object.keys(setup).length ? { setup: brief(setup, 3) } : {}), ...(Object.keys(data).length ? { data: brief(data, 3) } : {}),
      ...(owners.length ? { inside: owners.join(" ‹ ") } : {}) };
  }
  function vueTree(max, depthLimit) {
    const app = vueApp(), lines = [];
    if (!app || !app._instance) return lines;
    const walk = (instance, depth) => {
      if (lines.length >= max || depth >= depthLimit) return;
      lines.push("  ".repeat(depth) + vueName(instance));
      for (const child of vueChildren(instance)) walk(child, depth + 1);
    };
    walk(app._instance, 0);
    return lines;
  }
  function vueFind(wanted) {
    const app = vueApp(), name = String(wanted).replace(/#\d+$/, "").trim().toLowerCase(), nth = Number((/#(\d+)$/.exec(String(wanted)) || [])[1] || 1);
    let seen = 0, found = null;
    const walk = (instance) => { if (found) return; if (vueName(instance).toLowerCase() === name && ++seen === nth) { found = instance; return; } vueChildren(instance).forEach(walk); };
    if (app && app._instance) walk(app._instance);
    return found;
  }
  function vueStores() {
    const app = vueApp(), pinia = app && app.config && app.config.globalProperties && app.config.globalProperties.$pinia;
    if (!pinia || !pinia.state) return {};
    const out = {};
    for (const id of Object.keys(pinia.state.value || {}).slice(0, 12)) out[id] = brief(pinia.state.value[id], 3);
    return Object.keys(out).length ? { pinia: out } : {};
  }

  function framework() { if (reactRoots().length) return "react"; if (vueApp()) return "vue"; return null; }

  // ref: a control's number from the outline (its element is found by the browser runtime); component: a name.
  function read(options) {
    const which = framework();
    if (!which) return { found: false, said: "this page has no React or Vue app this can read (a production build, or another framework); use requests and response to see its data" };
    const max = Math.max(20, Math.min(Number(options.max) || ${STATE_TREE_MAX_LINES}, 400)), depth = Math.max(1, Math.min(Number(options.depth) || 12, 60));
    if (options.el) {
      if (which === "vue") {
        for (let at = options.el; at; at = at.parentElement) if (at.__vueParentComponent) return { found: true, ...vueDescribe(at.__vueParentComponent) };
        return { found: false, said: "no component drew that control" };
      }
      for (let fiber = fiberOf(options.el), n = 0; fiber && n < 80; fiber = fiber.return, n++) if (composite(fiber)) return { found: true, ...describe(fiber) };
      return { found: false, said: "no component drew that control" };
    }
    if (options.component) {
      if (which === "vue") { const found = vueFind(options.component); return found ? { found: true, ...vueDescribe(found) } : { found: false, said: "no component named " + JSON.stringify(String(options.component)) + "; ask for the tree" }; }
      const { fiber, near } = reactFind(options.component);
      return fiber ? { found: true, ...describe(fiber) } : { found: false, said: "no component named " + JSON.stringify(String(options.component)) + (near.length ? "; similar: " + near.join(", ") : "; ask for the tree") };
    }
    const tree = which === "vue" ? vueTree(max, depth) : reactTree(max, depth);
    const stores = which === "vue" ? vueStores() : reactStores();
    const dev = which === "react" ? reactRoots().some((root) => { for (let f = root.child, n = 0; f && n < 50; f = f.child, n++) if (f._debugOwner !== undefined || f._debugSource) return true; return false; }) : true;
    return { found: true, framework: which, tree, ...(Object.keys(stores).length ? { stores } : {}), ...(dev ? {} : { note: "a production build: component names may be shortened" }) };
  }
  function readSized(options) {
    let out;
    for (shrink = 0; shrink <= 3; shrink++) { out = read(options); if (JSON.stringify(out).length <= 14000) break; }
    shrink = 0;
    if (out.tree && JSON.stringify(out).length > 14000) out.tree = out.tree.slice(0, 60).concat(["… more; ask for one component by name, or lower depth"]);
    return out;
  }
  window.__demesneState = { read: readSized, brief };
  return true;
})()`;
