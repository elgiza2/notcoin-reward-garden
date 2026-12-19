// Every NOT balance change happens here, on the server, against the nrg_*
// tables. NOT mining only: activation, mining servers, ads, tasks, invites,
// contests and withdrawals. The caller is identified by Telegram's signed
// initData, checked with the bot token. (File/function names keep the legacy
// "zro" prefix internally; nothing user-facing uses it.)
import { createServerFn } from "@tanstack/react-start";
import { proofUser, withdrawalProofText } from "./withdrawal-proof";
import { CROSS_PROMO_TASKS, chatMemberFallbackAllowed } from "./cross-promo-tasks";
import {
  FIGURE_SKIN_PRICE_GRAM, FIGURE_SKIN_PRICE_NOT, figureSkinForWeek,
  figureSkinRefSellable, figureSkinWeekFromRef,
} from "./figure-skin";
import {
  AD_MILESTONE_ADS, AD_MILESTONE_NOT, CONTEST_DAYS, milestoneProgress, SERVERS,
  AD_MAX_PER_HOUR, AD_MAX_PER_DAY, AD_MIN_GAP_MS, INVITE_REWARD_NOT,
  ACCOUNT_AUTO_PAYOUT_CAP_24H_NOT, GLOBAL_AUTO_PAYOUT_CAP_24H_NOT, WALLET_AUTO_PAYOUT_CAP_24H_NOT,
  PAYOUT_WALLET_RESERVE_NOT, AUTO_PAYOUT_WINDOW_MS, autoPayoutCapDecision,
  MAX_WITHDRAWALS_PER_24H, MAX_WITHDRAWALS_REASON_AR, MAX_WITHDRAWALS_HOLD_REASON,
  WITHDRAWAL_COUNTED_STATUSES, WITHDRAWAL_COUNT_WINDOW_MS, OFFER_START, OFFER_END, offerActive, offerClaimTier, PAYOUT_FEE_NOT, TASK_LISTING_NOT, TASK_REWARD_NOT, VERIFY_FEE_NOT, contestPrize, contestShare,
  ADMIN_REVIEW_HOLD_REASON, ADMIN_REVIEW_REASON_AR, AUTO_SEND_THRESHOLD_NOT,
  CONSECUTIVE_REVIEW_HOLD_REASON, CONSECUTIVE_REVIEW_REASON_AR, CONSECUTIVE_WITHDRAWAL_WINDOW_MS,
  CHARACTER_VERIFY_GRAM, CHARACTER_VERIFY_NOT, CHARACTER_VERIFY_TIER, FREEZE_HOLD_REASON, FREEZE_REASON_AR, repeatedNearThresholdFreeze, type FreezeState,
  isAdminReviewWithdrawal, isConsecutiveWithdrawal, isStuckProcessing, withdrawalPayoutGate, minedNot, poolState, round, serverTier, collectionRate, PAID_CONTEST_ENTRY_GRAM, PAID_CONTEST_ENTRY_NOT, PAID_CONTEST_REF, PAID_CONTEST_START, PAID_CONTEST_END, paidContestActive, paidContestPool, paidContestEntrants, paidContestAnonymousBoard, contestTicketsEarned, contestTicketsAvailable, setMultiplier, rollBox, MERGE_COST, NOT_PER_NATIVE, SPIN_PRIZES, rollSpin, rollLucky, rollPremiumBox, rollPaidSpin, PAID_SPIN_PRIZES, PREMIUM_BOX_GRAM, PREMIUM_BOX_PACK_GRAM, PAID_SPIN_GRAM, PAID_SPIN_PACK_GRAM, BUNDLE_GRAM, BUNDLE_TIERS, figureOfferGram, shopOfferActive, SHOP_OFFER_END, streakNext, streakReward, milestone100Progress, adMilestoneReward, SERVERS as FIGURES, type PoolState,
} from "./nrg-economy";

/** Test player used only in the browser preview (never in the published app). */
export const PREVIEW_PLAYER_ID = 123456789;
type TgUser = { id: number; username?: string; first_name?: string; photo_url?: string };
type Input = { initData: string };
const v = <T extends object>(i: unknown) => i as Input & T;

async function hmac(key: BufferSource, msg: string) {
  const k = await crypto.subtle.importKey("raw", key as ArrayBuffer, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
}

export async function verifyUser(initData: string): Promise<{ user: TgUser; ref: number | null }> {
  const token = process.env["NRG_BOT_TOKEN"]?.trim();
  if (!initData) {
    // Browser preview only (outside Telegram): a fixed test player, and
    // ONLY with an explicit opt-in secret. A non-production deploy with
    // real DB secrets must never hand every visitor this account (it was
    // also full owner in /101) just because NODE_ENV was not "production".
    if (process.env["NODE_ENV"] !== "production" && process.env["FIGGO_ALLOW_PREVIEW_PLAYER"] === "1")
      return { user: { id: PREVIEW_PLAYER_ID, first_name: "Player" }, ref: null };
    throw new Error("افتح التطبيق من تيليجرام");
  }
  if (!token) throw new Error("bot token missing");
  const params = new URLSearchParams(initData);
  const hash = params.get("hash") ?? "";
  params.delete("hash");
  // Telegram's HMAC check string is ALL received fields except `hash` —
  // `signature` (Ed25519, Bot API 8.0) STAYS IN for the bot-token hash check;
  // it is excluded only in the third-party Ed25519 flow. Deleting it here
  // rejected every real client that sends it ("invalid telegram data"),
  // while Bo (which keeps it) validates fine. Accept the excluded variant
  // too as a fallback: both are HMACs keyed by the bot token over user +
  // auth_date, so neither can be forged without the token.
  const entries = [...params.entries()];
  const checkWith = entries.map(([k, x]) => `${k}=${x}`).sort().join("\n");
  const checkWithout = entries.filter(([k]) => k !== "signature").map(([k, x]) => `${k}=${x}`).sort().join("\n");
  const secret = await hmac(new TextEncoder().encode("WebAppData"), token);
  const hex = async (msg: string) => [...(await hmac(secret, msg))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const sigs = checkWith === checkWithout ? [await hex(checkWith)] : [await hex(checkWith), await hex(checkWithout)];
  // Constant-time compare; replay window 12h (matches the client cache),
  // no future auth_date. Stolen initData is a bearer credential until then.
  const matches = sigs.some((sig) => {
    let diff = sig.length ^ hash.length;
    for (let i = 0; i < Math.max(sig.length, hash.length); i++) diff |= (sig.charCodeAt(i) || 0) ^ (hash.charCodeAt(i) || 0);
    return diff === 0;
  });
  if (!matches) throw new Error("invalid telegram data");
  const authDate = Number(params.get("auth_date") ?? 0);
  const age = Date.now() / 1000 - authDate;
  if (!authDate || age > 43200 || age < -300) throw new Error("session expired");
  const user = JSON.parse(params.get("user") ?? "{}") as TgUser;
  if (!Number.isSafeInteger(user.id) || user.id <= 0) throw new Error("invalid telegram data");
  const sp = params.get("start_param") ?? "";
  const ref = /^ref_?(\d+)$/.test(sp) ? Number(sp.replace(/\D/g, "")) : null;
  return { user, ref: ref && ref !== user.id ? ref : null };
}

export async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

type Row = Record<string, any>;
/** DB column is `gram` (legacy schema); app currency is NOT. Map once here. */
const norm = (r: Row): Row => { if (r) r.not = Number(r.gram ?? r.not ?? 0); return r; };

async function loadUser(initData: string) {
  const { user, ref } = await verifyUser(initData);
  const sb = await db();
  let { data: row } = await sb.from("nrg_users").select("*").eq("tg_id", user.id).maybeSingle();
  if (!row) {
    const ins = await sb.from("nrg_users").insert({
      tg_id: user.id, username: user.username ?? null, first_name: user.first_name ?? null,
      photo_url: user.photo_url ?? null, ref_by: ref,
    }).select("*").single();
    if (ins.error) { // parallel first-open race: row may now exist
      const again = await sb.from("nrg_users").select("*").eq("tg_id", user.id).maybeSingle();
      if (!again.data) throw new Error(ins.error.message);
      row = again.data;
    } else {
      row = ins.data;
      // Referral reward paid only when invitee pays verification (payConfirm V).
    }
  }
  // Verification = paid 0.05 GRAM fee ONLY, for everyone incl. old users
  // (Hamza 2026-12-16: old unpaid users must see the verify card too).
  // Auto-verified era rows have verified=true but no kind-V payment:
  // reconcile on every load so the card shows and earning stays gated.
  {
    const { data: vpay } = await sb.from("nrg_payments").select("created_at")
      .eq("tg_id", user.id).eq("kind", "V").order("created_at").limit(1).maybeSingle();
    if (row.verified && !vpay) {
      await sb.from("nrg_users").update({ verified: false, verified_at: null, mining_from: null } as any).eq("tg_id", user.id);
      row.verified = false; (row as Row).verified_at = null; (row as Row).mining_from = null;
    } else if (!row.verified && vpay) {
      const at = (vpay as any).created_at ?? new Date().toISOString();
      await sb.from("nrg_users").update({ verified: true, verified_at: at, mining_from: (row as Row).mining_from ?? at } as any).eq("tg_id", user.id);
      row.verified = true; (row as Row).verified_at = at; (row as Row).mining_from = (row as Row).mining_from ?? at;
    }
  }
  const profile: Row = {};
  if (user.username && row.username !== user.username) profile.username = user.username;
  if (user.first_name && row.first_name !== user.first_name) profile.first_name = user.first_name;
  if (user.photo_url && row.photo_url !== user.photo_url) profile.photo_url = user.photo_url;
  if (Object.keys(profile).length) {
    await sb.from("nrg_users").update(profile as any).eq("tg_id", user.id);
    Object.assign(row, profile);
  }
  return { sb, row: norm(row as Row), tg: user.id };
}

/** Writes only if nobody changed the row since we read it (stops double-spend from parallel taps). */
async function save(sb: Awaited<ReturnType<typeof db>>, r: Row, patchIn: Row) {
  const patch: Row = { ...patchIn };
  if ("not" in patch) { patch.gram = patch.not; delete patch.not; }
  const { data, error } = await sb.from("nrg_users").update(patch as any).eq("tg_id", r.tg_id).eq("updated_at", r.updated_at).select("*");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("حاول تاني");
  return norm(data[0] as Row);
}

type Sb = Awaited<ReturnType<typeof db>>;
/** Collection derived from nrg_payments: kind B = box drop, kind P = figure
 *  shop purchase (ref=tier idx), kind M = merge (consumes 3, adds 1 next). */
export async function loadCollection(sb: Sb, tg: number) {
  const { data, error } = await sb.from("nrg_payments").select("kind,ref,memo,created_at")
    .eq("tg_id", tg).in("kind", ["B", "M", "P"])
    .order("created_at", { ascending: true }).limit(10000);
  if (error) throw new Error(error.message);
  const counts = FIGURES.map(() => 0);
  let dailyBox = true; const today = new Date().toISOString().slice(0, 10);
  for (const r of data ?? []) {
    const i = Number(r.ref);
    if ((r.kind === "B" || r.kind === "P") && counts[i] !== undefined) counts[i]++;
    // A merge row only counts if the copies existed at that point in
    // time. Duplicate/racing merge rows (same 3 copies merged twice)
    // are ignored instead of minting extra next-tier figures.
    if (r.kind === "M" && counts[i] !== undefined && counts[i + 1] !== undefined && counts[i]! >= MERGE_COST) { counts[i] -= MERGE_COST; counts[i + 1]++; }
    if (String(r.memo).startsWith("BOX-D-") && String(r.created_at).slice(0, 10) === today) dailyBox = false;
  }
  return { counts: counts.map((n) => Math.max(0, n)), dailyBox, boxes: (data ?? []).filter((r: Row) => r.kind === "B").length };
}

/** What the client sees: blind-box collection + NOT. */
const utcDay = () => new Date().toISOString().slice(0, 10);
/** Luck state from nrg_payments: W = spin, L = lucky box, D = streak claim
 *  (ref = streak length reached). Deterministic memos make daily claims
 *  idempotent even under parallel taps. */
export async function loadLuck(sb: Sb, tg: number) {
  // Daily-spin/streak rows only: a limit over ALL spin rows let >60 ad
  // spins push today's daily row out of the window and re-arm the free spin.
  const { data, error } = await sb.from("nrg_payments").select("kind,ref,memo,created_at")
    .eq("tg_id", tg).or(`memo.like.SPIN-D-${tg}-%,memo.like.STREAK-${tg}-%`)
    .order("created_at", { ascending: false }).limit(60);
  if (error) throw new Error(error.message);
  const today = utcDay();
  let dailySpin = true, lastStreakDay: string | null = null, streak = 0;
  for (const r of data ?? []) {
    const day = String(r.created_at).slice(0, 10);
    if (r.kind === "W" && String(r.memo).startsWith("SPIN-D-") && day === today) dailySpin = false;
    if (r.kind === "D" && !lastStreakDay) { lastStreakDay = day; streak = Number(r.ref) || 0; }
  }
  const next = streakNext(lastStreakDay, streak, today);
  return { dailySpin, streak, streakClaimedToday: next === 0, streakNextDay: next || streak,
    streakReward: next ? streakReward(next) : 0 };
}

/** Freeze state derived from withdrawal history + kind-K character
 *  verification purchases (no schema change). Three 18–<20 NOT withdrawals
 *  in 24h freeze the account until a 2 GRAM character purchase lands. */
export async function loadFreezeState(sb: Sb, tg: number): Promise<FreezeState> {
  const [{ data: outs }, { data: pays }] = await Promise.all([
    (sb.from("nrg_withdrawals") as any).select("amount,status,created_at")
      .eq("tg_id", tg).eq("coin", "not").order("created_at", { ascending: false }).limit(200),
    sb.from("nrg_payments").select("amount,created_at").eq("tg_id", tg).eq("kind", "K")
      .order("created_at", { ascending: false }).limit(20),
  ]);
  return repeatedNearThresholdFreeze(outs ?? [], pays ?? []);
}

/** Tell the frozen user once per freeze trigger (unique ledger memo claim)
 *  to buy the 2 GRAM verification character. Never throws. */
export async function notifyFrozenUser(sb: Sb, tg: number, freeze: FreezeState): Promise<void> {
  if (!freeze.frozen || !freeze.triggerAt) return;
  try {
    const claim = await (sb as any).from("nrg_profit_ledger").insert({
      source: "freeze-notice", amount_gram: 0, tg_id: tg,
      memo: `freeze-notice:${tg}:${freeze.triggerAt}`,
    });
    if (claim.error) return; // already notified for this trigger
    const token = process.env["NRG_BOT_TOKEN"]?.trim();
    if (!token) return;
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: tg, parse_mode: "HTML",
        text: `⛔ <b>Your FIGGO account is temporarily frozen</b>\nRepeated withdrawals close to the 20 NOT limit were detected.\n\nTo complete verification and unfreeze your account, buy the verification character for <b>${CHARACTER_VERIFY_GRAM} GRAM</b> inside the app.`,
        reply_markup: { inline_keyboard: [[{ text: "Open FIGGO Mine", web_app: { url: "https://notcoin-reward-garden.lovable.app" } }]] },
      }),
    });
  } catch (e) { console.error("freeze notice failed", e); }
}

