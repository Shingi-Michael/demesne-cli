import { expect, test } from "bun:test";
import { join, resolve } from "node:path";
import { _electron } from "playwright";
import { fixture } from "./fixture.ts";

// Uses the prepared desktop build and a private fixture, never the installed app.
test.skipIf(process.env.DEMESNE_HOME_E2E !== "1")("Home greets by local time with or without a name", async () => {
  const f = await fixture();
  try {
    const dir = resolve(import.meta.dir, "../../build/app");
    const app = await _electron.launch({ args: [dir, `--workspace=${f.workspace}`, `--server=${f.server.url}`, `--user-data-dir=${join(f.root, "electron")}`], env: { ...f.env, XDG_CONFIG_HOME: join(f.home, ".config"), DEMESNE_BUN: process.execPath } });
    try {
      const page = await app.firstWindow();
      await page.locator("#app:not([hidden])").waitFor();
      await page.getByRole("button", { name: "New chat", exact: true }).click();
      await page.getByRole("heading", { name: /^Good (morning|afternoon|evening)/ }).waitFor();
      for (const [hour, minute, name, greeting] of [
        [4, 59, "", "Good evening"], [5, 0, "Mike", "Good morning, Mike"],
        [11, 59, "", "Good morning"], [12, 0, "Mike", "Good afternoon, Mike"],
        [17, 59, "", "Good afternoon"], [18, 0, "Mike", "Good evening, Mike"],
      ] as const) {
        const time = await page.evaluate(([h, m]) => new Date(2026, 0, 1, h, m).getTime(), [hour, minute] as const);
        await page.clock.setFixedTime(time);
        await page.evaluate(value => { document.body.dataset.user = value; document.dispatchEvent(new Event("visibilitychange")); }, name);
        expect(await page.locator("#home-greeting").textContent()).toBe(greeting);
      }
    } finally { await app.close(); }
  } finally { await f.close(); }
}, 45000);
