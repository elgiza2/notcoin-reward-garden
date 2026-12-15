// Pure economy rules for the GRAM mining app (nrg_* tables): mining servers,
// activation, ads/tasks, the internal payout pool and the two biweekly
// contests. Shared by UI and server. GRAM is the only coin.

/** Round a GRAM amount to 6 decimal places (the balance precision). */
export const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** One-time GRAM activation fee; mining/earning starts after it is paid. */
export const VERIFY_FEE_GRAM = 0; // No activation fee (Hamza 2026-12-16): free from start, auto-verified.
/** Withdrawals have no minimum: any positive amount up to the balance. */
/** Ad watching is unlimited: no daily cap and no gap between rewarded ads. */
/** Flat GRAM reward for completing one task (nrg_tasks.reward_energy is legacy, unused). */
export const TASK_REWARD_GRAM = 0.001;
/** Flat GRAM reward paid to the inviter for each invited friend. */
export const INVITE_REWARD_GRAM = 0.001;

/** 7-day referral offer (Hamza 2026-12-15 21:18 Cairo -> Dec 22 21:18 Cairo).
 *  Cumulative milestones per 100 verified referrals (invitee paid the
 *  verification fee inside the window): 10 -> 0.10, 20 -> 0.25, 50 -> 0.6,
 *  100 -> 1.5. NO stacking («مفيش تجميع»): the user claims ONE tier with the
 *  claim button (or waits for a higher tier); claiming credits that tier
 *  only and resets the offer referral count to 0 for a new cycle. */
export const OFFER_START = "2026-12-16T00:30:00.000Z";
export const OFFER_END = "2026-12-23T00:30:00.000Z";
export const OFFER_TIERS = [
  { at: 10, total: 0.1 },
  { at: 20, total: 0.25 },
  { at: 50, total: 0.6 },
  { at: 100, total: 1.5 },
] as const;
export const offerActive = (now = Date.now()) =>
  now >= Date.parse(OFFER_START) && now < Date.parse(OFFER_END);
/** Highest tier claimable at n verified referrals since last claim, or null. */
export function offerClaimTier(n: number): { at: number; gram: number } | null {
  if (n >= 100) return { at: 100, gram: 1.5 };
  if (n >= 50) return { at: 50, gram: 0.6 };
  if (n >= 20) return { at: 20, gram: 0.25 };
  if (n >= 10) return { at: 10, gram: 0.1 };
  return null;
}
/** Price of listing your own task for 24 hours, in GRAM. */
export const TASK_LISTING_GRAM = 1;

/** Share of every profit GRAM that funds real payouts: 10 profit -> 1 payout.
 *  Internal only — never shown in the user-facing UI (admin /101 only). */
export const POOL_SHARE = 0.1;
/** Contest prize cap per contest per 14-day cycle, in GRAM. */
export const CONTEST_PRIZE_CAP_GRAM = 10_000;
export const CONTEST_DAYS = 14;
/** Top-10 split of a contest prize pool (percent, sums to 100). */
export const CONTEST_SPLIT = [40, 25, 15, 10, 5, 2, 1, 1, 0.5, 0.5] as const;
/** Ad milestone: every 1000 click-verified ads pay 0.3 GRAM, repeatable.
 *  Sponsored ad tasks additionally pay TASK_REWARD_GRAM each, like normal
 *  tasks. (The every-10-ads chest was cancelled 2026-12-15 — «هنخسر».) */
export const AD_MILESTONE_ADS = 1000;
export const AD_MILESTONE_GRAM = 0.3;
export const milestoneProgress = (clickedAds: number): number =>
  ((Math.trunc(clickedAds) % AD_MILESTONE_ADS) + AD_MILESTONE_ADS) % AD_MILESTONE_ADS;

export type ServerTier = { id: string; name: string; figure: string; series: string; set: string; color: string; priceGram: number; ratePerHour: number; storageHours: number };
/** Mining figures ARE the power tiers (FIGGO street-poster style, Hamza
 *  2026-12-16): BUBBLE pink, KAI red, VOLT green, PIXEL purple, RIN olive,
 *  ORBIT blue, ONI red, DRIP yellow (+ ONI X / DRIP GOLD top variants).
 *  Tier 0 is free once the 0.05 GRAM activation is paid.
 *  Rates rebalanced 2026-12-15 (economics recalculation): every paid tier
 *  pays back in ~21 days of mining (was 4.7-17 days — the big tiers mined
 *  600 GRAM/day against a 10%-of-profit payout pool, pure loss). Actual
 *  payouts remain hard-capped by the pool gate regardless of balances. */