/** Figure Skin Drop entitlements (nrg_figure_skins, figgo-figure-skin.sql).
 *  Cosmetic only — never touches mining rate or balances. Self-heals: a
 *  verified kind-G payment whose grant insert was missed (e.g. SQL applied
 *  after purchase) is granted here on next load. Pre-SQL, returns []. */
export async function loadFigureSkins(sb: Sb, tg: number): Promise<string[]> {
  try {
    const [{ data: owned, error }, { data: pays }] = await Promise.all([
      (sb as any).from("nrg_figure_skins").select("week_key").eq("tg_id", tg).limit(500),
      sb.from("nrg_payments").select("memo,ref").eq("tg_id", tg).eq("kind", "G").limit(500),
    ]);
    if (error) return [];
    const weeks = new Set<string>((owned ?? []).map((r: Row) => String(r.week_key)));
    for (const pay of pays ?? []) {
      const weekKey = figureSkinWeekFromRef(String(pay.ref ?? ""));
      if (!weekKey || weeks.has(weekKey)) continue;
      const ins = await (sb as any).from("nrg_figure_skins").upsert(
        { tg_id: tg, week_key: weekKey, skin_id: figureSkinForWeek(weekKey).id, pay_memo: pay.memo, price_gram: FIGURE_SKIN_PRICE_GRAM },
        { onConflict: "tg_id,week_key", ignoreDuplicates: true });
      if (!ins.error) weeks.add(weekKey);
    }
    return [...weeks].sort();
  } catch { return []; }
}

/** Grant this week's skin after verified on-chain payment (idempotent). */
async function grantFigureSkin(sb: Sb, tg: number, memo: string, ref: string): Promise<void> {
  const weekKey = figureSkinWeekFromRef(ref);
  if (!weekKey) return;
  const { error } = await (sb as any).from("nrg_figure_skins").upsert(
    { tg_id: tg, week_key: weekKey, skin_id: figureSkinForWeek(weekKey).id, pay_memo: memo, price_gram: FIGURE_SKIN_PRICE_GRAM },
    { onConflict: "tg_id,week_key", ignoreDuplicates: true });
  // Pre-SQL the table is missing: loadFigureSkins self-heals after apply.
  if (error) console.error("figure skin grant deferred", error.message);
}

async function dto(sb: Sb, r: Row) {
  const col = await loadCollection(sb, Number(r.tg_id));
  const luck = await loadLuck(sb, Number(r.tg_id));
  const freeze = await loadFreezeState(sb, Number(r.tg_id)).catch(() => null);
  const withdrawalsUsed24h = await countWithdrawals24h(sb, Number(r.tg_id)).catch(() => 0);
  const skinsOwned = await loadFigureSkins(sb, Number(r.tg_id));
  const rate = collectionRate(col.counts);
  const hours = r.verified && r.mining_from ? Math.min(24, Math.max(0, (Date.now() - new Date(r.mining_from).getTime()) / 3_600_000)) : 0;
  return {
    not: Number(r.not ?? r.gram ?? 0),
    verified: r.verified as boolean,
    ads: r.ads_watched as number,
    wallet: (r.wallet_address as string | null) ?? null,
    tgId: Number(r.tg_id),
    server: (r.mining_server as string) ?? "s0",
    collection: col.counts,
    ratePerHour: rate,
    multiplier: setMultiplier(col.counts),
    dailyBox: col.dailyBox,
    boxesOpened: col.boxes,
    mined: round(rate * hours),
    adMilestone: milestoneProgress(Number(r.ads_watched ?? 0)),
    adMilestone100: milestone100Progress(Number(r.ads_watched ?? 0)),
    accountFrozen: !!freeze?.frozen,
    freezeRequiredGram: CHARACTER_VERIFY_GRAM,
    withdrawalsUsed24h,
    withdrawalsLimit24h: MAX_WITHDRAWALS_PER_24H,
    withdrawalsRemaining24h: Math.max(0, MAX_WITHDRAWALS_PER_24H - withdrawalsUsed24h),
    skinsOwned,
    ...luck,
  };
}
export type ZroMe = Awaited<ReturnType<typeof dto>>;

const needVerified = (r: Row) => { if (!r.verified) throw new Error("فعّل حسابك الأول"); };

/** Frozen accounts cannot earn or withdraw until the 2 GRAM verification
 *  character is bought (pay confirm stays open — that is the way out). */
async function needNotFrozen(sb: Sb, r: Row): Promise<void> {
  const freeze = await loadFreezeState(sb, Number(r.tg_id));
  if (freeze.frozen) {
    await notifyFrozenUser(sb, Number(r.tg_id), freeze);
    throw new Error(FREEZE_REASON_AR);
  }
}

// --- Internal payout layer: profit ledger, pool, biweekly contests (nrg_*) ---
// Pool numbers are internal data: server + admin /101 only, never the UI.
/** New nrg_* tables are not in the generated Database type yet. */
const tbl = (sb: Sb, name: string) => (sb as any).from(name);

/** Every real NOT the app earns is profit; 10% of it funds payouts. */
export async function recordProfit(sb: Sb, source: string, amount: number, tg: number | null, memo?: string) {
  if (!(amount > 0)) return;
  const { error } = await tbl(sb, "nrg_profit_ledger").insert({ source, amount_gram: amount, tg_id: tg, memo: memo ?? null });
  if (error && !/duplicate|unique/i.test(error.message)) console.error("profit ledger", error.message);
}

/** Ledger source for network fees spent on payout sends (charged to the
    pool once per actual send, memo `payout-fee:<withdrawal id>`). */
export const PAYOUT_FEE_SOURCE = "payout_fee";
/** Ledger rows that are claims/reservations, never profit. */
export const NON_PROFIT_SOURCES = new Set([
  PAYOUT_FEE_SOURCE, "auto-payout", "ad-credit", "freeze-notice", "proof-posted",
  "invite-reward", "prize-credit", "task-claim",
]);

export async function loadPool(sb: Sb): Promise<PoolState> {
  const [{ data: profit }, { data: outs }] = await Promise.all([
    tbl(sb, "nrg_profit_ledger").select("source,amount_gram").limit(100000),
    sb.from("nrg_withdrawals").select("amount,status,coin").limit(100000),
  ]);
  // Ledger claim/reservation rows are not profit (see NON_PROFIT_SOURCES).
  const total = (profit ?? []).filter((r: Row) => !NON_PROFIT_SOURCES.has(String(r.source)))
    .reduce((a: number, r: Row) => a + Number(r.amount_gram), 0);
  const fees = (profit ?? []).filter((r: Row) => r.source === PAYOUT_FEE_SOURCE)
    .reduce((a: number, r: Row) => a + Number(r.amount_gram), 0);
  const sum = (st: string) => (outs ?? []).filter((w: Row) => w.status === st && w.coin === "not")
    .reduce((a: number, w: Row) => a + Number(w.amount), 0);
  return poolState(total, sum("paid"), sum("pending") + sum("processing"), fees);
}

export type ContestKind = "invites" | "ads";
/** Scores in a window: invites = invitees who PAID verification (kind V)
 *  in window; ads = click-verified views. */
async function contestScores(sb: Sb, kind: ContestKind, starts: string, ends: string) {
  const score = new Map<number, number>();
  if (kind === "invites") {
    const { data: pays } = await sb.from("nrg_payments").select("tg_id")
      .eq("kind", "V").gte("created_at", starts).lt("created_at", ends).limit(100000);
    const ids = [...new Set((pays ?? []).map((r: Row) => Number(r.tg_id)))];
    const { data: users } = ids.length
      ? await sb.from("nrg_users").select("tg_id,ref_by").in("tg_id", ids).not("ref_by", "is", null) : { data: [] };
    for (const u of users ?? []) { const id = Number(u.ref_by); if (id) score.set(id, (score.get(id) ?? 0) + 1); }
    return [...score.entries()].map(([tg, n]) => ({ tg, score: n })).sort((a, b) => b.score - a.score);
  }
  const rows = (await tbl(sb, "nrg_ad_views").select("tg_id").eq("clicked", true).gte("created_at", starts).lt("created_at", ends).limit(100000)).data;
  for (const r of rows ?? []) {
    const id = Number(r.tg_id);
    if (id) score.set(id, (score.get(id) ?? 0) + 1);
  }
  return [...score.entries()].map(([tg, n]) => ({ tg, score: n })).sort((a, b) => b.score - a.score);
}

async function periodProfit(sb: Sb, starts: string, ends: string) {
  const { data } = await tbl(sb, "nrg_profit_ledger").select("source,amount_gram").gte("created_at", starts).lt("created_at", ends).limit(100000);
  return (data ?? []).filter((r: Row) => !NON_PROFIT_SOURCES.has(String(r.source)))
    .reduce((a: number, r: Row) => a + Number(r.amount_gram), 0);
}

/**
 * Idempotent contest cycle: closes ended contests (prize = min(10,000, 10% of
 * period profit), top-10 split credited to NOT balance) and opens the next
 * 14-day pair. Safe to call from the tick endpoint and lazily on page loads.
 */
/** Paid NOT contest: kind C = paid entry 0.5 GRAM (grows pool), kind F =
 *  free referral-ticket entry (entrant only), ref paidnot, one per user. */
async function paidContestBoard(sb: Sb) {
  const { data: pays } = await sb.from("nrg_payments").select("tg_id,created_at,kind")
    .in("kind", ["C", "F"]).eq("ref", PAID_CONTEST_REF).order("created_at", { ascending: true });
  const entrants = paidContestEntrants(pays ?? []);
  const paidCount = paidContestEntrants((pays ?? []).filter((p: Row) => p.kind === "C")).length;
  const ids = new Set(entrants.map((e: Row) => Number(e.tg_id)));
  const { data: ads } = ids.size
    ? await tbl(sb, "nrg_ad_views").select("tg_id").eq("clicked", true)
        .gte("created_at", PAID_CONTEST_START).lt("created_at", PAID_CONTEST_END).limit(100000)
    : { data: [] };
  const score = new Map<number, number>();
  for (const r of ads ?? []) { const id = Number(r.tg_id); if (ids.has(id)) score.set(id, (score.get(id) ?? 0) + 1); }
  const entryAt = new Map(entrants.map((e: Row) => [Number(e.tg_id), String(e.created_at ?? "")]));
  const board = entrants.map((e: Row) => ({ tg: Number(e.tg_id), score: score.get(Number(e.tg_id)) ?? 0 }))
    .sort((a, b) => b.score - a.score || String(entryAt.get(a.tg)).localeCompare(String(entryAt.get(b.tg))));
  return { entrants: entrants.length, pool: paidContestPool(paidCount), board };
}

/** Lazy-close: after window, credit top-10 pool shares to NOT balances.
 *  Idempotent via deterministic marker row kind Z memo PAIDNOT-PRIZE-<tg>
 *  inserted before each credit; pool only, never fixed 1,000,000. */
export async function paidContestTick(sb: Sb) {
  if (Date.now() < Date.parse(PAID_CONTEST_END)) return;
  const { pool, board } = await paidContestBoard(sb);
  if (!(pool > 0)) return;
  for (const [i, w] of board.slice(0, 10).entries()) {
    const amount = contestShare(pool, i + 1);
    if (!(amount > 0)) continue;
    const ins = await sb.from("nrg_payments").insert({
      memo: `PAIDNOT-PRIZE-${w.tg}`, tg_id: w.tg, kind: "Z", ref: String(i + 1), amount: -amount,
    });
    if (ins.error) continue;
    let credited = false;
    for (let attempt = 0; attempt < 5 && !credited; attempt++) {
      const { data: u } = await sb.from("nrg_users").select("gram,updated_at").eq("tg_id", w.tg).maybeSingle();
      if (!u) break;
      const { data: done } = await sb.from("nrg_users")
        .update({ gram: round(Number(u.gram) + amount) } as any)
        .eq("tg_id", w.tg).eq("updated_at", u.updated_at).select("tg_id");
      credited = !!done?.length;
    }
    if (!credited) console.error("paid NOT contest prize credit failed", w.tg, amount);
  }
}

