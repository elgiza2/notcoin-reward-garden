import { describe, expect, it } from "vitest";
import { scoreReview, type ReviewFacts } from "./fraud-review.server";

const base: ReviewFacts = {
  amount: 0.05, accountAgeHours: 24 * 30, adsLastHour: 5, adsLastDay: 40, adsWatchedTotal: 500,
  sameWalletAccounts: 1, referralLoop: false, invitees: 3, verifiedInvitees: 1, taskClaims: 2,
  contestPrizes: 0, paidWithdrawalsTotal: 0, withdrawalsLastDay: 1, miningServer: "s0", balanceBefore: 0.1,
};
describe("fraud review", () => {
  it("approves a legit small withdrawal", () => {
    expect(scoreReview(base).verdict).toBe("approve");
    expect(scoreReview(base).score).toBe(0);
  });
  it("holds impossible ad velocity + shared wallet farm", () => {
    const r = scoreReview({ ...base, amount: 3, adsLastHour: 400, sameWalletAccounts: 9, accountAgeHours: 2 });
    expect(r.verdict).toBe("hold");
    expect(r.reasons.length).toBeGreaterThan(1);
  });
  it("holds balance far above possible earnings", () => {
    const r = scoreReview({ ...base, amount: 150000, adsWatchedTotal: 10, accountAgeHours: 5 });
    expect(r.verdict).toBe("hold");
  });
});
