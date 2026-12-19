// TON chain access, resilient keyless path (2026-12-16: FIGGO has NO
// TONCENTER_API_KEY, so anonymous tonapi/toncenter-v2 429s killed every
// payout — NOT balance was tonapi-only, a 429 read as "0 NOT underfunded").
// Every read/broadcast now rotates toncenter-v3 (keyless OK, verified
// live) + toncenter-v2 + tonapi, a 429 puts that provider on 60s cooldown
// so the next call goes straight to a working one, seqno/jetton-wallet are
// cached, and lookup failures are reported as failures — never as zero.
// With a key, keyed toncenter-v2 still goes first. A failed payout returns
// to pending and the next wallet load retries.

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Backoff for retry `attempt` (0-based): 0.4s, 0.8s, 1.6s, 3.2s + jitter.
    Anonymous tiers need a real pause after 429, not a 400ms retry. */
export function backoffMs(attempt: number, retryAfterSec?: number | null, rand = Math.random): number {
  if (retryAfterSec && retryAfterSec > 0) return Math.min(retryAfterSec * 1000, 5_000);
  return Math.min(400 * 2 ** attempt, 3_200) + Math.floor(rand() * 200);
}

type FetchFn = typeof fetch;

/** fetch with retry on 429/5xx/network errors. Returns the first non-retryable response. */
export async function fetchRetry(url: string, init: RequestInit = {}, tries = 2, fetchFn: FetchFn = fetch): Promise<Response> {
  let lastErr: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetchFn(url, { ...init, signal: init.signal ?? AbortSignal.timeout(5_000) });
      if (r.status !== 429 && r.status < 500) return r;
      if (i === tries - 1) return r;
      const ra = Number(r.headers.get("retry-after"));
      await sleep(backoffMs(i, Number.isFinite(ra) ? ra : null));
    } catch (e) {
      lastErr = e;
      if (i === tries - 1) throw e;
      await sleep(backoffMs(i));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`chain request failed: ${url}`);
}

// Key formats differ: toncenter keys are 64-char hex; tonapi keys are
// base64-ish (AE...). A hex key in TONAPI_KEY (2026-12-15: Hamza's second
// key) makes tonapi return 401 on every call — worse than keyless. Treat
// a hex TONAPI_KEY as a spare toncenter key and call tonapi keyless.
const isHexKey = (k?: string) => !!k && /^[0-9a-f]{64}$/i.test(k.trim());
const tonapiKey = () => {
  const k = (process.env["TONAPI_KEY"] ?? process.env["NRG_TONAPI_KEY"])?.trim();
  return k && !isHexKey(k) ? k : undefined;
};
const toncenterApiKey = () => {
  const k = (process.env["TONCENTER_API_KEY"] ?? process.env["NRG_TONCENTER_API_KEY"] ?? process.env["TONCENTER_KEY"])?.trim();
  if (k) return k;
  const spare = (process.env["TONAPI_KEY"] ?? process.env["NRG_TONAPI_KEY"])?.trim();
  return isHexKey(spare) ? spare : undefined;
};
/** Health diagnostic: is a rate-limit-proof key configured? (never the value) */
export const toncenterKeyConfigured = () => !!toncenterApiKey();
const tonapiHeaders = (): Record<string, string> =>
  tonapiKey() ? { Authorization: `Bearer ${tonapiKey()}` } : {};
const toncenterKey = () => (toncenterApiKey() ? `&api_key=${toncenterApiKey()}` : "");

async function tonapi(path: string, init: RequestInit = {}): Promise<any> {
  const r = await fetchRetry(`https://tonapi.io${path}`, { ...init, headers: { ...(init.headers as object), ...tonapiHeaders() } });
  if (!r.ok) throw new Error(`tonapi ${path} -> ${r.status}: ${(await r.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 160)}`);
  return r.json();
}
async function toncenter(path: string, init: RequestInit = {}): Promise<any> {
  const sep = path.includes("?") ? "" : "?";
  const r = await fetchRetry(`https://toncenter.com/api/v2/${path}${sep}${toncenterKey()}`, init);
  if (!r.ok) throw new Error(`toncenter ${path} -> ${r.status}`);
  const j = await r.json();
  if (j?.ok === false) throw new Error(`toncenter ${path}: ${j.error ?? "error"}`);
  return j.result;
}
// toncenter v3 works keyless (verified live 2026-12-16: account, jetton
// wallets, runGetMethod, message) and has its own rate-limit bucket.
async function toncenterV3(path: string, init: RequestInit = {}): Promise<any> {
  const r = await fetchRetry(`https://toncenter.com/api/v3/${path}`, {
    ...init,
    headers: { ...(init.headers as object), ...(toncenterApiKey() ? { "X-API-Key": toncenterApiKey()! } : {}) },
  });
  if (!r.ok) throw new Error(`toncenter-v3 ${path} -> ${r.status}: ${(await r.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 120)}`);
  return r.json();
}