export async function contestsTick(sb: Sb) {
  await paidContestTick(sb).catch((e) => console.error("paid contest tick", e));
  const now = new Date();
  const { data: open } = await tbl(sb, "nrg_contests").select("*").eq("status", "open");
  const kinds: ContestKind[] = ["invites", "ads"];
  for (const kind of kinds) {
    let cur = (open ?? []).find((c: Row) => c.kind === kind);
    if (cur && new Date(cur.ends_at) <= now) {
      // Claim the close first so parallel ticks can't pay twice.
      const { data: claimed } = await tbl(sb, "nrg_contests")
        .update({ status: "closed" }).eq("id", cur.id).eq("status", "open").select("id");
      if (claimed?.length) {
        const prize = contestPrize(await periodProfit(sb, cur.starts_at, cur.ends_at));
        const board = (await contestScores(sb, kind, cur.starts_at, cur.ends_at)).slice(0, 10);
        for (const [i, w] of board.entries()) {
          const amount = contestShare(prize, i + 1);
          if (!(amount > 0)) continue;
          const { error: wErr } = await tbl(sb, "nrg_contest_winners").insert({ contest_id: cur.id, tg_id: w.tg, rank: i + 1, score: w.score, amount_gram: amount });
          if (wErr) continue; // already recorded — never credit twice
          for (let attempt = 0; attempt < 3; attempt++) { // conditional credit, no lost update
            const { data: u } = await sb.from("nrg_users").select("gram").eq("tg_id", w.tg).maybeSingle();
            if (!u) break;
            const { data: done } = await sb.from("nrg_users")
              .update({ gram: round(Number(u.gram) + amount) }).eq("tg_id", w.tg).eq("gram", u.gram).select("tg_id");
            if (done?.length) break;
          }
        }
        await tbl(sb, "nrg_contests").update({ prize_pool_gram: prize }).eq("id", cur.id);
      }
      const starts = new Date(cur.ends_at);
      const ends = new Date(starts.getTime() + CONTEST_DAYS * 86_400_000);
      await tbl(sb, "nrg_contests").insert({ kind, starts_at: starts.toISOString(), ends_at: ends.toISOString(), status: "open" });
      cur = null;
    }
    if (!cur) {
      const { data: again } = await tbl(sb, "nrg_contests").select("id").eq("kind", kind).eq("status", "open").limit(1);
      if (!again?.length) {
        const ends = new Date(now.getTime() + CONTEST_DAYS * 86_400_000);
        await tbl(sb, "nrg_contests").insert({ kind, starts_at: now.toISOString(), ends_at: ends.toISOString(), status: "open" });
      }
    }
  }
}

export const zroMe = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => await (async () => { const u = await loadUser(data.initData); return dto(u.sb, u.row); })());

/** Claims mined NOT from the player's server into their balance. */
export const zroMiningClaim = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    const { sb, row } = await loadUser(data.initData);
    needVerified(row);
    await needNotFrozen(sb, row);
    const col = await loadCollection(sb, Number(row.tg_id));
    const rate = collectionRate(col.counts);
    const hours = row.mining_from ? Math.min(24, Math.max(0, (Date.now() - new Date(row.mining_from).getTime()) / 3_600_000)) : 0;
    const mined = round(rate * hours);
    if (!(mined > 0)) throw new Error("لسه مفيش تعدين يتجمع");
    const saved = await save(sb, row, { not: round(Number(row.not) + mined), mining_from: new Date().toISOString() } as Row);
    return { me: await dto(sb, saved), mined };
  });

/** Called after a rewarded ad finished. `purpose` is credit (watch button) or
 *  task (sponsored task, pays TASK_REWARD_NOT like a normal task); both
 *  count toward the 1000-ad milestone and the ad contest. Unlimited. */
export const zroAd = createServerFn({ method: "POST" }).inputValidator((i: unknown) => v<{ purpose: "credit" | "task"; clicked?: boolean }>(i))
  .handler(async ({ data }) => {
    const { sb, row } = await loadUser(data.initData);
    needVerified(row);
    await needNotFrozen(sb, row);
    if (data.purpose !== "credit" && data.purpose !== "task") throw new Error("إعلان غير معروف");
    const { saved, milestoneNot } = await creditAd(sb, row, data.purpose, data.clicked,
      data.purpose === "task" ? TASK_REWARD_NOT : 0);
    return { ...(await dto(sb, saved)), milestone: milestoneNot > 0, milestoneNot };
  });


/** Shared ad gate + credit. `clicked` is client-reported (AdsGram has no
 *  server callback wired here), so the server-side bounds are the real
 *  anti-farm protection (emergency 2026-12-19): one credit per 20s bucket
 *  per account (unique ledger claim, race-proof), 30/hour, 100/day.
 *  The ad_view row is written BEFORE crediting and removed if a cap
 *  rejects it, so parallel calls count each other instead of all passing
 *  a stale count check. Every ad-gated feature goes through here. */
async function creditAd(sb: Sb, row: Row, purpose: string, clicked?: boolean, extraNot = 0) {
  if (!clicked) throw new Error("اضغط على الإعلان نفسه عشان تاخد المكافأة");
  const bucket = Math.floor(Date.now() / AD_MIN_GAP_MS);
  const claim = await tbl(sb, "nrg_profit_ledger").insert({
    source: "ad-credit", amount_gram: 0, tg_id: row.tg_id,
    memo: `ad-credit:${row.tg_id}:${bucket}`,
  });
  if (claim.error) throw new Error("استنى شوية بين الإعلانات");
  const view = await tbl(sb, "nrg_ad_views")
    .insert({ tg_id: row.tg_id, purpose, clicked: true }).select("id").single();
  const rollback = async () => {
    if (view.data?.id) await tbl(sb, "nrg_ad_views").delete().eq("id", view.data.id);
    await tbl(sb, "nrg_profit_ledger").delete().eq("memo", `ad-credit:${row.tg_id}:${bucket}`);
  };
  if (view.error) { await rollback(); throw new Error("حاول تاني"); }
  const countSince = async (ms: number) => (await tbl(sb, "nrg_ad_views")
    .select("id", { count: "exact", head: true })
    .eq("tg_id", row.tg_id).eq("clicked", true)
    .gte("created_at", new Date(Date.now() - ms).toISOString())).count ?? 0;
  if ((await countSince(3_600_000)) > AD_MAX_PER_HOUR) {
    await rollback();
    throw new Error("وصلت لحد الإعلانات في الساعة، كمل بعدين");
  }
  if ((await countSince(86_400_000)) > AD_MAX_PER_DAY) {
    await rollback();
    throw new Error("وصلت لحد الإعلانات النهاردة، كمل بكرة");
  }
  // Optimistic-concurrency retry: a parallel tap must not eat a watched
  // ad's reward (save throws "try again" and the ad is already consumed).
  let cur = row; let saved: Row | null = null; let total = 0; let milestoneNot = 0;
  for (let attempt = 0; attempt < 4 && !saved; attempt++) {
    total = Number(cur.ads_watched ?? 0) + 1;
    milestoneNot = adMilestoneReward(total);
    const reward = round(extraNot + milestoneNot);
    try {
      saved = await save(sb, cur, {
        not: reward ? round(Number(cur.not) + reward) : Number(cur.not),
        last_ad_at: new Date().toISOString(), ads_watched: total,
      } as Row);
    } catch {
      const { data } = await sb.from("nrg_users").select("*").eq("tg_id", row.tg_id).single();
      if (!data) { await rollback(); throw new Error("حاول تاني"); }
      cur = norm(data as Row);
    }
  }
  if (!saved) { await rollback(); throw new Error("حاول تاني"); }
  return { saved, milestoneNot, total };
}

/** Credit NOT with optimistic-concurrency retries (parallel taps). */
async function creditNot(sb: Sb, row: Row, amount: number): Promise<Row> {
  let cur = row;
  for (let i = 0; i < 4; i++) {
    try { return await save(sb, cur, { not: round(Number(cur.not) + amount) } as Row); }
    catch {
      const { data } = await sb.from("nrg_users").select("*").eq("tg_id", row.tg_id).single();
      if (!data) throw new Error("حاول تاني");
      cur = norm(data as Row); // gram -> not; without this the retry credited NaN
    }
  }
  throw new Error("حاول تاني");
}

export const zroSetWallet = createServerFn({ method: "POST" }).inputValidator((i: unknown) => v<{ wallet: string | null }>(i))
  .handler(async ({ data }) => {
    const { sb, row } = await loadUser(data.initData);
    if (data.wallet && !/^((EQ|UQ|kQ|0Q)[A-Za-z0-9_-]{46}|-?\d+:[0-9a-fA-F]{64})$/.test(data.wallet)) throw new Error("عنوان غير صالح");
    if (data.wallet) { // checksum: a typo'd address must not debit then strand a payout
      try { const { Address } = await import("@ton/core"); Address.parse(data.wallet); }
      catch { throw new Error("عنوان غير صالح"); }
    }
    return dto(sb, await save(sb, row, { wallet_address: data.wallet }));
  });


