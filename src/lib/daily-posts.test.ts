import { describe, expect, it } from "vitest";
import { dailyPost } from "./daily-posts";
describe("daily post", () => {
  it("has no emoji, is bold and has an open-app button", () => {
    const p = dailyPost(new Date("2026-11-26"));
    expect(/\p{Extended_Pictographic}/u.test(p.caption)).toBe(false);
    expect(p.caption.startsWith("<b>")).toBe(true);
    expect(p.reply_markup.inline_keyboard[0]?.[0]?.text).toBe("Open the app");
  });
});
