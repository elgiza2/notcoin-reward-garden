// Server-only Figure Skin Drop announcement: ONE deduped community post
// (@adeyiio via COMMUNITY_CHANNEL_ID) + broadcast to ALL FIGGO users, for
// the current drop week. Nothing here runs on its own — the parent triggers
// it once after publish + figgo-figure-skin.sql via the keyed route
// POST /api/public/offer/skin-announce (x-retry-key: PAYOUT_RETRY_KEY
// or sha256("nrg-payout-retry:" + NRG_BOT_TOKEN) fallback),
// repeating the tick only until the response says done:true (broadcast is
// chunked like Frost). Every step is claim-first deduped, so extra ticks
// can never double-post or double-message:
//  - community: nrg_announcements primary-key claim before sending;
//  - broadcast: nrg_payments kind-N claim markers per user (Frost pattern).
// If the SQL is not applied yet, the community claim fails and NOTHING is
// sent (broadcast included) — apply SQL first, then tick.
import { broadcastSend } from "./broadcast-send";
import { plainButton, tgButton } from "./tg-buttons";
import {
  FIGURE_SKIN_BUTTON,
  FIGURE_SKIN_MARKER_KIND,
  currentFigureSkin,
  figureSkinAnnouncementText,
  figureSkinBroadcastMemo,
  figureSkinBroadcastRef,
  figureSkinCommunityKey,
} from "./figure-skin";

type Sb = any;
const PAGE = 1000;
const CHUNK = 150;
const CONCURRENCY = 10;
const PACE_MS = 350;
const APP_URL = "https://t.me/micaxabot?startapp=home";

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

async function postCommunityOnce(sb: Sb, token: string, weekKey: string, text: string) {
  const channel = process.env["COMMUNITY_CHANNEL_ID"] || "@adeyiio";
  const key = figureSkinCommunityKey(weekKey);
  // Claim first: only the insert winner sends. A missing table (SQL not
  // applied) throws here, before anything is sent anywhere.
  const { data: claimed, error } = await sb
    .from("nrg_announcements")
    .upsert({ key, channel }, { onConflict: "key", ignoreDuplicates: true })
    .select("key");
  if (error) throw new Error(`announcement claim failed (apply figgo-figure-skin.sql first): ${error.message}`);
  if (!claimed?.length) return { channel, posted: false, deduped: true, messageId: null as number | null, error: null as string | null };
  const button = tgButton(FIGURE_SKIN_BUTTON, { url: APP_URL });
  const send = async (markup: unknown) => {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: channel, text, parse_mode: "HTML", reply_markup: markup }),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
    const j = (await r?.json().catch(() => ({}))) as any;
    return { ok: !!r?.ok && !!j?.ok, messageId: (j?.result?.message_id ?? null) as number | null, error: (j?.description ?? null) as string | null };
  };
  let r = await send({ inline_keyboard: [[button]] });
  if (!r.ok) r = await send({ inline_keyboard: [[plainButton(button)]] });
  // Keep the claim even on failure: dedupe beats auto-retry (a lost response
  // may still have posted). The error is recorded for the parent to check.
  await sb.from("nrg_announcements")
    .update({ message_id: r.messageId, error: r.error, sent_at: r.ok ? new Date().toISOString() : null })
    .eq("key", key);
  return { channel, posted: r.ok, deduped: false, messageId: r.messageId, error: r.error };
}

async function broadcastChunk(sb: Sb, token: string, weekKey: string, text: string) {
  const ref = figureSkinBroadcastRef(weekKey);
  const [userIds, markedIds] = await Promise.all([
    allIds(sb, "nrg_users"),
    allIds(sb, "nrg_payments", (q) => q.eq("kind", FIGURE_SKIN_MARKER_KIND).eq("ref", ref)),
  ]);
  const marked = new Set(markedIds);
  const total = new Set(userIds).size;
  const chunk: number[] = [];
  for (const id of userIds) {
    if (marked.has(id) || chunk.includes(id)) continue;
    chunk.push(id);
    if (chunk.length >= CHUNK) break;
  }
  if (!chunk.length)
    return { total, alreadyMarked: marked.size, claimed: 0, sent: 0, failed: 0, remaining: 0, done: true };
  const { data: claimedRows, error } = await sb
    .from("nrg_payments")
    .upsert(
      chunk.map((tgId) => ({
        memo: figureSkinBroadcastMemo(weekKey, tgId),
        tg_id: tgId,
        kind: FIGURE_SKIN_MARKER_KIND,
        ref,
        amount: 0,
      })),
      { onConflict: "memo", ignoreDuplicates: true },
    )
    .select("tg_id");
  if (error) throw new Error(error.message);
  const claimed: number[] = [...new Set<number>((claimedRows ?? []).map((r: any) => Number(r.tg_id)).filter((n: number) => n > 0))];
  const button = tgButton(FIGURE_SKIN_BUTTON, { url: APP_URL });
  const { sent, failed } = claimed.length
    ? await broadcastSend(token, claimed, text, button, CONCURRENCY, PACE_MS)
    : { sent: 0, failed: 0 };
  const remaining = Math.max(0, total - marked.size - claimed.length);
  return { total, alreadyMarked: marked.size, claimed: claimed.length, sent, failed, remaining, done: remaining === 0 };
}

/** One parent tick: community post (once per week) + one broadcast chunk. */
export async function announceFigureSkinDrop(sb: Sb, now = Date.now()) {
  const token = process.env["NRG_BOT_TOKEN"]?.trim();
  if (!token) throw new Error("NRG_BOT_TOKEN missing");
  const { weekKey, skin } = currentFigureSkin(now);
  const text = figureSkinAnnouncementText(now);
  const community = await postCommunityOnce(sb, token, weekKey, text);
  const broadcast = await broadcastChunk(sb, token, weekKey, text);
  return { ok: true, weekKey, skin: skin.name, community, broadcast, done: broadcast.done };
}
