import { describe, expect, it } from "vitest";
import { Address, Cell, loadMessage } from "@ton/ton";
import { signVerify } from "@ton/crypto";
import { derivePayoutKey } from "./payout-key";
import { buildGramPayoutExternal, buildPayoutExternal, makePayoutWallet } from "./payout.server";

// Known BIP39 test phrase (same vector as payout-key.test.ts).
const WORDS = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about".split(" ");
const DEST = "UQCaWjsGzw2hgiU4zP9VrLjcXgKTwN_DKvpV9lyQZoxoN_9C";

describe("buildPayoutExternal BOC structure", () => {
  it.each(["v4", "v5"] as const)("%s undeployed: external-in, StateInit, signed body, jetton internal", async (version) => {
    const key = await derivePayoutKey(WORDS);
    const { wallet, bocBase64 } = buildPayoutExternal({
      version, publicKey: key.publicKey, secretKey: key.secretKey,
      seqno: 0, deployed: false, address: DEST, amountNot: 0.0001,
    });
    const cell = Cell.fromBoc(Buffer.from(bocBase64, "base64"))[0];
    const msg = loadMessage(cell.beginParse());
    expect(msg.info.type).toBe("external-in");
    expect((msg.info as any).dest.equals(wallet.address)).toBe(true);
    expect(msg.init?.code).toBeTruthy();
    expect(msg.init?.data).toBeTruthy();
    // StateInit must hash to the wallet address (else liteserver rejects).
    const { contractAddress } = await import("@ton/ton");
    expect(contractAddress(0, msg.init!).equals(wallet.address)).toBe(true);
    // Body signature verifies against the payout public key. V4 packs
    // signature first; V5 packs it last.
    const body = msg.body;
    const slice = body.beginParse();
    if (version === "v4") {
      const sig = slice.loadBuffer(64);
      const rest = slice.asBuilder().endCell();
      expect(signVerify(rest.hash(), sig, key.publicKey)).toBe(true);
      const s2 = rest.beginParse();
      expect(s2.loadUint(32)).toBe(wallet.walletId); // wallet_id
      const validUntil = s2.loadUint(32);
      expect(validUntil).toBeGreaterThan(Math.floor(Date.now() / 1000));
      expect(s2.loadUint(32)).toBe(0); // seqno
      expect(s2.loadUint(8)).toBe(0); // op: simple send
      s2.loadUint(8); // send mode
      const inner = s2.loadRef().beginParse();
      const { loadMessageRelaxed } = await import("@ton/ton");
      const relaxed = loadMessageRelaxed(inner);
      expect(relaxed.info.type).toBe("internal");
      expect((relaxed.info as any).dest.equals(Address.parse(DEST))).toBe(true);
      expect((relaxed.info as any).value.coins).toBe(10000000n); // 0.01 native gas attached
      expect((relaxed.info as any).bounce).toBe(true);
    } else {
      const bits = body.bits.length;
      const sigCell = body; // signature is trailing 512 bits of the cell
      const s = sigCell.beginParse();
      const signing = s.loadBits(bits - 512);
      const sig = s.loadBuffer(64);
      const { beginCell } = await import("@ton/ton");
      const signingCell = (()=>{const b=beginCell().storeBits(signing); for(const r of body.refs) b.storeRef(r); return b.endCell();})();
      expect(signVerify(signingCell.hash(), sig, key.publicKey)).toBe(true);
    }
  });

  it("deployed wallet: no StateInit, seqno carried in body", async () => {
    const key = await derivePayoutKey(WORDS);
    const { bocBase64 } = buildPayoutExternal({
      version: "v4", publicKey: key.publicKey, secretKey: key.secretKey,
      seqno: 7, deployed: true, address: DEST, amountNot: 0.001,
    });
    const msg = loadMessage(Cell.fromBoc(Buffer.from(bocBase64, "base64"))[0].beginParse());
    expect(msg.init).toBeFalsy();
    const slice = msg.body.beginParse();
    slice.loadBuffer(64);
    slice.loadUint(32); slice.loadUint(32);
    expect(slice.loadUint(32)).toBe(7);
    expect(makePayoutWallet("v4", key.publicKey).address.toString({ bounceable: false }))
      .toBe("UQAzWZa6nM5mJev91wGc7VCSfBoIsYRqKJpV78N8Add9-RKY");
  });
});

describe("buildGramPayoutExternal (100 GRAM referral contest prize)", () => {
  it.each(["v4", "v5"] as const)("%s: native GRAM amount goes to the winner address", async (version) => {
    const key = await derivePayoutKey(WORDS);
    const { bocBase64 } = buildGramPayoutExternal({
      version, publicKey: key.publicKey, secretKey: key.secretKey,
      seqno: 3, deployed: true, address: DEST, amountGram: 100,
    });
    const msg = loadMessage(Cell.fromBoc(Buffer.from(bocBase64, "base64"))[0].beginParse());
    expect(msg.info.type).toBe("external-in");
    expect(msg.init).toBeFalsy();
    if (version === "v4") {
      const slice = msg.body.beginParse();
      slice.loadBuffer(64); slice.loadUint(32); slice.loadUint(32);
      expect(slice.loadUint(32)).toBe(3); // seqno
      slice.loadUint(8); slice.loadUint(8); // op + send mode
      const { loadMessageRelaxed } = await import("@ton/ton");
      const relaxed = loadMessageRelaxed(slice.loadRef().beginParse());
      expect(relaxed.info.type).toBe("internal");
      expect((relaxed.info as any).dest.equals(Address.parse(DEST))).toBe(true);
      expect((relaxed.info as any).value.coins).toBe(100_000_000_000n); // exactly 100 GRAM
    }
  });
});
