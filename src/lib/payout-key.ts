// Payout wallet key derivation. Two schemes, by word count:
// - 24 words: classic TON mnemonic (@ton/crypto mnemonicToPrivateKey).
// - 12 words: BIP39 multichain phrase (Trust Wallet style) — BIP39 seed
//   (PBKDF2-HMAC-SHA512, 2048 rounds, salt "mnemonic"), then SLIP-0010
//   ed25519 hardened derivation at m/44'/607'/0' (TON coin type 607),
//   per docs.ton.org wallet mnemonics.
import { hmac_sha512, keyPairFromSeed, mnemonicToPrivateKey, mnemonicValidate, pbkdf2_sha512 } from "@ton/crypto";

export type PayoutKey = { publicKey: Buffer; secretKey: Buffer; scheme: "ton24" | "bip39-12" };

export async function derivePayoutKey(words: string[]): Promise<PayoutKey> {
  if (words.length === 24) {
    if (!(await mnemonicValidate(words))) throw new Error("payout wallet mnemonic invalid: 24 words but not a valid TON mnemonic");
    const key = await mnemonicToPrivateKey(words);
    return { ...key, scheme: "ton24" };
  }
  if (words.length === 12) {
    const phrase = words.join(" ").normalize("NFKD");
    const seed = await pbkdf2_sha512(phrase, "mnemonic", 2048, 64);
    // SLIP-0010 ed25519: master = HMAC-SHA512("ed25519 seed", seed);
    // child(i') = HMAC-SHA512(chainCode, 0x00 || key || uint32BE(i + 2^31)).
    let node = await hmac_sha512("ed25519 seed", seed);
    for (const index of [44, 607, 0]) {
      const idx = Buffer.alloc(4);
      idx.writeUInt32BE(index + 0x80000000);
      node = await hmac_sha512(node.subarray(32), Buffer.concat([Buffer.from([0]), node.subarray(0, 32), idx]));
    }
    const key = keyPairFromSeed(node.subarray(0, 32));
    return { ...key, scheme: "bip39-12" };
  }
  throw new Error(`payout wallet mnemonic invalid: expected 12 (BIP39) or 24 (TON) words, got ${words.length}`);
}
