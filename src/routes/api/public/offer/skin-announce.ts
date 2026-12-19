// Keyed Figure Skin Drop announcement trigger (manual drive; the
// announcement also auto-fires no-key on the bot/health GET tick,
// Hamza 2026-12-19 like Bo/Chery). Parent tick, after publish
// + figgo-figure-skin.sql). POST header x-retry-key: PAYOUT_RETRY_KEY
// secret, or sha256("nrg-payout-retry:" + NRG_BOT_TOKEN) fallback (same
// as Chery's Paw Pass trigger, for when PAYOUT_RETRY_KEY is not set).
// One tick = deduped community post (@adeyiio) + one broadcast chunk to
// all FIGGO users; repeat only until the response says done:true. Extra
// ticks never double-post or double-message (claim-first dedupe).
import { createFileRoute } from "@tanstack/react-router";
import { announcementKeyOk } from "@/lib/contest-offer";
export const Route = createFileRoute("/api/public/offer/skin-announce")({
  server: { handlers: { POST: async ({ request }) => {
    const token = process.env["NRG_BOT_TOKEN"];
    if (!token && !process.env["PAYOUT_RETRY_KEY"])
      return new Response("not configured", { status: 500 });
    if (!(await announcementKeyOk(request, token, "nrg-payout-retry")))
      return new Response("Unauthorized", { status: 401 });
    try {
      const { db } = await import("@/lib/zro.functions");
      const { announceFigureSkinDrop } = await import("@/lib/figure-skin-announce.server");
      return Response.json(await announceFigureSkinDrop(await db()));
    } catch (e) {
      return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  } } },
});