/** Gather fraud-review facts and run rules (+ optional AI) for a withdrawal. */
async function reviewWithdrawal(sb: Sb, row: Row, amount: number) {
  const { scoreReview, aiReview } = await import("./fraud-review.server");
  const now = Date.now();
  const since = (ms: number) => new Date(now - ms).toISOString();
  const count = async (q: any) => (await q).count ?? 0;
  const { data: invRows } = await sb.from("nrg_users").select("tg_id").eq("ref_by", row.tg_id);
  const invIds = (invRows ?? []).map((r: Row) => Number(r.tg_id));
  const [adsHour, adsDay, sameWallet, invitees, verifiedInvitees, taskClaims, winners, outs, referrer] = await Promise.all([
    count(tbl(sb, "nrg_ad_views").select("id", { count: "exact", head: true }).eq("tg_id", row.tg_id).eq("clicked", true).gte("created_at", since(3_600_000))),
    count(tbl(sb, "nrg_ad_views").select("id", { count: "exact", head: true }).eq("tg_id", row.tg_id).eq("clicked", true).gte("created_at", since(86_400_000))),
    count(sb.from("nrg_users").select("tg_id", { count: "exact", head: true }).eq("wallet_address", row.wallet_address)),
    count(sb.from("nrg_users").select("tg_id", { count: "exact", head: true }).eq("ref_by", row.tg_id)),
    // Distinct invitees: repeat V payments by one invitee must not inflate.
    invIds.length ? sb.from("nrg_payments").select("tg_id").eq("kind", "V").in("tg_id", invIds).limit(10000)
      .then((r: any) => new Set((r.data ?? []).map((x: Row) => Number(x.tg_id))).size) : Promise.resolve(0),
    count(sb.from("nrg_task_claims").select("task_id", { count: "exact", head: true }).eq("tg_id", row.tg_id)),
    tbl(sb, "nrg_contest_winners").select("amount_gram").eq("tg_id", row.tg_id),
    sb.from("nrg_withdrawals").select("amount,status,created_at").eq("tg_id", row.tg_id),
    row.ref_by ? sb.from("nrg_users").select("ref_by").eq("tg_id", row.ref_by).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const facts = {
    amount,
    accountAgeHours: Math.max(0, (now - new Date(row.created_at).getTime()) / 3_600_000),
    adsLastHour: adsHour, adsLastDay: adsDay, adsWatchedTotal: Number(row.ads_watched ?? 0),
    sameWalletAccounts: sameWallet,
    referralLoop: Number((referrer as any).data?.ref_by ?? 0) === Number(row.tg_id),
    invitees, verifiedInvitees, taskClaims,
    contestPrizes: ((winners as any).data ?? []).reduce((a: number, r: Row) => a + Number(r.amount_gram), 0),
    paidWithdrawalsTotal: (outs.data ?? []).filter((o: Row) => o.status === "paid").reduce((a: number, o: Row) => a + Number(o.amount), 0),
    withdrawalsLastDay: (outs.data ?? []).filter((o: Row) => new Date(o.created_at).getTime() > now - 86_400_000).length,
    miningServer: row.mining_server ?? null, balanceBefore: Number(row.not),
  };
  return aiReview(facts, scoreReview(facts));
}

/** Consecutive-withdrawal check (Hamza 2026-12-18): true when this user
 *  already requested another withdrawal (pending/processing/paid — not
 *  rejected) within 24h before this row. The second back-to-back request
 *  goes to owner/admin review and never auto-sends, even under 20 NOT.
 *  Rows are already inserted before this runs, so parallel requests still
 *  order correctly: the later row sees the earlier one as previous. */
export async function isConsecutiveWithdrawalRow(
  sb: Sb, w: { id: string; tg_id?: number | null; created_at?: string | null },
): Promise<boolean> {
  if (!w.tg_id) return false;
  let createdAt = w.created_at ?? null;
  if (!createdAt) {
    const { data: cur } = await (sb.from("nrg_withdrawals") as any)
      .select("created_at").eq("id", w.id).maybeSingle();
    createdAt = cur?.created_at ?? new Date().toISOString();
  }
  const curMs = new Date(createdAt!).getTime();
  const { data: prev } = await (sb.from("nrg_withdrawals") as any)
    .select("id,created_at,status")
    .eq("coin", "not").eq("tg_id", w.tg_id).neq("id", w.id)
    .in("status", ["pending", "processing", "paid"])
    .gt("created_at", new Date(curMs - CONSECUTIVE_WITHDRAWAL_WINDOW_MS).toISOString())
    .lte("created_at", new Date(curMs).toISOString())
    .order("created_at", { ascending: false }).limit(5);
  return (prev ?? []).some((r: Row) =>
    // Same-timestamp tie-break by id so exactly one of a simultaneous pair
    // is the "first" and the other is the consecutive one.
    (new Date(r.created_at).getTime() < curMs || String(r.id) < String(w.id))
    && isConsecutiveWithdrawal(r.created_at, createdAt!));
}

/** Counted withdrawals (paid+pending+processing) in the rolling 24h
 *  ending at `anchorMs` (default now). Rejected rows never count. */
export async function countWithdrawals24h(sb: Sb, tg: number, anchorMs = Date.now()): Promise<number> {
  const { count, error } = await (sb.from("nrg_withdrawals") as any)
    .select("id", { count: "exact", head: true })
    .eq("coin", "not").eq("tg_id", tg)
    .in("status", [...WITHDRAWAL_COUNTED_STATUSES])
    .gt("created_at", new Date(anchorMs - WITHDRAWAL_COUNT_WINDOW_MS).toISOString())
    .lte("created_at", new Date(anchorMs).toISOString());
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** True when this row is the third-or-later counted withdrawal in the
 *  24h before it (pre-existing rows included). Same-timestamp rows order
 *  by id so exactly the first two count as within the limit. */
export async function isOverWithdrawalLimitRow(
  sb: Sb, w: { id: string; tg_id?: number | null; created_at?: string | null },
): Promise<boolean> {
  if (!w.tg_id) return false;
  let createdAt = w.created_at ?? null;
  if (!createdAt) {
    const { data: cur } = await (sb.from("nrg_withdrawals") as any)
      .select("created_at").eq("id", w.id).maybeSingle();
    createdAt = cur?.created_at ?? new Date().toISOString();
  }
  const curMs = new Date(createdAt!).getTime();
  const { data: prev } = await (sb.from("nrg_withdrawals") as any)
    .select("id,created_at,status")
    .eq("coin", "not").eq("tg_id", w.tg_id).neq("id", w.id)
    .in("status", [...WITHDRAWAL_COUNTED_STATUSES])
    .gt("created_at", new Date(curMs - WITHDRAWAL_COUNT_WINDOW_MS).toISOString())
    .lte("created_at", new Date(curMs).toISOString())
    .order("created_at", { ascending: false }).limit(10);
  const prior = (prev ?? []).filter((r: Row) =>
    new Date(r.created_at).getTime() < curMs || String(r.id) < String(w.id)).length;
  return prior >= MAX_WITHDRAWALS_PER_24H;
}

/** NOT withdrawals, no minimum. Under 20 NOT auto-pays on-chain gated ONLY
    by the payout wallet balance; 20 NOT or more is held for owner/admin
    review in /101 and never auto-sends. On send failure an under-20 row
    stays pending for drain/retry. No pool/profit gate. Pool numbers never
    leak to the UI. */
export const zroWithdraw = createServerFn({ method: "POST" }).inputValidator((i: unknown) => v<{ amount: number }>(i))
  .handler(async ({ data }) => {
    const { sb, row } = await loadUser(data.initData);
    needVerified(row);
    await needNotFrozen(sb, row);
    if (!row.wallet_address) throw new Error("اربط محفظتك الأول");
    const amount = round(Number(data.amount));
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("اكتب مبلغ صحيح");
    if (Number(row.not) < amount) throw new Error("رصيدك مش كفاية");
    // Hamza rule: max 2 withdrawals/user/rolling-24h (paid+pending+
    // processing). The third is blocked before any debit.
    if ((await countWithdrawals24h(sb, Number(row.tg_id))) >= MAX_WITHDRAWALS_PER_24H)
      throw new Error(MAX_WITHDRAWALS_REASON_AR);
    const saved = await save(sb, row, { not: round(Number(row.not) - amount) });
    // Re-check after the optimistic debit (which serializes parallel
    // requests on the user row): a race that slipped a row in between
    // refunds instead of creating a third withdrawal.
    if ((await countWithdrawals24h(sb, Number(row.tg_id)).catch(() => 0)) >= MAX_WITHDRAWALS_PER_24H) {
      await creditNot(sb, saved, amount).catch((e) => console.error("withdraw limit refund failed", e));
      throw new Error(MAX_WITHDRAWALS_REASON_AR);
    }
    const w = await sb.from("nrg_withdrawals")
      .insert({ tg_id: row.tg_id, coin: "not", amount, address: row.wallet_address, status: "pending" })
      .select("id").single();
    if (w.error) { // never keep the debit without a withdrawal row
      await creditNot(sb, saved, amount).catch((e) => console.error("withdraw refund failed", e));
      // DB trigger (figgo-security-hardening.sql) enforces the same max-2 rule.
      throw new Error(/max 2 withdrawals/i.test(w.error.message) ? MAX_WITHDRAWALS_REASON_AR : w.error.message);
    }
    // Anti-scam review is audit/context. Under 20 NOT is auto-accepted
    // UNLESS it is a consecutive second request within 24h (Hamza
    // 2026-12-18); 20+ is always an owner/admin hold regardless.
    const consecutive = await isConsecutiveWithdrawalRow(sb, { id: w.data.id, tg_id: row.tg_id }).catch(() => false);
    let review = { score: 0, reasons: [] as string[], verdict: "approve" };
    try { review = await reviewWithdrawal(sb, row, amount); }
    catch (e) { console.error("withdrawal review failed, row stays pending", e); }
    // Emergency (2026-12-19): a fraud-review hold now actually holds, even
    // under 20 NOT. It used to be audit-only while the send went out.
    const fraudHold = review.verdict === "hold";
    const adminReview = isAdminReviewWithdrawal(amount) || consecutive || fraudHold;
    const reviewReasonAr = isAdminReviewWithdrawal(amount) ? ADMIN_REVIEW_REASON_AR
      : consecutive ? CONSECUTIVE_REVIEW_REASON_AR
      : "مراجعة مالك/أدمن: اشتباه احتيال — لا يُرسل تلقائيًا";
    const holdReason = isAdminReviewWithdrawal(amount) ? ADMIN_REVIEW_HOLD_REASON
      : consecutive ? CONSECUTIVE_REVIEW_HOLD_REASON
      : FRAUD_HOLD_REASON;
    const reasons = adminReview ? [reviewReasonAr, ...review.reasons] : review.reasons;
    await sb.from("nrg_withdrawals").update({
      risk_score: review.score, risk_reasons: reasons.join(" · ") || null,
      review_verdict: adminReview ? "hold" : "approve",
      ...(adminReview ? { payout_error: holdReason } : {}),
    } as any).eq("id", w.data.id);
    // Central gate: under 20 sends (wallet-balance gate only); 20+ is held
    // and logged, never broadcast. Every skip reason is recorded.
    let paid = false;
    let skipped: string | undefined;
    try {
      ({ paid, skipped } = await tryAutoPayout(sb, {
        id: w.data.id, tg_id: row.tg_id, address: row.wallet_address, amount,
        review_verdict: adminReview ? "hold" : "approve", risk_score: review.score,
      }));
    } catch (e) {
      console.error("auto payout attempt failed, row stays pending", e);
      await logPayoutSkip(sb, w.data.id, `auto payout error: ${e instanceof Error ? e.message : String(e)}`);
    }
    const held = adminReview || (!paid && (skipped ?? "").startsWith("held:"));
    if (held) {
      await notifyOwners(
        `🛑 <b>FIGGO withdrawal needs admin review</b>\n` +
        `<b>${amount} NOT</b> (${isAdminReviewWithdrawal(amount) ? "20+ never auto-sends" : skipped ?? "consecutive/fraud hold"})\n` +
        `👤 ${row.username ? "@" + row.username : row.tg_id} · id <code>${w.data.id}</code>\n` +
        `Approve/send or reject in /101.`,
      );
    }
    return {
      ...(await dto(sb, saved)), withdrawPaid: paid,
      withdrawStatus: paid ? "paid" : held ? "review" : "processing",
    };
  });

/** Permanent-until-owner hold markers (payout_error prefixes). Cap/pool
 *  holds are re-evaluated on each drain; these are not. */
export const FRAUD_HOLD_REASON =
  "held: owner/admin review required — fraud review hold (approve/send or reject in /101)";
export const AMBIGUOUS_HOLD_REASON =
  "held: ambiguous broadcast — the payout may already be on-chain; verify on-chain before any retry (owner approve/send or reject in /101)";
export const isPermanentHold = (payoutError: string | null | undefined): boolean =>
  String(payoutError ?? "").startsWith("held: owner/admin review required — fraud")
  || String(payoutError ?? "").startsWith("held: ambiguous broadcast");

/** Record why a payout was NOT sent (admin-only payout_error, never UI). */
export async function logPayoutSkip(sb: Sb, id: string, reason: string) {
  const { error } = await sb.from("nrg_withdrawals")
    .update({ payout_error: reason.slice(0, 500) } as any).eq("id", id).eq("status", "pending");
  if (error) console.error("payout skip log failed", error.message);
}

/** A stuck processing row may already have broadcast (crash after send,
 *  before marking paid). Auto-resending it is a double-pay, so recovery
 *  parks it as an ambiguous-broadcast hold for owner verification in
 *  /101 instead of returning it to the auto-send queue. The update is
 *  conditional on the exact claim marker read, so a fresh sender's row
 *  (new marker) can never be stolen by a stale reader. */
export async function recoverStuckPayout(sb: Sb, w: Row): Promise<boolean> {
  if (!isStuckProcessing(w)) return false;
  let q = sb.from("nrg_withdrawals")
    .update({ status: "pending", review_verdict: "hold",
      payout_error: `${AMBIGUOUS_HOLD_REASON} (stuck processing, was: ${w.payout_error ?? "no marker"})` } as any)
    .eq("id", w.id).eq("status", "processing");
  q = w.payout_error ? (q as any).eq("payout_error", w.payout_error) : (q as any).is("payout_error", null);
  const { data } = await q.select("id");
  return !!data?.length;
}

/** Claim + send one pending withdrawal on-chain. On failure it returns to
    pending with payout_error recorded (visible in /101) so the cause is
    never silent. Returns true only when actually paid. */
// Strictly sequential payout queue (2026-12-15: 7 rows processing in
// parallel, each grinding providers for minutes). One send at a time per
// instance via this promise chain; across instances the DB guard in
// attemptAutoPayoutInner skips while another fresh send is in flight.
let payoutQueue: Promise<unknown> = Promise.resolve();
export function attemptAutoPayout(
  sb: Sb, id: string, address: string, amount: number, tg?: number | null,
  opts: { reserveNot?: number } = {},
): Promise<PayoutTry> {
  const run = payoutQueue.then(() => attemptAutoPayoutInner(sb, id, address, amount, tg, opts.reserveNot ?? 0));
  payoutQueue = run.catch(() => undefined);
  return run;
}

async function attemptAutoPayoutInner(sb: Sb, id: string, address: string, amount: number, tg?: number | null, reserveNot = 0): Promise<PayoutTry> {
  // Cross-instance guard: another withdrawal already sending means wait —
  // no parallel broadcasts competing for the same wallet seqno. This used
  // to return silently (paid:false, skipped:null, payout_error:null) and a
  // marker-less/stale processing row blocked every pending withdrawal
  // forever (2026-12-16). Now: recover stale blockers, wait for a fresh
  // sender to finish, and ALWAYS return + log the exact skip reason.
  for (let waited = 0; ; waited += 2_000) {
    const { data: busy } = await (sb.from("nrg_withdrawals") as any)
      .select("id,payout_error,created_at").eq("coin", "not").eq("status", "processing").neq("id", id).limit(5);
    if (!busy?.length) break;
    let fresh = false;
    for (const b of busy) {
      if (isStuckProcessing(b)) await recoverStuckPayout(sb, b);
      else fresh = true;
    }
    if (!fresh) continue; // blockers were stale and recovered; re-check
    if (waited >= 30_000) {
      const reason = `skipped: another payout is still sending (processing row ${busy[0].id}); retry shortly`;
      await logPayoutSkip(sb, id, reason);
      return { paid: false, skipped: reason };
    }
    await new Promise((r) => setTimeout(r, 2_000));
  }
  // Claim carries a timestamp marker so a crashed send can be detected and
  // recovered later instead of sticking in processing forever.
  const claimMarker = `sending since ${new Date().toISOString()}`;
  let claim = await sb.from("nrg_withdrawals")
    .update({ status: "processing", payout_error: claimMarker } as any)
    .eq("id", id).eq("status", "pending").select("id");
  if (claim.error) { // payout_error column missing: plain claim still works
    claim = await sb.from("nrg_withdrawals").update({ status: "processing" })
      .eq("id", id).eq("status", "pending").select("id");
  }
  if (!claim.data?.length) {
    const { data: cur } = await (sb.from("nrg_withdrawals") as any)
      .select("status,payout_error").eq("id", id).maybeSingle();
    const reason = `skipped: could not claim withdrawal (status=${cur?.status ?? "missing"}${claim.error ? `, claim error: ${claim.error.message}` : ""})`;
    if (cur?.status === "pending") await logPayoutSkip(sb, id, reason);
    return { paid: false, skipped: reason };
  }
  // Cross-instance claim race: two instances can both pass the busy check
  // and claim different rows. Re-check after claiming; the higher id
  // releases its claim so exactly one sender proceeds (seqno safety).
  {
    const { data: others } = await (sb.from("nrg_withdrawals") as any)
      .select("id,payout_error,created_at").eq("coin", "not").eq("status", "processing").neq("id", id).limit(5);
    const rival = (others ?? []).find((b: Row) => !isStuckProcessing(b) && String(b.id) < String(id));
    if (rival) {
      await sb.from("nrg_withdrawals")
        .update({ status: "pending", payout_error: `skipped: another payout is sending (processing row ${rival.id}); retry shortly` } as any)
        .eq("id", id).eq("status", "processing").eq("payout_error" as any, claimMarker);
      return { paid: false, skipped: `skipped: another payout is sending (processing row ${rival.id}); retry shortly` };
    }
  }
  try {
    const { sendNotPayout } = await import("./payout.server");
    const txHash = await sendNotPayout(address, amount, reserveNot);
    const done = await sb.from("nrg_withdrawals")
      .update({ status: "paid", tx_hash: txHash, payout_error: null } as any).eq("id", id).eq("status", "processing");
    if (done.error) await sb.from("nrg_withdrawals").update({ status: "paid" }).eq("id", id).eq("status", "processing");
    // Charge this send's network fee to the pool, once (unique memo).
    const fee = await tbl(sb, "nrg_profit_ledger").insert({
      source: PAYOUT_FEE_SOURCE, amount_gram: PAYOUT_FEE_NOT, tg_id: tg ?? null, memo: `payout-fee:${id}`,
    });
    if (fee.error && !/duplicate|unique/i.test(fee.error.message)) console.error("payout fee ledger", fee.error.message);
    await postWithdrawalProof(sb, id, tg ?? null, amount, txHash);
    return { paid: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // Ambiguous broadcast (timeout/network after submission): the transfer
    // may be on-chain. Returning it to the auto queue would double-pay on
    // retry with a fresh seqno, so park it for owner on-chain verification.
    const ambiguous = (e as { ambiguousBroadcast?: boolean })?.ambiguousBroadcast === true
      || /ambiguous broadcast/i.test(msg);
    console.error("auto payout failed, back to pending", msg);
    const marker = ambiguous ? `${AMBIGUOUS_HOLD_REASON} (${msg.slice(0, 200)})` : msg.slice(0, 500);
    const back = await sb.from("nrg_withdrawals")
      .update({ status: "pending", payout_error: marker,
        ...(ambiguous ? { review_verdict: "hold" } : {}) } as any)
      .eq("id", id).eq("status", "processing").eq("payout_error" as any, claimMarker);
    if (back.error) await sb.from("nrg_withdrawals").update({ status: "pending" }).eq("id", id).eq("status", "processing");
    return { paid: false, skipped: marker };
  }
}

/** Post a public proof of a paid withdrawal to the withdrawals channel
    (the withdrawals channel; bot must be channel admin). Failure is written to the
    row's payout_error (admin-visible) — never silent, never fails payout. */
export async function postWithdrawalProof(
  sb: Sb, id: string, tg: number | null, amount: number, txHash: string,
  when = new Date(), opts: { skipClaim?: boolean } = {},
): Promise<{ ok: boolean; messageId?: number; error?: string }> {
  try {
    // Claim once (unique ledger memo) so live post + backfill never duplicate.
    if (!opts.skipClaim) {
      const claim = await tbl(sb, "nrg_profit_ledger").insert({
        source: "proof-posted", amount_gram: 0, tg_id: tg ?? null, memo: `proof-posted:${id}`,
      });
      if (claim.error) {
        if (/duplicate|unique/i.test(claim.error.message)) return { ok: true, error: "already posted" };
        console.error("proof claim failed", claim.error.message);
      }
    }
    let username: string | null = null;
    let firstName: string | null = null;
    if (tg) {
      const { data: u } = await sb.from("nrg_users").select("username,first_name").eq("tg_id", tg).maybeSingle();
      username = u?.username ?? null;
      firstName = u?.first_name ?? null;
    }
    const { postToWithdrawalsChannel } = await import("./withdrawal-channel.server");
    const r = await postToWithdrawalsChannel(withdrawalProofText(amount, proofUser(username, firstName), txHash, when));
    if (!r.ok) {
      console.error("withdrawal proof post failed", r.error);
      if (!opts.skipClaim) await tbl(sb, "nrg_profit_ledger").delete().eq("memo", `proof-posted:${id}`);
      await sb.from("nrg_withdrawals")
        .update({ payout_error: `proof post failed: ${r.error}`.slice(0, 500) } as any).eq("id", id);
      return { ok: false, error: r.error };
    }
    await sb.from("nrg_withdrawals")
      .update({ payout_error: `proof posted:${r.messageId ?? ""}` } as any).eq("id", id);
    return { ok: true, messageId: r.messageId };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("withdrawal proof post failed", msg);
    return { ok: false, error: msg };
  }
}

export type PayoutTry = { paid: boolean; skipped?: string };

/** Persist the owner/admin hold marker on a pending 20+ row (existing rows
    included) without overwriting fraud-review reasons. Visible in /101 via
    review_verdict=hold + risk_reasons + payout_error. Never sends. */
export async function markAdminReviewHold(
  sb: Sb, w: Row,
  reasonAr: string = ADMIN_REVIEW_REASON_AR,
  holdReason: string = ADMIN_REVIEW_HOLD_REASON,
): Promise<void> {
  const reasons = String(w.risk_reasons ?? "");
  const already = w.review_verdict === "hold"
    && reasons.includes(reasonAr)
    && (String(w.payout_error ?? "") === holdReason || String(w.payout_error ?? "").startsWith("held: owner/admin review"));
  if (already) return;
  const { error } = await sb.from("nrg_withdrawals").update({
    review_verdict: "hold",
    risk_reasons: reasons.includes(reasonAr) ? reasons
      : [reasonAr, reasons].filter(Boolean).join(" · "),
    payout_error: holdReason,
  } as any).eq("id", w.id).eq("status", "pending");
  if (error) {
    console.error("admin-review hold mark failed", error.message);
    await logPayoutSkip(sb, w.id, holdReason);
  }
}

/** Env-tunable emergency caps (0 = stop all auto-sends). Invalid or
 *  negative values fall back to the compiled defaults. */
function envCap(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** Rolling-24h paid/processing/reserved totals for the emergency caps.
 *  Two sources, max()ed per scope: withdrawal rows (request-time based;
 *  misses old pending rows paid today) and auto-payout reservation
 *  ledger rows written at send time (misses sends from before this
 *  deploy). The SQL hardening file adds paid_at + an atomic reserve RPC
 *  to make this exact once applied. Excludes the current row. */
async function autoPayout24hTotals(sb: Sb, w: { id: string; tg_id?: number | null; address: string }) {
  const since = new Date(Date.now() - AUTO_PAYOUT_WINDOW_MS).toISOString();
  const [{ data: outs }, { data: reservations }] = await Promise.all([
    (sb.from("nrg_withdrawals") as any)
      .select("id,tg_id,amount,address,status,created_at")
      .eq("coin", "not").in("status", ["paid", "processing"])
      .gte("created_at", since).limit(10000),
    tbl(sb, "nrg_profit_ledger").select("memo,tg_id,amount_gram,created_at")
      .eq("source", "auto-payout").gte("created_at", since).limit(10000),
  ]);
  const sumRows = (rows: Row[], keep: (r: Row) => boolean) =>
    round(rows.filter(keep).reduce((a, r) => a + Number(r.amount ?? r.amount_gram ?? 0), 0));
  const outRows = (outs ?? []).filter((r: Row) => String(r.id) !== String(w.id));
  const resRows = (reservations ?? [])
    .filter((r: Row) => !String(r.memo).startsWith(`auto-payout:${w.id}:`))
    .map((r: Row) => ({ ...r, address: String(r.memo).split(":").slice(2).join(":") }));
  const walletAccounts = new Set([
    ...outRows.filter((r: Row) => r.address === w.address).map((r: Row) => Number(r.tg_id)),
    ...resRows.filter((r: Row) => r.address === w.address).map((r: Row) => Number(r.tg_id)),
    ...(w.tg_id ? [Number(w.tg_id)] : []),
  ]);
  return {
    global24hNot: Math.max(sumRows(outRows, () => true), sumRows(resRows, () => true)),
    account24hNot: Math.max(
      sumRows(outRows, (r) => Number(r.tg_id) === Number(w.tg_id)),
      sumRows(resRows, (r) => Number(r.tg_id) === Number(w.tg_id))),
    wallet24hNot: Math.max(
      sumRows(outRows, (r) => r.address === w.address),
      sumRows(resRows, (r) => r.address === w.address)),
    walletAccounts24h: walletAccounts.size,
  };
}

/** Full payout attempt for one pending withdrawal. Emergency drain
 *  protection (2026-12-19) supersedes the old no-pool-gate rule for
 *  AUTOMATIC sends: under-20 rows auto-send only inside the rolling-24h
 *  caps (global 100 / account 20 / wallet 20 NOT), with a non-negative
 *  pool after reserving pending, a 50 NOT payout-wallet reserve, no
 *  fraud/ambiguous hold, no freeze, and no consecutive second request.
 *  Everything else is held for owner/admin review in /101; only an
 *  explicit owner approve/send there (`ownerOverride`) bypasses caps,
 *  pool and reserve — never the freeze. EVERY skip is logged. */
export async function tryAutoPayout(
  sb: Sb,
  w: { id: string; tg_id?: number | null; address: string; amount: number; created_at?: string | null; review_verdict?: string | null; risk_score?: number | null; risk_reasons?: string | null; payout_error?: string | null },
  opts: { ownerOverride?: boolean } = {},
): Promise<PayoutTry> {
  // Frozen account (repeated splits): nothing sends — not even an owner
  // retry — until the 2 GRAM verification character is bought.
  if (w.tg_id) {
    const freeze = await loadFreezeState(sb, Number(w.tg_id)).catch(() => null);
    if (freeze?.frozen) {
      const { data: cur } = await (sb.from("nrg_withdrawals") as any)
        .select("id,risk_reasons,review_verdict,payout_error").eq("id", w.id).maybeSingle();
      await markAdminReviewHold(sb, cur ?? w, FREEZE_REASON_AR, FREEZE_HOLD_REASON);
      await notifyFrozenUser(sb, Number(w.tg_id), freeze);
      return { paid: false, skipped: FREEZE_HOLD_REASON };
    }
  }
  // Fraud / ambiguous-broadcast holds are permanent until an owner acts.
  if (!opts.ownerOverride) {
    const { data: cur } = await (sb.from("nrg_withdrawals") as any)
      .select("payout_error").eq("id", w.id).maybeSingle();
    const marker = cur?.payout_error ?? w.payout_error;
    if (isPermanentHold(marker)) return { paid: false, skipped: String(marker) };
  }
  // Max 2/user/24h: a third-or-later row (incl. pre-existing) is held
  // for owner/admin review and never auto-sends, whatever its amount.
  if (!opts.ownerOverride && await isOverWithdrawalLimitRow(sb, w).catch(() => false)) {
    const { data: cur } = await (sb.from("nrg_withdrawals") as any)
      .select("id,risk_reasons,review_verdict,payout_error").eq("id", w.id).maybeSingle();
    await markAdminReviewHold(sb, cur ?? w, MAX_WITHDRAWALS_REASON_AR, MAX_WITHDRAWALS_HOLD_REASON);
    return { paid: false, skipped: MAX_WITHDRAWALS_HOLD_REASON };
  }
  const consecutive = !opts.ownerOverride && Number(w.amount) > 0 && Number(w.amount) < AUTO_SEND_THRESHOLD_NOT
    ? await isConsecutiveWithdrawalRow(sb, w).catch(() => false)
    : false;
  const gate = withdrawalPayoutGate(Number(w.amount), !!opts.ownerOverride, consecutive);
  if (gate === "admin-review") {
    const reasonAr = isAdminReviewWithdrawal(Number(w.amount)) ? ADMIN_REVIEW_REASON_AR : CONSECUTIVE_REVIEW_REASON_AR;
    const holdReason = isAdminReviewWithdrawal(Number(w.amount)) ? ADMIN_REVIEW_HOLD_REASON : CONSECUTIVE_REVIEW_HOLD_REASON;
    const { data: cur } = await (sb.from("nrg_withdrawals") as any)
      .select("id,risk_reasons,review_verdict,payout_error").eq("id", w.id).maybeSingle();
    await markAdminReviewHold(sb, cur ?? w, reasonAr, holdReason);
    return { paid: false, skipped: holdReason };
  }
  if (gate === "invalid-amount") {
    const reason = `held: invalid withdrawal amount ${String(w.amount)}`;
    await logPayoutSkip(sb, w.id, reason);
    return { paid: false, skipped: reason };
  }
  if (!opts.ownerOverride) {
    const [totals, pool] = await Promise.all([
      autoPayout24hTotals(sb, w),
      loadPool(sb).catch(() => null),
    ]);
    const decision = autoPayoutCapDecision({
      amount: Number(w.amount),
      ...totals,
      // Pool unreadable = pool low: fail closed, owner can still send.
      poolAvailableNot: pool ? pool.available : -1,
      caps: {
        global: envCap("FIGGO_GLOBAL_DAILY_CAP_NOT", GLOBAL_AUTO_PAYOUT_CAP_24H_NOT),
        account: envCap("FIGGO_ACCOUNT_DAILY_CAP_NOT", ACCOUNT_AUTO_PAYOUT_CAP_24H_NOT),
        wallet: envCap("FIGGO_WALLET_DAILY_CAP_NOT", WALLET_AUTO_PAYOUT_CAP_24H_NOT),
      },
    });
    if (!decision.allowed) {
      await sb.from("nrg_withdrawals").update({
        review_verdict: "hold", payout_error: decision.reason!.slice(0, 500),
      } as any).eq("id", w.id).eq("status", "pending");
      return { paid: false, skipped: decision.reason! };
    }
  }
  // Reserve against the 24h caps at send time (unique memo per
  // withdrawal; owner sends reserve too so they count toward the global
  // total). Released only on a definite send failure.
  const reservationMemo = `auto-payout:${w.id}:${w.address}`;
  const reservation = await tbl(sb, "nrg_profit_ledger").insert({
    source: "auto-payout", amount_gram: Number(w.amount), tg_id: w.tg_id ?? null,
    memo: reservationMemo,
  });
  const reservedHere = !reservation.error;
  const result = await attemptAutoPayout(sb, w.id, w.address, Number(w.amount), w.tg_id ?? null, {
    reserveNot: opts.ownerOverride
      ? 0
      : envCap("FIGGO_PAYOUT_RESERVE_NOT", PAYOUT_WALLET_RESERVE_NOT),
  });
  if (!result.paid && reservedHere && !isPermanentHold(result.skipped))
    await tbl(sb, "nrg_profit_ledger").delete().eq("memo", reservationMemo);
  return result;
}

export type DrainResult = {
  attempted: number; paid: number; adminReviewHeld: number; frozenHeld: number;
  results: Array<{ id: string; amount: number; paid: boolean; skipped: string | null }>;
};

/** Drain pre-existing pending withdrawals under 20 NOT (oldest first) and
    mark pending 20+ rows as owner/admin holds without sending them. The
    under-20 query filter means held 20+ rows can never consume the drain
    limit or block smaller rows behind them. Used by wallet page load,
    the keyed payout-retry endpoint and the bot health trigger. */
export async function drainPendingAutoPayouts(
  sb: Sb, opts: { tgId?: number; limit?: number } = {},
): Promise<DrainResult> {
  const limit = Math.min(50, Math.max(1, opts.limit ?? 10));
  let stuckQ = (sb.from("nrg_withdrawals") as any)
    .select("id,payout_error,created_at").eq("coin", "not").eq("status", "processing").limit(10);
  if (opts.tgId) stuckQ = stuckQ.eq("tg_id", opts.tgId);
  const { data: stuck } = await stuckQ;
  for (const w of stuck ?? []) await recoverStuckPayout(sb, w);

  let heldQ = (sb.from("nrg_withdrawals") as any)
    .select("id,risk_reasons,review_verdict,payout_error")
    .eq("coin", "not").eq("status", "pending").gte("amount", AUTO_SEND_THRESHOLD_NOT)
    .order("created_at").limit(50);
  if (opts.tgId) heldQ = heldQ.eq("tg_id", opts.tgId);
  const { data: held } = await heldQ;
  for (const w of held ?? []) await markAdminReviewHold(sb, w);

  let rowsQ = (sb.from("nrg_withdrawals") as any)
    .select("id,tg_id,amount,address,created_at,review_verdict,risk_score,risk_reasons,payout_error")
    .eq("coin", "not").eq("status", "pending")
    .gt("amount", 0).lt("amount", AUTO_SEND_THRESHOLD_NOT)
    .order("created_at").limit(50);
  if (opts.tgId) rowsQ = rowsQ.eq("tg_id", opts.tgId);
  const { data: rows } = await rowsQ;
  const results: DrainResult["results"] = [];
  let sendAttempts = 0;
  for (const w of rows ?? []) {
    if (sendAttempts >= limit) break;
    const r = await tryAutoPayout(sb, w); // never ownerOverride: automatic drain
    results.push({ id: w.id, amount: Number(w.amount), paid: r.paid, skipped: r.skipped ?? null });
    // Frozen rows are held, not sent: they must not consume the drain
    // limit or starve other users' withdrawals behind them.
    if (r.skipped !== FREEZE_HOLD_REASON) {
      sendAttempts++;
      if (sendAttempts < limit) await new Promise((res) => setTimeout(res, 500));
    }
  }
  return {
    attempted: results.length,
    paid: results.filter((r) => r.paid).length,
    adminReviewHeld: (held?.length ?? 0) + results.filter((r) => !r.paid && (r.skipped ?? "").startsWith("held:")).length,
    frozenHeld: results.filter((r) => r.skipped === FREEZE_HOLD_REASON).length,
    results,
  };
}

/** Retry own pending withdrawals (wallet page load): drains own under-20
    rows incl. pre-existing ones; own 20+ rows are marked admin-review. */
export const zroRetryWithdrawals = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    const { sb, tg } = await loadUser(data.initData);
    const r = await drainPendingAutoPayouts(sb, { tgId: tg, limit: 10 });
    return { paid: r.paid, attempted: r.attempted, adminReviewHeld: r.adminReviewHeld, frozenHeld: r.frozenHeld };
  });

/** Own withdrawal history for the wallet page: amount, status, date, and
    the explorer tx hash once paid. Pending rows say why they wait (review
    vs processing) without leaking internal pool numbers. */
export const zroWithdrawals = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    const { sb, tg } = await loadUser(data.initData);
    const freeze = await loadFreezeState(sb, tg).catch(() => null);
    const { data: rows } = await (sb.from("nrg_withdrawals") as any)
      .select("id,amount,status,created_at,tx_hash,review_verdict")
      .eq("tg_id", tg).eq("coin", "not")
      .order("created_at", { ascending: false }).limit(50);
    return (rows ?? []).map((w: Row) => ({
      id: w.id as string,
      amount: Number(w.amount),
      status: w.status as string,
      reason: w.status === "pending" && freeze?.frozen ? "frozen"
        : w.status === "pending" && (isAdminReviewWithdrawal(Number(w.amount)) || w.review_verdict === "hold") ? "review" : null,
      createdAt: w.created_at as string,
      txHash: (w.tx_hash as string | null) ?? null,
    }));
  });

const CEYO_TASKS = [
  { title: "Upvote Ceyo on Product Hunt", url: "https://www.producthunt.com/products/ceyo-2?launch=ceyo-2", chat_id: null, sort: 1 },
  { title: "Follow @ceyo_ai on X", url: "https://x.com/ceyo_ai", chat_id: null, sort: 2 },
  { title: "Join FIGGO Community on Telegram", url: "https://t.me/adeyiio", chat_id: "@adeyiio", sort: 3 },
  { title: "Visit Ceyo", url: "https://ceyo.si", chat_id: null, sort: 4 },
  { title: "Open Bo — Mine GRAM", url: "https://t.me/Ceyominibot?startapp=home", chat_id: null, sort: 5 },
  { title: "Join Bo Community on Telegram", url: "https://t.me/oraien", chat_id: "@oraien", sort: 6 },
  // Cross-promo: VEIN/PawMine/Frost joins + bot opens (sort 7–13).
  ...CROSS_PROMO_TASKS,
];
/** Seed Ceyo tasks once (by URL). Telegram join is really verified via
 *  getChatMember in zroClaimTask where the FIGGO bot is an admin of the
 *  channel; cross-promo joins (@oraien/@noveoi/@ggrmini/@frosteso/@frostwith) fall back to
 *  instant open+return when it is not. Product Hunt/X/site/open-bot tasks
 *  have no public API to check, so those use instant open+return in the UI
 *  (no wait timer) and claim-once here — not a fake API verification. */
async function ensureCeyoTasks(sb: Sb, table: string) {
  const { data } = await sb.from(table as any).select("url").in("url", CEYO_TASKS.map((t) => t.url));
  const have = new Set((data ?? []).map((r: any) => r.url));
  // Migrate the old Bo-community join task to FIGGO's own community only
  // if the FIGGO one does not exist yet (the Bo one is now a cross task).
  let migrated = false;
  if (!have.has("https://t.me/adeyiio") && have.has("https://t.me/oraien")) {
    await sb.from(table as any).update({ title: "Join FIGGO Community on Telegram", url: "https://t.me/adeyiio", chat_id: "@adeyiio", sort: 3 }).eq("url", "https://t.me/oraien");
    migrated = true;
  }
  // After migrating, the Bo cross-promo join must be re-seeded as its own
  // row (its old row now points at FIGGO's community).
  const missing = CEYO_TASKS.filter((t) =>
    (migrated && t.url === "https://t.me/oraien") ||
    (!have.has(t.url) && !(migrated && t.url === "https://t.me/adeyiio")));
  if (missing.length) await sb.from(table as any).insert(missing.map((t) => ({ ...t, reward_energy: 5, active: true })));
}

export const zroTasks = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    const { sb, tg } = await loadUser(data.initData);
    await ensureCeyoTasks(sb, "nrg_tasks");
    const [{ data: tasks, error: tasksError }, { data: done, error: doneError }] = await Promise.all([
      sb.from("nrg_tasks").select("id,title,url,chat_id").eq("active", true)
        .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).order("sort"),
      sb.from("nrg_task_claims").select("task_id").eq("tg_id", tg),
    ]);
    if (tasksError) throw new Error(tasksError.message);
    if (doneError) throw new Error(doneError.message);
    const set = new Set((done ?? []).map((d) => d.task_id));
    // No wait timer on any task: Verify claims instantly after the
    // server-side join check in zroClaimTask (where applicable).
    return (tasks ?? []).map(({ chat_id: _chatId, ...t }) => ({ ...t, rewardNot: TASK_REWARD_NOT, done: set.has(t.id) }));
  });

