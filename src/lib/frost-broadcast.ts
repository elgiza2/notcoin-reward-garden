// Frost video broadcast to all FIGGO users (Hamza 2026-12-22), campaign
// frost-video-2026-12-22: ONE private sendVideo message inside the FIGGO
// bot per user — no channel buttons, no channel post, ever. This is a
// NEW one-time campaign replacing the 2026-12-18 text blast, with a
// fresh dedupe ref/memo (below) so users who got the old blast still
// get this one exactly once. Name is "Frost" only; the exact link lives
// ONLY in the single inline button — no raw link in the caption. Copy
// is clean and fully bold, no emoji, ending with a "#p" line before the
// button. The auto-tick (health GET, frost-broadcast.server.ts) and the
// /101 owner trigger are preserved unchanged.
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
export const FROST_VIDEO_URL = "https://fero-mine.elgizastone.workers.dev/frost-sunrise-2026-12-27.webp";
export const FROST_BROADCAST_BUTTON = "[Mine now #g]";
/** Fresh dedupe ref for this campaign (old blast: frost-broadcast-2026-12-18). */
export const FROST_BROADCAST_REF = "frost-sunrise-2026-12-27";
export const FROST_BROADCAST_MARKER_KIND = "N";
/** Users claimed+sent per tick/tap (contest broadcast chunk size). */
export const FROST_BROADCAST_CHUNK = 150;
/**
 * Send pacing: batches of 10 with a 350ms pause between batches caps the
 * blast at ~28 msg/s even with instant round-trips — under Telegram's
 * ~30 msg/s bulk guideline, so 429s (whose victims keep their claim
 * marker and are lost) stay rare. broadcastSend still honors retry_after.
 */
export const FROST_BROADCAST_CONCURRENCY = 10;
export const FROST_BROADCAST_PACE_MS = 350;
/** Auto-tick (health GET) guard: at most one chunk per 30s per instance. */
export const FROST_AUTO_TICK_COOLDOWN_MS = 30_000;
/**
 * Cross-instance guard: if any claim marker for this blast was created
 * <20s ago, another instance/tap just claimed a chunk — skip this tick
 * instead of stacking a second parallel blast on the same bot token.
 */
export const FROST_AUTO_TICK_MIN_GAP_MS = 20_000;

export type FrostTickState = { inFlight: boolean; lastStartedAt: number; done: boolean };
export type FrostTickDecision =
  | { run: true }
  | { run: false; skipped: string; retryAfterSec: number | null };

/** Pure auto-tick gate: done latch, in-flight, and per-instance cooldown. */
export function frostTickDecision(state: FrostTickState, now: number): FrostTickDecision {
  if (state.done) return { run: false, skipped: "frost broadcast done", retryAfterSec: null };
  if (state.inFlight) return { run: false, skipped: "frost broadcast in-flight", retryAfterSec: null };
  const waitMs = state.lastStartedAt + FROST_AUTO_TICK_COOLDOWN_MS - now;
  if (state.lastStartedAt > 0 && waitMs > 0) {
    return {
      run: false,
      skipped: "frost broadcast cooldown",
      retryAfterSec: Math.ceil(waitMs / 1000),
    };
  }
  return { run: true };
}

/** True when the newest claim marker is too fresh for another auto chunk. */
export function frostRecentClaimBlocks(lastClaimAtMs: number | null, now: number): boolean {
  return lastClaimAtMs !== null && now - lastClaimAtMs < FROST_AUTO_TICK_MIN_GAP_MS;
}

export const FROST_BROADCAST_CAPTION = [
  "<b>FROST</b>", "",
  "<b>Mine with the sunrise.</b>", "",
  "<b>Start mining, collect often, and invite friends to grow together.</b>", "",
  "<b>The one-time 0.05 GRAM mining start fee applies if not already paid.</b>", "",
  "#p",
].join("\n");

/** Deterministic per-user claim marker (nrg_payments.memo primary key).
 *  Fresh memo namespace for this campaign, distinct from the old
 *  FROST-BROADCAST-2026-12-18-<id> markers. */
export function frostBroadcastMemo(tgId: number): string {
  return `${FROST_BROADCAST_REF}:${tgId}`;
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
