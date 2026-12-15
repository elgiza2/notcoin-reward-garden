import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Trophy, Tv } from "lucide-react";
import { toast } from "@/lib/notify";
import ZroPage from "./ZroPage";
import ActivationCard from "./ActivationCard";
import { act, initData, showAd, useZro } from "@/hooks/use-zro";
import { usePendingMined } from "@/hooks/use-pending-mined";
import { FAR_CROWD, GRAM_ICON, SERVER_IMAGES } from "@/lib/zro-assets";
import { formatGram } from "@/lib/zro-format";
import { AD_MILESTONE_ADS, AD_MILESTONE_GRAM, serverTier } from "@/lib/nrg-economy";
import { zroAd, zroMiningClaim } from "@/lib/zro.functions";

/** Home: the mining screen. Balance, server, live pending mined, claim, ads. */
export default function MinePage() {
  const { me, set } = useZro();
  const [busy, setBusy] = useState(false);
  const tier = serverTier(me?.server);
  const pending = usePendingMined(me);

  const claim = async () => {
    setBusy(true);
    const r = await act(() => zroMiningClaim({ data: { initData: initData() } }));
    if (r) { set(r.me); toast(`جمعت ${r.mined} GRAM من التعدين`); }
    setBusy(false);
  };
  const watch = async () => {
    setBusy(true);
    const ad = await showAd();
    if (ad) {
      const m = await act(() => zroAd({ data: { initData: initData(), purpose: "credit", clicked: ad.clicked } }));
      if (m) { set(m); toast(m.milestone ? `كملت ${AD_MILESTONE_ADS} إعلان وخدت ${AD_MILESTONE_GRAM} GRAM` : "اتحسب الإعلان"); }
    }
    setBusy(false);
  };

  return (
    <ZroPage>
      <div className="figgo-card relative overflow-hidden rounded-[24px]" style={{ background: tier.color }}>
        <img src={FAR_CROWD} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40" />
        <div className="px-4 pt-4 text-center">
          <p dir="ltr" className="figgo-word relative text-[52px] leading-none">{tier.series}</p>
          <p className="mt-1 text-xs font-bold text-white">رصيدك</p>
          <p dir="ltr" className="font-display text-5xl font-black italic tabular-nums text-white [text-shadow:3px_3px_0_#0A0A0A]">
            {formatGram(me?.gram ?? 0)} <span className="text-2xl">GRAM</span>
          </p>
        </div>
        <img src={SERVER_IMAGES[tier.id]} alt={tier.name} className="relative mx-auto block h-[220px] object-contain drop-shadow-[6px_6px_0_rgba(0,0,0,0.3)]" />
      </div>

      {me && !me.verified && <ActivationCard />}

      <div className="surface flex flex-col gap-4 rounded-[28px] p-5">
        <div className="flex items-center gap-3">
          <img src={SERVER_IMAGES[tier.id]} alt={tier.name} className="h-20 w-[60px] shrink-0 object-contain" />
          <div className="min-w-0 flex-1">
            <p dir="ltr" className="figgo-word text-[26px] [text-shadow:2.5px_2.5px_0_#0A0A0A]" style={{ color: tier.color }}>{tier.name}</p>
            <p className="text-xs text-muted-foreground">
              بيعدّن <span dir="ltr">{tier.ratePerHour}</span> GRAM في الساعة · تخزين {tier.storageHours} ساعة
            </p>
          </div>
          <Link to="/servers" className="pressable shrink-0 rounded-full border border-border px-3 py-1.5 font-display text-xs font-bold">
            رقّي
          </Link>
        </div>

        <div className="text-center">
          <p className="text-xs text-muted-foreground">GRAM اتعدّن ولسه ما اتجمعش</p>
          <p dir="ltr" className="font-display text-4xl font-extrabold tabular-nums text-accent">
            {pending.toFixed(6)}
          </p>
        </div>

        <button
          type="button"
          disabled={busy || !me?.verified || pending <= 0}
          onClick={claim}
          className="btn-glossy btn-accent pressable flex h-14 items-center justify-center rounded-full font-display text-lg font-extrabold disabled:opacity-60"
        >
          {me?.verified ? "اجمع التعدين" : "فعّل حسابك الأول عشان تعدّن"}
        </button>
      </div>

      <button type="button" disabled={busy || !me?.verified} onClick={watch} className="surface pressable flex items-center gap-3 rounded-[24px] p-4 disabled:opacity-60">
        <Tv className="h-8 w-8 shrink-0 text-accent" />
        <div className="flex-1 text-start">
          <p className="font-display text-sm font-bold">شاهد إعلان واضغط عليه</p>
          <p className="text-xs text-muted-foreground">إعلانات مضغوطة بس، وتتكرر بلا حدود</p>
        </div>
      </button>

      <div className="surface flex flex-col gap-2 rounded-[24px] p-4">
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 font-display text-sm font-extrabold">شاهد {AD_MILESTONE_ADS} إعلان وخد {AD_MILESTONE_GRAM} GRAM</p>
          <span dir="ltr" className="surface-strong shrink-0 rounded-full px-2.5 py-1 font-display text-xs font-bold">{me?.adMilestone ?? 0}/{AD_MILESTONE_ADS}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-foreground/10">
          <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${((me?.adMilestone ?? 0) / AD_MILESTONE_ADS) * 100}%` }} />
        </div>
        <p className="text-xs text-muted-foreground">إعلانات مضغوطة بس، وتتكرر بلا حدود</p>
      </div>

      <Link to="/contests" className="bg-hero pressable flex items-center gap-3 rounded-[24px] p-4">
        <Trophy className="h-9 w-9 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block font-display text-base font-extrabold">مسابقتين كل أسبوعين</span>
          <span className="block text-xs">جوائز لحد 10,000 GRAM لأفضل الداعين وأكتر مشاهدين إعلانات</span>
        </span>
      </Link>
    </ZroPage>
  );
}
