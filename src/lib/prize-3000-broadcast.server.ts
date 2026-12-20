// Private prize-3000 photo broadcast to every FIGGO user (Hamza
// 2026-12-20): one sendPhoto inside @micaxabot per user, exact
// caption + one "Claim Your Gift" button. PRIVATE messages only —
// no community/channel post, ever.
//
// Trigger: the existing health tick (GET /api/public/zro/bot, no key,
// like the figure-skin announcement) calls sendPrize3000Tick() on
// every hit. Each hit messages the next batch of at most 100
// not-yet-marked users, paced at <=25 msg/s; hit again while
// prize3000Broadcast.remaining > 0. Once the last user is claimed a
// completion seal (nrg_profit_ledger, unique done memo) makes later
// joiners never get it and the tick a permanent no-op.
//
// Idempotency (house pattern, like the Frost broadcast): per-user
// dedupe markers in nrg_payments (memo primary key, kind "N",
// ref = campaign id, amount 0) are claimed BEFORE sending
// (at-most-once); only newly-claimed users are messaged, so parallel
// ticks split users instead of duplicating. A marker-insert failure
// sends nothing (fail closed).
import { broadcastSendPhoto } from "./broadcast-send";
import { tgButton } from "./tg-buttons";
import {
  PRIZE3000_BATCH_SIZE,
  PRIZE3000_BUTTON,
  PRIZE3000_CAPTION,
  PRIZE3000_DONE_MEMO,
  PRIZE3000_GROUP_INTERVAL_MS,
  PRIZE3000_GROUP_SIZE,
  PRIZE3000_ID,
  PRIZE3000_PHOTO_URL,
  PRIZE3000_URL,
  prize3000BatchPlan,
  prize3000Memo,
  prize3000RecipientsToSend,
} from "./prize-3000-broadcast";

export const PRIZE3000_MARKER_KIND = "N";
export const PRIZE3000_DONE_SOURCE = "prize3000_broadcast_done";

export type Prize3000Tick = {
  sent: number;
  failed: number;
  skippedAlreadySent: number;
  batch: number;
  batchSize: number;
  total: number | null;
  alreadyMarked: number | null;
  remaining: number;
  done: boolean;
  alreadyDone: boolean;
};

type Sb = any;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchAllTgIds(sb: Sb, table: string, apply?: (q: Sb) => Sb): Promise<number[]> {
  const ids: number[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    let q = sb.from(table).select("tg_id").order("tg_id", { ascending: true });
    if (apply) q = apply(q);
    const { data, error } = await q.range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    ids.push(...(data ?? []).map((r: any) => Number(r.tg_id)).filter(Boolean));
    if ((data ?? []).length < PAGE) return ids;
  }
}

async function claimAndSend(sb: Sb, token: string, slice: number[]) {
  const { data: inserted, error } = await sb
    .from("nrg_payments")
    .upsert(
      slice.map((tgId) => ({
        memo: prize3000Memo(tgId),
        tg_id: tgId,
        kind: PRIZE3000_MARKER_KIND,
        ref: PRIZE3000_ID,
        amount: 0,
      })),
      { onConflict: "memo", ignoreDuplicates: true },
    )
    .select("tg_id");
  if (error) throw new Error(`prize3000 dedupe failed, nothing sent: ${error.message}`);

  const claimed = new Set((inserted ?? []).map((r: any) => Number(r.tg_id)).filter(Boolean));
  const recipients = prize3000RecipientsToSend(slice, slice.filter((id) => !claimed.has(id)));
  const skippedAlreadySent = slice.length - recipients.length;
  if (!recipients.length) return { sent: 0, failed: 0, skippedAlreadySent };

  const button = tgButton(PRIZE3000_BUTTON, { url: PRIZE3000_URL });
  let sent = 0, failed = 0;
  for (let i = 0; i < recipients.length; i += PRIZE3000_GROUP_SIZE) {
    const started = Date.now();
    const group = recipients.slice(i, i + PRIZE3000_GROUP_SIZE);
    const r = await broadcastSendPhoto(
      token, group, PRIZE3000_PHOTO_URL, PRIZE3000_CAPTION, button, PRIZE3000_GROUP_SIZE,
    );
    sent += r.sent;
    failed += r.failed;
    if (i + PRIZE3000_GROUP_SIZE < recipients.length) {
      const wait = PRIZE3000_GROUP_INTERVAL_MS - (Date.now() - started);
      if (wait > 0) await sleep(wait);
    }
  }
  return { sent, failed, skippedAlreadySent };
}

const emptyTick = (alreadyDone: boolean): Prize3000Tick => ({
  sent: 0, failed: 0, skippedAlreadySent: 0, batch: 0,
  batchSize: PRIZE3000_BATCH_SIZE, total: null, alreadyMarked: null,
  remaining: 0, done: alreadyDone, alreadyDone,
});

/** One prize-3000 tick: message the next batch of FIGGO users. Safe
 *  to call on every health hit and in parallel. */
export async function sendPrize3000Tick(sb: Sb): Promise<Prize3000Tick> {
  const token = process.env["NRG_BOT_TOKEN"]?.trim();
  if (!token) throw new Error("NRG_BOT_TOKEN missing");

  const { data: doneRow, error: doneError } = await sb
    .from("nrg_profit_ledger").select("id").eq("memo", PRIZE3000_DONE_MEMO).maybeSingle();
  if (doneError) throw new Error(doneError.message);
  if (doneRow) return emptyTick(true);

  const [allIds, markedIds] = await Promise.all([
    fetchAllTgIds(sb, "nrg_users"),
    fetchAllTgIds(sb, "nrg_payments", (q) =>
      q.eq("kind", PRIZE3000_MARKER_KIND).eq("ref", PRIZE3000_ID)),
  ]);
  const plan = prize3000BatchPlan(allIds, markedIds, PRIZE3000_BATCH_SIZE);

  let sent = 0, failed = 0, skippedAlreadySent = 0;
  if (plan.batch.length) {
    ({ sent, failed, skippedAlreadySent } = await claimAndSend(sb, token, plan.batch));
  }

  if (plan.done && plan.total > 0) {
    const { error } = await sb.from("nrg_profit_ledger").upsert(
      [{ source: PRIZE3000_DONE_SOURCE, amount_gram: 0, tg_id: null, memo: PRIZE3000_DONE_MEMO }],
      { onConflict: "memo", ignoreDuplicates: true },
    );
    if (error) throw new Error(`prize3000 done-marker failed: ${error.message}`);
  }

  return {
    sent, failed, skippedAlreadySent, batch: sent + failed,
    batchSize: PRIZE3000_BATCH_SIZE, total: plan.total,
    alreadyMarked: plan.alreadyMarked, remaining: plan.remaining,
    done: plan.done, alreadyDone: false,
  };
}
