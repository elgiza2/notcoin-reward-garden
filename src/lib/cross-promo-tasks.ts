// Cross-promo quest definitions for FIGGO's sister apps (Bo / VEIN /
// PawMine / Frost). Seeded into nrg_tasks by ensureCeyoTasks in zro.functions.ts
// (by URL, so re-seeding never duplicates) and claimed once per user via
// the nrg_task_claims primary key, paying the flat TASK_REWARD_NOT.
//
// Verification:
// - Join tasks carry a chat_id and are server-verified with Telegram
//   getChatMember — but that only works where the FIGGO bot is an admin
//   of the channel. Where it is not, Telegram refuses the member lookup
//   and the claim falls back to the instant open+return pattern used by
//   the non-verifiable tasks (Product Hunt / X / site): no wait timer,
//   Verify claims at once and the server claim stays claim-once.
// - Open-bot tasks have no chat_id: instant open+return only (the Bo one
//   additionally checks the shared-DB hor_users row server-side).

export type CrossPromoTask = {
  title: string;
  url: string;
  chat_id: string | null;
  sort: number;
};

/** Sister-app community channels promoted as join tasks. */
export const CROSS_PROMO_JOIN_CHATS = ["@oraien", "@noveoi", "@ggrmini", "@frosteso", "@frostwith"] as const;

/** New cross-promo tasks (Bo join/open already seeded at sort 5–6). */
export const CROSS_PROMO_TASKS: CrossPromoTask[] = [
  { title: "Join VEIN Community on Telegram", url: "https://t.me/noveoi", chat_id: "@noveoi", sort: 7 },
  { title: "Join PawMine Community on Telegram", url: "https://t.me/ggrmini", chat_id: "@ggrmini", sort: 8 },
  { title: "Open VEIN — Dig GRAM", url: "https://t.me/gramcraftiobot?startapp=home", chat_id: null, sort: 9 },
  { title: "Open PawMine — Mine DOGS", url: "https://t.me/PawMineAppBot?startapp=home", chat_id: null, sort: 10 },
  // Frost (Hamza 2026-12-18): name is "Frost" only, exact startapp link.
  // Open-bot task like VEIN/PawMine: instant open+return, no wait timer,
  // claim-once server-side, flat TASK_REWARD_NOT (0.5 NOT).
  { title: "Open Frost — Mine GRAM", url: "https://t.me/Treoibot?startapp=home", chat_id: null, sort: 11 },
  // Frost channels (Hamza 2026-12-18): join tasks verified via
  // getChatMember where the FIGGO bot can inspect the channel, else the
  // same instant open+return fallback as the other cross-promo joins.
  { title: "Join Frost Community on Telegram", url: "https://t.me/frosteso", chat_id: "@frosteso", sort: 12 },
  { title: "Join Frost Withdrawals on Telegram", url: "https://t.me/frostwith", chat_id: "@frostwith", sort: 13 },
  // MRKT open task (2026-12-29): open+return, claim-once, flat TASK_REWARD_NOT.
  { title: "Open MRKT", url: "https://t.me/mrkt/app?startapp=6657246146and768openplayhubrefand768utm_event=cboy_event_6657246146", chat_id: null, sort: 14 },
];

export function isCrossPromoJoinChat(chatId: string | null | undefined): boolean {
  return !!chatId && (CROSS_PROMO_JOIN_CHATS as readonly string[]).includes(chatId);
}

/** True when a failed getChatMember means "the FIGGO bot cannot see this
 *  channel's members" (not an admin / not a member), so a cross-promo
 *  join claim may fall back to the instant open+return pattern. Any other
 *  failure (rate limit, bad token, Telegram outage) is NOT a fallback —
 *  the claim must be retried, and FIGGO's own / paid join tasks never
 *  fall back at all. */
export function chatMemberFallbackAllowed(
  chatId: string | null | undefined,
  description: string | undefined,
): boolean {
  if (!isCrossPromoJoinChat(chatId) || !description) return false;
  return /member list is inaccessible|chat not found|bot is not a member|bot was kicked|not enough rights|chat_admin_required/i.test(
    description,
  );
}
