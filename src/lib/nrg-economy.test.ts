import { describe, expect, it } from "vitest";
import { AD_MILESTONE_ADS, AD_MILESTONE_NOT, AD_MAX_PER_HOUR, AUTO_SEND_THRESHOLD_NOT, AUTO_WITHDRAWAL_MAX_GRAM, AUTO_WITHDRAWAL_MAX_NOT, NOT_PER_NATIVE, CONTEST_SPLIT, PAID_CONTEST_ENTRY_GRAM, PAID_CONTEST_ENTRY_NOT, PAID_CONTEST_CAP_NOT, PAYOUT_FEE_NOT, SERVERS, TASK_REWARD_NOT, isAdminReviewWithdrawal, isAutoSendWithdrawal, isStuckProcessing, withdrawalPayoutGate, isConsecutiveWithdrawal, CONSECUTIVE_WITHDRAWAL_WINDOW_MS, repeatedNearThresholdFreeze, CHARACTER_VERIFY_GRAM, CHARACTER_VERIFY_NOT, milestoneProgress, contestPrize, contestShare, paidContestActive, paidContestPool, paidContestEntrants, paidContestAnonymousBoard, contestTicketsEarned, contestTicketsAvailable, formatPower, liabilitiesState, minedNot, poolState, serverDailyNot, serverPowerGh, serverTier } from "./nrg-economy";

describe("payout pool", () => {
  it("funds 1 NOT per 10 NOT profit", () => {
    expect(poolState(100, 0, 0)).toMatchObject({ poolTotal: 10, available: 10 });
    expect(poolState(100, 4, 1).available).toBe(5);
    expect(poolState(10, 5, 0).available).toBe(0);
  });
});

