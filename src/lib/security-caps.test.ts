import { describe, expect, it } from "vitest";
import {
  AD_MAX_PER_DAY, AD_MAX_PER_HOUR, AD_MIN_GAP_MS,
  AUTO_WITHDRAWAL_MAX_GRAM, AUTO_WITHDRAWAL_MAX_NOT, NOT_PER_NATIVE,
  autoPayoutCapDecision,
} from "./nrg-economy";

// Hostile totals: every former cap/pool/multi-account gate is blown.
const hostile = {
  global24hNot: 1_000_000, account24hNot: 1_000_000, wallet24hNot: 1_000_000,
  walletAccounts24h: 99, poolAvailableNot: -1_000_000,
  caps: { global: 0, account: 0, wallet: 0 }, // former env kill-switch values
};

describe("in-ceiling withdrawals never queue/hold (Hamza 2026-12-19)", () => {
  it("threshold documented: 0.05 GRAM x 7,200 NOT/GRAM = 360 NOT", () => {
    expect(AUTO_WITHDRAWAL_MAX_GRAM).toBe(0.05);
    expect(NOT_PER_NATIVE).toBe(7200);
    expect(AUTO_WITHDRAWAL_MAX_NOT).toBe(360);
    expect(AD_MAX_PER_HOUR).toBe(30);
    expect(AD_MAX_PER_DAY).toBe(100);
    expect(AD_MIN_GAP_MS).toBe(20_000);
  });
  it("<= 360 NOT allowed despite global/account/wallet caps, pool, reserve, multi-account", () => {
    for (const amount of [0.05, 0.1, 19, 20, 100, 359.999999, 360]) {
      expect(autoPayoutCapDecision({ ...hostile, amount })).toEqual({ allowed: true, reason: null });
    }
  });
  it("splitting cannot hold in-ceiling sends: 19 x5 and 360 as second withdrawal allowed", () => {
    expect(autoPayoutCapDecision({ ...hostile, amount: 19, account24hNot: 76 }).allowed).toBe(true);
    expect(autoPayoutCapDecision({ ...hostile, amount: 360, account24hNot: 360 }).allowed).toBe(true);
  });
  it("only above 360 NOT is review — even with empty caps and a full pool", () => {
    const clean = { global24hNot: 0, account24hNot: 0, wallet24hNot: 0, walletAccounts24h: 1, poolAvailableNot: 1_000_000 };
    const d = autoPayoutCapDecision({ ...clean, amount: 360.000001 });
    expect(d.allowed).toBe(false);
    expect(d.reason).toMatch(/owner\/admin review required for withdrawal > 360 NOT/);
    expect(autoPayoutCapDecision({ ...clean, amount: 500 }).allowed).toBe(false);
  });
  it("invalid amounts never auto-send", () => {
    expect(autoPayoutCapDecision({ ...hostile, amount: 0 }).allowed).toBe(false);
    expect(autoPayoutCapDecision({ ...hostile, amount: -5 }).allowed).toBe(false);
    expect(autoPayoutCapDecision({ ...hostile, amount: Number.NaN }).allowed).toBe(false);
  });
});

import { MAX_WITHDRAWALS_PER_24H, withdrawalsInWindow } from "./nrg-economy";
describe("max 2 withdrawals/user/24h (Hamza 2026-12-19)", () => {
  const t0 = Date.parse("2026-12-19T12:00:00Z");
  const w = (h: number, status: string) => ({ status, created_at: new Date(t0 + h * 3_600_000).toISOString() });
  it("counts sent+queued+processing, never rejected, rolling window", () => {
    expect(MAX_WITHDRAWALS_PER_24H).toBe(2);
    expect(withdrawalsInWindow([w(-1, "paid"), w(-2, "pending")], t0)).toBe(2);
    expect(withdrawalsInWindow([w(-1, "paid"), w(-2, "processing"), w(-3, "rejected")], t0)).toBe(2);
    expect(withdrawalsInWindow([w(-25, "paid"), w(-1, "paid")], t0)).toBe(1);
    expect(withdrawalsInWindow([w(-24, "paid")], t0)).toBe(0); // exactly 24h old aged out
    expect(withdrawalsInWindow([w(0, "pending")], t0)).toBe(1);
  });
});
