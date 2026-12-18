import { describe, expect, it } from "vitest";
import {
  FROST_BROADCAST_BUTTON,
  FROST_COMMUNITY_BUTTON,
  FROST_COMMUNITY_URL,
  FROST_WITHDRAWALS_BUTTON,
  FROST_WITHDRAWALS_URL,
  FROST_BROADCAST_TEXT,
  FROST_URL,
  frostBroadcastMemo,
  pickUnmarkedUsers,
} from "./frost-broadcast";
import { parseButtonDef, tgButton } from "./tg-buttons";

describe("Frost broadcast copy", () => {
  it("exact link only in the button, no raw link in text, Frost only", () => {
    expect(FROST_URL).toBe("https://t.me/Treoibot?startapp=home");
    expect(FROST_BROADCAST_TEXT).not.toMatch(/https?:\/\/|t\.me\//i);
    expect(FROST_BROADCAST_TEXT).not.toMatch(/frostbot/i);
    expect(FROST_BROADCAST_TEXT).toContain("<b>New task: Open Frost</b>");
    expect(FROST_BROADCAST_TEXT).toContain("0.5 NOT");
    const button = tgButton(FROST_BROADCAST_BUTTON, { url: FROST_URL });
    expect(button).toEqual({ text: "Open Frost", style: "success", url: FROST_URL });
    expect(parseButtonDef(FROST_BROADCAST_BUTTON).text).toBe("Open Frost");
    expect(FROST_BROADCAST_TEXT).toContain("Frost community");
    expect(FROST_BROADCAST_TEXT).toContain("withdrawals channel");
    expect(tgButton(FROST_COMMUNITY_BUTTON, { url: FROST_COMMUNITY_URL }))
      .toEqual({ text: "Community", style: "primary", url: "https://t.me/frosteso" });
    expect(tgButton(FROST_WITHDRAWALS_BUTTON, { url: FROST_WITHDRAWALS_URL }))
      .toEqual({ text: "Withdrawals", style: "primary", url: "https://t.me/frostwith" });
  });

  it("marker memo is deterministic per user", () => {
    expect(frostBroadcastMemo(123)).toBe("FROST-BROADCAST-2026-12-18-123");
    expect(frostBroadcastMemo(123)).toBe(frostBroadcastMemo(123));
    expect(frostBroadcastMemo(124)).not.toBe(frostBroadcastMemo(123));
  });
});

describe("pickUnmarkedUsers", () => {
  it("skips marked, dedupes, and caps the chunk", () => {
    expect(pickUnmarkedUsers([1, 2, 2, 3, 4, 0], [2], 10)).toEqual([1, 3, 4]);
    expect(pickUnmarkedUsers([1, 2, 3, 4], [], 2)).toEqual([1, 2]);
    expect(pickUnmarkedUsers([1, 2], [1, 2], 150)).toEqual([]);
  });
});
