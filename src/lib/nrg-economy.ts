// Pure economy rules for the NOT mining app (nrg_* tables): mining servers,
// activation, ads/tasks, the internal payout pool and the two biweekly
// contests. Shared by UI and server. NOT is the only coin.

/** Approx NOT per 1 native TON coin (NOT ~$0.000223, native ~$1.60, 2026-12-17).
 *  Only for converting NOT prices to native-coin wallet payments. */
export const NOT_PER_NATIVE = 7200;
/** Round a NOT amount to 6 decimal places (the balance precision). */
export const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** One-time NOT activation fee; mining/earning starts after it is paid. */
export const VERIFY_FEE_GRAM = 0.05; // Hamza 2026-12-16: verification fee gate before earning. Applies to ALL users incl. old unpaid (no grandfathering).
export const VERIFY_FEE_NOT = VERIFY_FEE_GRAM * NOT_PER_NATIVE;
/** Withdrawals have no minimum: any positive amount up to the balance. */
/** Auto-send ceiling (Hamza 2026-12-19): withdrawals up to and including
 *  0.05 GRAM equivalent auto-send. At the existing internal rate
 *  NOT_PER_NATIVE = 7,200 NOT/GRAM that threshold is exactly
 *  0.05 x 7,200 = 360 NOT. A withdrawal of <= 360 NOT must NOT queue or
 *  hold for caps (account/wallet/global), fraud/consecutive/freeze review,
 *  pool, or payout-wallet reserve — in new withdrawals and every
 *  drain/retry path, incl. pre-existing pending rows carrying legacy hold
 *  markers. Only amounts ABOVE 360 NOT (> 0.05 GRAM equivalent) go to
 *  owner/admin review in /101 and never auto-send. The max-2-per-24h rule
 *  and ambiguous-broadcast (double-pay) protection still apply at every
 *  amount, as does the physical payout-wallet NOT/gas balance. */
export const AUTO_WITHDRAWAL_MAX_GRAM = 0.05;
export const AUTO_WITHDRAWAL_MAX_NOT = AUTO_WITHDRAWAL_MAX_GRAM * NOT_PER_NATIVE; // 360 NOT
/** Legacy name kept for importers; it is now the INCLUSIVE auto-send max. */
export const AUTO_SEND_THRESHOLD_NOT = AUTO_WITHDRAWAL_MAX_NOT;
export const isAutoSendWithdrawal = (amount: number) =>
  Number.isFinite(amount) && amount > 0 && amount <= AUTO_WITHDRAWAL_MAX_NOT;
export const isAdminReviewWithdrawal = (amount: number) =>
  Number.isFinite(amount) && amount > AUTO_WITHDRAWAL_MAX_NOT;
export const ADMIN_REVIEW_REASON_AR = "مراجعة مالك/أدمن: السحب أكثر من 360 NOT (أكثر من 0.05 GRAM) — لا يُرسل تلقائيًا";
export const ADMIN_REVIEW_HOLD_REASON =
  "held: owner/admin review required for withdrawal > 360 NOT (> 0.05 GRAM equivalent at 7200 NOT/GRAM; approve/send or reject in /101)";
/** Consecutive-withdrawal marker (Hamza 2026-12-18). Superseded as a hold
 *  for <= 360 NOT by the 2026-12-19 auto-send ceiling above: a second
 *  in-ceiling withdrawal within 24h still auto-sends (max-2 rule applies).
 *  Kept only as audit context for above-ceiling review rows. */
export const CONSECUTIVE_WITHDRAWAL_WINDOW_MS = 86_400_000; // 24h
export const CONSECUTIVE_REVIEW_REASON_AR = "مراجعة مالك/أدمن: سحب تاني ورا اللي قبله خلال 24 ساعة — لا يُرسل تلقائيًا";
export const CONSECUTIVE_REVIEW_HOLD_REASON =
  "held: owner/admin review required for consecutive withdrawal within 24h of the previous one (approve/send or reject in /101)";
