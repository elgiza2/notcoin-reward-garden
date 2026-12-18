// Frost cross-promo broadcast to all FIGGO users (Hamza 2026-12-18).
// Name is "Frost" only (never Frostbot); the exact link lives ONLY in
// the inline button — no raw link in the text. Copy follows the existing
// broadcast style (shop-offer.ts / contest-offer.ts): spaced, bold, no
// emoji, no bot username. User-DM broadcasts are text-only sendMessage
// (broadcast-send.ts); photos are only used for community-channel posts,
// and there is no Frost image asset in this repo, so no image is sent.
//
// Dedupe/idempotency: before any message is sent, each recipient is
// claimed with a deterministic nrg_payments marker row (memo primary
// key, kind "N", amount 0 — excluded from profit/reward accounting).
// Only users whose marker row was newly inserted are sent to, so
// re-tapping the /101 trigger, double-taps, or re-running after a
// timeout can never message the same user twice. Trade-off: a user
// whose send then fails (blocked the bot, still rate-limited) keeps
// the marker and is not retried automatically.

export const FROST_URL = "https://t.me/Treoibot?startapp=home";
export const FROST_COMMUNITY_URL = "https://t.me/frosteso";
export const FROST_WITHDRAWALS_URL = "https://t.me/frostwith";
export const FROST_BROADCAST_BUTTON = "[Open Frost #g]";
export const FROST_COMMUNITY_BUTTON = "[Community #p]";
export const FROST_WITHDRAWALS_BUTTON = "[Withdrawals #p]";
export const FROST_BROADCAST_REF = "frost-broadcast-2026-12-18";
export const FROST_BROADCAST_MARKER_KIND = "N";
/** Users claimed+sent per /101 tap (contest broadcast chunk size). */
export const FROST_BROADCAST_CHUNK = 150;

export const FROST_BROADCAST_TEXT = [
  "<b>New task: Open Frost</b>",
  "",
  "<b>Frost is live.</b>",
  "Mine GRAM, finish tasks and withdraw",
  "with no minimum and no fee.",
  "",
  "Open Frost with the button below,",
  "then claim your <b>0.5 NOT</b> task reward",
  "in FIGGO Mine Tasks.",
  "",
  "Join the <b>Frost community</b> and follow",
  "every payout in the <b>withdrawals channel</b> —",
  "both have their own 0.5 NOT tasks too.",
].join("\n");

/** Deterministic per-user claim marker (nrg_payments.memo primary key). */
export function frostBroadcastMemo(tgId: number): string {
  return `FROST-BROADCAST-2026-12-18-${tgId}`;
}

/** Next chunk of users not yet claimed for this broadcast, deduped. */
export function pickUnmarkedUsers(
  userIds: number[],
  markedIds: Iterable<number>,
  limit: number,
): number[] {
  const marked = new Set(markedIds);
  const seen = new Set<number>();
  const out: number[] = [];
  for (const raw of userIds) {
    const id = Number(raw);
    if (!id || marked.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= limit) break;
  }
  return out;
}
