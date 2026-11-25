import { describe, expect, it } from "vitest";
import { shouldOfferRewardAd } from "./interstitial-policy";

const ready = { configured: true, visible: true, occupied: false, elapsed: 120_000, chance: 0.1 };
describe("random Adsgram reward offers", () => {
  it("requires a configured Adsgram block", () => {
    expect(shouldOfferRewardAd({ ...ready, configured: false })).toBe(false);
    expect(shouldOfferRewardAd(ready)).toBe(true);
  });
  it("never interrupts dialogs, wallet handoffs or another ad", () => {
    expect(shouldOfferRewardAd({ ...ready, occupied: true })).toBe(false);
    expect(shouldOfferRewardAd({ ...ready, visible: false })).toBe(false);
  });
  it("spaces random opportunities at least two minutes apart", () => {
    expect(shouldOfferRewardAd({ ...ready, elapsed: 119_999 })).toBe(false);
    expect(shouldOfferRewardAd({ ...ready, chance: 0.35 })).toBe(false);
  });
});