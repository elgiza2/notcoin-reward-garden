// Automatic NOT payouts from the payout wallet. Server-only: the wallet
// mnemonic lives in the PAYOUT_WALLET_MNEMONIC Lovable secret, never in code.
// 12 words = BIP39 multichain (Trust Wallet, m/44'/607'/0'); 24 words =
// classic TON mnemonic. Chain access goes through ton-chain.ts (tonapi
// primary, toncenter fallback, 429 backoff) — keyless toncenter alone
// rate-limited every payout. The funded wallet version (V4/V5) is detected
// once and cached (module cache + optional PAYOUT_WALLET_VERSION secret),
// so a normal payout is: 1 balance call + 1 seqno call + 1 broadcast.
import { Address, SendMode, WalletContractV4, WalletContractV5R1, beginCell, external, internal, storeMessage, toNano } from "@ton/ton";
import { derivePayoutKey } from "./payout-key";
import { chainBalance, chainEvents, chainJettonWallet, chainResolvePayoutTx, chainSendBoc, chainSeqnoFresh, chainWalletState, notePayoutBroadcast, sleep } from "./ton-chain";

export type PayoutVersion = "v4" | "v5";
type Version = PayoutVersion;
let cachedVersion: Version | null = null;

export const makePayoutWallet = (version: Version, publicKey: Buffer) =>
  version === "v5"
    ? WalletContractV5R1.create({ workchain: 0, publicKey })
    : WalletContractV4.create({ workchain: 0, publicKey });
const makeWallet = makePayoutWallet;

/** Build the signed external message cell exactly as TonClient's provider
    does: external({to, init only when undeployed, body: createTransfer}).
    NOT is a jetton: internal message to the sender's NOT jetton wallet
    with a TEP-74 transfer body (op 0xf8a7ea5), 0.01 native TON attached
    for gas (excess returns to the payout wallet). Exported for tests. */
export function buildPayoutExternal(args: {
  version: Version; publicKey: Buffer; secretKey: Buffer;
  seqno: number; deployed: boolean; address: string; amountNot: number; jettonWallet?: string;
}) {
  const wallet = makeWallet(args.version, args.publicKey);
  const body = beginCell()
    .storeUint(0xf8a7ea5, 32).storeUint(0, 64)
    .storeCoins(BigInt(Math.round(args.amountNot * 1e9)))
    .storeAddress(Address.parse(args.address))
    .storeAddress(wallet.address)
    .storeBit(false).storeCoins(1n)
    .storeBit(true).storeRef(beginCell().storeUint(0, 32).storeStringTail("FIGGO Mine payout").endCell())
    .endCell();
  const message = internal({ to: args.jettonWallet ?? args.address, value: "0.01", bounce: true, body });
  const transfer = args.version === "v5"
    ? (wallet as WalletContractV5R1).createTransfer({ seqno: args.seqno, secretKey: args.secretKey, sendMode: SendMode.PAY_GAS_SEPARATELY, messages: [message] })
    : (wallet as WalletContractV4).createTransfer({ seqno: args.seqno, secretKey: args.secretKey, messages: [message] });
  const externalCell = beginCell()
    .store(storeMessage(external({
      to: wallet.address,
      init: args.deployed ? undefined : wallet.init,
      body: transfer,
    })))
    .endCell();
  return { wallet, transfer, externalCell, bocBase64: externalCell.toBoc().toString("base64") };
}

/** Payout wallet public info for health checks: derived addresses,
    balances, deployed state and seqno per version. No secret material. */
export async function payoutWalletInfo() {
  const words = (process.env["PAYOUT_WALLET_MNEMONIC"] ?? "").trim().split(/\s+/).filter(Boolean);
  const key = await derivePayoutKey(words);
  const out: Record<string, unknown> = { scheme: key.scheme };
  for (const version of ["v5", "v4"] as Version[]) {
    const wallet = makeWallet(version, key.publicKey);
    const address = wallet.address.toString({ bounceable: false });
    try {
      // Sequential on purpose: parallel v4+v5 bursts tripped anonymous 429s.
      const balance = await chainBalance(address);
      const state = await chainWalletState(address);
      let notBalance: number | null = null;
      try { notBalance = Number((await chainJettonWallet(address)).balance) / 1e9; } catch { /* no NOT yet */ }
      out[version] = { address, nativeBalance: Number(balance) / 1e9, notBalance, deployed: state.deployed, seqno: state.seqno };
    } catch (e) {
      out[version] = { address, error: e instanceof Error ? e.message : String(e) };
    }
  }
  return out;
}

/** Send `amountNot` NOT (jetton) to `address`. Returns the on-chain transaction
    hash (hex) so the wallet history can link to tonviewer. Throws when the
    secret is missing/invalid, the payout wallet is underfunded, or the send
    cannot be confirmed. */
