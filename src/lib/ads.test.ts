import { describe, expect, it } from "vitest";
import { cleanSponsoredTitle } from "./ads";
describe("cleanSponsoredTitle", () => {
  it("rejects AdsGram garbage", () => {
    expect(cleanSponsoredTitle("go._task_123456 Start")).toBe("");
    expect(cleanSponsoredTitle("https://example.com/x")).toBe("");
    expect(cleanSponsoredTitle("a".repeat(40))).toBe("");
  });
  it("keeps real titles", () => {
    expect(cleanSponsoredTitle("Join Crypto Channel Start")).toBe("Join Crypto Channel");
  });
});
