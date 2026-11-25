import { describe, expect, it } from "vitest";
import {
  checkWithdrawal,
  claimWelcome,
  coinsToGram,
  convertCoins,
  initialMiningState,
  MIN_WITHDRAWAL,
  REFERRAL_USD,
  TASK_USD,
  usdToCoins,
  WELCOME_USD,
  WITHDRAWAL_FEE,
  WITHDRAWAL_REFERRALS,
  SERVERS,
  recordServerPurchase,
  nextSessionReward,
  serverSessionReward,
  dailyMiningCap,
  startSession,
  claimSession,
  SESSION_MS,
  walletValueUsd,
  withdrawalCountdown,
  withdrawalOpenDateLabel,
  WITHDRAWAL_OPEN_AT,
  formatWithdrawalCountdown,
} from "./mining";
import { PAYMENT_ADDRESS, serverPurchaseTx, withdrawalFeeTx } from "./payments";

const ready = { balance: 1, feePaid: true, referrals: 3, adsWatched: 500 };

describe("withdrawal opening window", () => {
  const opens = WITHDRAWAL_OPEN_AT;

  it("opens withdrawals on one fixed date for everyone", () => {
    expect(new Date(opens).toISOString()).toBe("2026-12-03T00:00:00.000Z");
    expect(withdrawalOpenDateLabel()).toBe("Dec 3");
  });

  it("stays locked one second before the moment and opens exactly at it", () => {
    expect(withdrawalCountdown(opens - 1000).open).toBe(false);
    expect(withdrawalCountdown(opens).open).toBe(true);
  });

  it("counts the remaining time down in days, hours and minutes", () => {
    const offset = (2 * 86400 + 3 * 3600 + 4 * 60) * 1000;
    expect(formatWithdrawalCountdown(opens - offset)).toBe("Withdrawals open in 2d 3h 4m");
    expect(formatWithdrawalCountdown(opens - 3660 * 1000)).toBe("Withdrawals open in 1h 1m 0s");
    expect(formatWithdrawalCountdown(opens)).toBe("Withdrawals are open");
  });
});

describe("withdrawal rules", () => {
  it("has no minimum and retains the 0.20 GRAM fee and 3 invites", () => {
    expect(MIN_WITHDRAWAL).toBe(0);
    expect(WITHDRAWAL_FEE).toBe(0.20);
    expect(WITHDRAWAL_REFERRALS).toBe(3);
  });

  it("submits exactly 0.20 in nano units for the withdrawal fee", () => {
    expect(withdrawalFeeTx().messages).toEqual([{ address: PAYMENT_ADDRESS, amount: "200000000" }]);
  });

  it("asks for the fee first", () => {
    expect(checkWithdrawal({ balance: 0, feePaid: false, referrals: 0 }).nextStep).toBe("fee");
  });

  it("asks for 3 invites after the fee is paid", () => {
    expect(checkWithdrawal({ ...ready, referrals: 2 }).nextStep).toBe("invites");
    expect(checkWithdrawal({ ...ready, referrals: 2 }).allowed).toBe(false);
  });

  it("accepts a purchased server instead of referrals", () => {
    expect(checkWithdrawal({ balance: 0.01, feePaid: true, referrals: 0, adsWatched: 500, purchasedServer: true }).allowed).toBe(true);
    expect(checkWithdrawal({ balance: 0.01, feePaid: true, referrals: 0, adsWatched: 500, purchasedServer: false }).nextStep).toBe("invites");
  });

  it("a purchased server does not replace the 0.20 fee", () => {
    expect(checkWithdrawal({ balance: 1, feePaid: false, referrals: 0, purchasedServer: true }).nextStep).toBe("fee");
  });

  it.each(["NOT", "GRAM"])("allows any positive %s amount after conditions", () => {
    expect(checkWithdrawal({ ...ready, balance: 0.000000001 }).allowed).toBe(true);
    expect(checkWithdrawal({ ...ready, balance: 0.99 }).allowed).toBe(true);
    expect(checkWithdrawal({ ...ready, balance: 0 }).allowed).toBe(false);
    expect(checkWithdrawal({ ...ready, balance: Number.NaN }).allowed).toBe(false);
  });
});

describe("ads condition", () => {
  it("requires 500 ads after the fee and before invites", () => {
    expect(checkWithdrawal({ ...ready, adsWatched: 499 }).nextStep).toBe("ads");
    expect(checkWithdrawal({ ...ready, adsWatched: 500, referrals: 0 }).nextStep).toBe("invites");
    expect(checkWithdrawal({ ...ready, feePaid: false, adsWatched: 0 }).nextStep).toBe("fee");
  });
});

