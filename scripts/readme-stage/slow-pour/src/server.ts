import { page } from "./page.ts";

Bun.serve({ port: Number(process.env.PORT ?? 3000), fetch: () => new Response(page(), { headers: { "Content-Type": "text/html; charset=utf-8" } }) });
