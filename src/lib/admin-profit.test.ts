import { describe, expect, it } from "vitest";
import { profitSummary } from "./admin-profit";
describe("profitSummary GRAM accounting", () => {
  it("converts payments, fees, contest, payouts and ad estimate to GRAM", () => {
    const day = "2026-12-16T00:00:00.000Z";
    const s = profitSummary(
      [
        { kind: "V", amount: 7200 * 0.05, created_at: "2026-12-17T00:00:00.000Z" },
        { kind: "C", amount: 7200 * 0.5, created_at: "2026-12-17T00:00:00.000Z" },
        { kind: "X", amount: -7200, created_at: "2026-12-17T00:00:00.000Z" },
      ],
      [{ amount: 7200 * 0.1, status: "paid" }, { amount: 7200 * 0.2, status: "pending" }],
      [{ source: "payout_fee", amount_gram: 7200 * 0.002 }, { source: "ads", amount_gram: 7200 }],
      1000, 100, day,
    );
    expect(s.paymentsInGram).toBeCloseTo(0.55, 6);
    expect(s.verifyFeesGram).toBeCloseTo(0.05, 6);
    expect(s.contestEntriesGram).toBeCloseTo(0.5, 6);
    expect(s.contestEntrants).toBe(1);
    expect(s.payoutPaidGram).toBeCloseTo(0.1, 6);
    expect(s.payoutPendingGram).toBeCloseTo(0.2, 6);
    expect(s.feesGram).toBeCloseTo(0.002, 6);
    expect(s.recordedAdsGram).toBeCloseTo(1, 6);
    expect(s.adRevenueEstGram).toBeCloseTo(0.302, 6);
    expect(s.netGram).toBeCloseTo(0.55 + 0.302 - 0.1 - 0.002, 6);
  });
});
