import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Tv, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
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
  return <Dialog open={!busy} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent dir="ltr" lang="en">
      <Tv className="h-8 w-8 text-primary" />
      <DialogTitle>{earned ? "Reward collected" : "A little bonus?"}</DialogTitle>
      <DialogDescription>{earned ? `+${coins.toFixed(1)} NOT added to your game balance.` : `Watch and tap an ad for $${AD_USD.toFixed(2)} in NOT.`}</DialogDescription>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {earned ? <Button onClick={onClose}>Done</Button> : <><Button disabled={busy || coins <= 0} onClick={() => void watch()}>{busy ? <Loader2 className="animate-spin" /> : <Tv />}Watch ad</Button><Button variant="ghost" onClick={onClose}>Not now</Button></>}
    </DialogContent>
  </Dialog>;
}