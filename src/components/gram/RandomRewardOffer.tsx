import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Tv, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PopSheet } from "@/components/gram/PopSheet";
import { useMining } from "@/hooks/use-mining";
import { pricesQuery } from "@/lib/gram-price";
import { AD_USD, usdToCoins } from "@/lib/mining";
import { showAdsgramAd } from "@/lib/adsgram";
import { claimAdView } from "@/lib/ads.functions";
import { getWebApp } from "@/lib/telegram";

export function RandomRewardOffer({ onClose }: { onClose: () => void }) {
  const { data: prices } = useSuspenseQuery(pricesQuery);
  const { watchAd } = useMining();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [earned, setEarned] = useState(false);
  const coins = usdToCoins(AD_USD, prices.coin);
  const watch = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await showAdsgramAd();
      if (!result.done) throw new Error("Watch the ad to the end.");
      if (!result.clicked) throw new Error("Tap the ad to receive your reward.");
      const receipt = await claimAdView({ data: { initData: getWebApp()?.initData ?? "", clicked: result.clicked } });
      if (!receipt.ok) throw new Error("Reward not confirmed yet. Try again in a moment.");
      watchAd(coins);
      setEarned(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ad unavailable. Please try again.");
    } finally { setBusy(false); }
  };

  return <PopSheet
    open={!busy}
    onClose={onClose}
    kicker="ADSGRAM"
    title={earned ? "Reward collected" : "A little bonus?"}
    subtitle={earned ? "Added straight to your game balance." : "Watch the ad, then tap it, and the reward is yours."}
    tone="pink"
    footer={earned
      ? <Button className="pop-primary bg-peach-gradient text-lg font-bold text-primary-foreground shadow-peach" onClick={onClose}>Done</Button>
      : <>
        <Button className="pop-primary bg-peach-gradient text-lg font-bold text-primary-foreground shadow-peach" disabled={busy || coins <= 0} onClick={() => void watch()}>
          {busy ? <Loader2 className="animate-spin" /> : <Tv />}Watch ad
        </Button>
        <Button variant="ghost" className="mt-2 h-12 w-full rounded-full" onClick={onClose}>Not now</Button>
      </>}
  >
    <div className="pop-meter">
      <span className="pop-label">Reward</span>
      <p className="pop-meter-value">+{coins.toFixed(1)} NOT</p>
      <p className="pop-step-text">≈ ${AD_USD.toFixed(2)} · finishing without a tap pays nothing</p>
    </div>
    {error && <p role="alert" className="pop-error">{error}</p>}
  </PopSheet>;
}
