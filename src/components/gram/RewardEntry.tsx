import { useState } from "react";
import { Tv, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AD_USD } from "@/lib/mining";
import { RandomRewardOffer } from "./RandomRewardOffer";

export function RewardEntry() {
  const [open, setOpen] = useState(false);
  return <>
    <aside className="reward-entry" aria-label="Adsgram reward">
      <Tv aria-hidden="true" />
      <div><strong>Earn ${AD_USD.toFixed(2)}</strong><span>Adsgram · Watch & tap</span></div>
      <Button variant="ghost" onClick={() => setOpen(true)}>Watch ad <ArrowUpRight /></Button>
    </aside>
    {open && <RandomRewardOffer onClose={() => setOpen(false)} />}
  </>;
}