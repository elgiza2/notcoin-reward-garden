// Withdrawals proof channel (the withdrawals channel) posting + health. Server-only:
// uses NRG_BOT_TOKEN from Lovable secrets, never returns it. Every failure
// returns Telegram's exact description so admin/health can show why a
// proof did not post (2026-12-15: posts silently never arrived — the old
// code only console.error'd, invisible in production).
import { plainButton } from "./tg-buttons";
import { withdrawalProofMarkup } from "./withdrawal-proof";

export const withdrawalsChannel = () => process.env["WITHDRAWALS_CHANNEL_ID"]?.trim() || "@teslaiio";

/** "the withdrawals channel" / "channel" / "-100123…" / "https://t.me/channel" ->
    chat_id Telegram accepts (username string or numeric id). */
export function normalizeChannelId(raw: string): string | number {
  const v = raw.trim().replace(/^https?:\/\/t\.me\//i, "").replace(/\/$/, "");
  if (/^-?\d+$/.test(v)) return Number(v);
  return v.startsWith("@") ? v : `@${v}`;
}

type TgResult = { ok: boolean; result?: any; error?: string };
async function tg(token: string, method: string, body: Record<string, unknown>): Promise<TgResult> {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(10_000),
    });
    const j = (await r.json().catch(() => ({}))) as any;
    if (r.ok && j.ok) return { ok: true, result: j.result };
    return { ok: false, error: `Telegram ${method} ${r.status}: ${j.description ?? "unknown error"}` };
  } catch (e) {
    return { ok: false, error: `Telegram ${method} network: ${e instanceof Error ? e.message : e}` };
  }
}

/** Post one proof message. Coloured (#g style) button first; if Telegram
    refuses the style field, retry once with a plain button. */
export async function postToWithdrawalsChannel(text: string): Promise<{ ok: boolean; messageId?: number; error?: string }> {
  const token = process.env["NRG_BOT_TOKEN"];
  if (!token) return { ok: false, error: "NRG_BOT_TOKEN secret missing" };
  if (!withdrawalsChannel()) return { ok: false, error: "WITHDRAWALS_CHANNEL_ID secret missing" };
  // Resolve @username to the numeric chat id first: sendMessage /
  // getChatMember with a channel username can fail ("member list is
  // inaccessible") even when the bot is admin; numeric id is canonical.
  const named = normalizeChannelId(withdrawalsChannel());
  const chat = await tg(token, "getChat", { chat_id: named });
  const chat_id = chat.ok && chat.result?.id ? chat.result.id : named;
  const base = { chat_id, parse_mode: "HTML", text, link_preview_options: { is_disabled: true } };
  const fancy = await tg(token, "sendMessage", { ...base, reply_markup: withdrawalProofMarkup() });
  if (fancy.ok) return { ok: true, messageId: fancy.result?.message_id };
  const plain = withdrawalProofMarkup().inline_keyboard.map((row) => row.map(plainButton));
  const retry = await tg(token, "sendMessage", { ...base, reply_markup: { inline_keyboard: plain } });
  if (retry.ok) return { ok: true, messageId: retry.result?.message_id };
  return { ok: false, error: retry.error ?? fancy.error };
}

/** Health: can the bot post to the channel? No secrets in the result.
    status "administrator"/"creator" + can_post_messages is required. */
export async function withdrawalsChannelHealth() {
  const channel = withdrawalsChannel();
  const token = process.env["NRG_BOT_TOKEN"];
  if (!token) return { channel, ok: false, error: "NRG_BOT_TOKEN secret missing" };
  if (!channel) return { channel, ok: false, error: "WITHDRAWALS_CHANNEL_ID secret missing" };
  const chat_id = normalizeChannelId(channel);
  const [me, chat] = await Promise.all([tg(token, "getMe", {}), tg(token, "getChat", { chat_id })]);
  if (!me.ok) return { channel, ok: false, error: me.error };
  if (!chat.ok) return { channel, bot: me.result?.username ?? null, ok: false, error: chat.error };
  const numericId = chat.result?.id ?? chat_id;
  let member = await tg(token, "getChatMember", { chat_id: numericId, user_id: me.result.id });
  if (!member.ok) {
    // Telegram refuses getChatMember in channels when the bot is not an
    // admin ("member list is inaccessible") — that error alone does not
    // prove the bot cannot post. Cross-check the administrators list.
    const admins = await tg(token, "getChatAdministrators", { chat_id: numericId });
    const mine = admins.ok ? (admins.result ?? []).find((a: any) => a.user?.id === me.result.id) : null;
    if (mine) member = { ok: true, result: mine };
    else return { channel, bot: me.result?.username ?? null, chatTitle: chat.result?.title ?? null,
      chatType: chat.result?.type ?? null, botStatus: null, canPostMessages: false, ok: false,
      error: `bot @${me.result?.username} is not an admin in ${channel} — add it as channel admin with "Post messages" permission (${member.error})` };
  }
  const status = member.result?.status ?? null;
  const canPost = status === "creator" || (status === "administrator" && member.result?.can_post_messages !== false);
  return {
    channel, bot: me.result?.username ?? null, chatTitle: chat.result?.title ?? null,
    chatType: chat.result?.type ?? null, botStatus: status,
    canPostMessages: member.result?.can_post_messages ?? null, ok: canPost,
    ...(canPost ? {} : { error: `bot is ${status} in channel — must be admin with post permission` }),
  };
}
