/** Admin /101 profit accounting, everything converted to GRAM.
 *  COIN_PER_GRAM: app coin units per 1 GRAM (NOT 7200, DOGS 82600, GRAM 1).
 *  Ad revenue is an ESTIMATE at low-end $0.5 CPM and ~$1.66/GRAM
 *  (NOT $0.00023 x 7200), i.e. ~0.000302 GRAM per clicked ad — the real
 *  AdsGram/Monetag payout lands in USDT and is recorded via "ads" profit. */
export const COIN_PER_GRAM = 7200;
export const AD_REVENUE_GRAM_EST = 0.000302;
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;
export type PayRow = { kind: string; amount: number; created_at: string };
export type OutRow = { amount: number; status: string };
export type LedgerRow = { source: string; amount_gram: number };
export function profitSummary(pays: PayRow[], outs: OutRow[], ledger: LedgerRow[], clickedAds: number, clickedAds24: number, dayIso: string) {
  const g = (coin: number) => coin / COIN_PER_GRAM;
  const pos = pays.filter((p) => Number(p.amount) > 0);
  const sumKind = (k: string) => r6(g(pos.filter((p) => p.kind === k).reduce((a, p) => a + Number(p.amount), 0)));
  const paymentsInGram = r6(g(pos.reduce((a, p) => a + Number(p.amount), 0)));
  const paymentsIn24Gram = r6(g(pos.filter((p) => p.created_at >= dayIso).reduce((a, p) => a + Number(p.amount), 0)));
  const byKind: Record<string, number> = {};
  for (const p of pos) byKind[p.kind] = r6((byKind[p.kind] ?? 0) + g(Number(p.amount)));
  const outSum = (st: string[]) => r6(g(outs.filter((w) => st.includes(w.status)).reduce((a, w) => a + Number(w.amount), 0)));
  const payoutPaidGram = outSum(["paid"]);
  const payoutPendingGram = outSum(["pending", "processing"]);
  // Ledger rows are stored in app-coin units despite the amount_gram name
  // (payments are recorded at coin-equivalent value); convert the same way.
  // "ads" rows are manually recorded real ad profit (already GRAM for
  // GRAM apps; coin units for NOT/DOGS apps, matching the /101 input).
  const feesGram = r6(g(ledger.filter((l) => l.source === "payout_fee").reduce((a, l) => a + Number(l.amount_gram), 0)));
  const recordedAdsGram = r6(g(ledger.filter((l) => l.source === "ads").reduce((a, l) => a + Number(l.amount_gram), 0)));
  const adRevenueEstGram = r6(clickedAds * AD_REVENUE_GRAM_EST);
  const adRevenueEst24Gram = r6(clickedAds24 * AD_REVENUE_GRAM_EST);
  // Net avoids double counting: payments already mirror into the ledger,
  // so net = payments in + estimated ad revenue - payouts paid - fees.
  const netGram = r6(paymentsInGram + adRevenueEstGram - payoutPaidGram - feesGram);
  return {
    rate: COIN_PER_GRAM, paymentsInGram, paymentsIn24Gram, byKind,
    verifyFeesGram: sumKind("V"), contestEntriesGram: sumKind("C"),
    contestEntrants: pos.filter((p) => p.kind === "C").length,
    payoutPaidGram, payoutPendingGram, feesGram, recordedAdsGram,
    clickedAds, clickedAds24, adRevenueEstGram, adRevenueEst24Gram, netGram,
  };
}