// Provider cooldown: a 429 means "don't ask me again for a minute" —
// rotating straight to the next provider beats retrying the limited one.
const cooldownUntil = new Map<string, number>();
export const COOLDOWN_MS = 60_000;
export function providerCooling(name: string, now = Date.now()): boolean {
  return (cooldownUntil.get(name) ?? 0) > now;
}
function noteProviderError(name: string, e: unknown) {
  if (/\b429\b/.test(e instanceof Error ? e.message : String(e)))
    cooldownUntil.set(name, Date.now() + COOLDOWN_MS);
}

/** Try providers in order, skipping cooled-down ones (unless all are).
    Throws one combined error naming every failure. Exported for tests. */
export async function firstOk<T>(attempts: [string, () => Promise<T>][]): Promise<T> {
  const live = attempts.filter(([name]) => !providerCooling(name));
  const errors: string[] = [];
  for (const [name, fn] of live.length ? live : attempts) {
    try { return await fn(); }
    catch (e) {
      noteProviderError(name, e);
      errors.push(`${name}: ${e instanceof Error ? e.message : e}`);
    }
  }
  throw new Error(errors.join("; "));
}

/** Native balance in nano. Rotates v3/v2/tonapi; keyed v2 first with a key. */
export async function chainBalance(address: string): Promise<bigint> {
  const a = encodeURIComponent(address);
  const attempts: [string, () => Promise<bigint>][] = [
    ["toncenter-v3", async () => BigInt((await toncenterV3(`account?address=${a}`)).balance ?? 0)],
    ["toncenter-v2", async () => BigInt(await toncenter(`getAddressBalance?address=${a}`))],
    ["tonapi", async () => BigInt((await tonapi(`/v2/accounts/${a}`)).balance ?? 0)],
  ];
  if (toncenterApiKey()) attempts.unshift(attempts.splice(1, 1)[0]);
  return firstOk(attempts);
}

// Seqno cache + floor: after a broadcast is accepted the next payout must
// use seqno+1 even if every provider 429s or its indexer lags. The payout
// wallet is dedicated, so our own broadcasts are the only seqno movers.
const stateCache = new Map<string, { deployed: boolean; seqno: number; at: number }>();
const seqnoFloor = new Map<string, number>();
export function notePayoutBroadcast(address: string, seqno: number) {
  seqnoFloor.set(address, Math.max(seqnoFloor.get(address) ?? 0, seqno + 1));
  stateCache.set(address, { deployed: true, seqno: seqno + 1, at: Date.now() });
}
const parseStackNum = (v: unknown): number => {
  const n = typeof v === "number" ? v
    : parseInt(String(v), /^-?0x/i.test(String(v)) ? 16 : 10);
  if (!Number.isFinite(n) || n < 0) throw new Error(`bad stack number ${v}`);
  return n;
};

/** Wallet deployed state + seqno. NEVER guesses seqno 0 for a deployed
    wallet: a wrong seqno (or StateInit on an active contract) makes every
    provider reject the external message with an opaque 500. Undeployed
    => seqno 0 and the caller must attach StateInit. Rotates v3/v2/tonapi;
    if all fail, a <10min cached state (or our broadcast floor) is used —
    that is a real earlier read, not a guess. */