export function isConsecutiveWithdrawal(previousCreatedAt: string | number | Date, currentCreatedAt: string | number | Date): boolean {
  const prev = new Date(previousCreatedAt).getTime();
  const cur = new Date(currentCreatedAt).getTime();
  return Number.isFinite(prev) && Number.isFinite(cur) && cur >= prev && cur - prev < CONSECUTIVE_WITHDRAWAL_WINDOW_MS;
}
/** Repeated just-under-threshold splitting freeze (Hamza 2026-12-18: one
 *  user withdrew 19 NOT four times back-to-back to dodge the 20 NOT review
 *  gate). Three withdrawals of 18–<20 NOT inside 24 hours freeze the account
 *  temporarily: earning and withdrawals stop, pending rows are held, and the
 *  only way back is buying the verification character for exactly 2 GRAM
 *  (pay kind K, grants PIXEL). A qualifying purchase after the trigger
 *  unfreezes; withdrawals before that purchase no longer count, so a fresh
 *  repeat after unfreezing freezes again and needs a new purchase. The
 *  freeze never blocks a <= 360 NOT withdrawal (2026-12-19 ceiling); it
 *  still gates earning and above-ceiling withdrawals. */
export const CHARACTER_VERIFY_GRAM = 2;
export const CHARACTER_VERIFY_NOT = CHARACTER_VERIFY_GRAM * NOT_PER_NATIVE;
export const CHARACTER_VERIFY_TIER = 3; // PIXEL
export const FREEZE_NEAR_THRESHOLD_MIN_NOT = 18;
/** Emergency tightening (2026-12-19, after 19 NOT x5 splitting): the SECOND
 *  near-threshold withdrawal in 24h already freezes, not the third. */
export const FREEZE_NEAR_THRESHOLD_COUNT = 2;
/** Splitting freeze: 3+ sub-threshold withdrawals in 24h summing to at
 *  least the 20 NOT review threshold (e.g. 7+7+7) freeze too, as do 5+
 *  withdrawal requests of any size in 24h (repeat/gas-drain probing). */
export const FREEZE_SPLIT_COUNT = 3;
export const FREEZE_NEAR_THRESHOLD_MAX_NOT = 20; // legacy exclusive band top
export const FREEZE_SPLIT_TOTAL_NOT = FREEZE_NEAR_THRESHOLD_MAX_NOT;
export const FREEZE_REPEAT_COUNT = 5;
export const FREEZE_WINDOW_MS = 86_400_000; // 24h
export const FREEZE_REASON_AR =
  "حسابك متوقف مؤقتًا للكسب والسحوبات الكبيرة بسبب سحوبات متكررة قريبة من حد 20 NOT القديم. السحب حتى 360 NOT بيتبعت تلقائيًا. اشتري شخصية التحقق بـ2 GRAM لفك التوقف.";
export const FREEZE_HOLD_REASON =
  "held: account frozen for repeated near-threshold withdrawals; buy the 2 GRAM verification character to unfreeze";
