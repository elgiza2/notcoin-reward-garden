// Keyed payout retry: sends the OLDEST pending withdrawal through the
// normal gates (fraud verdict; wallet balance only, no pool gate) and returns the exact
// result, so we can trigger + verify a real payout ourselves after publish
// (Hamza 2026-12-15: «جرب تسحب الاول واتأكد بنفسك»).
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
        const { db, recoverStuckPayout, tryAutoPayout } = await import("@/lib/zro.functions");
        const sb = await db();
        // Recover stuck processing rows first so the oldest can send.
        const { data: stuck } = await (sb.from("nrg_withdrawals") as any)
          .select("id,payout_error,created_at").eq("coin", "not").eq("status", "processing").limit(10);
        for (const w of stuck ?? []) await recoverStuckPayout(sb, w);
        const { data: rows } = await (sb.from("nrg_withdrawals") as any)
          .select("id,tg_id,amount,address,review_verdict,risk_score")
          .eq("coin", "not").eq("status", "pending")
          .order("created_at").limit(10);
        if (!rows?.length) return Response.json({ ok: true, pending: 0, paid: 0, note: "no pending withdrawals" });
        // Drain the queue (sequential inside tryAutoPayout), not just one:
        // people were stuck pending while each trigger paid a single row.
        const results = [];
        for (const w of rows) {
          // Keyed endpoint = owner-triggered: override fraud hold like the
          // admin /101 retry, otherwise held rows can never send from here.
          const result = await tryAutoPayout(sb, w, { ownerOverride: true });
          const { data: after } = await (sb.from("nrg_withdrawals") as any)
            .select("id,amount,status,tx_hash,payout_error").eq("id", w.id).maybeSingle();
          results.push({ id: w.id, amount: Number(w.amount), paid: result.paid,
            review_verdict: w.review_verdict ?? null, risk_score: w.risk_score ?? null,
            skipped: result.skipped ?? null, status: after?.status ?? null,
            tx_hash: after?.tx_hash ?? null, payout_error: after?.payout_error ?? null });
        }
        return Response.json({ ok: true, pending: rows.length,
          paid: results.filter((r) => r.paid).length, results });
      },
    },
  },
});
