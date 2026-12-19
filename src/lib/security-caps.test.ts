import { describe, expect, it } from "vitest";
import {
  ACCOUNT_AUTO_PAYOUT_CAP_24H_NOT, AD_MAX_PER_DAY, AD_MAX_PER_HOUR, AD_MIN_GAP_MS,
  GLOBAL_AUTO_PAYOUT_CAP_24H_NOT, PAYOUT_WALLET_RESERVE_NOT, WALLET_AUTO_PAYOUT_CAP_24H_NOT,
  autoPayoutCapDecision,
} from "./nrg-economy";

const base = {
  amount: 5, global24hNot: 0, account24hNot: 0, wallet24hNot: 0,
  walletAccounts24h: 1, poolAvailableNot: 1000,
};

describe("emergency drain caps (2026-12-19)", () => {
  it("exact caps: global 100, account 20, wallet 20 NOT/24h, reserve 50", () => {
    expect(GLOBAL_AUTO_PAYOUT_CAP_24H_NOT).toBe(100);
    expect(ACCOUNT_AUTO_PAYOUT_CAP_24H_NOT).toBe(20);
    expect(WALLET_AUTO_PAYOUT_CAP_24H_NOT).toBe(20);
    expect(PAYOUT_WALLET_RESERVE_NOT).toBe(50);
    expect(AD_MAX_PER_HOUR).toBe(30);
    expect(AD_MAX_PER_DAY).toBe(100);
    expect(AD_MIN_GAP_MS).toBe(20_000);
  });
  it("allows a normal small withdrawal inside every cap", () => {
    expect(autoPayoutCapDecision(base).allowed).toBe(true);
    expect(autoPayoutCapDecision({ ...base, amount: 19, account24hNot: 1, wallet24hNot: 1, global24hNot: 81 }).allowed).toBe(true);
  });
  it("19 NOT x5 splitting: second request breaches the account cap", () => {
    // First 19 sent; second 19 in 24h would total 38 > 20 account cap.
    const d = autoPayoutCapDecision({ ...base, amount: 19, account24hNot: 19, wallet24hNot: 19, global24hNot: 19 });
    expect(d.allowed).toBe(false);
    expect(d.reason).toMatch(/per-account cap 20/);
  });
  it("multi-account same wallet breaches wallet cap / account count", () => {
    expect(autoPayoutCapDecision({ ...base, amount: 19, wallet24hNot: 19 }).reason).toMatch(/per-wallet cap 20/);
    expect(autoPayoutCapDecision({ ...base, walletAccounts24h: 3 }).reason).toMatch(/multi-account/);
  });
  it("global cap stops the drain across accounts", () => {
    const d = autoPayoutCapDecision({ ...base, amount: 19, global24hNot: 95 });
    expect(d.allowed).toBe(false);
    expect(d.reason).toMatch(/global cap 100/);
  });
  it("pool low stops auto-send; dust never auto-sends", () => {
    expect(autoPayoutCapDecision({ ...base, poolAvailableNot: -0.01 }).reason).toMatch(/pool low/);
    expect(autoPayoutCapDecision({ ...base, poolAvailableNot: 0 }).allowed).toBe(true);
    expect(autoPayoutCapDecision({ ...base, amount: 0.05 }).reason).toMatch(/dust/);
    expect(autoPayoutCapDecision({ ...base, amount: 0 }).allowed).toBe(false);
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