export type FreezeState = {
  frozen: boolean;
  count: number;
  totalNot: number;
  triggerAt: string | null;
  requiredGram: number;
};
export function repeatedNearThresholdFreeze(
  withdrawals: Array<{ amount: number; status?: string | null; created_at: string }>,
  characterVerifyPayments: Array<{ amount: number; created_at: string }> = [],
): FreezeState {
  const lastVerifyMs = Math.max(
    0,
    ...characterVerifyPayments
      .filter((p) => Number(p.amount) >= CHARACTER_VERIFY_NOT)
      .map((p) => new Date(p.created_at).getTime())
      .filter(Number.isFinite),
  );
  const all = withdrawals
    .filter((w) => {
      const amount = Number(w.amount);
      const at = new Date(w.created_at).getTime();
      return Number.isFinite(at) && at > lastVerifyMs && amount > 0
        && ["pending", "processing", "paid"].includes(String(w.status ?? "paid"));
    })
    .map((w) => ({ amount: Number(w.amount), at: new Date(w.created_at).getTime() }))
    .sort((a, b) => a.at - b.at);
  const rows = all.filter((r) => r.amount >= FREEZE_NEAR_THRESHOLD_MIN_NOT && r.amount < FREEZE_NEAR_THRESHOLD_MAX_NOT);
  const frozen = (window: typeof all, triggerIdx: number): FreezeState => ({
    frozen: true,
    count: window.length,
    totalNot: round(window.reduce((a, r) => a + r.amount, 0)),
    triggerAt: new Date(window[Math.min(triggerIdx, window.length - 1)]!.at).toISOString(),
    requiredGram: CHARACTER_VERIFY_GRAM,
  });
  for (let i = 0; i < all.length; i++) {
    const window = all.filter((r) => r.at >= all[i]!.at && r.at - all[i]!.at < FREEZE_WINDOW_MS);
    const near = window.filter((r) => r.amount >= FREEZE_NEAR_THRESHOLD_MIN_NOT && r.amount < FREEZE_NEAR_THRESHOLD_MAX_NOT);
    if (near.length >= FREEZE_NEAR_THRESHOLD_COUNT) return frozen(near, FREEZE_NEAR_THRESHOLD_COUNT - 1);
    const sub = window.filter((r) => r.amount < FREEZE_NEAR_THRESHOLD_MAX_NOT);
    if (sub.length >= FREEZE_SPLIT_COUNT
      && sub.reduce((a, r) => a + r.amount, 0) >= FREEZE_SPLIT_TOTAL_NOT)
      return frozen(sub, FREEZE_SPLIT_COUNT - 1);
    if (window.length >= FREEZE_REPEAT_COUNT) return frozen(window, FREEZE_REPEAT_COUNT - 1);
  }
  return { frozen: false, count: rows.length, totalNot: round(rows.reduce((a, r) => a + r.amount, 0)), triggerAt: null, requiredGram: CHARACTER_VERIFY_GRAM };
}
/** Hamza rule (2026-12-19): max 2 withdrawals per user per rolling 24h,
 *  counting sent (paid) + queued (pending) + processing. Rejected rows do
 *  not count. A third request is blocked at creation (no debit); a
 *  pre-existing third-or-later row is held for owner/admin review and
 *  never auto-sends. This sits ON TOP of the caps/consecutive/freeze
 *  rules — the second withdrawal in 24h still goes to review. */
export const MAX_WITHDRAWALS_PER_24H = 2;
export const WITHDRAWAL_COUNT_WINDOW_MS = 86_400_000; // rolling 24h
export const WITHDRAWAL_COUNTED_STATUSES = ["paid", "pending", "processing"] as const;
export const MAX_WITHDRAWALS_REASON_AR =
  "وصلت لحد السحب: مرتين كل 24 ساعة بس. استنى لحد ما يعدي 24 ساعة على أول سحب.";
export const MAX_WITHDRAWALS_HOLD_REASON =
  "held: owner/admin review required — over the max 2 withdrawals per user per 24h (sent+queued+processing); approve/send or reject in /101";
/** Counted withdrawals in (anchor-24h, anchor]. */
export function withdrawalsInWindow(
  rows: Array<{ status?: string | null; created_at: string }>,
  anchorMs: number,
): number {
  return rows.filter((r) => {
    const at = new Date(r.created_at).getTime();
    return Number.isFinite(at)
      && at > anchorMs - WITHDRAWAL_COUNT_WINDOW_MS && at <= anchorMs
      && (WITHDRAWAL_COUNTED_STATUSES as readonly string[]).includes(String(r.status ?? ""));
  }).length;
}

export type WithdrawalPayoutGate = "send" | "admin-review" | "invalid-amount";
/** Central payout gate. `ownerOverride` is only an explicit owner action in
 *  /101 after review — automatic paths (new withdrawal, wallet retry,
 *  health drain, keyed retry) must never pass it. */
export function withdrawalPayoutGate(amount: number, ownerOverride = false, consecutive = false): WithdrawalPayoutGate {
  void consecutive; // audit context only; never holds an in-ceiling send
  if (!Number.isFinite(amount) || amount <= 0) return "invalid-amount";
  if (ownerOverride || isAutoSendWithdrawal(amount)) return "send";
  return "admin-review";
}
/** Former emergency drain caps (global/account/wallet, pool, reserve,
 *  dust minimum, multi-account) are REMOVED as holds (2026-12-19): an
 *  in-ceiling (<= 360 NOT) withdrawal auto-sends regardless of every one
 *  of them, and an above-ceiling withdrawal goes to owner/admin review
 *  instead of auto-sending inside caps. The input shape is kept so callers
 *  and tests can prove the totals are ignored. */
