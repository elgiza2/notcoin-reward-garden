import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "@/lib/notify";
import ZroPage, { Section } from "@/components/zro/ZroPage";
import { act, initData, showAd, useZro } from "@/hooks/use-zro";
import { GIFT, ICONS } from "@/lib/zro-assets";
import { BOX_PRIZES, BOX_WEIGHTS } from "@/lib/nrg-economy";
import { NOT_ICON } from "@/lib/zro-assets";
import { zroOpenBox } from "@/lib/zro.functions";
import { LuckSection } from "./spin";

export const Route = createFileRoute("/boxes")({
  component: BoxesPage,
  head: () => ({ meta: [{ title: "Boxes & Spin — FIGGO Mine" }, { name: "description", content: "NOT boxes, lucky boxes, spin wheel and daily streak — win NOT, no fees." }] }),
});
function BoxesPage() {
  return (<ZroPage><BoxesSection embedded /><LuckSection embedded /></ZroPage>);
}

export function BoxesSection({ embedded = false }: { embedded?: boolean }) {
  const { me, set } = useZro();
  const [busy, setBusy] = useState(false);
  const [won, setWon] = useState<number | null>(null);
  const open = async (source: "daily" | "ad") => {
    setBusy(true); setWon(null);
    let clicked = false;
    if (source === "ad") {
      const ad = await showAd();
      if (!ad) { setBusy(false); return; }
      clicked = ad.clicked;
    }
    const r = await act(() => zroOpenBox({ data: { initData: initData(), source, clicked } }));
    if (r) {
      set(r.me); setWon(r.not);
      toast(`Box opened: +${r.not} NOT!`);
    }
    setBusy(false);
  };
  return (
    <ZroPage embedded={embedded}><div id="boxes" className="contents">
      <div className="figgo-card relative overflow-hidden rounded-[24px] bg-[#111111] p-5 text-center">
        <p dir="ltr" className="figgo-word text-[44px] leading-none">NOT BOX</p>
        <p className="figgo-chip mt-2 text-xs">NOT coins inside. Win up to 15 NOT.</p>
        {won !== null ? (
          <div key={me?.boxesOpened} className="mt-3 rounded-[20px] bg-[#FFD60A] p-4">
            <img src={NOT_ICON} alt="" className="mx-auto h-32 w-32 rounded-full object-cover drop-shadow-[6px_6px_0_rgba(0,0,0,0.35)]" />
            <p dir="ltr" className="figgo-word text-[36px] text-black">+{won} NOT</p>
          </div>
        ) : (
          <img src={GIFT} alt="" className="mx-auto mt-3 h-48 object-contain" />
        )}
        <p className="figgo-chip mt-3 text-xs">{me?.boxesOpened ?? 0} boxes opened</p>
      </div>
      <button type="button" disabled={busy || !me?.dailyBox} onClick={() => open("daily")}
        className="btn-glossy btn-accent pressable flex h-14 items-center justify-center gap-2 rounded-full font-display text-lg font-extrabold disabled:opacity-60">
        <img src={ICONS.gift} alt="" className="h-8 w-8 object-contain" /> {me?.dailyBox ? "Open free daily box" : "Daily box opened — back tomorrow"}
      </button>
      <button type="button" disabled={busy} onClick={() => open("ad")}
        className="surface pressable flex items-center gap-3 rounded-[24px] p-4 disabled:opacity-60">
        <img src={ICONS.tv} alt="" className="h-11 w-11 shrink-0 object-contain" />
        <span className="flex-1 text-start">
          <span className="block font-display text-sm font-bold">Watch an ad, open another box</span>
          <span className="block text-xs text-muted-foreground">Tap the ad itself. Unlimited boxes.</span>
        </span>
      </button>
      <Section title="Prize rates">
        <div className="surface flex flex-col gap-1 rounded-[24px] p-4">
          {BOX_PRIZES.map((prize, i) => (
            <div key={prize} className="flex items-center gap-3 py-1">
              <img src={NOT_ICON} alt="" className="h-8 w-8 rounded-full object-cover" />
              <p dir="ltr" className="flex-1 font-display text-sm font-extrabold">{prize} NOT</p>
              <p dir="ltr" className="w-16 text-end font-display text-sm font-bold">{(BOX_WEIGHTS[i]! / 10).toFixed(1)}%</p>
            </div>
          ))}
        </div>
      </Section>
    </div></ZroPage>
  );
}
