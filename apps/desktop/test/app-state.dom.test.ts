import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";
import { APP_STATE_RUNTIME } from "../electron/app-state.ts";

// A page shaped the way React's development build leaves it: fibers on the
// elements and the root container, hooks as a list on each component, a Redux
// store given to a Provider. Built by hand so the test needs no React.
const PAGE = `<!doctype html><html><body><div id="root"><h1>Shop</h1><button disabled>Pay 12.5</button></div><script>
  function basicStateReducer() {}
  function App() {} function Provider() {} function Checkout() {}
  const store = { getState: () => ({ cart: { total: 12.5 }, user: { name: "Ann", token: "abc" } }), dispatch() {}, subscribe() {} };
  const Theme = { displayName: "Theme" };
  const checkout = { type: Checkout, key: null, memoizedProps: { currency: "EUR", onPay() {} },
    memoizedState: { memoizedState: 12.5, queue: { value: 12.5, getSnapshot() {} }, next:
      { memoizedState: { open: false }, queue: { dispatch() {}, lastRenderedReducer: basicStateReducer }, next:
      { memoizedState: { current: null }, queue: null, next:
      { memoizedState: ["Pay 12.5", [12.5]], queue: null, next: null } } } },
    dependencies: { firstContext: { context: Theme, memoizedValue: "dark", next: null } } };
  const provider = { type: Provider, key: null, memoizedProps: { store, children: [] }, child: checkout };
  const app = { type: App, key: null, memoizedProps: {}, child: provider };
  checkout.return = provider; provider.return = app;
  const button = { type: "button", memoizedProps: { disabled: true }, return: checkout };
  checkout.child = button;
  const root = { tag: 3, child: app };
  app.return = root;
  document.getElementById("root").__reactContainer$abc = root;
  document.querySelector("button").__reactFiber$abc = button;
</script></body></html>`;

describe.skipIf(process.env.DEMESNE_DOM_TESTS !== "1")("live app state in the page", () => {
  let browser: Browser, page: Page;
  beforeAll(async () => {
    browser = await chromium.launch({ headless: true, channel: process.env.DEMESNE_BROWSER_CHANNEL || undefined, executablePath: process.env.DEMESNE_CHROMIUM || undefined });
    page = await browser.newPage();
    await page.setContent(PAGE);
    expect(await page.evaluate(APP_STATE_RUNTIME)).toBe(true);
  }, 20_000);
  afterAll(async () => { await browser?.close(); });
  const read = (options: string) => page.evaluate(`window.__demesneState.read(${options})`) as Promise<Record<string, any>>;

  test("the tree of components and the store, secrets hidden", async () => {
    const out = await read("{}");
    expect(out.framework).toBe("react");
    expect(out.tree).toEqual(["App", "  Provider  store={…}", "    Checkout  currency=\"EUR\" onPay=ƒ"]);
    expect(out.stores.redux).toEqual({ cart: { total: 12.5 }, user: { name: "Ann", token: "(hidden)" } });
  });

  test("the component behind a control: props, hooks, contexts and who rendered it", async () => {
    const out = await read("{ el: document.querySelector('button') }");
    expect(out).toMatchObject({ component: "Checkout", props: { currency: "EUR", onPay: "ƒ onPay()" }, inside: "Provider ‹ App" });
    expect(out.hooks).toEqual([{ store: 12.5 }, { state: { open: false } }, { memo: "Pay 12.5" }]);
    expect(out.contexts).toEqual([{ Theme: "dark" }]);
  });

  test("a component by name, and a name that isn't there", async () => {
    expect((await read("{ component: 'checkout' }")).component).toBe("Checkout");
    const missing = await read("{ component: 'Basket' }");
    expect(missing.found).toBe(false);
  });

  test("a page without React or Vue says so", async () => {
    const other = await browser.newPage();
    await other.setContent("<p>plain</p>");
    await other.evaluate(APP_STATE_RUNTIME);
    expect(await other.evaluate("window.__demesneState.read({})")).toMatchObject({ found: false });
    await other.close();
  });
});