export type AutoPayoutCapInput = {
  amount: number;
  global24hNot: number;
  account24hNot: number;
  wallet24hNot: number;
  walletAccounts24h: number;
  poolAvailableNot: number;
  caps?: { global: number; account: number; wallet: number };
};
export type AutoPayoutCapDecision = { allowed: boolean; reason: string | null };
/** Pure auto-send decision: <= 360 NOT always allowed (caps/fraud/reserve/
 *  global/pool/dust/multi-account ignored); > 360 NOT always review. */
export function autoPayoutCapDecision(i: AutoPayoutCapInput): AutoPayoutCapDecision {
  if (!Number.isFinite(i.amount) || i.amount <= 0) return { allowed: false, reason: "invalid amount" };
  if (isAutoSendWithdrawal(i.amount)) return { allowed: true, reason: null };
  return { allowed: false, reason: ADMIN_REVIEW_HOLD_REASON };
}
/** Ad watching is unlimited: no daily cap and no gap between rewarded ads. */
/** Flat NOT reward for completing one task (nrg_tasks.reward_energy is legacy, unused). */
export const TASK_REWARD_NOT = 0.5;
/** Flat NOT reward paid to the inviter for each invited friend. */
export const INVITE_REWARD_NOT = 1;

/** 7-day referral offer (Hamza 2026-12-15 21:18 Cairo -> Dec 22 21:18 Cairo).
 *  Cumulative milestones per 100 verified referrals (invitee paid the
 *  verification fee inside the window): 10 -> 0.10, 20 -> 0.25, 50 -> 0.6,
 *  100 -> 1.5. NO stacking («مفيش تجميع»): the user claims ONE tier with the
 *  claim button (or waits for a higher tier); claiming credits that tier
 *  only and resets the offer referral count to 0 for a new cycle. */
export const OFFER_START = "2026-12-16T00:30:00.000Z";
export const OFFER_END = "2026-12-23T00:30:00.000Z";
export const OFFER_TIERS = [
  { at: 10, total: 5 },
  { at: 20, total: 12 },
  { at: 50, total: 35 },
  { at: 100, total: 80 },
] as const;
export const offerActive = (now = Date.now()) =>
  now >= Date.parse(OFFER_START) && now < Date.parse(OFFER_END);
/** Highest tier claimable at n verified referrals since last claim, or null. */
export function offerClaimTier(n: number): { at: number; not: number } | null {
  if (n >= 100) return { at: 100, not: 80 };
  if (n >= 50) return { at: 50, not: 35 };
  if (n >= 20) return { at: 20, not: 12 };
  if (n >= 10) return { at: 10, not: 5 };
  return null;
}
/** Price of listing your own task for 24 hours, in NOT. */
export const TASK_LISTING_NOT = 3000;

/** Accounting share for admin /101 + contest prizes only. NOT a payout
 *  gate: withdrawals never wait for logged profit (Hamza 2026-12-16). */
export const POOL_SHARE = 0.1;
/** Contest prize cap per contest per 14-day cycle, in NOT. */
export const CONTEST_PRIZE_CAP_NOT = 10_000;
export const CONTEST_DAYS = 14;
/** Top-10 split of a contest prize pool (percent, sums to 100). */
export const CONTEST_SPLIT = [40, 25, 15, 10, 5, 2, 1, 1, 0.5, 0.5] as const;
/** Ad milestone: every 1000 click-verified ads pay 50 NOT, repeatable.
 *  Sponsored ad tasks additionally pay TASK_REWARD_NOT each, like normal
 *  tasks. (The every-10-ads chest was cancelled 2026-12-15 — «هنخسر».) */
export const AD_MILESTONE_ADS = 1000;
export const AD_MILESTONE_NOT = 50;
export const milestoneProgress = (clickedAds: number): number =>
  ((Math.trunc(clickedAds) % AD_MILESTONE_ADS) + AD_MILESTONE_ADS) % AD_MILESTONE_ADS;

export type ServerTier = { id: string; name: string; figure: string; series: string; set: string; color: string; priceNot: number; priceGram: number; ratePerHour: number; storageHours: number };
/** Mining figures ARE the power tiers (FIGGO street-poster style, Hamza
 *  2026-12-16): BUBBLE pink, KAI red, VOLT green, PIXEL purple, RIN olive,
 *  ORBIT blue, ONI red, DRIP yellow (+ ONI X / DRIP GOLD top variants).
 *  Tier 0 is free once the 0.05 NOT activation is paid.
 *  Rates rebalanced 2026-12-15 (economics recalculation): every paid tier
 *  pays back in ~21 days of mining (was 4.7-17 days — the big tiers mined
 *  600 NOT/day against a 10%-of-profit payout pool, pure loss). Actual
 *  payouts are gated only by the payout wallet balance. */