describe("purchased servers", () => {
  it("starts at 1 TON and offers 90 server levels", () => {
    expect(SERVERS).toHaveLength(90);
    expect(SERVERS[0]?.priceTon).toBe(1);
    expect(SERVERS[1]?.priceTon).toBe(2);
  });
  it("adds 500 NOT per TON per two-hour session", () => {
    const first = recordServerPurchase(initialMiningState(0), { serverId: "server-1", boc: "wallet-result-1", submittedAt: 0 });
    expect(serverSessionReward(first)).toBe(500);
    expect(nextSessionReward(first, 0)).toBe(1000);
    const second = recordServerPurchase(initialMiningState(0), { serverId: "server-2", boc: "wallet-result-2", submittedAt: 0 });
    expect(serverSessionReward(second)).toBe(1000);
  });
  it("sends exactly 1 TON to the payment address for the first server", () => {
    expect(serverPurchaseTx("server-1").messages).toEqual([{ address: PAYMENT_ADDRESS, amount: "1000000000" }]);
    expect(serverPurchaseTx("server-2").messages[0]?.amount).toBe("2000000000");
    expect(() => serverPurchaseTx("unknown")).toThrow();
  });
  it("does not record cancelled or duplicated purchases", () => {
    const state = initialMiningState(0);
    expect(recordServerPurchase(state, { serverId: "server-1", boc: "", submittedAt: 0 })).toBe(state);
    const purchase = { serverId: "server-1", boc: "wallet-result", submittedAt: 0 };
    const once = recordServerPurchase(state, purchase);
    expect(recordServerPurchase(once, purchase).serverPurchases).toHaveLength(1);
  });
});


describe("rewards", () => {
  it("prices the welcome gift at $16, tasks at $3 and referrals at $4", () => {
    expect(WELCOME_USD).toBe(16);
    expect(TASK_USD).toBe(3);
    expect(REFERRAL_USD).toBe(4);
  });

  it("pays USD rewards in coins at the live price", () => {
    expect(usdToCoins(7, 0.1)).toBe(70);
    expect(usdToCoins(7, null)).toBe(0);
  });

  it("gives the welcome gift only once", () => {
    const once = claimWelcome(initialMiningState(0), 70);
    expect(once.coins).toBe(70);
    expect(claimWelcome(once, 70).coins).toBe(70);
  });
});

describe("conversion to GRAM", () => {
  it("combines both token balances into one dollar market value", () => {
    expect(walletValueUsd(100, 5, 0.1, 2)).toBe(20);
    expect(walletValueUsd(100, 5, null, 2)).toBeNull();
    expect(walletValueUsd(0, 0, null, null)).toBe(0);
  });
  it("preserves combined value when converting half the NOT balance", () => {
    const original = { ...initialMiningState(0), coins: 100, gram: 5 };
    const swapped = convertCoins(original, original.coins * 0.5, 0.1, 2);
    expect(swapped.coins).toBe(50);
    expect(swapped.gram).toBe(7.5);
    expect(walletValueUsd(swapped.coins, swapped.gram, 0.1, 2)).toBe(20);
  });
  it("converts coins to GRAM at live prices", () => {
    expect(coinsToGram(100, 0.1, 2)).toBe(5);
    const s = convertCoins({ ...initialMiningState(0), coins: 100 }, 100, 0.1, 2);
    expect(s.coins).toBe(0);
    expect(s.gram).toBe(5);
  });
});

describe("ad reward", () => {
  it("pays $0.10 per watched and clicked ad", async () => {
    const { AD_USD } = await import("./mining");
    expect(AD_USD).toBe(0.1);
  });
});

describe("increased mining rewards", () => {
  it("credits 500 NOT after a complete free two-hour session", () => {
    const started = startSession(initialMiningState(0), 0);
    expect(claimSession(started, SESSION_MS - 1).coins).toBe(0);
    expect(claimSession(started, SESSION_MS).coins).toBe(500);
    expect(claimSession(started, SESSION_MS).minedToday).toBe(500);
  });
  it("scales the free daily cap to 2500 NOT and clamps the last session", () => {
    const state = { ...initialMiningState(0), minedToday: 2400 };
    expect(dailyMiningCap(state)).toBe(2500);
    expect(nextSessionReward(state, 0)).toBe(100);
    expect(nextSessionReward({ ...state, minedToday: 2500 }, 0)).toBe(0);
  });
  it("scales every server tier without changing TON prices", () => {
    expect(SERVERS[0]?.sessionReward).toBe(500);
    expect(SERVERS[89]?.sessionReward).toBe(45000);
    expect(SERVERS[89]?.priceTon).toBe(90);
    const state = recordServerPurchase(initialMiningState(0), { serverId: "server-1", boc: "reward-test", submittedAt: 0 });
    expect(dailyMiningCap(state)).toBe(8500);
    expect(claimSession(startSession(state, 0), SESSION_MS).coins).toBe(1000);
  });
});

import { adMissionReady as amr } from "./mining";
import { it as it2, expect as ex2 } from "vitest";
it2("ad mission unlocks only at the target count", () => { ex2(amr(9, 10)).toBe(false); ex2(amr(10, 10)).toBe(true); });
