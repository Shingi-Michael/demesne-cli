import { page } from "./page.ts";

/// How heavy the page is and how long it takes to build, over a minute.
const started = performance.now();
let builds = 0;
while (performance.now() - started < 60_000) {
  const before = performance.now(), bytes = new TextEncoder().encode(page()).length;
  if (builds++ % 20 === 0) console.log(`${bytes} bytes in ${(performance.now() - before).toFixed(2)} ms`);
  await Bun.sleep(250);
}
