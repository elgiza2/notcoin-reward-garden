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
import { chainBalance, chainEvents, chainJettonWallet, chainResolvePayoutTx, chainSendBoc, chainSeqno, chainWalletState, sleep } from "./ton-chain";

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
    with a TEP-74 transfer body (op 0xf8a7ea5), 0.05 native TON attached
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
  const message = internal({ to: args.jettonWallet ?? args.address, value: "0.05", bounce: true, body });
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
  for (const version of ["v4", "v5"] as Version[]) {
    const wallet = makeWallet(version, key.publicKey);
    const address = wallet.address.toString({ bounceable: false });
    try {
      const [balance, state] = await Promise.all([chainBalance(address), chainWalletState(address)]);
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
export async function sendNotPayout(address: string, amountNot: number): Promise<string> {
  const words = (process.env["PAYOUT_WALLET_MNEMONIC"] ?? "").trim().split(/\s+/).filter(Boolean);
  const key = await derivePayoutKey(words);
  const neededNot = BigInt(Math.round(amountNot * 1e9)); const neededGas = toNano("0.06");
  const envVersion = process.env["PAYOUT_WALLET_VERSION"];
  const order: Version[] = cachedVersion ? [cachedVersion]
    : envVersion === "v4" || envVersion === "v5" ? [envVersion]
    : ["v4", "v5"]; // sequential: one balance call when V4 is the funded one
  let chosen: { version: Version; wallet: ReturnType<typeof makeWallet>; balance: bigint; notBal: bigint; jettonWallet: string } | null = null;
  const seen: string[] = [];
  for (const version of order) {
    const wallet = makeWallet(version, key.publicKey);
    const balance = await chainBalance(wallet.address.toString());
    let notBal = 0n; let jettonWallet = "";
    try { const j = await chainJettonWallet(wallet.address.toString()); notBal = j.balance; jettonWallet = j.wallet; } catch { /* no NOT */ }
    seen.push(`${version} ${wallet.address.toString()} = ${Number(notBal) / 1e9} NOT, ${Number(balance) / 1e9} native`);
    const cand = { version, wallet, balance, notBal, jettonWallet };
    if (notBal >= neededNot && balance >= neededGas) { chosen = cand; break; }
    if (!chosen || notBal > chosen.notBal) chosen = cand;
  }
  if (!chosen || chosen.notBal < neededNot || chosen.balance < neededGas) {
    cachedVersion = null; // re-detect next time; funding may land on the other version
    throw new Error(`payout wallet underfunded (${key.scheme}): ${seen.join("; ")}; needs ${amountNot} NOT + 0.06 native gas`);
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
  const destRaw = Address.parse(address).toRawString();
  const destFriendly = Address.parse(address).toString();
  const nano = Number(toNano(amountNot.toFixed(9)));
  // Wait for seqno to move (real send), then resolve the REAL tx hash.
  // transfer.hash() is the signed body cell hash — tonviewer 404s it and
  // wallet-history links broke (2026-12-15); never store it as tx_hash.
  for (let i = 0; i < 10; i++) {
    await sleep(1200);
    try { if ((await chainSeqno(from)) > seqno) break; } catch { /* keep waiting */ }
  }
  const tx = await chainResolvePayoutTx(from, destRaw, destFriendly, nano, seenEvents);
  if (tx) return tx;
  // Broadcast accepted but indexing lagged past the poll window. Still
  // mark paid (a retry would double-pay) with an empty hash: history
  // shows no link rather than a broken one, admin can backfill.
  console.error("payout tx hash unresolved after broadcast", { from, address, amountNot });
  return "";
}