export async function chainWalletState(address: string): Promise<{ deployed: boolean; seqno: number }> {
  const a = encodeURIComponent(address);
  const attempts: [string, () => Promise<{ deployed: boolean; seqno: number }>][] = [
    ["toncenter-v3", async () => {
      const acct = await toncenterV3(`account?address=${a}`);
      if (acct?.status !== "active") return { deployed: false, seqno: 0 };
      const j = await toncenterV3("runGetMethod", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, method: "seqno", stack: [] }),
      });
      if (j?.exit_code != null && j.exit_code !== 0) throw new Error(`seqno exit_code ${j.exit_code}`);
      return { deployed: true, seqno: parseStackNum(j?.stack?.[0]?.value) };
    }],
    ["toncenter-v2", async () => {
      const info = await toncenter(`getAddressInformation?address=${a}`);
      if (info?.state !== "active") return { deployed: false, seqno: 0 };
      // runGetMethod is POST-only on toncenter v2 (GET 404s, verified 2026-12-15).
      const j = await toncenter("runGetMethod", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, method: "seqno", stack: [] }),
      });
      if (j?.exit_code != null && j.exit_code !== 0) throw new Error(`seqno exit_code ${j.exit_code}`);
      return { deployed: true, seqno: parseStackNum(j?.stack?.[0]?.[1]) };
    }],
    ["tonapi", async () => {
      const acct = await tonapi(`/v2/accounts/${a}`);
      if (acct?.status !== "active") return { deployed: false, seqno: 0 };
      const seqno = Number((await tonapi(`/v2/wallet/${a}/seqno`)).seqno);
      if (!Number.isFinite(seqno)) throw new Error("seqno: bad value");
      return { deployed: true, seqno };
    }],
  ];
  if (toncenterApiKey()) attempts.unshift(attempts.splice(1, 1)[0]);
  try {
    const state = await firstOk(attempts);
    const floor = seqnoFloor.get(address) ?? 0;
    const merged = state.deployed && floor > state.seqno
      ? { deployed: true, seqno: floor } : state;
    stateCache.set(address, { ...merged, at: Date.now() });
    return merged;
  } catch (e) {
    const cached = stateCache.get(address);
    if (cached && Date.now() - cached.at < 10 * 60_000)
      return { deployed: cached.deployed, seqno: Math.max(cached.seqno, seqnoFloor.get(address) ?? 0) };
    throw new Error(`cannot read payout wallet seqno/state: ${e instanceof Error ? e.message : e}`);
  }
}

export async function chainSeqno(address: string): Promise<number> {
  return (await chainWalletState(address)).seqno;
}
/** Seqno ignoring our broadcast floor/cache — for "did it land yet?" polls. */
export async function chainSeqnoFresh(address: string): Promise<number> {
  const a = encodeURIComponent(address);
  return firstOk([
    ["toncenter-v3", async () => parseStackNum((await toncenterV3("runGetMethod", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address, method: "seqno", stack: [] }),
    }))?.stack?.[0]?.value)],
    ["tonapi", async () => Number((await tonapi(`/v2/wallet/${a}/seqno`)).seqno)],
  ]);
}

/** Broadcast a signed external message (base64 BoC). Tries, in order:
    toncenter v2 sendBoc (keyed, first), toncenter v3 message, tonapi,
    TonHub v4, Orbs TON Access, dton.io. Keyless: v3 first (own rate
    bucket); keyed v2 first with a key. Cooled-down (429) providers are
    skipped. ONE attempt per provider, 20s deadline. Re-sending the same
    signed BoC via another provider cannot double-pay (seqno). */