export const SERVERS: ServerTier[] = [
  { id: "s0", name: "BUBBLE", figure: "bubble", series: "CANDY", set: "Starter Set", color: "#F2479B", priceGram: 0, ratePerHour: 0.0001, storageHours: 24 },
  { id: "s1", name: "KAI", figure: "kai", series: "STREET", set: "Starter Set", color: "#F03700", priceGram: 0.5, ratePerHour: 0.001, storageHours: 24 },
  { id: "s2", name: "VOLT", figure: "volt", series: "WIRED", set: "Starter Set", color: "#4FB81C", priceGram: 2, ratePerHour: 0.004, storageHours: 36 },
  { id: "s3", name: "PIXEL", figure: "pixel", series: "GLITCH", set: "Street Set", color: "#7A35E0", priceGram: 8, ratePerHour: 0.016, storageHours: 48 },
  { id: "s4", name: "RIN", figure: "rin", series: "RAIN", set: "Street Set", color: "#6E8A2C", priceGram: 30, ratePerHour: 0.06, storageHours: 72 },
  { id: "s5", name: "ORBIT", figure: "orbit", series: "ORBIT", set: "Street Set", color: "#1F64E0", priceGram: 75, ratePerHour: 0.15, storageHours: 72 },
  { id: "s6", name: "ONI", figure: "oni", series: "SPIRIT", set: "Legend Set", color: "#D61F2C", priceGram: 180, ratePerHour: 0.36, storageHours: 96 },
  { id: "s7", name: "DRIP", figure: "drip", series: "SUNNY", set: "Legend Set", color: "#F2A900", priceGram: 450, ratePerHour: 0.89, storageHours: 120 },
  { id: "s8", name: "ONI X", figure: "oni-x", series: "SPIRIT X", set: "Legend Set", color: "#111111", priceGram: 1100, ratePerHour: 2.18, storageHours: 144 },
  { id: "s9", name: "DRIP GOLD", figure: "drip-gold", series: "SUNNY GOLD", set: "Legend Set", color: "#D4A020", priceGram: 2800, ratePerHour: 5.56, storageHours: 168 },
];
/** Real power spec, tied to the mining rate: 0.0001 GRAM/h = 0.5 GH/s. */
export const serverPowerGh = (t: ServerTier): number => t.ratePerHour * 5000;
export function formatPower(t: ServerTier): string {
  const gh = serverPowerGh(t);
  return gh >= 1000 ? `${round(gh / 1000)} TH/s` : `${round(gh)} GH/s`;
}
/** GRAM mined in a full day at this tier's rate (storage is >= 24h). */
export const serverDailyGram = (t: ServerTier): number => round(t.ratePerHour * 24);
export const serverTier = (id: string | null | undefined): ServerTier =>
  SERVERS.find((s) => s.id === id) ?? SERVERS[0]!;

/** GRAM mined since `fromMs`, capped by the server's storage. */
export function minedGram(tier: ServerTier, fromMs: number, nowMs: number): number {
  const hours = Math.min(Math.max(0, (nowMs - fromMs) / 3_600_000), tier.storageHours);
  return round(tier.ratePerHour * hours);
}

export type PoolState = { totalProfit: number; poolTotal: number; paidOut: number; reserved: number; feesPaid: number; available: number };
/** Pool = 10% of all profit, minus network fees already spent on payouts.
    `available` further subtracts what was paid and what pending requests reserve. */
export function poolState(totalProfit: number, paidOut: number, reserved: number, feesPaid = 0): PoolState {
  const poolTotal = round(totalProfit * POOL_SHARE - feesPaid);
  return {
    totalProfit: round(totalProfit), poolTotal, paidOut: round(paidOut), reserved: round(reserved),
    feesPaid: round(feesPaid),
    available: round(Math.max(0, poolTotal - paidOut - reserved)),
  };
}