/** Completing a task credits a flat TASK_REWARD_NOT (0.5 NOT). */
export const zroClaimTask = createServerFn({ method: "POST" }).inputValidator((i: unknown) => v<{ taskId: string }>(i))
  .handler(async ({ data }) => {
    const { sb, row } = await loadUser(data.initData);
    needVerified(row);
    await needNotFrozen(sb, row);
    const { data: t } = await sb.from("nrg_tasks").select("*").eq("id", data.taskId).eq("active", true).maybeSingle();
    if (!t || (t.expires_at && new Date(t.expires_at) <= new Date())) throw new Error("المهمة مش موجودة");
    if (t.url?.includes("t.me/Ceyominibot")) {
      // Real check: same Supabase project — user exists in Bo (hor_users).
      const { data: boUser } = await sb.from("hor_users" as any).select("tg_id").eq("tg_id", row.tg_id).maybeSingle();
      if (!boUser) throw new Error("افتح تطبيق Bo الأول وبعدين اضغط تحقق");
    }
    if (t.chat_id) {
      const token = process.env["NRG_BOT_TOKEN"]?.trim();
      const r = await fetch(`https://api.telegram.org/bot${token}/getChatMember?chat_id=${encodeURIComponent(t.chat_id)}&user_id=${row.tg_id}`);
      const j = (await r.json()) as { ok: boolean; description?: string; result?: { status: string } };
      if (!j.ok) {
        // Cross-promo join where the FIGGO bot is not an admin: Telegram
        // refuses the member lookup, so fall back to the instant
        // open+return the UI already did. FIGGO's own / paid join
        // tasks and unrelated API failures never fall back.
        if (!chatMemberFallbackAllowed(t.chat_id, j.description))
          throw new Error("مقدرناش نتحقق من الانضمام دلوقتي، جرب كمان شوية");
      } else if (["left", "kicked"].includes(j.result?.status ?? "")) throw new Error("انضم الأول وبعدين اضغط تحقق");
    }
    const c = await sb.from("nrg_task_claims").insert({ tg_id: row.tg_id, task_id: t.id });
    if (c.error) throw new Error("خدت المكافأة قبل كده");
    // Duplicate task rows for one URL (seeding race / delete+recreate /
    // relist) must not pay twice: one reward per user per URL, claimed
    // atomically via a unique ledger memo.
    const urlHash = [...new Uint8Array(await crypto.subtle.digest(
      "SHA-256", new TextEncoder().encode(String(t.url).trim().toLowerCase()))) ]
      .map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
    const urlClaim = await tbl(sb, "nrg_profit_ledger").insert({
      source: "task-claim", amount_gram: 0, tg_id: row.tg_id,
      memo: `task-claim:${row.tg_id}:${urlHash}`,
    });
    if (urlClaim.error) throw new Error("خدت المكافأة قبل كده");
    return dto(sb, await creditNot(sb, row, TASK_REWARD_NOT));
  });

