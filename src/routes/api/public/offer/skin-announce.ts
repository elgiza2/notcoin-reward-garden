// Keyed Figure Skin Drop announcement trigger (parent tick, after publish
// + figgo-figure-skin.sql). POST header x-retry-key: PAYOUT_RETRY_KEY.
// One tick = deduped community post (@adeyiio) + one broadcast chunk to
// all FIGGO users; repeat only until the response says done:true. Extra
// ticks never double-post or double-message (claim-first dedupe).
import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/offer/skin-announce")({
  server: { handlers: { POST: async ({ request }) => {
    const envKey = process.env["PAYOUT_RETRY_KEY"];
    if (!envKey || request.headers.get("x-retry-key") !== envKey) return new Response("Unauthorized", { status: 401 });
    try {
      const { db } = await import("@/lib/zro.functions");
      const { announceFigureSkinDrop } = await import("@/lib/figure-skin-announce.server");
      return Response.json(await announceFigureSkinDrop(await db()));
    } catch (e) {
      return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  } } },
});
