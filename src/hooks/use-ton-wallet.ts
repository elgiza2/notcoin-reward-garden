import { useCallback, useEffect, useState } from "react";
import type { TonConnectUI } from "@tonconnect/ui";
import { commentPayload } from "@/lib/ton-comment";
import { toast } from "@/lib/notify";

// Wallets fetch this from their own servers, so it must be a public (published) URL.
const MANIFEST_URL = "https://notcoin-reward-garden.lovable.app/tonconnect-manifest.json";

export const PAY_TO = "UQA5k2qscmlDz0tYaNMlmhCW5czvc6zMJpB78T4y4GDz9Q5a";

let ui: Promise<TonConnectUI> | null = null;
function getUi() {
  // Browser-only library: loaded on first use, one shared instance.
  ui ??= import("@tonconnect/ui").then(
    ({ TonConnectUI }) => new TonConnectUI({
      manifestUrl: MANIFEST_URL,
      actionsConfiguration: { twaReturnUrl: "https://t.me/micaxabot" },
    }),
  );
  return ui;
}

export function shortAddress(a: string) {
  return a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a;
}

/** Connects the player's TON (NOT) wallet through the TON Connect wallet picker. */
export function useTonWallet() {
  const [address, setAddress] = useState<string | null>(null);
  useEffect(() => {
    let off: (() => void) | undefined;
    getUi().then((t) => {
      setAddress(t.account?.address ?? null);
      off = t.onStatusChange((w) => setAddress(w?.account.address ?? null));
    }).catch(() => {});
    return () => off?.();
  }, []);
  const connect = useCallback(() => {
    getUi().then((t) => t.openModal()).catch(() => toast("Wallet could not load — check your connection and try again"));
  }, []);
  const disconnect = useCallback(() => {
    getUi().then((t) => t.disconnect()).catch(() => toast("Wallet could not load — try again"));
  }, []);
  /** Sends `ton` NOT to the app's receiving wallet with a text comment. */
  const pay = useCallback(async (ton: number, memo: string) => {
    const t = await getUi();
    if (!t.account) { await t.openModal(); throw new Error("اربط محفظتك الأول"); }
    const payload = commentPayload(memo);
    await t.sendTransaction({
      validUntil: Math.floor(Date.now() / 1000) + 600,
      messages: [{ address: PAY_TO, amount: String(Math.round(ton * 1e9)), payload }],
    });
  }, []);
  return { address, connect, disconnect, pay };
}