/** Offer progress: verified referrals in window minus counts already claimed
 *  (claim rows in nrg_payments kind 'O', ref = count reset by that claim). */
async function offerProgress(sb: Sb, tg: number): Promise<number> {
  // Verified referral = invitee PAID the 0.05 GRAM fee (kind V) in window.
  const { data: invitees } = await sb.from("nrg_users").select("tg_id").eq("ref_by", tg);
  const ids = (invitees ?? []).map((r: Row) => Number(r.tg_id));
  // Distinct invitees: one invitee paying V repeatedly counts once.
  const { data: vpays } = ids.length ? await sb.from("nrg_payments").select("tg_id")
    .eq("kind", "V").in("tg_id", ids).gte("created_at", OFFER_START).lt("created_at", OFFER_END).limit(10000)
    : { data: [] };
  const verified = new Set((vpays ?? []).map((r: Row) => Number(r.tg_id))).size;
  const { data: claims } = await sb.from("nrg_payments").select("ref")
    .eq("tg_id", tg).eq("kind", "O").gte("created_at", OFFER_START);
  const claimed = (claims ?? []).reduce((a: number, c: any) => a + (Number(c.ref) || 0), 0);
  return Math.max(0, verified - claimed);
}

/** Claim ONE offer tier (no stacking): credits that tier only and resets
 *  the offer referral count to 0. Waiting instead keeps counting up. */
