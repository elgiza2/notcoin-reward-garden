import { describe, expect, it } from "vitest";
import {
  FROST_BROADCAST_BUTTON,
  FROST_BROADCAST_CAPTION,
  FROST_BROADCAST_REF,
  FROST_VIDEO_URL,
  FROST_AUTO_TICK_COOLDOWN_MS,
  FROST_BROADCAST_CHUNK,
  FROST_BROADCAST_CONCURRENCY,
  FROST_BROADCAST_PACE_MS,
  FROST_URL,
  frostBroadcastMemo,
  frostRecentClaimBlocks,
  frostTickDecision,
  pickUnmarkedUsers,
} from "./frost-broadcast";
import { parseButtonDef, tgButton } from "./tg-buttons";

describe("Frost video broadcast copy (frost-sunrise-2026-12-27)", () => {
  it("caption is exactly the ordered fully-bold text ending in a #p line", () => {
    expect(FROST_BROADCAST_CAPTION).toBe(
      [
        "<b>FROST</b>",
        "",
        "<b>Mine with the sunrise.</b>",
        "",
        "<b>Start mining, collect often, and invite friends to grow together.</b>",
        "",
        "<b>The one-time 0.05 GRAM mining start fee applies if not already paid.</b>",
        "",
        "#p",
      ].join("\n"),
    );
    expect(FROST_BROADCAST_CAPTION.endsWith("\n\n#p")).toBe(true);
    // Every non-empty line before the #p line is fully bold.
    for (const line of FROST_BROADCAST_CAPTION.split("\n").slice(0, -1)) {
      if (line) expect(line).toMatch(/^<b>.*<\/b>$/);
    }
  });

  it("no emoji, no raw URL, exact link only in the single button", () => {
    expect(FROST_BROADCAST_CAPTION).not.toMatch(/https?:\/\/|t\.me\//i);
    expect(FROST_BROADCAST_CAPTION).not.toMatch(/frostbot/i);
    expect(FROST_BROADCAST_CAPTION).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(FROST_URL).toBe("https://t.me/Treoibot?startapp=home");
    expect(FROST_VIDEO_URL).toBe("https://fero-mine.elgizastone.workers.dev/frost-sunrise-2026-12-27.webp");
    expect(FROST_BROADCAST_BUTTON).toBe("[Mine now #g]");
    const button = tgButton(FROST_BROADCAST_BUTTON, { url: FROST_URL });
    expect(button).toEqual({ text: "Mine now", style: "success", url: FROST_URL });
    expect(parseButtonDef(FROST_BROADCAST_BUTTON).text).toBe("Mine now");
    // No channel copy/buttons in this campaign.
    expect(FROST_BROADCAST_CAPTION).not.toMatch(/community|withdrawals channel/i);
  });

  it("fresh dedupe ref/memo, distinct from the 2026-12-18 blast", () => {
    expect(FROST_BROADCAST_REF).toBe("frost-sunrise-2026-12-27");
    expect(FROST_BROADCAST_REF).not.toBe("frost-broadcast-2026-12-18");
    expect(frostBroadcastMemo(123)).toBe("frost-sunrise-2026-12-27:123");
    expect(frostBroadcastMemo(123)).toBe(frostBroadcastMemo(123));
    expect(frostBroadcastMemo(124)).not.toBe(frostBroadcastMemo(123));
    expect(frostBroadcastMemo(123)).not.toBe("FROST-BROADCAST-2026-12-18-123");
  });
});

describe("pickUnmarkedUsers", () => {
  it("skips marked, dedupes, and caps the chunk", () => {
    expect(pickUnmarkedUsers([1, 2, 2, 3, 4, 0], [2], 10)).toEqual([1, 3, 4]);
    expect(pickUnmarkedUsers([1, 2, 3, 4], [], 2)).toEqual([1, 2]);
    expect(pickUnmarkedUsers([1, 2], [1, 2], 150)).toEqual([]);
  });
});

describe("Frost auto-tick gate", () => {
  const t0 = 1_700_000_000_000;
  it("runs first tick, then enforces cooldown, in-flight, and done latch", () => {
    expect(frostTickDecision({ inFlight: false, lastStartedAt: 0, done: false }, t0))
      .toEqual({ run: true });
    const cooling = frostTickDecision(
      { inFlight: false, lastStartedAt: t0, done: false }, t0 + 10_000);
    expect(cooling.run).toBe(false);
    if (!cooling.run) expect(cooling.retryAfterSec).toBe(20);
    expect(frostTickDecision(
      { inFlight: false, lastStartedAt: t0, done: false },
      t0 + FROST_AUTO_TICK_COOLDOWN_MS)).toEqual({ run: true });
    expect(frostTickDecision({ inFlight: true, lastStartedAt: 0, done: false }, t0).run)
      .toBe(false);
    expect(frostTickDecision({ inFlight: false, lastStartedAt: 0, done: true }, t0).run)
      .toBe(false);
  });

  it("recent claim by another tick blocks a parallel auto chunk", () => {
    expect(frostRecentClaimBlocks(null, t0)).toBe(false);
    expect(frostRecentClaimBlocks(t0 - 5_000, t0)).toBe(true);
    expect(frostRecentClaimBlocks(t0 - 25_000, t0)).toBe(false);
  });

  it("batch pacing stays under Telegram's ~30 msg/s bulk guideline", () => {
    expect(FROST_BROADCAST_CHUNK).toBe(150);
    const worstCasePerSec = FROST_BROADCAST_CONCURRENCY / (FROST_BROADCAST_PACE_MS / 1000);
    expect(worstCasePerSec).toBeLessThan(30);
  });
});
