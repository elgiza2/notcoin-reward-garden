// Parallel Telegram broadcast sender: sequential sends (60ms sleep + one
// round-trip each) outlive proxy timeouts even for a 150-user chunk.
// Sends in batches of CONCURRENCY, honoring 429 retry_after (one retry,
// capped wait), plain-button fallback for styled-button refusals.
import { plainButton, type TgButton } from "@/lib/tg-buttons";

export const BROADCAST_CONCURRENCY = 20;

type SendResult = { ok: boolean; retryAfter?: number };

async function sendOnce(token: string, chatId: number, text: string, markup: unknown): Promise<SendResult> {
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", reply_markup: markup }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!r) return { ok: false };
  const j = (await r.json().catch(() => ({}))) as any;
  if (r.ok && j?.ok) return { ok: true };
  const retryAfter = Number(j?.parameters?.retry_after);
  if (r.status === 429 && Number.isFinite(retryAfter)) return { ok: false, retryAfter };
  return { ok: false };
}

/** One button, or rows of buttons for multi-button broadcasts. */
export type BroadcastButtons = TgButton | TgButton[][];

async function sendToUser(token: string, chatId: number, text: string, button: BroadcastButtons): Promise<boolean> {
  const rows = Array.isArray(button) ? button : [[button]];
  for (const markup of [
    { inline_keyboard: rows },
    { inline_keyboard: rows.map((row) => row.map(plainButton)) },
  ]) {
    let res = await sendOnce(token, chatId, text, markup);
    if (!res.ok && res.retryAfter !== undefined) {
      await new Promise((r) => setTimeout(r, Math.min(res.retryAfter!, 5) * 1000));
      res = await sendOnce(token, chatId, text, markup);
    }
    if (res.ok) return true;
    if (res.retryAfter !== undefined) return false; // still rate-limited; don't hammer with fallback
  }
  return false;
}

export async function broadcastSend(
  token: string, ids: number[], text: string, button: BroadcastButtons,
  concurrency = BROADCAST_CONCURRENCY,
  /** Pause between concurrency batches (rate cap); 0 = unpaced (legacy). */
  paceMs = 0,
): Promise<{ sent: number; failed: number }> {
  let sent = 0, failed = 0;
  for (let i = 0; i < ids.length; i += concurrency) {
    if (i > 0 && paceMs > 0) await new Promise((r) => setTimeout(r, paceMs));
    const batch = ids.slice(i, i + concurrency);
    const results = await Promise.all(batch.map((id) => sendToUser(token, id, text, button)));
    for (const ok of results) { if (ok) sent++; else failed++; }
  }
  return { sent, failed };
}