export const SERVERS: ServerTier[] = [
  { id: "s0", name: "BUBBLE", figure: "bubble", series: "CANDY", set: "Starter Set", color: "#F2479B", priceNot: 0, priceGram: 0, ratePerHour: 0.1, storageHours: 24 },
  { id: "s1", name: "KAI", figure: "kai", series: "STREET", set: "Starter Set", color: "#F03700", priceNot: 720, priceGram: 0.1, ratePerHour: 0.75, storageHours: 24 },
  { id: "s2", name: "VOLT", figure: "volt", series: "WIRED", set: "Starter Set", color: "#4FB81C", priceNot: 2880, priceGram: 0.4, ratePerHour: 3, storageHours: 36 },
  { id: "s3", name: "PIXEL", figure: "pixel", series: "GLITCH", set: "Street Set", color: "#7A35E0", priceNot: 10800, priceGram: 1.5, ratePerHour: 11.25, storageHours: 48 },
  { id: "s4", name: "RIN", figure: "rin", series: "RAIN", set: "Street Set", color: "#6E8A2C", priceNot: 36000, priceGram: 5, ratePerHour: 37.5, storageHours: 72 },
  { id: "s5", name: "ORBIT", figure: "orbit", series: "ORBIT", set: "Street Set", color: "#1F64E0", priceNot: 86400, priceGram: 12, ratePerHour: 90, storageHours: 72 },
  { id: "s6", name: "ONI", figure: "oni", series: "SPIRIT", set: "Legend Set", color: "#D61F2C", priceNot: 216000, priceGram: 30, ratePerHour: 225, storageHours: 96 },
  { id: "s7", name: "DRIP", figure: "drip", series: "SUNNY", set: "Legend Set", color: "#F2A900", priceNot: 540000, priceGram: 75, ratePerHour: 562.5, storageHours: 120 },
  { id: "s8", name: "ONI X", figure: "oni-x", series: "SPIRIT X", set: "Legend Set", color: "#111111", priceNot: 1296000, priceGram: 180, ratePerHour: 1350, storageHours: 144 },
  { id: "s9", name: "DRIP GOLD", figure: "drip-gold", series: "SUNNY GOLD", set: "Legend Set", color: "#D4A020", priceNot: 3240000, priceGram: 450, ratePerHour: 3375, storageHours: 168 },
];
/** Real power spec, tied to the mining rate: 0.0001 NOT/h = 0.5 GH/s. */
export const serverPowerGh = (t: ServerTier): number => t.ratePerHour * 25;
export function formatPower(t: ServerTier): string {
  const gh = serverPowerGh(t);
  return gh >= 1000 ? `${round(gh / 1000)} TH/s` : `${round(gh)} GH/s`;
}
/** NOT mined in a full day at this tier's rate (storage is >= 24h). */
export const serverDailyNot = (t: ServerTier): number => round(t.ratePerHour * 24);
export const serverTier = (id: string | null | undefined): ServerTier =>
  SERVERS.find((s) => s.id === id) ?? SERVERS[0]!;

