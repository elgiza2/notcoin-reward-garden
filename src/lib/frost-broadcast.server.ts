// Server-only Frost broadcast sender. Owner-triggered from /101 in
// chunks; claim-first markers (see frost-broadcast.ts) make every tap
// idempotent — a user is messaged at most once, ever, for this blast.
import { broadcastSend } from "./broadcast-send";
import { tgButton } from "./tg-buttons";
import {
  FROST_BROADCAST_BUTTON,
  FROST_COMMUNITY_BUTTON,
  FROST_COMMUNITY_URL,
  FROST_WITHDRAWALS_BUTTON,
  FROST_WITHDRAWALS_URL,
  FROST_BROADCAST_CHUNK,
  FROST_BROADCAST_MARKER_KIND,
  FROST_BROADCAST_REF,
  FROST_BROADCAST_TEXT,
  FROST_URL,
  frostBroadcastMemo,
  pickUnmarkedUsers,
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

export async function sendFrostBroadcastChunk(sb: Sb) {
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
  const buttons = [
    [tgButton(FROST_BROADCAST_BUTTON, { url: FROST_URL })],
    [
      tgButton(FROST_COMMUNITY_BUTTON, { url: FROST_COMMUNITY_URL }),
      tgButton(FROST_WITHDRAWALS_BUTTON, { url: FROST_WITHDRAWALS_URL }),
    ],
  ];
  const { sent, failed } = claimed.length
    ? await broadcastSend(token, claimed, FROST_BROADCAST_TEXT, buttons)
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
