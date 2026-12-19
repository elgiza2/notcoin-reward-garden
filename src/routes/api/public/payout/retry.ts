// Keyed payout retry: drains pending in-ceiling withdrawals (<= 360 NOT
// = 0.05 GRAM equivalent, oldest first, pre-existing rows included; no
// caps/fraud/pool/reserve/global hold)
// and returns the exact result, so we can trigger + verify real payouts
// ourselves after publish (Hamza 2026-12-15: «جرب تسحب الاول واتأكد بنفسك»).
// Pending above-ceiling (> 360 NOT) rows are marked owner/admin-review
// holds and are NEVER
// sent from here — only an explicit owner approve/send in /101 sends them.
//   POST /api/public/payout/retry   header: x-retry-key: sha256("nrg-payout-retry:" + NRG_BOT_TOKEN)
//   …or x-retry-key equal to the PAYOUT_RETRY_KEY secret, when that is set.
import { createFileRoute } from "@tanstack/react-router";

async function retryKey(token: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`nrg-payout-retry:${token}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const Route = createFileRoute("/api/public/payout/retry")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = process.env["NRG_BOT_TOKEN"];
        const envKey = process.env["PAYOUT_RETRY_KEY"];
        if (!token && !envKey) return new Response("not configured", { status: 500 });
        const given = request.headers.get("x-retry-key") ?? "";
        const ok =
          (!!envKey && given.length === envKey.length && given === envKey) ||
          (!!token && given === (await retryKey(token)));
        if (!ok) {
          return new Response("Unauthorized", { status: 401 });
        }
        const { db, drainPendingAutoPayouts } = await import("@/lib/zro.functions");
        const sb = await db();
        // Automatic drain only: NO ownerOverride here, so >360 rows stay held.
        const drain = await drainPendingAutoPayouts(sb, { limit: 10 });
        const results = [];
        for (const r of drain.results) {
          const { data: after } = await (sb.from("nrg_withdrawals") as any)
            .select("id,amount,status,tx_hash,payout_error,review_verdict").eq("id", r.id).maybeSingle();
          results.push({ ...r, status: after?.status ?? null,
            review_verdict: after?.review_verdict ?? null,
            tx_hash: after?.tx_hash ?? null, payout_error: after?.payout_error ?? null });
        }
        return Response.json({ ok: true, pending: drain.attempted, paid: drain.paid,
          adminReviewHeld: drain.adminReviewHeld, results });
      },
    },
  },
});
