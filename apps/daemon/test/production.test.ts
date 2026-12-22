import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { localFile, messageShape, parseVercelLogs, productionTool, sentrySetup, type CliRunner, type Fetcher } from "../src/production.ts";

const folders: string[] = [];
afterEach(() => { for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true }); });
const folder = () => { const path = mkdtempSync(join(tmpdir(), "demesne-prod-test-")); folders.push(path); return path; };

/// A Next.js project set up by Sentry's wizard and linked to Vercel.
function project(): { root: string; home: string } {
  const root = folder(), home = folder();
  writeFileSync(join(root, ".env.sentry-build-plugin"), "SENTRY_AUTH_TOKEN=sntrys_abc\n");
  writeFileSync(join(root, "next.config.mjs"), `import { withSentryConfig } from "@sentry/nextjs";\nexport default withSentryConfig({}, { org: "acme", project: "shop-web", silent: true });\n`);
  mkdirSync(join(root, ".vercel")); writeFileSync(join(root, ".vercel", "project.json"), `{"projectId":"prj_1","orgId":"team_1"}`);
  mkdirSync(join(root, "src", "app", "cart"), { recursive: true }); writeFileSync(join(root, "src", "app", "cart", "page.tsx"), "export default function Cart() {}\n");
  return { root, home };
}

const issue = { id: "4512", shortId: "SHOP-WEB-3K", title: "TypeError: Cannot read properties of undefined (reading 'price')", culprit: "app/cart/page in Cart", level: "error", count: "212", userCount: 37, firstSeen: "2026-12-20T10:00:00Z", lastSeen: "2026-12-22T16:59:00Z", status: "unresolved", permalink: "https://acme.sentry.io/issues/4512/", metadata: { filename: "app:///src/app/cart/page.tsx" } };
const event = {
  dateCreated: "2026-12-22T16:59:00Z",
  tags: [{ key: "release", value: "1.4.2" }, { key: "browser", value: "Safari 19" }, { key: "url", value: "https://shop.example/cart" }, { key: "user", value: "id:9" }],
  entries: [
    { type: "exception", data: { values: [{ type: "TypeError", value: "Cannot read properties of undefined (reading 'price')", stacktrace: { frames: [
      { function: "renderWithHooks", filename: "node_modules/react-dom/cjs/react-dom.js", lineNo: 100, inApp: false },
      { function: "Cart", filename: "app:///src/app/cart/page.tsx", lineNo: 14, colNo: 22, inApp: true, context: [[13, "  const first = items[0];"], [14, "  return first.price * qty;"]] },
    ] } }] } },
    { type: "breadcrumbs", data: { values: [{ timestamp: "2026-12-22T16:58:58Z", category: "navigation", message: "/ → /cart" }, { timestamp: "2026-12-22T16:58:59Z", category: "fetch", level: "error", data: { url: "/api/cart", status_code: 500 } }] } },
  ],
};

function fakes() {
  const asked: string[] = [], ran: string[][] = [];
  const fetcher: Fetcher = async (url, init) => {
    asked.push(url);
    expect(init.headers.Authorization).toBe("Bearer sntrys_abc");
    const body = url.includes("/shortids/") ? { groupId: "4512" } : url.endsWith("/events/latest/") ? event : url.includes("/issues/?") ? [issue] : url.includes("/issues/4512/") ? issue : null;
    return { ok: body !== null, status: body === null ? 404 : 200, json: async () => body, text: async () => "" };
  };
  const line = (message: string, path: string, at: number) => JSON.stringify({ type: "log", data: { timestampInMs: at, level: "error", source: "serverless", requestMethod: "GET", requestPath: path, responseStatusCode: 500, message } });
  const cli: CliRunner = async (argv) => {
    ran.push(argv);
    return { code: 0, err: "", out: [
      line("Error: order 1234 not found", "/api/orders/1234", 1797960000000),
      line("Error: order 98 not found", "/api/orders/98", 1797960100000),
      line("PrismaClientKnownRequestError: timed out", "/api/cart", 1797960050000),
      JSON.stringify({ type: "summary", recordsReturned: 3, pagination: { hasMore: false } }),
    ].join("\n") };
  };
  return { asked, ran, fetcher, cli };
}

const context = (root: string) => ({ workspaceRoot: root, signal: new AbortController().signal });

test("finds Sentry from the wizard's files and the Next.js config", () => {
  const { root, home } = project();
  const setup = sentrySetup(root, home, {});
  expect(setup).toMatchObject({ token: "sntrys_abc", org: "acme", project: "shop-web", url: "https://sentry.io" });
  const bare = folder();
  expect(sentrySetup(bare, home, {})).toHaveProperty("missing");
  writeFileSync(join(bare, "sentry.properties"), "defaults.org=acme\ndefaults.project=api\n");
  writeFileSync(join(home, ".sentryclirc"), "[auth]\ntoken=from-login\n");
  expect(sentrySetup(bare, home, {})).toMatchObject({ token: "from-login", org: "acme", project: "api" });
});