/** Can one already-reserved withdrawal be sent now? Its amount is inside
    `reserved`, so the pool only needs headroom for THIS send's network fee —
    counted once per actual send, never once per pending request. */
export function payoutGate(pool: PoolState) {
  const headroom = round(pool.poolTotal - pool.paidOut - pool.reserved);
  return {
    covered: headroom >= PAYOUT_FEE_GRAM,
    headroom, feeNeeded: PAYOUT_FEE_GRAM,
    shortfall: round(Math.max(0, PAYOUT_FEE_GRAM - headroom)),
  };
}

/** Prize for ONE contest: up to 10,000 GRAM, never more than 5% of period
 *  profit — both contests together stay inside the 10% payout share. */
export const contestPrize = (periodProfit: number): number =>
  round(Math.min(CONTEST_PRIZE_CAP_GRAM, Math.max(0, periodProfit) * POOL_SHARE / 2));
/** Server-side ad credit limits (UI stays unlimited): human-plausible pace. */
export const AD_MIN_GAP_SEC = 10;
export const AD_MAX_PER_HOUR = 200;
/** Network fee charged to the pool per actual payout send. A simple TON
    transfer costs ~0.001-0.005 GRAM; 0.002 is the realistic reserve. The old
    0.01 exceeded the whole early pool (0.008) and silently blocked sends. */
export const PAYOUT_FEE_GRAM = 0; // No withdrawal fee (Hamza 2026-12-16).
/** Liabilities coverage: balances + pending vs pool; alert when uncovered. */
export function liabilitiesState(balances: number, pending: number, poolTotal: number, paidOut: number) {
  const liabilities = round(balances + pending);
  const uncovered = round(Math.max(0, liabilities - Math.max(0, poolTotal - paidOut)));
  return { balances: round(balances), pending: round(pending), liabilities, uncovered, alert: uncovered > 0 };
}

/** GRAM for each rank (1-based) from a prize pool; ranks past the split get 0. */
export const contestShare = (prize: number, rank: number): number =>
  round((prize * (CONTEST_SPLIT[rank - 1] ?? 0)) / 100);

const SENDING_MARKER = /^sending since (\S+)$/;
/** A processing withdrawal is stuck when its claim marker (written to
    payout_error at claim time) is older than 2 min — send confirmation
    itself times out at ~60s — or it has no marker and is over 2 min old
    (claimed by an older build that died mid-send). Wallet retry recovers
    it to pending and re-sends. */
export function isStuckProcessing(w: { payout_error?: string | null; created_at?: string }, now = Date.now()): boolean {
  const m = SENDING_MARKER.exec(w.payout_error ?? "");
  if (m) return now - new Date(m[1]!).getTime() > 120_000;
  return !!w.created_at && now - new Date(w.created_at).getTime() > 120_000;
}

/** Blind-box figure collection (FIGGO Mine): figures are NOT bought like
 *  servers — they drop randomly from boxes. Rarity by tier, duplicates
 *  merge 3 -> 1 of the next tier, complete sets multiply mining. */
export const RARITY = ["Common","Common","Common","Rare","Rare","Rare","Epic","Epic","Legend","Legend"] as const;
export const BOX_WEIGHTS = [340, 260, 180, 90, 55, 35, 18, 12, 6, 4] as const; // per 1000
export function rollFigure(rand = Math.random()): number {
  let x = rand * BOX_WEIGHTS.reduce((a, b) => a + b, 0);
  for (let i = 0; i < BOX_WEIGHTS.length; i++) { x -= BOX_WEIGHTS[i]!; if (x < 0) return i; }
  return 0;
}
export const SET_BONUS: Record<string, number> = { "Starter Set": 0.2, "Street Set": 0.5, "Legend Set": 1.0 };
/** counts[i] = copies owned of tier i. Multiplier from complete sets. */
export function setMultiplier(counts: number[]): number {
  let m = 1;
  for (const set of Object.keys(SET_BONUS)) {
    const tiers = SERVERS.map((s, i) => (s.set === set ? i : -1)).filter((i) => i >= 0);
    if (tiers.every((i) => (counts[i] ?? 0) > 0)) m += SET_BONUS[set]!;
  }
  return round(m);
}
export const collectionRate = (counts: number[]): number =>
  round(SERVERS.reduce((a, s, i) => a + s.ratePerHour * (counts[i] ?? 0), 0) * setMultiplier(counts));
