// Scheduler endpoint: closes ended biweekly contests, pays the top 10 and
// opens the next cycle. Call hourly from pg_cron with the tick key:
//   POST /api/public/contests/tick   header: x-tick-key: sha256("nrg-contests-tick:" + NRG_BOT_TOKEN)
// The same tick also runs lazily when the contests page loads, so a missed
// schedule never stalls a cycle. Idempotent.
import { createFileRoute } from "@tanstack/react-router";

async function tickKey(token: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`nrg-contests-tick:${token}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const Route = createFileRoute("/api/public/contests/tick")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = process.env["NRG_BOT_TOKEN"];
        if (!token) return new Response("not configured", { status: 500 });
        if (request.headers.get("x-tick-key") !== (await tickKey(token))) {
          return new Response("Unauthorized", { status: 401 });
        }
        const { db, contestsTick } = await import("@/lib/zro.functions");
        await contestsTick(await db());
        return Response.json({ ok: true });
      },
    },
  },
});