test("errors brings Sentry issues and Vercel errors grouped by message", async () => {
  const { root, home } = project();
  const { asked, ran, fetcher, cli } = fakes();
  const tool = productionTool({ fetch: fetcher, cli, home, env: {} });
  const out = JSON.parse(await tool.execute({ action: "errors" }, context(root)));
  expect(asked[0]).toContain("/api/0/projects/acme/shop-web/issues/?query=is%3Aunresolved&statsPeriod=24h&sort=freq");
  expect(out.sentry.issues[0]).toMatchObject({ short: "SHOP-WEB-3K", events: 212, people: 37, file: "app:///src/app/cart/page.tsx" });
  expect(ran[0]!.slice(1)).toEqual(["logs", "--json", "--non-interactive", "--environment", "production", "--since", "24h", "--limit", "500", "--query", "level:(error OR fatal)"]);
  expect(out.vercel.errors[0]).toMatchObject({ times: 2, message: "Error: order 98 not found", statuses: [500] });
  expect(out.vercel.errors[0].paths).toEqual(["GET /api/orders/1234", "GET /api/orders/98"]);
  expect(out.vercel.errors[1].times).toBe(1);
});

test("error gives one issue with its stack mapped to the project's files and the steps before it", async () => {
  const { root, home } = project();
  const { asked, fetcher, cli } = fakes();
  const out = JSON.parse(await productionTool({ fetch: fetcher, cli, home, env: {} }).execute({ action: "error", issue: "shop-web-3k" }, context(root)));
  expect(asked[0]).toContain("/organizations/acme/shortids/SHOP-WEB-3K/");
  expect(out.issue).toMatchObject({ short: "SHOP-WEB-3K", events: 212, link: "https://acme.sentry.io/issues/4512/" });
  expect(out.latest.errors[0].error).toBe("TypeError: Cannot read properties of undefined (reading 'price')");
  expect(out.latest.errors[0].stack[0]).toBe("→ Cart (src/app/cart/page.tsx:14:22)  | return first.price * qty;");
  expect(out.latest.breadcrumbs[1]).toContain("fetch (error)");
  expect(out.latest.tags).toEqual({ release: "1.4.2", browser: "Safari 19", url: "https://shop.example/cart" });
});

test("logs passes the filter to vercel logs", async () => {
  const { root, home } = project();
  const { ran, fetcher, cli } = fakes();
  const out = JSON.parse(await productionTool({ fetch: fetcher, cli, home, env: {} }).execute({ action: "logs", query: "requestPath:/api/cart", period: "1h", limit: 10 }, context(root)));
  expect(ran[0]!.slice(-8)).toEqual(["--environment", "production", "--since", "1h", "--limit", "10", "--query", "requestPath:/api/cart"]);
  expect(out.logs).toHaveLength(3);
});

test("says what to set up when nothing is", async () => {
  const root = folder(), home = folder();
  const tool = productionTool({ fetch: fakes().fetcher, cli: fakes().cli, home, env: {} });
  await expect(tool.execute({ action: "errors" }, context(root))).rejects.toThrow("NOT_SET_UP");
  await expect(tool.execute({ action: "logs" }, context(root))).rejects.toThrow("vercel link");
  await expect(tool.execute({ action: "error", issue: "1" }, context(root))).rejects.toThrow("NO_SENTRY");
});

test("a signed-out or missing vercel CLI says what to run", async () => {
  const { root, home } = project();
  const out = (err: string, code = 1): CliRunner => async () => ({ code, out: "", err });
  await expect(productionTool({ cli: out("Error: No existing credentials found. Please run `vercel login`"), home, env: {} }).execute({ action: "logs" }, context(root))).rejects.toThrow("vercel login");
  await expect(productionTool({ cli: out("vercel not found", 127), home, env: {} }).execute({ action: "logs" }, context(root))).rejects.toThrow("npm i -g vercel");
});

test("helpers", () => {
  expect(messageShape("Error: order 1234 not found for 'ann@x.io'")).toBe(messageShape("Error: order 9 not found for 'bo@y.io'"));
  expect(parseVercelLogs("noise\n{\"type\":\"summary\",\"pagination\":{\"hasMore\":true}}").more).toBe(true);
  const { root } = project();
  expect(localFile("webpack:///./src/app/cart/page.tsx", root)).toBe("src/app/cart/page.tsx");
  expect(localFile("node_modules/react/index.js", root)).toBeNull();
});
