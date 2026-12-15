import { describe, expect, it, vi } from "vitest";
import { b64HashToHex, backoffMs, fetchRetry, matchPayoutEvent } from "./ton-chain";

describe("backoffMs", () => {
  it("grows exponentially and honors Retry-After", () => {
    expect(backoffMs(0, null, () => 0)).toBe(400);
    expect(backoffMs(2, null, () => 0)).toBe(1_500);
    expect(backoffMs(9, null, () => 0)).toBe(1_500);
    expect(backoffMs(0, 1)).toBe(1000);
    expect(backoffMs(0, 999)).toBe(2_000);
  });
});

describe("fetchRetry", () => {
  it("retries 429 then succeeds", async () => {
    vi.useFakeTimers();
    const fn = vi.fn()
      .mockResolvedValueOnce(new Response("slow down", { status: 429, headers: { "retry-after": "1" } }))
      .mockResolvedValueOnce(new Response("ok", { status: 200 }));
    const p = fetchRetry("https://tonapi.io/x", {}, 4, fn as any);
    await vi.runAllTimersAsync();
    expect((await p).status).toBe(200);
    expect(fn).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
  it("does not retry 4xx other than 429", async () => {
    const fn = vi.fn().mockResolvedValue(new Response("no", { status: 404 }));
    expect((await fetchRetry("https://tonapi.io/x", {}, 4, fn as any)).status).toBe(404);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("matchPayoutEvent", () => {
  const ev = (id: string, amount: number) => ({ event_id: id, actions: [{ type: "TonTransfer",
    TonTransfer: { recipient: { address: "0:abc" }, amount, comment: "Gram Garden payout" } }] });
  it("only matches new events with exact amount/recipient/comment", () => {
    expect(matchPayoutEvent([ev("old", 1000), ev("new", 1000)], new Set(["old"]), "0:abc", 1000)).toBe("new");
    expect(matchPayoutEvent([ev("new", 999)], new Set(), "0:abc", 1000)).toBeNull();
    expect(matchPayoutEvent([ev("new", 1000)], new Set(), "0:xyz", 1000)).toBeNull();
  });
  it("converts toncenter base64 tx hash to explorer hex", () => {
    expect(b64HashToHex("qls2EthqbBWqY577VrsZre86HhQ8GcT3rxc4u/KkIkc="))
      .toBe("aa5b3612d86a6c15aa639efb56bb19adef3a1e143c19c4f7af1738bbf2a42247");
  });
});
