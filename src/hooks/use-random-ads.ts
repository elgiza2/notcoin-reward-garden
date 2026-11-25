import { useEffect, useState } from "react";
import { ADSGRAM_BLOCK_ID, isAdsgramOpen } from "@/lib/adsgram";
import { shouldOfferRewardAd } from "@/lib/interstitial-policy";
import { getWebApp } from "@/lib/telegram";

let lastOpportunity = 0;
export function useRandomAds() {
  const [offered, setOffered] = useState(false);
  useEffect(() => {
    if (!ADSGRAM_BLOCK_ID || !getWebApp()?.initData) return;
    if (!lastOpportunity) lastOpportunity = Date.now();
    const timer = window.setInterval(() => {
      const occupied = isAdsgramOpen() || !!document.querySelector('[role="dialog"], [aria-modal="true"], [data-tc-modal="true"]');
      if (!shouldOfferRewardAd({ configured: true, visible: document.visibilityState === "visible",
        occupied, elapsed: Date.now() - lastOpportunity, chance: Math.random() })) return;
      lastOpportunity = Date.now();
      setOffered(true);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return { offered, dismiss: () => { lastOpportunity = Date.now(); setOffered(false); } };
}