export async function chainSendBoc(bocBase64: string): Promise<void> {
  const errors: string[] = [];
  const post = async (name: string, url: string, body: unknown, headers: Record<string, string> = {}) => {
    const r = await fetchRetry(url, {
      method: "POST", headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body), signal: AbortSignal.timeout(4_000),
    }, 1); // single attempt per provider — fall through fast
    const text = await r.text().catch(() => "");
    let j: any = {};
    try { j = JSON.parse(text); } catch { /* keep raw text */ }
    // Keep the provider's reason: toncenter 500 bodies carry the exact
    // liteserver rejection (seqno/signature/balance) — discarding it left
    // payout_error as an undebuggable "-> 500" (2026-12-15).
    const detail = String(j?.error ?? j?.message ?? text).replace(/\s+/g, " ").slice(0, 220);
    if (!r.ok) throw new Error(`${name} -> ${r.status}${detail ? `: ${detail}` : ""}`);
    if (j?.ok === false) throw new Error(`${name}: ${detail || "rejected"}`);
    if (Array.isArray(j?.errors) && j.errors.length) throw new Error(`${name}: ${j.errors[0]?.message ?? "error"}`);
  };
  const attempts: [string, () => Promise<void>][] = [
    ["toncenter-v2", () => post("toncenter-v2", `https://toncenter.com/api/v2/sendBoc${toncenterKey() ? `?${toncenterKey().slice(1)}` : ""}`, { boc: bocBase64 })],
    ["toncenter-v3", () => post("toncenter-v3", "https://toncenter.com/api/v3/message", { boc: bocBase64 },
      toncenterApiKey() ? { "X-API-Key": toncenterApiKey()! } : {})],
    ["tonapi", () => post("tonapi", "https://tonapi.io/v2/blockchain/message", { boc: bocBase64 }, tonapiHeaders())],
    ["tonhub-v4", () => post("tonhub-v4", "https://mainnet-v4.tonhubapi.com/send", { boc: bocBase64 })],
    ["orbs", async () => {
      const r = await fetchRetry("https://ton.access.orbs.network/mngr/nodes?proto=toncenter-api-v2&network=mainnet", { signal: AbortSignal.timeout(4_000) }, 1);
      if (!r.ok) throw new Error(`orbs nodes -> ${r.status}`);
      const nodes = await r.json().catch(() => []);
      const list = (Array.isArray(nodes) ? nodes : nodes?.nodes ?? []) as any[];
      if (!list.length) throw new Error("orbs: no nodes");
      const node = list[Math.floor(Math.random() * list.length)];
      const id = node?.nodeId ?? node?.id ?? node;
      await post("orbs", `https://ton.access.orbs.network/${id}/1/mainnet/toncenter-api-v2/sendBoc`, { boc: bocBase64 });
    }],
    ["dton", () => post("dton", "https://dton.io/graphql", {
      query: "mutation($boc: String!) { send_message(message: $boc) }",
      variables: { boc: bocBase64 },
    })],
  ];
  if (!toncenterApiKey()) attempts.unshift(attempts.splice(1, 1)[0]); // v3 first keyless
  const live = attempts.filter(([name]) => !providerCooling(name));
  const deadline = Date.now() + 20_000;
  let ambiguous = false;
  for (const [name, fn] of live.length ? live : attempts) {
    if (Date.now() > deadline) { errors.push("deadline 20s"); ambiguous = true; break; }
    try { await fn(); return; }
    catch (e) {
      noteProviderError(name, e);
      const msg = e instanceof Error ? e.message : String(e);
      // Timeout/network/502-504 after submission: the message may have
      // been accepted. That outcome is ambiguous — retrying with a fresh
      // seqno would double-pay, so callers must park the row for owner
      // on-chain verification instead of auto-retrying.
      if (/timeout|timed out|abort|fetch failed|network|socket|econnreset|-> 50[234]\b/i.test(msg))
        ambiguous = true;
      errors.push(`${name}: ${msg}`);
    }
  }
  const err = new Error(
    `${ambiguous ? "ambiguous broadcast" : "payout broadcast failed"} (${errors.join("; ")})`,
  ) as Error & { ambiguousBroadcast?: boolean };
  err.ambiguousBroadcast = ambiguous;
  throw err;
}

export type ChainEvent = {
  event_id: string;
  actions?: { type: string; status?: string; TonTransfer?: {
    sender?: { address?: string }; recipient?: { address?: string };
    amount?: number; comment?: string;
  }; JettonTransfer?: {
    sender?: { address?: string }; recipient?: { address?: string };
    amount?: string; comment?: string;
  } }[];
};

/** Recent account events (transfers with comments) from tonapi. */
export async function chainEvents(address: string, limit = 20): Promise<ChainEvent[]> {
  const j = await tonapi(`/v2/accounts/${encodeURIComponent(address)}/events?limit=${limit}`);
  return (j.events ?? []) as ChainEvent[];
}

/** True when `address` received >= minNano with exact comment `memo`. tonapi first, toncenter fallback. */
export async function chainPaidWithMemo(address: string, memo: string, minNano: number): Promise<boolean> {
  try {
    const events = await chainEvents(address, 100);
    return events.some((e) => (e.actions ?? []).some((a) =>
      a.type === "TonTransfer" && a.status === "ok" &&
      a.TonTransfer?.comment?.trim() === memo &&
      Number(a.TonTransfer?.amount ?? 0) >= minNano));
  } catch {
    const txs = await toncenter(`getTransactions?address=${encodeURIComponent(address)}&limit=100&archival=true`);
    return (txs ?? []).some((t: any) => t.in_msg?.message?.trim() === memo && Number(t.in_msg?.value ?? 0) >= minNano);
  }
}

/** Pure matcher: newest event NOT in `seen` carrying a TonTransfer of
    exactly `nano` to `destRaw` with our payout comment. Exported for tests. */