/** NOT mined since `fromMs`, capped by the server's storage. */
export function minedNot(tier: ServerTier, fromMs: number, nowMs: number): number {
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

/** Pool gate (emergency 2026-12-19, superseding the 2026-12-16 no-gate
    rule for automatic sends): auto-send stops when pool available after
    reserving pending is negative, or the payout wallet would breach its
    50 NOT reserve. Owner approve/send in /101 bypasses both. */

/** Prize for ONE contest: up to 10,000 NOT, never more than 5% of period
 *  profit — both contests together stay inside the 10% payout share. */
export const contestPrize = (periodProfit: number): number =>
  round(Math.min(CONTEST_PRIZE_CAP_NOT, Math.max(0, periodProfit) * POOL_SHARE / 2));
/** Server-side ad credit cap (UI stays unlimited): no wait/gap between
 *  ads or ad tasks (Hamza 2026-12-17); the hourly cap + click requirement
 *  + withdrawal fraud review are the anti-fraud pace. */
/** Emergency throttle (2026-12-19): `clicked` is client-reported, so the
 *  server cap is the real anti-farm bound. 30/hour (2 min per clicked ad,
 *  generous for a real watch+click+return), 100/day, one credit per 20s
 *  bucket per account (enforced in creditAd). Was 200/hour, no daily cap. */
export const AD_MAX_PER_HOUR = 30;
export const AD_MAX_PER_DAY = 100;
export const AD_MIN_GAP_MS = 20_000;
/** Network fee charged to the pool per actual payout send. A simple TON
    transfer costs ~0.001-0.005 NOT; 0.002 is the realistic reserve. The old
    0.01 exceeded the whole early pool (0.008) and silently blocked sends. */
export const PAYOUT_FEE_NOT = 0; // No withdrawal fee (Hamza 2026-12-16).
/** Liabilities coverage: balances + pending vs pool; alert when uncovered. */
export function liabilitiesState(balances: number, pending: number, poolTotal: number, paidOut: number) {
  const liabilities = round(balances + pending);
  const uncovered = round(Math.max(0, liabilities - Math.max(0, poolTotal - paidOut)));
  return { balances: round(balances), pending: round(pending), liabilities, uncovered, alert: uncovered > 0 };
}

/** NOT for each rank (1-based) from a prize pool; ranks past the split get 0. */
export const contestShare = (prize: number, rank: number): number =>
  round((prize * (CONTEST_SPLIT[rank - 1] ?? 0)) / 100);

/** Paid contest (Hamza 2026-12-17: «اعمل مسابقه ف بوت not بقا وخلي
 *  المكفائه عملات ب عملة not» + «الدخول ب عملات جرام»): entry 0.5 GRAM
 *  on-chain, prize in NOT, marketed "Win up to 1,000,000 NOT". Prize is
 *  NEVER fixed: pool = 70% of entry value at 7200 NOT/GRAM = 2,520 NOT
 *  per paid entry, capped 1,000,000 (100 entries = 50 GRAM in, pool
 *  252,000 NOT, house keeps 30%; cap needs ~397 entrants). Ranked by
 *  click-verified ads in window; top-10 CONTEST_SPLIT.
 *  Window: 2026-12-17 06:00 UTC -> Dec 24 07:00 UTC. */
export const PAID_CONTEST_ENTRY_GRAM = 0.5;
export const PAID_CONTEST_ENTRY_NOT = PAID_CONTEST_ENTRY_GRAM * NOT_PER_NATIVE; // 3600 NOT equiv
export const PAID_CONTEST_POOL_SHARE = 0.7;
export const PAID_CONTEST_CAP_NOT = 1_000_000;
export const PAID_CONTEST_REF = "paidnot";
export const PAID_CONTEST_START = "2026-12-17T06:00:00.000Z";
export const PAID_CONTEST_END = "2026-12-24T07:00:00.000Z";
export const paidContestActive = (now = Date.now()) =>
  now >= Date.parse(PAID_CONTEST_START) && now < Date.parse(PAID_CONTEST_END);
export const paidContestPool = (paidEntrants: number): number =>
  round(Math.min(PAID_CONTEST_CAP_NOT, Math.max(0, Math.trunc(paidEntrants)) * PAID_CONTEST_ENTRY_NOT * PAID_CONTEST_POOL_SHARE)); // 2,520/entry
/** One entry per user: dedupe by tg_id, earliest first. */
export function paidContestEntrants<T extends { tg_id: number | string; created_at?: string }>(rows: T[]): T[] {
  const seen = new Set<number>(); const out: T[] = [];
  for (const r of [...rows].sort((a, b) => String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")))) {
    const id = Number(r.tg_id);
    if (!id || seen.has(id)) continue;
    seen.add(id); out.push(r);
  }
  return out;
}
/** Referral ticket: 1 free ticket per distinct invitee who paid entry. */
export function contestTicketsEarned(inviteePaidIds: Iterable<number | string>, myId: number | string): number {
  const me = Number(myId); const seen = new Set<number>();
  for (const x of inviteePaidIds) { const id = Number(x); if (id && id !== me) seen.add(id); }
  return seen.size;
}
export const contestTicketsAvailable = (earned: number, redeemed: number): number =>
  Math.max(0, Math.trunc(earned) - Math.max(0, Math.trunc(redeemed)));
/** Paid-contest privacy (Hamza 2026-12-17): the public board is anonymous
 *  ranks only — never participant names/photos, scores/earnings, or prize
 *  amounts. The only personal bit kept is which rank is the viewer's own. */
export function paidContestAnonymousBoard(
  board: readonly { tg: number | string }[],
  myTg: number | string,
  limit = 10,
): { rank: number; me: boolean }[] {
  const me = Number(myTg);
  return board.slice(0, Math.max(0, limit)).map((b, i) => ({ rank: i + 1, me: Number(b.tg) === me }));
}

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

/** Figure collection (FIGGO Mine): figures are bought with GRAM only
 *  (free BUBBLE starter once, 0.48 NOT/day — negligible). Boxes NEVER drop
 *  figures (Hamza 2026-12-16: a free figure is a perpetual mining
 *  liability, not a one-time prize) — boxes pay NOT coins only, see
 *  BOX_PRIZES below. Duplicates (from buying) merge 3 -> 1 next tier,
 *  complete sets multiply mining. Figures already dropped by the old
 *  boxes stay owned; no new free figures are issued. */
export const RARITY = ["Common","Common","Common","Rare","Rare","Rare","Epic","Epic","Legend","Legend"] as const;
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

/** NOT box (daily free + ad box): NOT coins only, never figures.
 *  EV 0.438 NOT — see ECONOMICS.md. Daily box is a retention cost with no
 *  ad attached; ad box EV + milestones (0.10/ad) stays under half the
 *  low-end ad revenue (~2.17 NOT/ad at $0.5 CPM, NOT $0.00023). */
export const BOX_PRIZES = [0.1, 0.3, 0.6, 1, 2, 5, 15] as const;
export const BOX_WEIGHTS = [400, 300, 180, 80, 30, 9, 1] as const; // per 1000
export const boxEv = (): number =>
  round(BOX_PRIZES.reduce<number>((a, p, i) => a + p * BOX_WEIGHTS[i]!, 0) / 1000);

/** Luck features (Hamza 2026-12-16): spin wheel, lucky boxes, daily streak,
 *  ad milestones. Amounts are deliberately tiny/sustainable: ad CPM is
 *  ~$0.5-1.5/1000 and NOT ~$0.00023 (2026-12-16), so one ad earns roughly 2-6 NOT; every ad-gated prize below has expected value well under that. */
export const SPIN_PRIZES = [0, 0.3, 0.6, 1.5, 3, 6, 15] as const;
export const SPIN_WEIGHTS = [400, 300, 180, 80, 30, 9, 1] as const; // per 1000, EV=0.477 NOT
export function rollWeighted(weights: readonly number[], rand = Math.random()): number {
  let x = rand * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) { x -= weights[i]!; if (x < 0) return i; }
  return 0;
}
export const rollSpin = (rand = Math.random()): number => rollWeighted(SPIN_WEIGHTS, rand);
export const rollBox = (rand = Math.random()): number => BOX_PRIZES[rollWeighted(BOX_WEIGHTS, rand)]!;
export const spinEv = (): number =>
  round(SPIN_PRIZES.reduce<number>((a, p, i) => a + p * SPIN_WEIGHTS[i]!, 0) / 1000);

/** Lucky box (ad-opened): NOT coins only, never figures. EV 0.645 NOT. */
export type LuckyPrize = { not: number };
export const LUCKY_TABLE: { not: number; weight: number }[] = [
  { not: 0.1, weight: 300 },
  { not: 0.3, weight: 300 },
  { not: 0.6, weight: 200 },
  { not: 1, weight: 120 },
  { not: 2, weight: 55 },
  { not: 5, weight: 20 },
  { not: 15, weight: 5 },
]; // per 1000; EV = 0.645 NOT
export const luckyEv = (): number =>
  round(LUCKY_TABLE.reduce((a, x) => a + x.not * x.weight, 0) / 1000);
export function rollLucky(rand = Math.random()): LuckyPrize {
  const t = LUCKY_TABLE[rollWeighted(LUCKY_TABLE.map((x) => x.weight), rand)]!;
  return { not: t.not };
}

/** Daily streak: 7-day cycle, claim once per UTC day, miss a day = restart. */
export const STREAK_REWARDS = [0.1, 0.15, 0.2, 0.3, 0.4, 0.6, 1.25] as const; // 3 NOT/week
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
 *  ads pay 5 NOT (0.05/ad; with the 1000-ad milestone = 0.10/ad total). */
export const AD_MILESTONE100_ADS = 100;
export const AD_MILESTONE100_NOT = 5;
export const milestone100Progress = (clickedAds: number): number =>
  ((Math.trunc(clickedAds) % AD_MILESTONE100_ADS) + AD_MILESTONE100_ADS) % AD_MILESTONE100_ADS;
/** Extra NOT due when the lifetime clicked-ad counter reaches `total`. */
export function adMilestoneReward(total: number): number {
  let r = 0;
  if (total > 0 && total % AD_MILESTONE_ADS === 0) r += AD_MILESTONE_NOT;
  if (total > 0 && total % AD_MILESTONE100_ADS === 0) r += AD_MILESTONE100_NOT;
  return round(r);
}

/** Paid shop offers (Hamza 2026-12-16 «ضيف عروض شخصيات وصناديق»):
 *  7-day window. Every price is in GRAM (native), paid on-chain; prizes
 *  are NOT. EV is kept well below price (house edge ~40%, packs ~25%)
 *  so the app cannot lose on average: 1 GRAM = 7200 NOT equiv.
 *  - Figures 50% OFF: payback 20 days at offer, 40 days full price
 *    (daily mining = 2.5% of full price in NOT equiv at 7200 NOT/GRAM).
 *  - Starter bundle KAI+VOLT 0.4 GRAM (was 0.5): mines 90 NOT/day.
 *  - Premium box 0.02 GRAM (=144 NOT), EV 91.5 NOT (64% RTP), max 6000.
 *  - Box pack x10 0.18 GRAM (=1296), EV 915 (71% RTP).
 *  - Paid spin 0.01 GRAM (=72), EV 35.8 (50% RTP), max 2000.
 *  - Spin pack x10 0.08 GRAM (=576), EV 358 (62% RTP). */
export const SHOP_OFFER_START = "2026-12-16T19:24:00.000Z";
export const SHOP_OFFER_END = "2026-12-23T19:24:00.000Z";
export const shopOfferActive = (now = Date.now()) =>
  now >= Date.parse(SHOP_OFFER_START) && now < Date.parse(SHOP_OFFER_END);
/** Discounted figure price in GRAM while the offer runs (50% off). */
export const figureOfferGram = (t: ServerTier, now = Date.now()): number =>
  shopOfferActive(now) && t.priceGram > 0 ? round(t.priceGram / 2) : t.priceGram;
export const BUNDLE_TIERS = [1, 2] as const; // KAI + VOLT
export const BUNDLE_GRAM = 0.4;
export const PREMIUM_BOX_GRAM = 0.02;
export const PREMIUM_BOX_PACK_GRAM = 0.18;
export const PREMIUM_BOX_PRIZES = [20, 50, 100, 200, 500, 1500, 6000] as const;
export const PREMIUM_BOX_WEIGHTS = [400, 300, 180, 80, 30, 9, 1] as const;
export const premiumBoxEv = (): number =>
  round(PREMIUM_BOX_PRIZES.reduce<number>((a, x, i) => a + x * PREMIUM_BOX_WEIGHTS[i]!, 0) / 1000);
export const rollPremiumBox = (rand = Math.random()): number =>
  PREMIUM_BOX_PRIZES[rollWeighted(PREMIUM_BOX_WEIGHTS, rand)]!;
export const PAID_SPIN_GRAM = 0.01;
export const PAID_SPIN_PACK_GRAM = 0.08;
export const PAID_SPIN_PRIZES = [0, 20, 40, 100, 240, 600, 2000] as const;
export const PAID_SPIN_WEIGHTS = [400, 300, 180, 80, 30, 9, 1] as const;
export const paidSpinEv = (): number =>
  round(PAID_SPIN_PRIZES.reduce<number>((a, x, i) => a + x * PAID_SPIN_WEIGHTS[i]!, 0) / 1000);
export const rollPaidSpin = (rand = Math.random()): number => rollWeighted(PAID_SPIN_WEIGHTS, rand);
