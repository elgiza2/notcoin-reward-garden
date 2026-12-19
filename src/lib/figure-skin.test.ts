import { describe, expect, it } from "vitest";
import {
  FIGURE_SKINS,
  FIGURE_SKIN_PRICE_GRAM,
  FIGURE_SKIN_PRICE_NOT,
  currentFigureSkin,
  equippedFigureSkin,
  figureSkinAnnouncementText,
  figureSkinBroadcastMemo,
  figureSkinBroadcastRef,
  figureSkinCommunityKey,
  figureSkinForWeek,
  figureSkinRef,
  figureSkinRefSellable,
  figureSkinWeekEndsAt,
  figureSkinWeekFromRef,
  figureSkinWeekKey,
} from "./figure-skin";
import { announcementKeyOk } from "./contest-offer";

const SAT = Date.parse("2026-12-19T12:00:00Z"); // Saturday, ISO 2026-W51

describe("figure skin drop", () => {
  it("price is exactly 1.75 GRAM (100 Stars $1.30 / GRAM ~$0.75, rounded)", () => {
    expect(FIGURE_SKIN_PRICE_GRAM).toBe(1.75);
    expect(FIGURE_SKIN_PRICE_NOT).toBe(12600); // 1.75 * 7200 bookkeeping
  });

  it("is cosmetic only: skins carry no mining/yield fields", () => {
    for (const skin of FIGURE_SKINS) {
      expect(Object.keys(skin).sort()).toEqual(["filter", "from", "glow", "id", "name", "to"]);
    }
  });

  it("uses ISO week keys (Mon 00:00 UTC) and ends next Monday", () => {
    expect(figureSkinWeekKey(SAT)).toBe("2026-W51");
    expect(figureSkinWeekKey(Date.parse("2026-12-14T00:00:00Z"))).toBe("2026-W51"); // Monday
    expect(figureSkinWeekKey(Date.parse("2026-12-13T23:59:59Z"))).toBe("2026-W50"); // Sunday before
    expect(figureSkinWeekKey(Date.parse("2027-01-01T12:00:00Z"))).toBe("2026-W53");
    expect(new Date(figureSkinWeekEndsAt(SAT)).toISOString()).toBe("2026-12-21T00:00:00.000Z");
  });

  it("rotates deterministically: same week same skin, next week different", () => {
    expect(currentFigureSkin(SAT).weekKey).toBe("2026-W51");
    expect(figureSkinForWeek("2026-W51")).toEqual(figureSkinForWeek("2026-W51"));
    expect(figureSkinForWeek("2026-W52").id).not.toBe(figureSkinForWeek("2026-W51").id);
    expect(figureSkinForWeek("2027-W01").id).not.toBe(figureSkinForWeek("2026-W53").id);
  });

  it("memo ref round-trips and only current/previous week is sellable", () => {
    expect(figureSkinRef("2026-W51")).toBe("2026w51");
    expect(figureSkinWeekFromRef("2026w51")).toBe("2026-W51");
    expect(figureSkinWeekFromRef("2026-W51")).toBeNull();
    expect(figureSkinWeekFromRef("2026w99")).toBeNull();
    expect(figureSkinRefSellable("2026w51", SAT)).toBe("2026-W51");
    // Paid Sunday night, confirmed after Monday rollover: previous week ok.
    expect(figureSkinRefSellable("2026w51", Date.parse("2026-12-21T00:05:00Z"))).toBe("2026-W51");
    expect(figureSkinRefSellable("2026w50", SAT)).toBeNull(); // expired drop, grace over
    expect(figureSkinRefSellable("2026w50", Date.parse("2026-12-14T01:00:00Z"))).toBe("2026-W50"); // grace
    expect(figureSkinRefSellable("2026w52", SAT)).toBeNull(); // future drop
    expect(figureSkinRefSellable("", SAT)).toBeNull();
  });

  it("equips the latest owned skin, ignores junk", () => {
    expect(equippedFigureSkin([])).toBeNull();
    expect(equippedFigureSkin(["junk", "2026-W50", "2026-W51"])?.weekKey).toBe("2026-W51");
  });

  it("announcement is clean: bold, price/benefits, no emoji, no raw link", () => {
    const text = figureSkinAnnouncementText(SAT);
    expect(text).toContain("<b>New Figure Skin Drop</b>");
    expect(text).toContain(`<b>${currentFigureSkin(SAT).skin.name}</b>`);
    expect(text).toContain("<b>Price: 1.75 GRAM</b>");
    expect(text).toContain("Cosmetic only");
    expect(text).toContain("2026-W51");
    expect(text).not.toMatch(/https?:\/\/|t\.me\//);
    expect(text).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
  });

  it("dedupe keys are deterministic per week/user", () => {
    expect(figureSkinBroadcastMemo("2026-W51", 42)).toBe("SKIN-BROADCAST-2026-W51-42");
    expect(figureSkinBroadcastRef("2026-W51")).toBe("skin-2026-w51");
    expect(figureSkinCommunityKey("2026-W51")).toBe("figgo-skin-community-2026-w51");
  });
});

describe("skin-announce retry-key fallback (like Chery)", () => {
  const req = (key: string) =>
    new Request("https://x/api/public/offer/skin-announce", {
      method: "POST",
      headers: { "x-retry-key": key },
    });
  const sha = async (t: string) =>
    [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

  it("accepts env key and bot-token derived key, rejects others", async () => {
    const prev = process.env["PAYOUT_RETRY_KEY"];
    try {
      delete process.env["PAYOUT_RETRY_KEY"];
      const derived = await sha("nrg-payout-retry:test-token");
      expect(await announcementKeyOk(req(derived), "test-token", "nrg-payout-retry")).toBe(true);
      expect(await announcementKeyOk(req("wrong"), "test-token", "nrg-payout-retry")).toBe(false);
      expect(await announcementKeyOk(req(derived), undefined, "nrg-payout-retry")).toBe(false);
      process.env["PAYOUT_RETRY_KEY"] = "env-secret";
      expect(await announcementKeyOk(req("env-secret"), undefined, "nrg-payout-retry")).toBe(true);
    } finally {
      if (prev === undefined) delete process.env["PAYOUT_RETRY_KEY"];
      else process.env["PAYOUT_RETRY_KEY"] = prev;
    }
  });
});

describe("skin announcement auto-fire on bot/health GET (no key, like Bo/Chery)", () => {
  it("bot GET ticks the announcement before the health-key gate and reports it", async () => {
    const { readFileSync } = await import("node:fs");
    const bot = readFileSync("src/routes/api/public/zro/bot.ts", "utf8");
    const tickAt = bot.indexOf("const figureSkinAnnouncement = await figureSkinAnnouncementTick();");
    const keyGateAt = bot.indexOf("if (!(await healthKeyOk(request)))");
    expect(tickAt).toBeGreaterThan(-1);
    expect(keyGateAt).toBeGreaterThan(tickAt); // no key needed to auto-fire
    expect(bot).toContain("announceFigureSkinDrop(await db())");
    expect(bot).toContain("skinAnnounceInFlight"); // one at a time per instance
    expect(bot).toContain("figureSkinAnnouncement });"); // public response reports it
  });
});
