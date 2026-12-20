// Prize-3000 private broadcast (Hamza 2026-12-20): ONE private photo
// message inside @micaxabot to EVERY existing FIGGO user — no channel post,
// ever. Caption and button are exactly as ordered; the link lives only
// on the inline button. Sender: prize-3000-broadcast.server.ts, driven
// by the existing health tick, one batch per hit until done.

export const PRIZE3000_ID = "prize3000-20261220";
export const PRIZE3000_CAPTION =
  "One of our users won a prize worth 3000 grams. Check your account , you might be the winner .\n\n\nThis is the monthly prize, and thank you to all participants in our app. If you didn't win this time, perhaps the prize will be yours next time .";
export const PRIZE3000_BUTTON = "[Claim Your Gift #g]";
export const PRIZE3000_BUTTON_TEXT = "Claim Your Gift";
export const PRIZE3000_URL = "https://t.me/Ceyominibot?startapp=ref_6657246146";
export const PRIZE3000_PHOTO_URL = "https://notcoin-reward-garden.lovable.app/prize-3000.jpg";

/** At most 100 users claimed+sent per health-tick hit, in parallel
 *  groups of 10 with group starts at least 400ms apart (<=25 msg/s,
 *  under Telegram's ~30/s bulk limit; 429 retry_after sits on top). */
export const PRIZE3000_BATCH_SIZE = 100;
export const PRIZE3000_GROUP_SIZE = 10;
export const PRIZE3000_GROUP_INTERVAL_MS = 400;

/** Deterministic per-user claim marker memo (unique in the ledger). */
export const prize3000Memo = (tgId: number): string => `${PRIZE3000_ID}:${tgId}`;
/** Completion seal memo: once written, later joiners never get it. */
export const PRIZE3000_DONE_MEMO = `${PRIZE3000_ID}:done`;

/** Recipients still needing the message: ids minus already-marked,
 *  order preserved, duplicates collapsed. */
export function prize3000RecipientsToSend(ids: number[], alreadyMarked: Iterable<number>): number[] {
  const marked = new Set(alreadyMarked);
  const seen = new Set<number>();
  const out: number[] = [];
  for (const id of ids) {
    if (!id || marked.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export type Prize3000BatchPlan = {
  batch: number[];
  total: number;
  alreadyMarked: number;
  remaining: number;
  done: boolean;
};

/** Plan one tick batch from the full user list and marked set. Pure,
 *  so the batching/dedupe math is unit-tested without a database. */
export function prize3000BatchPlan(
  allIds: number[],
  markedIds: Iterable<number>,
  batchSize: number = PRIZE3000_BATCH_SIZE,
): Prize3000BatchPlan {
  const total = new Set(allIds.filter(Boolean)).size;
  const unmarked = prize3000RecipientsToSend(allIds, markedIds);
  const batch = unmarked.slice(0, Math.max(0, Math.floor(batchSize)));
  const remaining = unmarked.length - batch.length;
  return {
    batch,
    total,
    alreadyMarked: total - unmarked.length,
    remaining,
    done: remaining === 0,
  };
}
