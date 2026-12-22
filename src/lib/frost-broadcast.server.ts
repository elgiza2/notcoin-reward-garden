// Server-only Frost video broadcast sender (campaign
// frost-video-2026-12-22). Auto-starts from the health tick
// (GET /api/public/zro/bot) after publish — one paced chunk per tick
// until done — and stays owner-triggerable from /101; that auto-tick
// wiring is preserved from the 2026-12-18 blast. Each user gets ONE
// private sendVideo with the exact caption and the single
// [Open Frost #g] button — no channel buttons, no channel post.
// Claim-first markers (see frost-broadcast.ts) make every trigger
// idempotent — a user is messaged at most once, ever, for this blast.
import { broadcastSendVideo } from "./broadcast-send";
import { tgButton } from "./tg-buttons";
import {
  FROST_BROADCAST_BUTTON,
  FROST_BROADCAST_CAPTION,
  FROST_BROADCAST_CHUNK,
  FROST_BROADCAST_CONCURRENCY,
  FROST_BROADCAST_MARKER_KIND,
  FROST_BROADCAST_PACE_MS,
  FROST_BROADCAST_REF,
  FROST_URL,
  FROST_VIDEO_URL,
  frostBroadcastMemo,
  frostRecentClaimBlocks,
  frostTickDecision,
  pickUnmarkedUsers,
  type FrostTickState,
} from "./frost-broadcast";

type Sb = any;
const PAGE = 1000; // Supabase default row cap; page past it explicitly.

async function allIds(sb: Sb, table: string, apply?: (q: Sb) => Sb): Promise<number[]> {
  const ids: number[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = sb.from(table).select("tg_id").order("tg_id", { ascending: true }).range(from, from + PAGE - 1);
    if (apply) q = apply(q);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    ids.push(...(data ?? []).map((r: any) => Number(r.tg_id)).filter(Boolean));
    if (!data || data.length < PAGE) break;
  }
  return ids;
}

export async function sendFrostBroadcastChunk(sb: Sb, opts?: { auto?: boolean }) {
  const token = process.env["NRG_BOT_TOKEN"]?.trim();
  if (!token) throw new Error("NRG_BOT_TOKEN missing");
  const [userIds, markedIds] = await Promise.all([
    allIds(sb, "nrg_users"),
    allIds(sb, "nrg_payments", (q) =>
      q.eq("kind", FROST_BROADCAST_MARKER_KIND).eq("ref", FROST_BROADCAST_REF)),
  ]);
  const total = new Set(userIds).size;
  const alreadyMarked = new Set(markedIds).size;
  const chunk = pickUnmarkedUsers(userIds, markedIds, FROST_BROADCAST_CHUNK);
  if (!chunk.length) {
    return { ok: true, total, alreadyMarked, claimed: 0, sent: 0, failed: 0, remaining: 0, done: true };
  }
  if (opts?.auto && alreadyMarked > 0) {
    // Cross-instance rate guard: a marker created moments ago means
    // another instance (or an /101 tap) just claimed a chunk; don't
    // stack a parallel blast. Claim-first dedupe already prevents
    // double-messaging — this only protects the bot's send rate.
    const { data: latest } = await sb
      .from("nrg_payments")
      .select("created_at")
      .eq("kind", FROST_BROADCAST_MARKER_KIND)
      .eq("ref", FROST_BROADCAST_REF)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const lastClaimAt = latest?.created_at ? Date.parse(latest.created_at) : null;
    if (frostRecentClaimBlocks(lastClaimAt, Date.now())) {
      return {
        ok: true, total, alreadyMarked, claimed: 0, sent: 0, failed: 0,
        remaining: total - alreadyMarked, done: false,
        skipped: "frost broadcast recent claim by another tick; retry shortly",
      };
    }
  }
  // Claim first: insert markers, ignoring conflicts; only rows actually
  // inserted come back, and only those users are sent to. A concurrent
  // or repeated trigger therefore claims (and sends) nobody twice.
  const { data: claimedRows, error } = await sb
    .from("nrg_payments")
    .upsert(
      chunk.map((tgId) => ({
        memo: frostBroadcastMemo(tgId),
        tg_id: tgId,
        kind: FROST_BROADCAST_MARKER_KIND,
        ref: FROST_BROADCAST_REF,
        amount: 0,
      })),
      { onConflict: "memo", ignoreDuplicates: true },
    )
    .select("tg_id");
  if (error) throw new Error(error.message);
  const claimed: number[] = [...new Set<number>((claimedRows ?? []).map((r: any) => Number(r.tg_id)).filter((n: number) => n > 0))];
  const button = tgButton(FROST_BROADCAST_BUTTON, { url: FROST_URL });
  const { sent, failed } = claimed.length
    ? await broadcastSendVideo(
        token, claimed, FROST_VIDEO_URL, FROST_BROADCAST_CAPTION, button,
        FROST_BROADCAST_CONCURRENCY, FROST_BROADCAST_PACE_MS,
      )
    : { sent: 0, failed: 0 };
  const remaining = Math.max(0, total - alreadyMarked - claimed.length);
  return {
    ok: true,
    total,
    alreadyMarked,
    claimed: claimed.length,
    sent,
    failed,
    remaining,
    done: remaining === 0,
  };
}

// Auto-tick state (per instance): one chunk in flight, 30s cooldown
// between chunks, and a done latch so health polling stops scanning
// once the blast is complete. A fresh instance re-scans once, sees
// done, and latches again; late joiners after done are reachable via
// the /101 button (or a fresh instance's first tick).
const autoTickState: FrostTickState = { inFlight: false, lastStartedAt: 0, done: false };

/**
 * Health-tick entry point: starts/continues the Frost blast exactly
 * once per user (claim-first dedupe), one paced chunk per eligible
 * tick, until done. Never throws into the health response — failures
 * come back as { ok: false, error } and the next tick retries the
 * unclaimed remainder.
 */
export async function runFrostAutoTick(sb: Sb) {
  const decision = frostTickDecision(autoTickState, Date.now());
  if (!decision.run) {
    return {
      ok: true, sent: 0, remaining: autoTickState.done ? 0 : null,
      done: autoTickState.done, skipped: decision.skipped,
      retryAfterSec: decision.retryAfterSec,
    };
  }
  autoTickState.inFlight = true;
  autoTickState.lastStartedAt = Date.now();
  try {
    const r = await sendFrostBroadcastChunk(sb, { auto: true });
    if (r.done) autoTickState.done = true;
    return r;
  } catch (e) {
    return {
      ok: false, sent: 0, remaining: null, done: false,
      error: e instanceof Error ? e.message : String(e),
    };
  } finally {
    autoTickState.inFlight = false;
  }
}