/** `reserveNot`: automatic sends stop (throw, row stays pending) when
 *  they would take the payout wallet below this NOT reserve — pool-low
 *  drain protection. Owner approve/send passes 0. */
export async function sendNotPayout(address: string, amountNot: number, reserveNot = 0): Promise<string> {
  const words = (process.env["PAYOUT_WALLET_MNEMONIC"] ?? "").trim().split(/\s+/).filter(Boolean);
  const key = await derivePayoutKey(words);
  const neededNot = BigInt(Math.round(amountNot * 1e9)); const neededGas = toNano("0.012");
  const envVersion = process.env["PAYOUT_WALLET_VERSION"];
  const order: Version[] = cachedVersion ? [cachedVersion]
    : envVersion === "v4" || envVersion === "v5" ? [envVersion]
    : ["v5", "v4"]; // funded wallet is V5 (302 NOT, 2026-12-16); cached after first success
  let chosen: { version: Version; wallet: ReturnType<typeof makeWallet>; balance: bigint; notBal: bigint; jettonWallet: string } | null = null;
  const seen: string[] = [];
  let readable = false;
  for (const version of order) {
    const wallet = makeWallet(version, key.publicKey);
    let balance: bigint; let notBal: bigint; let jettonWallet: string;
    try {
      balance = await chainBalance(wallet.address.toString());
      const j = await chainJettonWallet(wallet.address.toString());
      notBal = j.balance; jettonWallet = j.wallet; readable = true;
    } catch (e) {
      // A 429 lookup failure is NOT zero balance — record and try the
      // other version; never report "underfunded" on unreadable data.
      seen.push(`${version} unreadable: ${e instanceof Error ? e.message : e}`);
      continue;
    }
    seen.push(`${version} ${wallet.address.toString()} = ${Number(notBal) / 1e9} NOT, ${Number(balance) / 1e9} native`);
    const cand = { version, wallet, balance, notBal, jettonWallet };
    if (notBal >= neededNot + BigInt(Math.round(Math.max(0, reserveNot) * 1e9)) && balance >= neededGas) { chosen = cand; break; }
    if (!chosen || notBal > chosen.notBal) chosen = cand;
  }
  if (!readable) throw new Error(`cannot read payout wallet balances (providers rate-limited?): ${seen.join("; ")}`);
  if (!chosen || chosen.notBal < neededNot || chosen.balance < neededGas) {
    cachedVersion = null; // re-detect next time; funding may land on the other version
    throw new Error(`payout wallet underfunded (${key.scheme}): ${seen.join("; ")}; needs ${amountNot} NOT + 0.012 native gas`);
  }
  if (reserveNot > 0 && chosen.notBal < neededNot + BigInt(Math.round(reserveNot * 1e9))) {
    throw new Error(
      `held: payout pool low — wallet has ${Number(chosen.notBal) / 1e9} NOT, auto-send of ${amountNot} NOT would breach the ${reserveNot} NOT reserve; auto-send stopped until funded or an owner approves in /101`);
  }
  cachedVersion = chosen.version;
  const from = chosen.wallet.address.toString();
  // Real deployed state + seqno (never a guessed 0): StateInit goes on
  // only when undeployed, seqno must match the contract exactly.
  const { deployed, seqno } = await chainWalletState(from);
  const { bocBase64 } = buildPayoutExternal({
    version: chosen.version, publicKey: key.publicKey, secretKey: key.secretKey,
    seqno, deployed, address, amountNot, jettonWallet: chosen.jettonWallet,
  });
  // Snapshot event ids BEFORE broadcast so resolution only matches the
  // new transaction (same amount/recipient repeats are common).
  const seenEvents = new Set<string>();
  try { for (const e of await chainEvents(from, 10)) seenEvents.add(e.event_id); } catch { /* best effort */ }
  await chainSendBoc(bocBase64);
  notePayoutBroadcast(from, seqno); // next payout uses seqno+1 even if reads 429
  const destRaw = Address.parse(address).toRawString();
  const destFriendly = Address.parse(address).toString();
  const nano = Number(toNano(amountNot.toFixed(9)));
  // Wait for seqno to move (real send), then resolve the REAL tx hash.
  // transfer.hash() is the signed body cell hash — tonviewer 404s it and
  // wallet-history links broke (2026-12-15); never store it as tx_hash.
  for (let i = 0; i < 10; i++) {
    await sleep(1200);
    try { if ((await chainSeqnoFresh(from)) > seqno) break; } catch { /* keep waiting */ }
  }
  const tx = await chainResolvePayoutTx(from, destRaw, destFriendly, nano, seenEvents);
  if (tx) return tx;
  // Broadcast accepted but indexing lagged past the poll window. Still
  // mark paid (a retry would double-pay) with an empty hash: history
  // shows no link rather than a broken one, admin can backfill.
  console.error("payout tx hash unresolved after broadcast", { from, address, amountNot });
  return "";
}