export const zroClaimOffer = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    const { sb, row, tg } = await loadUser(data.initData);
    needVerified(row);
    await needNotFrozen(sb, row);
    if (!offerActive()) throw new Error("العرض خلص");
    const progress = await offerProgress(sb, tg);
    const { count: priorClaims } = await sb.from("nrg_payments")
      .select("memo", { count: "exact", head: true }).eq("tg_id", tg).eq("kind", "O");
    const tier = offerClaimTier(progress);
    if (!tier) throw new Error("لسه موصلتش لأول مستوى (10 إحالات موثقة)");
    // Deterministic memo: parallel claims compute the same progress and
    // only one insert wins (a timestamp memo let every parallel claim pay).
    const ins = await sb.from("nrg_payments").insert({
      memo: `OFFER-CLAIM-${tg}-${priorClaims ?? 0}-${progress}`, tg_id: tg, kind: "O",
      ref: String(progress), amount: -tier.not,
    });
    if (ins.error) throw new Error("حاول تاني");
    const saved = await creditNot(sb, row, tier.not);
    return { me: await dto(sb, saved), claimed: tier.not, at: tier.at };
  });

export const zroInvites = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    const { sb, tg } = await loadUser(data.initData);
    const { count, error } = await sb.from("nrg_users").select("tg_id", { count: "exact", head: true }).eq("ref_by", tg);
    if (error) throw new Error(error.message);
    const { data: invRows } = await sb.from("nrg_users").select("tg_id").eq("ref_by", tg);
    const invIds = (invRows ?? []).map((r: Row) => Number(r.tg_id));
    const verifiedCount = invIds.length
      ? new Set(((await sb.from("nrg_payments").select("tg_id").eq("kind", "V").in("tg_id", invIds).limit(10000)).data ?? [])
          .map((r: Row) => Number(r.tg_id))).size
      : 0;
    return { count: count ?? 0, verifiedCount, tg, offerVerified: await offerProgress(sb, tg), offerEndsAt: OFFER_END, offerActive: offerActive() };
  });

/** 100 GRAM referral contest (2 days from keyed activation): live/final
 *  leaderboard, my score/rank, winners + payout status. Loading after the
 *  window only freezes winners as pending owner approval — it never pays
 *  and never announces. Pre-SQL / pre-activation returns not_started. */
export const zroReferralContest = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    const { sb, tg } = await loadUser(data.initData);
    const { referralContestState } = await import("./referral-contest.server");
    return referralContestState(sb, tg, OWNER_TG_IDS);
  });

/** Receiving wallet for activation/server/task-listing payments. */
const PAY_TO = "UQA5k2qscmlDz0tYaNMlmhCW5czvc6zMJpB78T4y4GDz9Q5a";

/** True when the receiving wallet got at least `minTon` with comment `memo` (checked on the TON blockchain). */
async function paidOnChain(memo: string, minTon: number) {
  try {
    const { chainPaidWithMemo } = await import("./ton-chain");
    return await chainPaidWithMemo(PAY_TO, memo, Math.round(minTon * 1e9));
  } catch {
    throw new Error("مقدرناش نتحقق من الدفع دلوقتي، جرب كمان شوية");
  }
}

/** Price in NOT for each thing bought straight from the player's wallet.
 *  V = activation, S = mining server, T = task listing. Nothing else. */
function payPrice(kind: string, ref: string): number {
  if (kind === "C") {
    if (ref !== PAID_CONTEST_REF) throw new Error("Contest entry is not open");
    if (!paidContestActive()) throw new Error("Contest is not open");
    return PAID_CONTEST_ENTRY_NOT;
  }
  if (kind === "V") return VERIFY_FEE_NOT;
  if (kind === "K" && ref === "verify") return CHARACTER_VERIFY_NOT; // 2 GRAM verification character (unfreeze)
  if (kind === "G") { // weekly exclusive cosmetic figure skin, 1.75 GRAM
    if (!figureSkinRefSellable(ref)) throw new Error("This skin drop has ended");
    return FIGURE_SKIN_PRICE_NOT;
  }
  if (kind === "T") return TASK_LISTING_NOT;
  if (kind === "S") { const t = SERVERS.find((x) => x.id === ref); if (t && t.priceNot > 0) return t.priceNot; }
  if (kind === "F") { const t = SERVERS[Number(ref)]; if (t && t.priceGram > 0) return Math.round(figureOfferGram(t, Date.now() <= Date.parse(SHOP_OFFER_END) + 86_400_000 ? Math.min(Date.now(), Date.parse(SHOP_OFFER_END) - 1) : Date.now()) * NOT_PER_NATIVE); }
  if (kind === "Z" && ref === "starter") return BUNDLE_GRAM * NOT_PER_NATIVE;
  if (kind === "X") return (ref === "pack10" ? PREMIUM_BOX_PACK_GRAM : PREMIUM_BOX_GRAM) * NOT_PER_NATIVE;
  if (kind === "Y") return (ref === "pack10" ? PAID_SPIN_PACK_GRAM : PAID_SPIN_GRAM) * NOT_PER_NATIVE;
  throw new Error("دفع غير معروف");
}

/** After paying 1 NOT (memo kind T) the player names their task; it shows for 24 hours. */
export const zroAddTask = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) => v<{ memo: string; title: string; url: string }>(i))
  .handler(async ({ data }) => {
    const { sb, row } = await loadUser(data.initData);
    const title = String(data.title ?? "").trim().slice(0, 60);
    const url = String(data.url ?? "").trim();
    if (title.length < 2) throw new Error("اكتب اسم المهمة");
    if (!/^https:\/\/\S+$/.test(url) || url.length > 300) throw new Error("الرابط لازم يبدأ بـ https://");
    const { data: p } = await sb.from("nrg_payments").select("tg_id,kind").eq("memo", data.memo).maybeSingle();
    if (!p || p.kind !== "T" || Number(p.tg_id) !== Number(row.tg_id)) throw new Error("ادفع الأول");
    const { count: myActive } = await sb.from("nrg_tasks")
      .select("id", { count: "exact", head: true }).eq("owner_tg", row.tg_id).eq("active", true)
      .gt("expires_at", new Date().toISOString());
    if ((myActive ?? 0) >= 1) throw new Error("عندك مهمة نشطة بالفعل");
    const { data: dupUrl } = await sb.from("nrg_tasks").select("id").eq("url", url).eq("active", true).limit(1);
    if (dupUrl?.length) throw new Error("الرابط ده موجود بالفعل");
    const m = /^https:\/\/t\.me\/([A-Za-z0-9_]{4,})\/?$/.exec(url);
    const ins = await sb.from("nrg_tasks").insert({
      title, url, reward_energy: 5, sort: 100, active: true, chat_id: m ? `@${m[1]}` : null,
      owner_tg: row.tg_id, pay_memo: data.memo, expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    });
    if (ins.error) throw new Error("المهمة دي اتضافت قبل كده");
    return { ok: true };
  });

/** App owners (full admin panel + payment alerts). Bound by tg_id first so a
    username change never locks the owner out; usernames kept as a fallback. */
export const OWNER_TG_IDS = [6657246146];
/** Owner rights are tg_id ONLY. A username fallback is an account-takeover
 *  path: Telegram usernames are released and re-registerable, so whoever
 *  next holds an old owner username would inherit /101 + payout approval. */

async function notifyOwners(html: string) {
  try {
    const token = process.env["NRG_BOT_TOKEN"]?.trim();
    const ids = OWNER_TG_IDS;
    await Promise.all(ids.map((id) => fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: id, text: html, parse_mode: "HTML" }),
    })));
  } catch (e) { console.error("notify owners failed", e); }
}

/**
 * Called right after the wallet sends NOT. Looks for the transfer on the TON chain
 * (comment = memo) and applies it once; returns { paid:false } until it lands.
 * Memo: NOT-<kind>-<ref>-<tg>-<nonce>, kind V (activation) / S (server) / T (task listing).
 */
export const zroPayConfirm = createServerFn({ method: "POST" }).inputValidator((i: unknown) => v<{ memo: string }>(i))
  .handler(async ({ data }) => {
    const { sb, row } = await loadUser(data.initData);
    const m = /^NOT-([VSTFXYZCKG])-([a-z0-9]*)-(\d+)-([a-z0-9]{6,16})$/.exec(data.memo ?? "");
    if (!m || Number(m[3]) !== Number(row.tg_id)) throw new Error("دفع غير صالح");
    const [, kind, ref] = m as unknown as [string, string, string];
    const amount = payPrice(kind, ref);
    const seen = await sb.from("nrg_payments").select("memo,ref,tg_id,kind").eq("memo", data.memo).maybeSingle();
    if (seen.data) {
      if (Number(seen.data.tg_id) !== Number(row.tg_id)) throw new Error("دفع غير صالح");
      // Heal a first confirm that died after inserting the payment row:
      // bundle/character grants are deterministic-memo inserts (duplicate
      // = already granted), and a v2 prize credits once via a ledger claim.
      if (kind === "Z") for (const [i, tier] of BUNDLE_TIERS.entries())
        await sb.from("nrg_payments").insert({ memo: `${data.memo}-b${i}`, tg_id: row.tg_id, kind: "P", ref: String(tier), amount: 0 });
      if (kind === "K")
        await sb.from("nrg_payments").insert({ memo: `${data.memo}-figure`, tg_id: row.tg_id, kind: "P", ref: String(CHARACTER_VERIFY_TIER), amount: 0 });
      if (kind === "G") await grantFigureSkin(sb, Number(row.tg_id), data.memo, ref);
      let healed = row;
      const seenPrize = kind === "X" || kind === "Y"
        ? Number(String(seen.data.ref ?? "").split(":")[0]) || 0 : 0;
      if (seenPrize > 0 && String(seen.data.ref).endsWith(":v2")) {
        const claim = await tbl(sb, "nrg_profit_ledger").insert({
          source: "prize-credit", amount_gram: 0, tg_id: row.tg_id,
          memo: `prize-credit:${data.memo}`,
        });
        if (!claim.error) healed = await creditNot(sb, row, seenPrize);
      }
      return { paid: true, me: await dto(sb, healed), prize: kind === "X" || kind === "Y" ? seenPrize : undefined, segment: undefined as number | undefined };
    }
    if (!(await paidOnChain(data.memo, amount / NOT_PER_NATIVE))) return { paid: false, me: await dto(sb, row), prize: undefined, segment: undefined };
    // The memo is the primary key, so one transfer can only ever count once.
    // Paid box/spin: roll server-side AFTER on-chain payment verified;
    // prize stored in ref so a duplicate confirm returns the same prize.
    let prize = 0; let segment: number | undefined;
    if (kind === "X") { const n = ref === "pack10" ? 10 : 1; for (let i = 0; i < n; i++) prize += rollPremiumBox(); }
    if (kind === "Y") { const n = ref === "pack10" ? 10 : 1; for (let i = 0; i < n; i++) { segment = rollPaidSpin(); prize += PAID_SPIN_PRIZES[segment]!; } }
    const ins = await sb.from("nrg_payments").insert({ memo: data.memo, tg_id: row.tg_id, kind: kind === "F" ? "P" : kind, ref: kind === "X" || kind === "Y" ? `${prize}:v2` : kind === "K" ? String(CHARACTER_VERIFY_TIER) : ref, amount });
    if (ins.error) return { paid: true, me: await dto(sb, row), prize: undefined, segment: undefined };
    if (kind === "Z") for (const [i, tier] of BUNDLE_TIERS.entries())
      await sb.from("nrg_payments").insert({ memo: `${data.memo}-b${i}`, tg_id: row.tg_id, kind: "P", ref: String(tier), amount: 0 });
    // Verification character: grant PIXEL; the kind-K row itself is what
    // loadFreezeState reads to unfreeze the account.
    if (kind === "K")
      await sb.from("nrg_payments").insert({ memo: `${data.memo}-figure`, tg_id: row.tg_id, kind: "P", ref: String(CHARACTER_VERIFY_TIER), amount: 0 });
    if (kind === "G") await grantFigureSkin(sb, Number(row.tg_id), data.memo, ref);
    await recordProfit(sb, kind === "V" ? "activation" : kind === "S" ? "server" : kind === "F" || kind === "Z" ? "figure-gram" : kind === "X" ? "premium-box" : kind === "Y" ? "paid-spin" : kind === "C" ? "contest-entry" : kind === "K" ? "character-verify" : kind === "G" ? "figure-skin" : "task-listing", amount, Number(row.tg_id), data.memo);
    const LABEL: Record<string,string> = { V:"Verification", F:"Figure", Z:"Starter bundle", X:"Premium Box", Y:"Mega Spin", S:"Server", T:"Task listing", C:"Contest entry", K:"Verification character (unfreeze)", G:"Figure Skin Drop" };
    await notifyOwners(`💎 <b>FIGGO Mine payment</b>\n${LABEL[kind] ?? kind}${ref ? ` ${ref}` : ""} · <b>${+(amount / NOT_PER_NATIVE).toFixed(6)} GRAM (TON)</b>\n👤 ${row.username ? "@" + row.username : row.tg_id}`);
    let patch: Record<string, unknown> = {};
    if (kind === "V" && !row.verified) {
      patch = { verified: true, verified_at: new Date().toISOString(), mining_from: new Date().toISOString() };
      // Invite reward only on real activation (fake signups earn
      // nothing), exactly once per invitee via a unique ledger claim —
      // repeat V payments or a bot-join credit can never pay it twice.
      if (row.ref_by) {
        const claim = await tbl(sb, "nrg_profit_ledger").insert({
          source: "invite-reward", amount_gram: 0, tg_id: Number(row.tg_id),
          memo: `invite-reward:${row.tg_id}`,
        });
        if (!claim.error) {
          for (let attempt = 0; attempt < 4; attempt++) {
            const { data: inv } = await sb.from("nrg_users").select("gram").eq("tg_id", row.ref_by).maybeSingle();
            if (!inv) break;
            const { data: done } = await sb.from("nrg_users")
              .update({ gram: round(Number(inv.gram) + INVITE_REWARD_NOT) })
              .eq("tg_id", row.ref_by).eq("gram", inv.gram).select("tg_id");
            if (done?.length) break;
          }
        }
      }
    }
    if (kind === "S") {
      // Buying a server first claims whatever the old one mined.
      const mined = row.verified && row.mining_from ? minedNot(serverTier(row.mining_server), new Date(row.mining_from).getTime(), Date.now()) : 0;
      patch = { mining_server: ref, mining_from: row.verified ? new Date().toISOString() : null, not: round(Number(row.not) + mined) };
    }
    let saved = Object.keys(patch).length ? await save(sb, row, patch as Row) : row;
    if (prize > 0) {
      const claim = await tbl(sb, "nrg_profit_ledger").insert({
        source: "prize-credit", amount_gram: 0, tg_id: row.tg_id,
        memo: `prize-credit:${data.memo}`,
      });
      if (!claim.error) saved = await creditNot(sb, saved, prize);
    }
    return { paid: true, me: await dto(sb, saved), prize: kind === "X" || kind === "Y" ? prize : undefined, segment };
  });

