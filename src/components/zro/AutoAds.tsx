import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";
import { ADSGRAM_BLOCKS, ensureAdsgramSdk, showRewardedAd } from "@/lib/ads";

/* AdsGram interstitials on navigation (AdsGram only in this app):
   an attempt on ~every 4th page change, at most one shown ad every
   2 minutes, never on first load, no reward credit, silent no-fill.
   Cooldown is stamped only after an ad actually shows — a no-fill used
   to stamp it too and silently blocked navigation ads for minutes. */
const AUTO_AD_EVERY_N_NAVS = 4;
const AUTO_AD_PROBABILITY = 0.25;
const AUTO_AD_COOLDOWN_MS = 120_000;
const AUTO_AD_FAIL_COOLDOWN_MS = 45_000;
const STORAGE_KEY = "nrg:auto-ad-last";
const FAIL_KEY = "nrg:auto-ad-fail-last";

function readTs(key: string): number {
  try { return Number(sessionStorage.getItem(key) ?? 0) || 0; } catch { return 0; }
}
function writeTs(key: string) {
  try { sessionStorage.setItem(key, String(Date.now())); } catch { /* ignore */ }
}

export default function AutoAds() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const firstPathRef = useRef<string | null>(null);
  const showingRef = useRef(false);
  const navCountRef = useRef(0);

  // Preload the SDK so the first navigation attempt is not lost to a
  // late/failed async head script in the Telegram webview.
  useEffect(() => { ensureAdsgramSdk().catch(() => undefined); }, []);

  useEffect(() => {
    if (firstPathRef.current === null) { firstPathRef.current = path; return; }
    if (path === firstPathRef.current) return;
    firstPathRef.current = path;
    if (showingRef.current || path === "/101" || path === "/welcome") return;
    navCountRef.current += 1;
    const due = navCountRef.current % AUTO_AD_EVERY_N_NAVS === 0;
    if (!due && Math.random() >= AUTO_AD_PROBABILITY) return;
    if (Date.now() - readTs(STORAGE_KEY) < AUTO_AD_COOLDOWN_MS) return;
    if (Date.now() - readTs(FAIL_KEY) < AUTO_AD_FAIL_COOLDOWN_MS) return;
    const timer = setTimeout(() => {
      if (showingRef.current || document.visibilityState !== "visible") return;
      if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) return;
      showingRef.current = true;
      showRewardedAd(ADSGRAM_BLOCKS.interstitial, { requireClick: false })
        .then(() => writeTs(STORAGE_KEY))
        .catch(() => writeTs(FAIL_KEY))
        .finally(() => { showingRef.current = false; });
    }, 800);
    return () => clearTimeout(timer);
  }, [path]);

  return null;
}
