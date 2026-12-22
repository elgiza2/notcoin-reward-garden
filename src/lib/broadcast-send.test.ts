import { afterEach, describe, expect, it, vi } from "vitest";
import { broadcastSendVideo } from "./broadcast-send";
import {
  FROST_BROADCAST_BUTTON,
  FROST_BROADCAST_CAPTION,
  FROST_URL,
  FROST_VIDEO_URL,
} from "./frost-broadcast";
import { tgButton } from "./tg-buttons";

describe("broadcastSendVideo (Frost video broadcast)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("posts sendVideo with the exact video, HTML caption and single button", async () => {
    const calls: { url: string; body: any }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: any) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    });

    const button = tgButton(FROST_BROADCAST_BUTTON, { url: FROST_URL });
    const r = await broadcastSendVideo(
      "test-token", [111, 222], FROST_VIDEO_URL, FROST_BROADCAST_CAPTION, button, 10, 0,
    );

    expect(r).toEqual({ sent: 2, failed: 0 });
    expect(calls).toHaveLength(2);
    for (const [i, call] of calls.entries()) {
      expect(call.url).toBe("https://api.telegram.org/bottest-token/sendVideo");
      expect(call.body).toEqual({
        chat_id: [111, 222][i],
        video: "https://gram-garden-quest.lovable.app/frost-promo.mp4",
        caption: FROST_BROADCAST_CAPTION,
        parse_mode: "HTML",
        reply_markup: {
          inline_keyboard: [[{ text: "Open Frost", style: "success", url: FROST_URL }]],
        },
      });
    }
  });

  it("falls back to a plain button when the styled button is refused", async () => {
    const bodies: any[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: any) => {
      const body = JSON.parse(init.body);
      bodies.push(body);
      const styled = "style" in body.reply_markup.inline_keyboard[0][0];
      return styled
        ? { ok: false, status: 400, json: async () => ({ ok: false }) }
        : { ok: true, status: 200, json: async () => ({ ok: true }) };
    });

    const button = tgButton(FROST_BROADCAST_BUTTON, { url: FROST_URL });
    const r = await broadcastSendVideo(
      "test-token", [111], FROST_VIDEO_URL, FROST_BROADCAST_CAPTION, button, 10, 0,
    );

    expect(r).toEqual({ sent: 1, failed: 0 });
    expect(bodies).toHaveLength(2);
    expect(bodies[1].reply_markup).toEqual({
      inline_keyboard: [[{ text: "Open Frost", url: FROST_URL }]],
    });
  });
});