/** Both open contests with leaderboards and my score/rank. Prize is shown to
 *  users only as "up to 10,000 NOT" — no profit-derived estimate leaves here. */
export const zroContests = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    const { sb, tg } = await loadUser(data.initData);
    await contestsTick(sb).catch((e) => console.error("contests tick", e));
    const { data: open } = await tbl(sb, "nrg_contests").select("*").eq("status", "open").order("kind");
    const out = [];
    for (const c of open ?? []) {
      const board = await contestScores(sb, c.kind as ContestKind, c.starts_at, c.ends_at);
      const ids = board.slice(0, 10).map((b) => b.tg);
      const { data: users } = ids.length
        ? await sb.from("nrg_users").select("tg_id,username,first_name,photo_url").in("tg_id", ids) : { data: [] };
      const name = new Map((users ?? []).map((u: Row) => [Number(u.tg_id), u.first_name || (u.username ? `@${u.username}` : "لاعب")]));
      const photo = new Map((users ?? []).map((u: Row) => [Number(u.tg_id), (u.photo_url as string | null) ?? null]));
      const myIdx = board.findIndex((b) => b.tg === tg);
      out.push({
        kind: c.kind as ContestKind, startsAt: c.starts_at as string, endsAt: c.ends_at as string,
        board: board.slice(0, 10).map((b, i) => ({ rank: i + 1, name: name.get(b.tg) ?? "لاعب", photo: photo.get(b.tg) ?? null, score: b.score, me: b.tg === tg })),
        myScore: myIdx >= 0 ? board[myIdx]!.score : 0, myRank: myIdx >= 0 ? myIdx + 1 : null,
      });
    }
    return out;
  });

async function contestTickets(sb: Sb, tg: number) {
  const { data: invitees } = await sb.from("nrg_users").select("tg_id").eq("ref_by", tg);
  const ids = (invitees ?? []).map((u: Row) => Number(u.tg_id)).filter(Boolean);
  const { data: paid } = ids.length
    ? await sb.from("nrg_payments").select("tg_id").eq("kind", "C").eq("ref", PAID_CONTEST_REF).in("tg_id", ids)
    : { data: [] };
  const earned = contestTicketsEarned((paid ?? []).map((p: Row) => p.tg_id), tg);
  const { count: redeemed } = await sb.from("nrg_payments")
    .select("memo", { count: "exact", head: true }).eq("kind", "F").eq("ref", PAID_CONTEST_REF).eq("tg_id", tg);
  return { earned, redeemed: redeemed ?? 0, available: contestTicketsAvailable(earned, redeemed ?? 0) };
}

/** Redeem 1 referral ticket for free entry (pool unchanged). */
export const zroUseContestTicket = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    const { sb, row, tg } = await loadUser(data.initData);
    needVerified(row);
    await needNotFrozen(sb, row);
    if (!paidContestActive()) throw new Error("Contest is not open");
    const { data: existing } = await sb.from("nrg_payments").select("memo")
      .in("kind", ["C", "F"]).eq("ref", PAID_CONTEST_REF).eq("tg_id", tg).limit(1);
    if (existing?.length) return { ok: true, alreadyEntered: true };
    const t = await contestTickets(sb, tg);
    if (t.available < 1) throw new Error("No free ticket yet — invite a friend who joins the contest");
    const ins = await sb.from("nrg_payments").insert({
      memo: `PAIDNOT-TICKET-ENTRY-${tg}`, tg_id: tg, kind: "F", ref: PAID_CONTEST_REF, amount: 0,
    });
    if (ins.error) return { ok: true, alreadyEntered: true };
    return { ok: true, alreadyEntered: false };
  });

/** Paid contest card data. Privacy (Hamza 2026-12-17): anonymous ranks
 *  only — no participant names/photos, scores/earnings, prize amounts or
 *  pool total leave the server. Own entry state and own rank are kept. */
export const zroPaidContest = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    const { sb, tg } = await loadUser(data.initData);
    await paidContestTick(sb).catch((e) => console.error("paid contest tick", e));
    const { entrants, board } = await paidContestBoard(sb);
    const myIdx = board.findIndex((b) => b.tg === tg);
    const tickets = await contestTickets(sb, tg);
    return {
      tg, entryGram: PAID_CONTEST_ENTRY_GRAM, entryNot: PAID_CONTEST_ENTRY_NOT, entrants,
      tickets: tickets.available, ticketsEarned: tickets.earned,
      startsAt: PAID_CONTEST_START, endsAt: PAID_CONTEST_END, active: paidContestActive(),
      entered: myIdx >= 0,
      myRank: myIdx >= 0 ? myIdx + 1 : null,
      board: paidContestAnonymousBoard(board, tg),
    };
  });

/** Open a NOT box: free daily box, or an ad box (click-verified ad first).
 *  Pays NOT coins only — never figures (figures are GRAM-only purchases;
 *  a free figure would mine forever). Kind B with ref "not" keeps the
 *  daily-box/boxes-opened accounting; old kind B rows with a tier ref are
 *  legacy figure drops and still count in the collection. */
export const zroOpenBox = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) => v<{ source: "daily" | "ad"; clicked?: boolean }>(i))
  .handler(async ({ data }) => {
    const { sb, row } = await loadUser(data.initData);
    needVerified(row);
    await needNotFrozen(sb, row);
    const col = await loadCollection(sb, Number(row.tg_id));
    let cur = row;
    if (data.source === "daily") {
      if (!col.dailyBox) throw new Error("الصندوق اليومي اتفتح، ارجع بكرة");
    } else if (data.source === "ad") {
      cur = (await creditAd(sb, row, "box", data.clicked)).saved;
    } else throw new Error("صندوق غير معروف");
    const prize = rollBox();
    const memo = data.source === "daily"
      ? `BOX-D-${row.tg_id}-${utcDay()}`
      : `BOX-A-${row.tg_id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const ins = await sb.from("nrg_payments").insert({ memo, tg_id: row.tg_id, kind: "B", ref: "not", amount: -prize });
    if (ins.error) throw new Error(data.source === "daily" ? "الصندوق اليومي اتفتح، ارجع بكرة" : "حاول تاني");
    cur = await creditNot(sb, cur, prize);
    return { me: await dto(sb, cur), not: prize };
  });

/** Merge 3 copies of a figure into 1 of the next tier (evolve). */
export const zroMerge = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) => v<{ tier: number }>(i))
  .handler(async ({ data }) => {
    const { sb, row } = await loadUser(data.initData);
    needVerified(row);
    await needNotFrozen(sb, row);
    const tier = Math.trunc(Number(data.tier));
    if (!(tier >= 0 && tier < FIGURES.length - 1)) throw new Error("الشخصية دي ما بتتطورش");
    const col = await loadCollection(sb, Number(row.tg_id));
    if ((col.counts[tier] ?? 0) < MERGE_COST) throw new Error("محتاج 3 نسخ عشان تدمج");
    // Deterministic memo keyed by how many merges of this tier already
    // exist: parallel merges of the same 3 copies collide on the primary
    // key and only one lands (random memos minted duplicate figures).
    const { count: priorMerges } = await sb.from("nrg_payments")
      .select("memo", { count: "exact", head: true })
      .eq("tg_id", row.tg_id).eq("kind", "M").eq("ref", String(tier));
    const ins = await sb.from("nrg_payments").insert({
      memo: `MERGE-${row.tg_id}-${tier}-${priorMerges ?? 0}`,
      tg_id: row.tg_id, kind: "M", ref: String(tier), amount: 0,
    });
    if (ins.error) throw new Error("حاول تاني");
    return { me: await dto(sb, row), evolved: tier + 1 };
  });

/** Spin wheel: one free spin per UTC day + ad spins. Prize is rolled
 *  server-side (SPIN_WEIGHTS, EV 0.477 NOT); client only animates to
 *  the segment index returned here. */
export const zroSpin = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) => v<{ source: "daily" | "ad"; clicked?: boolean }>(i))
  .handler(async ({ data }) => {
    const { sb, row } = await loadUser(data.initData);
    needVerified(row);
    await needNotFrozen(sb, row);
    const seg = rollSpin();
    const prize = SPIN_PRIZES[seg]!;
    let cur = row;
    if (data.source === "daily") {
      const ins = await sb.from("nrg_payments").insert({
        memo: `SPIN-D-${row.tg_id}-${utcDay()}`, tg_id: row.tg_id, kind: "W", ref: String(seg), amount: -prize,
      });
      if (ins.error) throw new Error("السبين المجاني خلص، ارجع بكرة أو شوف إعلان");
    } else if (data.source === "ad") {
      cur = (await creditAd(sb, row, "spin", data.clicked)).saved;
      await sb.from("nrg_payments").insert({
        memo: `SPIN-A-${row.tg_id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        tg_id: row.tg_id, kind: "W", ref: String(seg), amount: -prize,
      });
    } else throw new Error("سبين غير معروف");
    if (prize > 0) cur = await creditNot(sb, cur, prize);
    return { me: await dto(sb, cur), segment: seg, prize };
  });

/** Lucky box: watch a click-verified ad, get NOT coins only (never a
 *  figure). Server-side roll. */
export const zroLuckyBox = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) => v<{ clicked?: boolean }>(i))
  .handler(async ({ data }) => {
    const { sb, row } = await loadUser(data.initData);
    needVerified(row);
    await needNotFrozen(sb, row);
    const { saved } = await creditAd(sb, row, "lucky", data.clicked);
    const prize = rollLucky();
    const nonce = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const luckyIns = await sb.from("nrg_payments").insert({
      memo: `LUCKY-${row.tg_id}-${nonce}`, tg_id: row.tg_id, kind: "L",
      ref: "not", amount: -prize.not,
    });
    if (luckyIns.error) throw new Error("حاول تاني");
    const cur = await creditNot(sb, saved, prize.not);
    return { me: await dto(sb, cur), not: prize.not };
  });

/** Daily streak claim: once per UTC day, 7-day cycle (STREAK_REWARDS),
 *  missing a day restarts at day 1. Deterministic memo = no double claim. */
export const zroClaimStreak = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    const { sb, row } = await loadUser(data.initData);
    needVerified(row);
    await needNotFrozen(sb, row);
    const luck = await loadLuck(sb, Number(row.tg_id));
    if (luck.streakClaimedToday) throw new Error("خدت مكافأة النهاردة، ارجع بكرة");
    const day = luck.streakNextDay;
    const reward = streakReward(day);
    const ins = await sb.from("nrg_payments").insert({
      memo: `STREAK-${row.tg_id}-${utcDay()}`, tg_id: row.tg_id, kind: "D", ref: String(day), amount: -reward,
    });
    if (ins.error) throw new Error("خدت مكافأة النهاردة، ارجع بكرة");
    const cur = await creditNot(sb, row, reward);
    return { me: await dto(sb, cur), day, reward };
  });

/** Buy a figure from the home shop with NOT balance. Price is server-side
 *  (FIGURES[tier].priceNot); free starter BUBBLE only once (no merge farm).
 *  Debit uses optimistic concurrency (save) so parallel taps can't double-spend. */
export const zroBuyFigure = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) => v<{ tier: number }>(i))
  .handler(async ({ data }) => {
    const { sb, row } = await loadUser(data.initData);
    needVerified(row);
    await needNotFrozen(sb, row);
    const tier = Math.trunc(Number(data.tier));
    const fig = FIGURES[tier];
    if (!fig) throw new Error("شخصية غير معروفة");
    const col = await loadCollection(sb, Number(row.tg_id));
    if (fig.priceNot > 0) throw new Error("الشخصيات بتتشري بـGRAM بس، NOT للسحب بس");
    if ((col.counts[tier] ?? 0) > 0) throw new Error("عندك الشخصية المجانية دي خلاص");
    const balance = Number(row.not);
    if (balance < fig.priceNot) throw new Error("رصيدك مش كفاية");
    const saved = fig.priceNot > 0 ? await save(sb, row, { not: round(balance - fig.priceNot) } as Row) : row;
    const ins = await sb.from("nrg_payments").insert({
      memo: fig.priceNot === 0 ? `BUY-FREE-${row.tg_id}-${fig.id}` : `BUY-${row.tg_id}-${fig.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      tg_id: row.tg_id, kind: "P", ref: String(tier), amount: fig.priceNot,
    });
    if (ins.error) {
      if (fig.priceNot > 0) await creditNot(sb, saved, fig.priceNot).catch(() => {});
      throw new Error("حاول تاني");
    }
    if (fig.priceNot > 0) await recordProfit(sb, "figure-shop", fig.priceNot, Number(row.tg_id));
    return { me: await dto(sb, saved), figure: tier, price: fig.priceNot };
  });
