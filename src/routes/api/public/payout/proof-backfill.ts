// Keyed one-time backfill: post proofs for ALL past paid NOT withdrawals
// to @teslaiio (Hamza 2026-12-16 «انشر كل الي فاتوا» after bot became admin).
// Idempotent: each withdrawal is claimed once via a unique ledger memo
// `proof-posted:<id>` before posting, so re-triggering never duplicates.
// Rows whose live proof already posted (marker present) are skipped.
//   POST /api/public/payout/proof-backfill   header: x-retry-key
import { createFileRoute } from "@tanstack/react-router";

async function retryKey(token: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`nrg-payout-retry:${token}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const Route = createFileRoute("/api/public/payout/proof-backfill")({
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
        if (!ok) return new Response("Unauthorized", { status: 401 });

        const { db, postWithdrawalProof } = await import("@/lib/zro.functions");
        const sb = await db();
        const { data: rows, error } = await (sb.from("nrg_withdrawals") as any)
          .select("id,tg_id,amount,tx_hash,created_at,payout_error")
          .eq("coin", "not").eq("status", "paid")
          .order("created_at", { ascending: true }).limit(200);
        if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

        const results = [];
        for (const w of rows ?? []) {
          // Claim once: unique memo insert; duplicate = already posted.
          const claim = await ((sb as any).from("nrg_profit_ledger")).insert({
            source: "proof-posted", amount_gram: 0, tg_id: w.tg_id ?? null,
            memo: `proof-posted:${w.id}`,
          });
          if (claim.error) {
            results.push({ id: w.id, amount: Number(w.amount), posted: false,
              skipped: /duplicate|unique/i.test(claim.error.message) ? "already posted" : claim.error.message });
            continue;
          }
          const r = await postWithdrawalProof(sb, w.id, w.tg_id ?? null, Number(w.amount),
            w.tx_hash ?? "", w.created_at ? new Date(w.created_at) : new Date(), { skipClaim: true });
          if (!r.ok) {
            // Release claim so a later trigger can retry this one.
            await ((sb as any).from("nrg_profit_ledger")).delete().eq("memo", `proof-posted:${w.id}`);
          }
          results.push({ id: w.id, amount: Number(w.amount), posted: r.ok,
            messageId: r.messageId ?? null, error: r.error ?? null });
          // Telegram channel rate limit: ~1 msg/sec sustained.
          await new Promise((res) => setTimeout(res, 1100));
        }
        return Response.json({ ok: true, channel: "@teslaiio", total: results.length,
          posted: results.filter((r) => r.posted).length, results });
      },
    },
  },
});