export const MERGE_COST = 3;

/** Luck features (Hamza 2026-12-16): spin wheel, lucky boxes, daily streak,
 *  ad milestones. Amounts are deliberately tiny/sustainable: ad CPM is
 *  ~$0.5-1.5/1000 and GRAM ~$0.72, so one ad earns roughly 0.0007-0.002
 *  GRAM; every ad-gated prize below has expected value well under that. */
export const SPIN_PRIZES = [0, 0.0002, 0.0005, 0.001, 0.002, 0.005, 0.01] as const;
export const SPIN_WEIGHTS = [400, 300, 180, 80, 30, 9, 1] as const; // per 1000, EV=0.000345
export function rollWeighted(weights: readonly number[], rand = Math.random()): number {
  let x = rand * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) { x -= weights[i]!; if (x < 0) return i; }
  return 0;
}
export const rollSpin = (rand = Math.random()): number => rollWeighted(SPIN_WEIGHTS, rand);
export const spinEv = (): number =>
  round(SPIN_PRIZES.reduce<number>((a, p, i) => a + p * SPIN_WEIGHTS[i]!, 0) / 1000);

/** Lucky box (ad-opened): mostly small GRAM, sometimes a low-tier figure. */
export type LuckyPrize = { gram: number; figure: number | null };
export const LUCKY_TABLE: { gram: number; figure: number | null; weight: number }[] = [
  { gram: 0.0002, figure: null, weight: 300 },
  { gram: 0.0005, figure: null, weight: 220 },
  { gram: 0.001, figure: null, weight: 120 },
  { gram: 0.002, figure: null, weight: 45 },
  { gram: 0.005, figure: null, weight: 15 },
  { gram: 0, figure: 0, weight: 200 },
  { gram: 0, figure: 1, weight: 70 },
  { gram: 0, figure: 2, weight: 30 },
]; // per 1000; GRAM EV = 0.000455
export function rollLucky(rand = Math.random()): LuckyPrize {
  const t = LUCKY_TABLE[rollWeighted(LUCKY_TABLE.map((x) => x.weight), rand)]!;
  return { gram: t.gram, figure: t.figure };
}

/** Daily streak: 7-day cycle, claim once per UTC day, miss a day = restart. */
export const STREAK_REWARDS = [0.0002, 0.0003, 0.0005, 0.0007, 0.001, 0.0015, 0.003] as const;
/** Given last claim date (YYYY-MM-DD UTC) and current streak length, the
 *  streak length a claim today would reach; 0 = already claimed today. */
export function streakNext(lastClaimDay: string | null, streak: number, today: string): number {
  if (lastClaimDay === today) return 0;
  const yesterday = new Date(Date.parse(today + "T00:00:00Z") - 86_400_000).toISOString().slice(0, 10);
  if (lastClaimDay === yesterday && streak >= 1) return streak >= 7 ? 1 : streak + 1;
  return 1;
}
export const streakReward = (day: number): number => STREAK_REWARDS[Math.min(Math.max(day, 1), 7) - 1]!;

/** Small ad milestone on top of the 1000-ad one: every 100 click-verified
 *  ads pay 0.005 GRAM (0.00005/ad — sustainable), repeatable. */
export const AD_MILESTONE100_ADS = 100;
export const AD_MILESTONE100_GRAM = 0.005;
export const milestone100Progress = (clickedAds: number): number =>
  ((Math.trunc(clickedAds) % AD_MILESTONE100_ADS) + AD_MILESTONE100_ADS) % AD_MILESTONE100_ADS;
/** Extra GRAM due when the lifetime clicked-ad counter reaches `total`. */
export function adMilestoneReward(total: number): number {
  let r = 0;
  if (total > 0 && total % AD_MILESTONE_ADS === 0) r += AD_MILESTONE_GRAM;
  if (total > 0 && total % AD_MILESTONE100_ADS === 0) r += AD_MILESTONE100_GRAM;
  return round(r);
}
