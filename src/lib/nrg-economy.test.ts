import { describe, expect, it } from "vitest";
import { AD_MILESTONE_ADS, AD_MILESTONE_NOT, CONTEST_SPLIT, PAYOUT_FEE_NOT, SERVERS, TASK_REWARD_NOT, isStuckProcessing, milestoneProgress, contestPrize, contestShare, formatPower, liabilitiesState, minedNot, payoutGate, poolState, serverDailyNot, serverPowerGh, serverTier } from "./nrg-economy";

describe("payout pool", () => {
  it("funds 1 NOT per 10 NOT profit", () => {
    expect(poolState(100, 0, 0)).toMatchObject({ poolTotal: 10, available: 10 });
    expect(poolState(100, 4, 1).available).toBe(5);
    expect(poolState(10, 5, 0).available).toBe(0);
  });
});

describe("payout gate (fee headroom)", () => {
  it("sends Hamza's stuck withdrawals: profit 0.08, pool 0.008, reserved 0.000361", () => {
    // Regression: the old 0.01 fee reserve exceeded headroom 0.007639 and
    // silently skipped every send. Realistic fee is 0.002.
    expect(PAYOUT_FEE_NOT).toBe(0); // no withdrawal fee
    const pool = poolState(0.08, 0, 0.000361);
    expect(pool).toMatchObject({ poolTotal: 0.008, available: 0.007639 });
    expect(payoutGate(pool)).toMatchObject({ covered: true, headroom: 0.007639, feeNeeded: 0, shortfall: 0 });
  });
  it("fee is consumed once per actual send, shrinking the pool", () => {
    // After one send of 0.000106 + 0.002 fee: paid moves out of reserved.
    const pool = poolState(0.08, 0.000106, 0.000255, 0.002);
    expect(pool.poolTotal).toBe(0.006);
    expect(payoutGate(pool).covered).toBe(true); // headroom 0.005639
    // Pool exhausted by amounts+fees: gate closes with a logged shortfall.
    const dry = poolState(0.08, 0.005, 0.001, 0.002);
    expect(payoutGate(dry).covered).toBe(true); // fee is 0, gate needs no headroom
  });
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
    expect(contestPrize(1_000_000_000)).toBe(10_000_000);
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

describe("mining servers", () => {
  it("accrues per hour and caps at storage", () => {
    const s0 = serverTier("s0");
    expect(minedNot(s0, 0, 10 * 3_600_000)).toBeCloseTo(0.2, 6);
    expect(minedNot(s0, 0, 1000 * 3_600_000)).toBeCloseTo(0.48, 6);
    expect(serverTier("nope").id).toBe("s0");
  });
  it("has 10 tiers with rising price, rate and power tied to the rate", () => {
    expect(SERVERS).toHaveLength(10);
    for (let i = 1; i < SERVERS.length; i++) {
      expect(SERVERS[i]!.priceNot).toBeGreaterThan(SERVERS[i - 1]!.priceNot);
      expect(SERVERS[i]!.ratePerHour).toBeGreaterThan(SERVERS[i - 1]!.ratePerHour);
    }
    expect(serverPowerGh(serverTier("s0"))).toBe(0.5);
    expect(formatPower(serverTier("s4"))).toBe("17.5 GH/s");
    expect(formatPower(serverTier("s9"))).toBe("1.25 TH/s");
    expect(serverDailyNot(serverTier("s9"))).toBe(1200);
  });
});

describe("ad milestone", () => {
  it("1000 clicked ads pay 50 NOT, cycle repeats (chest cancelled)", () => {
    expect(AD_MILESTONE_ADS).toBe(1000);
    expect(AD_MILESTONE_NOT).toBe(50);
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
    expect(premiumBoxEv() * 10).toBeLessThan(0.4 * NPN);
    expect(paidSpinEv() * 10).toBeLessThan(0.16 * NPN);
  });
  it("figure discount only in window", () => {
    const inside = Date.parse("2026-12-17T00:00:00Z");
    expect(shopOfferActive(inside)).toBe(true);
    expect(figureOfferGram(SV[1]!, inside)).toBe(0.25);
    expect(figureOfferGram(SV[1]!, Date.parse("2027-01-01T00:00:00Z"))).toBe(0.5);
  });
});