/** Build a native GRAM (TON) payout external: internal message carrying
 *  the amount itself, with a text comment. Exported for tests. */
export function buildGramPayoutExternal(args: {
  version: Version; publicKey: Buffer; secretKey: Buffer;
  seqno: number; deployed: boolean; address: string; amountGram: number;
  comment?: string;
}) {
  const wallet = makeWallet(args.version, args.publicKey);
  const body = beginCell()
    .storeUint(0, 32)
    .storeStringTail(args.comment ?? "FIGGO referral contest prize")
    .endCell();
  const message = internal({
    to: args.address,
    value: toNano(args.amountGram.toFixed(9)),
    bounce: true,
    body,
  });
  const transfer = args.version === "v5"
    ? (wallet as WalletContractV5R1).createTransfer({ seqno: args.seqno, secretKey: args.secretKey, sendMode: SendMode.PAY_GAS_SEPARATELY, messages: [message] })
    : (wallet as WalletContractV4).createTransfer({ seqno: args.seqno, secretKey: args.secretKey, messages: [message] });
  const externalCell = beginCell()
    .store(storeMessage(external({
      to: wallet.address,
      init: args.deployed ? undefined : wallet.init,
      body: transfer,
    })))
    .endCell();
  return { wallet, transfer, externalCell, bocBase64: externalCell.toBoc().toString("base64") };
}

/** Send `amountGram` native GRAM from the shared payout wallet. This is
 *  only ever called from an explicit owner pay tap (referral contest).
 *  Refuses before signing unless the wallet holds amount + reserve, so
 *  an unfunded owner liability can never partially send or drain the
 *  gas the NOT payouts need. Returns the tx hash ("" if indexing lagged
 *  past the poll window after an accepted broadcast — never re-send). */
export async function sendGramPayout(address: string, amountGram: number, reserveGram = 0.05): Promise<string> {
  if (!(amountGram > 0)) throw new Error("invalid GRAM amount");
  const words = (process.env["PAYOUT_WALLET_MNEMONIC"] ?? "").trim().split(/\s+/).filter(Boolean);
  const key = await derivePayoutKey(words);
  const needed = toNano(amountGram.toFixed(9)) + toNano(Math.max(0, reserveGram).toFixed(9));
  const envVersion = process.env["PAYOUT_WALLET_VERSION"];
  const order: Version[] = cachedVersion ? [cachedVersion]
    : envVersion === "v4" || envVersion === "v5" ? [envVersion]
    : ["v5", "v4"];
  let chosen: { version: Version; wallet: ReturnType<typeof makeWallet>; balance: bigint } | null = null;
  const seen: string[] = [];
  let readable = false;
  for (const version of order) {
    const wallet = makeWallet(version, key.publicKey);
    try {
      const balance = await chainBalance(wallet.address.toString());
      readable = true;
      seen.push(`${version} ${wallet.address.toString()} = ${Number(balance) / 1e9} GRAM`);
      const cand = { version, wallet, balance };
      if (balance >= needed) { chosen = cand; break; }
      if (!chosen || balance > chosen.balance) chosen = cand;
    } catch (e) {
      seen.push(`${version} unreadable: ${e instanceof Error ? e.message : e}`);
    }
  }
  if (!readable) throw new Error(`cannot read payout wallet balances (providers rate-limited?): ${seen.join("; ")}`);
  if (!chosen || chosen.balance < needed) {
    cachedVersion = null;
    throw new Error(
      `payout wallet underfunded for GRAM prize (${key.scheme}): ${seen.join("; ")}; needs ${amountGram} GRAM + ${reserveGram} GRAM reserve — fund the owner/shared wallet, nothing was sent`);
  }
  cachedVersion = chosen.version;
  const from = chosen.wallet.address.toString();
  const { deployed, seqno } = await chainWalletState(from);
  const { bocBase64 } = buildGramPayoutExternal({
    version: chosen.version, publicKey: key.publicKey, secretKey: key.secretKey,
    seqno, deployed, address, amountGram,
  });
  const seenEvents = new Set<string>();
  try { for (const e of await chainEvents(from, 10)) seenEvents.add(e.event_id); } catch { /* best effort */ }
  await chainSendBoc(bocBase64);
  notePayoutBroadcast(from, seqno);
  const destRaw = Address.parse(address).toRawString();
  const destFriendly = Address.parse(address).toString();
  const nano = Number(toNano(amountGram.toFixed(9)));
  for (let i = 0; i < 10; i++) {
    await sleep(1200);
    try { if ((await chainSeqnoFresh(from)) > seqno) break; } catch { /* keep waiting */ }
  }
  const tx = await chainResolvePayoutTx(from, destRaw, destFriendly, nano, seenEvents);
  if (tx) return tx;
  console.error("GRAM payout tx hash unresolved after broadcast", { from, address, amountGram });
  return "";
}