describe("auto-send up to 360 NOT (0.05 GRAM); admin review above (Hamza 2026-12-19)", () => {
  it("threshold is exactly 0.05 GRAM at the internal 7,200 NOT/GRAM rate", () => {
    expect(NOT_PER_NATIVE).toBe(7200);
    expect(AUTO_WITHDRAWAL_MAX_GRAM).toBe(0.05);
    expect(AUTO_WITHDRAWAL_MAX_NOT).toBe(360);
    expect(AUTO_SEND_THRESHOLD_NOT).toBe(360); // legacy alias, inclusive max
  });
  it("auto-sends at and below 360, including dust and pre-existing amounts", () => {
    expect(isAutoSendWithdrawal(0.05)).toBe(true); // dust no longer holds
    expect(isAutoSendWithdrawal(19)).toBe(true);
    expect(isAutoSendWithdrawal(20)).toBe(true); // old review line is gone
    expect(isAutoSendWithdrawal(359.999999)).toBe(true);
    expect(isAutoSendWithdrawal(360)).toBe(true); // exactly 0.05 GRAM equiv
    expect(withdrawalPayoutGate(360)).toBe("send");
    expect(isAdminReviewWithdrawal(360)).toBe(false);
  });
  it("holds only above 360 for owner/admin review, never auto-send", () => {
    expect(isAutoSendWithdrawal(360.000001)).toBe(false);
    expect(isAdminReviewWithdrawal(360.000001)).toBe(true);
    expect(withdrawalPayoutGate(360.000001)).toBe("admin-review");
    expect(withdrawalPayoutGate(500)).toBe("admin-review");
  });
  it("only an explicit owner override (reviewed in /101) can send above 360", () => {
    expect(withdrawalPayoutGate(360.000001, true)).toBe("send");
    expect(withdrawalPayoutGate(500, true)).toBe("send");
  });
  it("a consecutive second withdrawal still auto-sends in-ceiling (max-2 applies separately)", () => {
    const t0 = Date.parse("2026-12-18T00:00:00Z");
    expect(CONSECUTIVE_WITHDRAWAL_WINDOW_MS).toBe(86_400_000);
    expect(isConsecutiveWithdrawal(t0, t0 + 60_000)).toBe(true); // audit fact
    expect(withdrawalPayoutGate(19, false, true)).toBe("send");
    expect(withdrawalPayoutGate(360, false, true)).toBe("send");
    expect(withdrawalPayoutGate(361, false, true)).toBe("admin-review");
  });
  it("freezes repeated 19 NOT splits until a 2 GRAM character purchase (Hamza 2026-12-18)", () => {
    const t0 = Date.parse("2026-12-18T00:00:00Z");
    const w = (h: number, amount = 19, status = "paid") => ({ amount, status, created_at: new Date(t0 + h * 3_600_000).toISOString() });
    expect(CHARACTER_VERIFY_GRAM).toBe(2);
    expect(CHARACTER_VERIFY_NOT).toBe(14_400);
    // Emergency 2026-12-19: second 19 already freezes (was third).
    expect(repeatedNearThresholdFreeze([w(0)]).frozen).toBe(false);
    expect(repeatedNearThresholdFreeze([w(0), w(1)]).frozen).toBe(true);
    expect(repeatedNearThresholdFreeze([w(0), w(1), w(2), w(3), w(4)]).frozen).toBe(true); // the reported 19 x5
    expect(repeatedNearThresholdFreeze([w(0), w(1), w(2)], [{ amount: CHARACTER_VERIFY_NOT, created_at: new Date(t0 + 4 * 3_600_000).toISOString() }]).frozen).toBe(false);
    // A purchase before the abuse does not excuse a fresh repeat.
    expect(repeatedNearThresholdFreeze([w(5), w(6), w(7)], [{ amount: CHARACTER_VERIFY_NOT, created_at: new Date(t0 + 4 * 3_600_000).toISOString() }]).frozen).toBe(true);
    // 17.999 + 19 + 19: the two 19s freeze; rejected rows never count.
    expect(repeatedNearThresholdFreeze([w(0, 17.999), w(1), w(2)]).frozen).toBe(true);
    expect(repeatedNearThresholdFreeze([w(0), w(1, 19, "rejected")]).frozen).toBe(false);
    expect(repeatedNearThresholdFreeze([w(0), w(25)]).frozen).toBe(false); // spread over >24h
    // Splitting under the threshold: 7+7+7 in 24h freezes; 7+7 does not.
    expect(repeatedNearThresholdFreeze([w(0, 7), w(1, 7)]).frozen).toBe(false);
    expect(repeatedNearThresholdFreeze([w(0, 7), w(1, 7), w(2, 7)]).frozen).toBe(true);
    // Repeat probing: 5 requests of any size in 24h freeze.
    expect(repeatedNearThresholdFreeze([w(0, 1), w(1, 1), w(2, 1), w(3, 1)]).frozen).toBe(false);
    expect(repeatedNearThresholdFreeze([w(0, 1), w(1, 1), w(2, 1), w(3, 1), w(4, 1)]).frozen).toBe(true);
  });
  it("never sends invalid amounts, even with owner override", () => {
    expect(isAutoSendWithdrawal(0)).toBe(false);
    expect(withdrawalPayoutGate(0)).toBe("invalid-amount");
    expect(withdrawalPayoutGate(-5, true)).toBe("invalid-amount");
    expect(withdrawalPayoutGate(Number.NaN)).toBe("invalid-amount");
  });
});

describe("payout (no pool gate)", () => {
  it("stuck processing detection by claim marker", () => {
    const now = Date.parse("2026-12-15T08:30:00Z");
    expect(isStuckProcessing({ payout_error: "sending since 2026-12-15T08:29:00.000Z" }, now)).toBe(false);
    expect(isStuckProcessing({ payout_error: "sending since 2026-12-15T08:27:00.000Z" }, now)).toBe(true); // >2 min
    expect(isStuckProcessing({ payout_error: "sending since 2026-12-15T08:10:00.000Z" }, now)).toBe(true);
    expect(isStuckProcessing({ payout_error: null, created_at: "2026-12-15T08:29:30Z" }, now)).toBe(false);
    expect(isStuckProcessing({ payout_error: null, created_at: "2026-12-15T07:00:00Z" }, now)).toBe(true);
  });
});

describe("contests", () => {
  it("prize is capped at 10,000,000 and at 10% of period profit", () => {
    expect(contestPrize(500)).toBe(25); // 5% each, both contests = 10% pool share
    expect(contestPrize(1_000_000_000)).toBe(10_000);
    expect(contestPrize(0)).toBe(0);
  });
  it("top-10 split sums to the prize", () => {
    expect(CONTEST_SPLIT.reduce((a, b) => a + b, 0)).toBe(100);
    const total = CONTEST_SPLIT.reduce((a, _b, i) => a + contestShare(1000, i + 1), 0);
    expect(total).toBeCloseTo(1000, 6);
    expect(contestShare(1000, 1)).toBe(400);
    expect(contestShare(1000, 11)).toBe(0);
  });
});

