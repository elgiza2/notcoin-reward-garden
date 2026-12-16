import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/lib/notify";
import { zroMe, type ZroMe } from "@/lib/zro.functions";

/** Telegram's signed launch data from every source clients use: SDK,
    tgWebAppData in hash/query (some clients), then session cache. */
export const initData = (): string => {
  if (typeof window === "undefined") return "";
  const tg = (window as any).Telegram?.WebApp;
  let data = (tg?.initData as string) || "";
  if (!data) {
    for (const src of [window.location.hash.replace(/^#/, ""), window.location.search.replace(/^\?/, "")]) {
      const d = new URLSearchParams(src).get("tgWebAppData");
      if (d) { data = d; break; }
    }
  }
  if (data) { try { sessionStorage.setItem("nrg_init_data", data); } catch {} return data; }
  try {
    const cached = sessionStorage.getItem("nrg_init_data") ?? "";
    // Stale cache (old bot / >12h auth_date) caused permanent
    // "invalid telegram data": discard instead of replaying it forever.
    const authDate = Number(new URLSearchParams(cached).get("auth_date") ?? 0);
    if (!cached || !authDate || Date.now() / 1000 - authDate > 43_200) {
      sessionStorage.removeItem("nrg_init_data");
      return "";
    }
    return cached;
  } catch { return ""; }
};

/** Wait for Telegram SDK/initData (script can init after React mounts).
    Outside Telegram there is nothing to wait for: the SDK stub reports
    platform "unknown" and no tgWebAppData is in the URL, so return at once
    instead of holding the loading skeleton for seconds on every retry. */
export async function waitInitData(timeoutMs = 6000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  const started = Date.now();
  for (;;) {
    const tg = (window as any).Telegram?.WebApp;
    tg?.ready?.(); tg?.expand?.();
    const d = initData();
    if (d || Date.now() >= deadline) return d;
    const inTelegram = !tg || (tg.platform && tg.platform !== "unknown") ||
      /tgWebApp/i.test(window.location.hash + window.location.search) ||
      /Telegram/i.test(navigator.userAgent);
    if (!inTelegram && Date.now() - started > 600) return "";
    await new Promise((r) => setTimeout(r, 100));
  }
}

export const ME_KEY = ["zro-me"] as const;

/** The signed-in player's NOT balance, mining server and ad state. */
export function useZro() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ME_KEY,
    queryFn: async () => zroMe({ data: { initData: await waitInitData() } }),
    retry: (count, err) => count < 2 && !/telegram|session expired|invalid/i.test(err instanceof Error ? err.message : ""),
    staleTime: 30_000,
  });
  const set = useCallback((m: ZroMe) => qc.setQueryData(ME_KEY, m), [qc]);
  return { me: q.data ?? null, set, loading: q.isLoading, error: q.error, refetch: q.refetch };
}

/** Runs a server action and shows its Arabic error message as a toast. */
export async function act<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (e) {
    const msg = e instanceof Error ? e.message : "حصلت مشكلة";
    if (/invalid telegram|session expired/i.test(msg)) {
      try { sessionStorage.removeItem("nrg_init_data"); } catch {}
    }
    toast(msg);
    return null;
  }
}

/** Shows a rewarded ad (AdsNot, Monetag fallback). Resolves the click flag
    only when the player tapped the ad itself; null when no reward is due. */
export async function showAd(block?: string): Promise<{ clicked: boolean } | null> {
  const { showRewardedAd } = await import("@/lib/ads");
  try { return await showRewardedAd(block); }
  catch (e) { toast(e instanceof Error ? e.message : "الإعلان مش جاهز، جرب كمان شوية"); return null; }
}
