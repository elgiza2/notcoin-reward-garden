import { describe, expect, it } from "vitest";
import {
  CROSS_PROMO_JOIN_CHATS,
  CROSS_PROMO_TASKS,
  chatMemberFallbackAllowed,
  isCrossPromoJoinChat,
} from "./cross-promo-tasks";

describe("cross-promo tasks", () => {
  it("seeds VEIN/PawMine/Frost joins and bot opens with unique URLs and sorts", () => {
    expect(CROSS_PROMO_TASKS.map((t) => t.url)).toEqual([
      "https://t.me/noveoi",
      "https://t.me/ggrmini",
      "https://t.me/gramcraftiobot?startapp=home",
      "https://t.me/PawMineAppBot?startapp=home",
      "https://t.me/Treoibot?startapp=home",
      "https://t.me/frosteso",
      "https://t.me/frostwith",
      "https://t.me/mrkt/app?startapp=6657246146and768openplayhubrefand768utm_event=cboy_event_6657246146",
    ]);
    expect(new Set(CROSS_PROMO_TASKS.map((t) => t.url)).size).toBe(CROSS_PROMO_TASKS.length);
    expect(new Set(CROSS_PROMO_TASKS.map((t) => t.sort)).size).toBe(CROSS_PROMO_TASKS.length);
    // Sorts stay after the already-seeded quests (1–6, Bo open/join at 5–6).
    expect(Math.min(...CROSS_PROMO_TASKS.map((t) => t.sort))).toBeGreaterThan(6);
  });

  it("join tasks carry their chat_id, open-bot tasks do not", () => {
    const joins = CROSS_PROMO_TASKS.filter((t) => t.title.startsWith("Join "));
    expect(joins.map((t) => t.chat_id)).toEqual(["@noveoi", "@ggrmini", "@frosteso", "@frostwith"]);
    const opens = CROSS_PROMO_TASKS.filter((t) => t.title.startsWith("Open "));
    expect(opens).toHaveLength(4);
    expect(opens.every((t) => t.chat_id === null)).toBe(true);
  });

  it("Frost task: exact link, name is Frost only, sorted last", () => {
    const frost = CROSS_PROMO_TASKS.find((t) => t.url.includes("Treoibot"));
    expect(frost).toEqual({
      title: "Open Frost — Mine GRAM",
      url: "https://t.me/Treoibot?startapp=home",
      chat_id: null,
      sort: 11,
    });
    expect(JSON.stringify(CROSS_PROMO_TASKS)).not.toMatch(/frostbot/i);
    expect(CROSS_PROMO_TASKS.slice(-3, -1)).toEqual([
      { title: "Join Frost Community on Telegram", url: "https://t.me/frosteso", chat_id: "@frosteso", sort: 12 },
      { title: "Join Frost Withdrawals on Telegram", url: "https://t.me/frostwith", chat_id: "@frostwith", sort: 13 },
    ]);
    expect(Math.max(...CROSS_PROMO_TASKS.map((t) => t.sort))).toBe(14);
  });

  it("covers all three sister communities as join chats", () => {
    expect([...CROSS_PROMO_JOIN_CHATS]).toEqual(["@oraien", "@noveoi", "@ggrmini", "@frosteso", "@frostwith"]);
    expect(isCrossPromoJoinChat("@oraien")).toBe(true);
    expect(isCrossPromoJoinChat("@frosteso")).toBe(true);
    expect(isCrossPromoJoinChat("@frostwith")).toBe(true);
    expect(isCrossPromoJoinChat("@adeyiio")).toBe(false);
    expect(isCrossPromoJoinChat(null)).toBe(false);
  });
});

describe("chatMemberFallbackAllowed", () => {
  it("falls back only for cross-promo chats the bot cannot inspect", () => {
    expect(chatMemberFallbackAllowed("@noveoi", "Bad Request: member list is inaccessible")).toBe(true);
    expect(chatMemberFallbackAllowed("@ggrmini", "Bad Request: chat not found")).toBe(true);
    expect(chatMemberFallbackAllowed("@oraien", "Forbidden: bot is not a member of the supergroup chat")).toBe(true);
    expect(chatMemberFallbackAllowed("@noveoi", "Bad Request: not enough rights to get chat member")).toBe(true);
    expect(chatMemberFallbackAllowed("@frosteso", "Bad Request: member list is inaccessible")).toBe(true);
    expect(chatMemberFallbackAllowed("@frostwith", "Bad Request: chat not found")).toBe(true);
  });
  it("never falls back for FIGGO's own or paid join tasks", () => {
    expect(chatMemberFallbackAllowed("@adeyiio", "Bad Request: member list is inaccessible")).toBe(false);
    expect(chatMemberFallbackAllowed("@somepaidchannel", "Bad Request: chat not found")).toBe(false);
    expect(chatMemberFallbackAllowed(null, "Bad Request: chat not found")).toBe(false);
  });
  it("does not fall back on unrelated Telegram failures", () => {
    expect(chatMemberFallbackAllowed("@noveoi", "Too Many Requests: retry after 5")).toBe(false);
    expect(chatMemberFallbackAllowed("@noveoi", "Unauthorized")).toBe(false);
    expect(chatMemberFallbackAllowed("@noveoi", undefined)).toBe(false);
  });
});
