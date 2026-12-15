import { describe, expect, it } from "vitest";
import { WalletContractV4 } from "@ton/ton";
import { derivePayoutKey } from "./payout-key";

describe("derivePayoutKey", () => {
  it("12-word BIP39 derives TON m/44'/607'/0' (known vector)", async () => {
    // Standard BIP39 test phrase; expected v4r2 address from public
    // TON BIP39 references (Trust Wallet path).
    const words = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about".split(" ");
    const key = await derivePayoutKey(words);
    expect(key.scheme).toBe("bip39-12");
    const wallet = WalletContractV4.create({ workchain: 0, publicKey: key.publicKey });
    expect(wallet.address.toString({ bounceable: false })).toBe(
      "UQAzWZa6nM5mJev91wGc7VCSfBoIsYRqKJpV78N8Add9-RKY",
    );
  });

  it("rejects other word counts", async () => {
    await expect(derivePayoutKey(["abandon"])).rejects.toThrow(/12 \(BIP39\) or 24/);
  });
});