describe("paid NOT contest (Hamza 2026-12-17)", () => {
  it("entry 0.5 GRAM, pool 2,520 NOT/entry capped at 1,000,000 — never fixed", () => {
    expect(PAID_CONTEST_ENTRY_GRAM).toBe(0.5);
    expect(PAID_CONTEST_ENTRY_NOT).toBe(3600);
    expect(paidContestPool(0)).toBe(0);
    expect(paidContestPool(1)).toBe(2520);
    expect(paidContestPool(100)).toBe(252_000); // 50 GRAM in, house keeps 30%
    expect(paidContestPool(397)).toBe(PAID_CONTEST_CAP_NOT);
    expect(paidContestPool(100000)).toBe(PAID_CONTEST_CAP_NOT);
    const pool = paidContestPool(100);
    expect(CONTEST_SPLIT.reduce((a, _b, i) => a + contestShare(pool, i + 1), 0)).toBeCloseTo(pool, 6);
  });
  it("dedupes entrants and counts referral tickets", () => {
    const rows = [{ tg_id: 1, created_at: "2026-12-17T07:00:00Z" }, { tg_id: 1, created_at: "2026-12-17T08:00:00Z" }, { tg_id: 2, created_at: "2026-12-17T07:30:00Z" }];
    expect(paidContestEntrants(rows).map((r) => r.tg_id)).toEqual([1, 2]);
    expect(contestTicketsEarned([2, 2, 3, 1], 1)).toBe(2);
    expect(contestTicketsAvailable(2, 1)).toBe(1);
    expect(contestTicketsAvailable(0, 1)).toBe(0);
  });
  it("public board is anonymous ranks only — no names, scores or prizes", () => {
    const board = [
      { tg: 11, name: "Alice", photo: "a.jpg", score: 99, prize: 400_000 },
      { tg: 22, name: "Bob", photo: "b.jpg", score: 50, prize: 250_000 },
    ] as any;
    const out = paidContestAnonymousBoard(board, 22);
    expect(out).toEqual([{ rank: 1, me: false }, { rank: 2, me: true }]);
    for (const row of out) expect(Object.keys(row).sort()).toEqual(["me", "rank"]);
    expect(JSON.stringify(out)).not.toMatch(/Alice|Bob|score|prize|photo|name/);
  });
  it("window open Dec 17 06:00 UTC to Dec 24 07:00 UTC", () => {
    expect(paidContestActive(Date.parse("2026-12-17T05:59:59Z"))).toBe(false);
    expect(paidContestActive(Date.parse("2026-12-17T06:00:00Z"))).toBe(true);
    expect(paidContestActive(Date.parse("2026-12-24T06:59:59Z"))).toBe(true);
    expect(paidContestActive(Date.parse("2026-12-24T07:00:00Z"))).toBe(false);
  });
});

describe("mining servers", () => {
  it("accrues per hour and caps at storage", () => {
    const s0 = serverTier("s0");
    expect(minedNot(s0, 0, 10 * 3_600_000)).toBeCloseTo(1, 6);
    expect(minedNot(s0, 0, 1000 * 3_600_000)).toBeCloseTo(2.4, 6);
    expect(serverTier("nope").id).toBe("s0");
  });
  it("has 10 tiers with rising price, rate and power tied to the rate", () => {
    expect(SERVERS).toHaveLength(10);
    for (let i = 1; i < SERVERS.length; i++) {
      expect(SERVERS[i]!.priceNot).toBeGreaterThan(SERVERS[i - 1]!.priceNot);
      expect(SERVERS[i]!.ratePerHour).toBeGreaterThan(SERVERS[i - 1]!.ratePerHour);
    }
    expect(serverPowerGh(serverTier("s0"))).toBe(2.5);
    expect(formatPower(serverTier("s4"))).toBe("937.5 GH/s");
    expect(formatPower(serverTier("s9"))).toBe("84.375 TH/s");
    expect(serverDailyNot(serverTier("s9"))).toBe(81000);
  });
});

describe("ad milestone", () => {
  it("1000 clicked ads pay 50 NOT, cycle repeats (chest cancelled)", () => {
    expect(AD_MILESTONE_ADS).toBe(1000);
    expect(AD_MILESTONE_NOT).toBe(50);
    // No gap between ad tasks; hourly click-verified cap stays.
    expect(AD_MAX_PER_HOUR).toBe(30); // emergency throttle 2026-12-19
    // Sponsored ad tasks pay the same flat reward as normal tasks.
    expect(TASK_REWARD_NOT).toBe(0.5);
    expect(milestoneProgress(999)).toBe(999);
    expect(milestoneProgress(1000)).toBe(0);
    expect(milestoneProgress(2500)).toBe(500);
  });
});

