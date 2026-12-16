import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";
import { ADSGRAM_BLOCKS, showRewardedAd } from "@/lib/ads";

/* Light random interstitials on navigation: 25% of page changes, at most one
   every 3 minutes, never on first load, no reward credit, silent errors. */
const AUTO_AD_PROBABILITY = 0.25;
const AUTO_AD_COOLDOWN_MS = 180_000;
const STORAGE_KEY = "hor:auto-ad-last";

export default function AutoAds() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const firstPathRef = useRef<string | null>(null);
  const showingRef = useRef(false);

  useEffect(() => {
    if (firstPathRef.current === null) { firstPathRef.current = path; return; }
    if (path === firstPathRef.current) return;
    firstPathRef.current = path;
    if (showingRef.current || path === "/101" || path === "/welcome") return;
    if (Math.random() >= AUTO_AD_PROBABILITY) return;
    let last = 0;
    try { last = Number(sessionStorage.getItem(STORAGE_KEY) ?? 0) || 0; } catch { /* ignore */ }
    if (Date.now() - last < AUTO_AD_COOLDOWN_MS) return;
    const timer = setTimeout(() => {
      if (showingRef.current || document.visibilityState !== "visible") return;
      if (document.querySelector('[role="dialog"], [data-state="open"]')) return;
      showingRef.current = true;
      try { sessionStorage.setItem(STORAGE_KEY, String(Date.now())); } catch { /* ignore */ }
      showRewardedAd(ADSGRAM_BLOCKS.interstitial, { requireClick: false })
        .catch(() => undefined)
        .finally(() => { showingRef.current = false; });
    }, 800);
    return () => clearTimeout(timer);
  }, [path]);

  return null;
}
