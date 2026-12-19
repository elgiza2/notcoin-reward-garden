// Keyed 100 GRAM referral contest trigger (parent only; nothing here
// auto-fires on health/page loads, because the first tick accepts the
// owner-funded 100 GRAM liability and starts the 48h window).
// POST header x-retry-key: PAYOUT_RETRY_KEY secret, or
// sha256("nrg-payout-retry:" + NRG_BOT_TOKEN) fallback.
//   ?action=activate (default): first tick activates (window starts now),
//     then deduped community post (@adeyiio) + one broadcast chunk to all
//     FIGGO users. Repeat only until done:true.
//   ?action=result: after the window AND owner approval + GRAM payout in
//     /101 (or an approved no-winner result), deduped result community
//     post + broadcast chunk. Repeat only until done:true. Before payout
//     it refuses and sends nothing.
// Extra ticks never double-post, double-message, or move the window.
import { createFileRoute } from "@tanstack/react-router";
import { announcementKeyOk } from "@/lib/contest-offer";
export const Route = createFileRoute("/api/public/offer/referral-contest")({
  server: { handlers: { POST: async ({ request }) => {
    const token = process.env["NRG_BOT_TOKEN"];
    if (!token && !process.env["PAYOUT_RETRY_KEY"])
      return new Response("not configured", { status: 500 });
    if (!(await announcementKeyOk(request, token, "nrg-payout-retry")))
      return new Response("Unauthorized", { status: 401 });
    const action = new URL(request.url).searchParams.get("action") ?? "activate";
    try {
      const { db, OWNER_TG_IDS } = await import("@/lib/zro.functions");
      const server = await import("@/lib/referral-contest.server");
      const sb = await db();
      if (action === "result")
        return Response.json(await server.announceReferralContestResult(sb, OWNER_TG_IDS));
      if (action !== "activate")
        return Response.json({ ok: false, error: "unknown action (activate|result)" }, { status: 400 });
      return Response.json(await server.activateAndAnnounceReferralContest(sb));
    } catch (e) {
      return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  } } },
});
