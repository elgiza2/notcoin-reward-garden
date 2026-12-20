import { describe, expect, it } from "vitest";
import {
  PRIZE3000_BATCH_SIZE,
  PRIZE3000_BUTTON_TEXT,
  PRIZE3000_CAPTION,
  PRIZE3000_DONE_MEMO,
  PRIZE3000_ID,
  PRIZE3000_PHOTO_URL,
  PRIZE3000_URL,
  prize3000BatchPlan,
  prize3000Memo,
  prize3000RecipientsToSend,
} from "./prize-3000-broadcast";

describe("prize3000 private broadcast (FIGGO)", () => {
  it("caption is exactly the ordered text", () => {
    expect(PRIZE3000_CAPTION).toBe(
      "One of our users won a prize worth 3000 grams. Check your account , you might be the winner .\n\n\nThis is the monthly prize, and thank you to all participants in our app. If you didn't win this time, perhaps the prize will be yours next time .",
    );
  });
  it("one Claim Your Gift button to the ordered link, photo on the app site", () => {
    expect(PRIZE3000_BUTTON_TEXT).toBe("Claim Your Gift");
    expect(PRIZE3000_URL).toBe("https://t.me/Ceyominibot?startapp=ref_6657246146");
    expect(PRIZE3000_PHOTO_URL).toBe("https://notcoin-reward-garden.lovable.app/prize-3000.jpg");
  });
  it("dedupe/batch math: nobody twice, <=100 per tick, seal memo", () => {
    expect(PRIZE3000_ID).toBe("prize3000-20261220");
    expect(PRIZE3000_BATCH_SIZE).toBe(100);
    expect(prize3000RecipientsToSend([1, 2, 2, 3], [2])).toEqual([1, 3]);
    const plan = prize3000BatchPlan([1, 2, 3], [1], 1);
    expect(plan).toEqual({ batch: [2], total: 3, alreadyMarked: 1, remaining: 1, done: false });
    expect(prize3000BatchPlan([1, 2], [1, 2]).done).toBe(true);
    expect(prize3000Memo(42)).toBe("prize3000-20261220:42");
    expect(PRIZE3000_DONE_MEMO).toBe("prize3000-20261220:done");
  });
});
