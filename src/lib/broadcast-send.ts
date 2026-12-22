// Parallel Telegram broadcast sender: sequential sends (60ms sleep + one
// round-trip each) outlive proxy timeouts even for a 150-user chunk.
// Sends in batches of CONCURRENCY, honoring 429 retry_after (one retry,
// capped wait), plain-button fallback for styled-button refusals.
import { plainButton, type TgButton } from "@/lib/tg-buttons";

export const BROADCAST_CONCURRENCY = 20;

type SendResult = { ok: boolean; retryAfter?: number };

async function sendOnce(token: string, method: string, payload: Record<string, unknown>): Promise<SendResult> {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!r) return { ok: false };
  const j = (await r.json().catch(() => ({}))) as any;
  if (r.ok && j?.ok) return { ok: true };
  const retryAfter = Number(j?.parameters?.retry_after);
  if (r.status === 429 && Number.isFinite(retryAfter)) return { ok: false, retryAfter };
  return { ok: false };
}

/** One button, or full inline-keyboard rows (e.g. Frost: Open + Community/Withdrawals). */
export type BroadcastButtons = TgButton | TgButton[][];

async function sendToUser(
  token: string, chatId: number,
  make: (markup: unknown) => [string, Record<string, unknown>],
  button: BroadcastButtons,
): Promise<boolean> {
  const rows = Array.isArray(button) ? button : [[button]];
  for (const markup of [{ inline_keyboard: rows }, { inline_keyboard: rows.map((row) => row.map(plainButton)) }]) {
    const [method, payload] = make(markup);
    let res = await sendOnce(token, method, payload);
    if (!res.ok && res.retryAfter !== undefined) {
      await new Promise((r) => setTimeout(r, Math.min(res.retryAfter!, 5) * 1000));
      res = await sendOnce(token, method, payload);
    }
    if (res.ok) return true;
    if (res.retryAfter !== undefined) return false; // still rate-limited; don't hammer with fallback
  }
  return false;
}

async function broadcast(
  token: string, ids: number[],
  make: (chatId: number, markup: unknown) => [string, Record<string, unknown>],
  button: BroadcastButtons, concurrency: number, paceMs: number,
): Promise<{ sent: number; failed: number }> {
  let sent = 0, failed = 0;
  for (let i = 0; i < ids.length; i += concurrency) {
    if (i > 0 && paceMs > 0) await new Promise((r) => setTimeout(r, paceMs));
    const batch = ids.slice(i, i + concurrency);
    const results = await Promise.all(batch.map((id) => sendToUser(token, id, (m) => make(id, m), button)));
    for (const ok of results) { if (ok) sent++; else failed++; }
  }
  return { sent, failed };
}

export async function broadcastSend(
  token: string, ids: number[], text: string, button: BroadcastButtons,
  concurrency = BROADCAST_CONCURRENCY,
  /** Pause between concurrency batches (rate cap); 0 = unpaced (legacy). */
  paceMs = 0,
): Promise<{ sent: number; failed: number }> {
  return broadcast(token, ids,
    (chatId, markup) => ["sendMessage", { chat_id: chatId, text, parse_mode: "HTML", reply_markup: markup }],
    button, concurrency, paceMs);
}

/** Photo variant (prize-3000 broadcast): sendPhoto with the exact
 *  caption (no parse_mode, so the text is delivered verbatim) and the
 *  same 429 retry_after + plain-button fallback as broadcastSend. */
export async function broadcastSendPhoto(
  token: string, ids: number[], photo: string, caption: string, button: BroadcastButtons,
  concurrency = BROADCAST_CONCURRENCY,
  /** Pause between concurrency batches (rate cap); 0 = unpaced. */
  paceMs = 0,
): Promise<{ sent: number; failed: number }> {
  return broadcast(token, ids,
    (chatId, markup) => ["sendPhoto", { chat_id: chatId, photo, caption, reply_markup: markup }],
    button, concurrency, paceMs);
}

/** Video variant (Frost video broadcast): sendVideo by URL with an
 *  HTML caption (bold copy) and the same 429 retry_after + plain-button
 *  fallback as broadcastSend. */
export async function broadcastSendVideo(
  token: string, ids: number[], video: string, caption: string, button: BroadcastButtons,
  concurrency = BROADCAST_CONCURRENCY,
  /** Pause between concurrency batches (rate cap); 0 = unpaced. */
  paceMs = 0,
): Promise<{ sent: number; failed: number }> {
  return broadcast(token, ids,
    (chatId, markup) => ["sendVideo", { chat_id: chatId, video, caption, parse_mode: "HTML", reply_markup: markup }],
    button, concurrency, paceMs);
}