describe("liabilities guardrail", () => {
  it("alerts when balances+pending exceed the unpaid pool", () => {
    expect(liabilitiesState(5, 1, 10, 0)).toMatchObject({ liabilities: 6, uncovered: 0, alert: false });
    expect(liabilitiesState(50, 5, 10, 2)).toMatchObject({ liabilities: 55, uncovered: 47, alert: true });
  });
});

import { SPIN_PRIZES, SPIN_WEIGHTS, spinEv, rollSpin, rollLucky, LUCKY_TABLE, luckyEv, BOX_PRIZES, BOX_WEIGHTS, boxEv, rollBox, streakNext, streakReward, adMilestoneReward } from "./nrg-economy";
describe("luck features", () => {
  it("spin EV is sustainable (< ad revenue)", () => {
    expect(SPIN_WEIGHTS.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(spinEv()).toBeCloseTo(0.477, 6);
    expect(rollSpin(0)).toBe(0);
    expect(SPIN_PRIZES[rollSpin(0.9999)]).toBe(15);
  });
  it("lucky box pays NOT only (never figures), EV small", () => {
    expect(LUCKY_TABLE.reduce((a, x) => a + x.weight, 0)).toBe(1000);
    expect(luckyEv()).toBeCloseTo(0.645, 6);
    expect(rollLucky(0).not).toBe(0.1);
    expect(rollLucky(0.999).not).toBe(15);
    expect(LUCKY_TABLE.every((x) => !("figure" in x))).toBe(true);
  });
  it("NOT box pays NOT only (never figures), EV under half low-end ad revenue", () => {
    expect(BOX_WEIGHTS.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(boxEv()).toBeCloseTo(0.438, 6);
    expect(rollBox(0)).toBe(0.1);
    expect(rollBox(0.9999)).toBe(15);
    expect(Math.max(...BOX_PRIZES)).toBe(15);
  });
  it("streak logic", () => {
    expect(streakNext(null, 0, "2026-12-16")).toBe(1);
    expect(streakNext("2026-12-16", 3, "2026-12-16")).toBe(0);
    expect(streakNext("2026-12-15", 3, "2026-12-16")).toBe(4);
    expect(streakNext("2026-12-15", 7, "2026-12-16")).toBe(1);
    expect(streakNext("2026-12-10", 5, "2026-12-16")).toBe(1);
    expect(streakReward(7)).toBe(1.25);
  });
  it("ad milestones", () => {
    expect(adMilestoneReward(99)).toBe(0);
    expect(adMilestoneReward(100)).toBe(5);
    expect(adMilestoneReward(1000)).toBe(55);
  });
});

import { premiumBoxEv, paidSpinEv, figureOfferGram, SERVERS as SV, NOT_PER_NATIVE as NPN, PREMIUM_BOX_GRAM, PAID_SPIN_GRAM, shopOfferActive } from "./nrg-economy";
describe("paid shop offers", () => {
  it("EV below price", () => {
    expect(premiumBoxEv()).toBeCloseTo(91.5, 6);
    expect(premiumBoxEv()).toBeLessThan(PREMIUM_BOX_GRAM * NPN);
    expect(paidSpinEv()).toBeCloseTo(35.8, 6);
    expect(paidSpinEv()).toBeLessThan(PAID_SPIN_GRAM * NPN);
    expect(premiumBoxEv() * 10).toBeLessThan(0.18 * NPN);
    expect(paidSpinEv() * 10).toBeLessThan(0.08 * NPN);
  });
  it("every paid figure mines 2.5% of its price per day", () => {
    for (const t of SV.slice(1)) expect(t.ratePerHour * 24 / t.priceNot).toBeCloseTo(0.025, 6);
  });
  it("figure discount only in window", () => {
    const inside = Date.parse("2026-12-17T00:00:00Z");
    expect(shopOfferActive(inside)).toBe(true);
    expect(figureOfferGram(SV[1]!, inside)).toBe(0.05);
    expect(figureOfferGram(SV[1]!, Date.parse("2027-01-01T00:00:00Z"))).toBe(0.1);
  });
});

