import { describe, expect, it } from "vitest";
import { parseButtonDef, plainButton, tgButton } from "./tg-buttons";

describe("coloured button definitions", () => {
  it("maps #p/#r/#g to Telegram styles", () => {
    expect(parseButtonDef("[Join #p]")).toEqual({ text: "Join", style: "primary" });
    expect(parseButtonDef("[Delete #r]")).toEqual({ text: "Delete", style: "danger" });
    expect(parseButtonDef("[Mine now #g]")).toEqual({ text: "Mine now", style: "success" });
    expect(parseButtonDef("[Plain]")).toEqual({ text: "Plain" });
  });
  it("builds url/web_app buttons and strips fancy fields for fallback", () => {
    const b = tgButton("[Mine now #g]", { web_app: { url: "https://x" } }, "123");
    expect(b).toMatchObject({ text: "Mine now", style: "success", web_app: { url: "https://x" }, icon_custom_emoji_id: "123" });
    expect(plainButton(b)).toEqual({ text: "Mine now", web_app: { url: "https://x" } });
  });
});