export function matchPayoutEvent(events: ChainEvent[], seen: Set<string>, destRaw: string, nano: number): string | null {
  const hit = events.find((e) => !seen.has(e.event_id) && (e.actions ?? []).some((a) =>
    (a.type === "JettonTransfer" && a.JettonTransfer?.recipient?.address === destRaw &&
      Number(a.JettonTransfer?.amount ?? 0) === nano) ||
    (a.type === "TonTransfer" && a.TonTransfer?.recipient?.address === destRaw &&
      Number(a.TonTransfer?.amount ?? 0) === nano && a.TonTransfer?.comment?.trim() === "FIGGO Mine payout")));
  return hit?.event_id ?? null;
}

/** toncenter transaction_id.hash is base64; explorers want hex. */
export const b64HashToHex = (b64: string) => Buffer.from(b64, "base64").toString("hex");

/** Resolve the REAL transaction hash for a payout just broadcast.
    The signed transfer-cell hash is NOT a tx/message hash — tonviewer
    404s it (verified live 2026-12-15). Poll tonapi events (excluding ids
    seen before broadcast) and toncenter transactions until indexed. */
export async function chainResolvePayoutTx(from: string, destRaw: string, destFriendly: string, nano: number, seen: Set<string>): Promise<string | null> {
  for (let i = 0; i < 16; i++) {
    await sleep(1500);
    try {
      const hit = matchPayoutEvent(await chainEvents(from, 10), seen, destRaw, nano);
      if (hit) return hit;
    } catch { /* try toncenter below */ }
    try {
      const txs = await toncenter(`getTransactions?address=${encodeURIComponent(from)}&limit=10&archival=true`);
      const hit = (txs ?? []).find((t: any) => (t.out_msgs ?? []).some((m: any) =>
        Number(m.value ?? 0) === nano && m.message?.trim() === "FIGGO Mine payout" &&
        (m.destination === destFriendly || m.destination === destRaw)));
      // Only accept txs newer than the snapshot window: caller passes seen
      // event ids; toncenter has no ids, so require utime within 3 min.
      if (hit?.transaction_id?.hash && Date.now() / 1000 - Number(hit.utime ?? 0) < 180)
        return b64HashToHex(hit.transaction_id.hash);
    } catch { /* keep polling */ }
  }
  return null;
}

/** NOT (Notcoin) jetton master on TON, 9 decimals (verified via tonviewer). */
export const NOT_JETTON_MASTER = "EQAvlWFDxGF2lXm67y4yzC17wYKD9A0guwPkMs1gOsM__NOT";

// Jetton wallet address is deterministic per owner — cache it forever
// (module life); balance then only needs get_wallet_data on that contract.
const jettonWalletCache = new Map<string, string>();

/** Owner's NOT jetton wallet address + balance (nanoNOT). Rotates
    toncenter-v3 jetton/wallets + tonapi + get_wallet_data on the cached
    jetton wallet. Throws when unreadable — callers must NOT read that
    as zero balance (the 2026-12-16 "underfunded" false alarm). */
export async function chainJettonWallet(owner: string): Promise<{ wallet: string; balance: bigint }> {
  const attempts: [string, () => Promise<{ wallet: string; balance: bigint }>][] = [
    ["toncenter-v3", async () => {
      const j = await toncenterV3(`jetton/wallets?owner_address=${encodeURIComponent(owner)}&jetton_address=${NOT_JETTON_MASTER}`);
      const w = j?.jetton_wallets?.[0];
      if (!w?.address) throw new Error("no NOT jetton wallet (no NOT held?)");
      return { wallet: w.address, balance: BigInt(w.balance ?? 0) };
    }],
    ["tonapi", async () => {
      const j = await tonapi(`/v2/accounts/${encodeURIComponent(owner)}/jettons/${NOT_JETTON_MASTER}`);
      const wallet = j?.wallet_address?.address;
      if (!wallet) throw new Error("no NOT jetton wallet (no NOT held?)");
      return { wallet, balance: BigInt(j?.balance ?? 0) };
    }],
  ];
  const cached = jettonWalletCache.get(owner);
  if (cached) attempts.push(["toncenter-v3", async () => {
    const j = await toncenterV3("runGetMethod", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address: cached, method: "get_wallet_data", stack: [] }),
    });
    if (j?.exit_code != null && j.exit_code !== 0) throw new Error(`get_wallet_data exit_code ${j.exit_code}`);
    return { wallet: cached, balance: BigInt(j?.stack?.[0]?.value ?? 0) };
  }]);
  const out = await firstOk(attempts);
  jettonWalletCache.set(owner, out.wallet);
  return out;
}
