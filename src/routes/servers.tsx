import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Check } from "lucide-react";
import { toast } from "@/lib/notify";
import ZroPage, { Section } from "@/components/zro/ZroPage";
import ActivationCard from "@/components/zro/ActivationCard";
import { act, initData, useZro } from "@/hooks/use-zro";
import { usePay } from "@/hooks/use-pay";
import { usePendingMined } from "@/hooks/use-pending-mined";
import { GRAM_ICON, SERVER_IMAGES } from "@/lib/zro-assets";
import { SERVERS, formatPower, serverDailyGram, serverTier } from "@/lib/nrg-economy";
import { zroMiningClaim } from "@/lib/zro.functions";

export const Route = createFileRoute("/servers")({
  component: ServersPage,
  head: () => ({
    meta: [
      { title: "السيرفرات — Gram Garden" },
      { name: "description", content: "سيرفرات تعدين GRAM: رقّي سيرفرك وعدّن أسرع." },
      { property: "og:title", content: "السيرفرات — Gram Garden" },
      { property: "og:description", content: "سيرفرات تعدين GRAM: رقّي سيرفرك وعدّن أسرع." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function ServersPage() {
  const { me, set } = useZro();
  const [busy, setBusy] = useState(false);
  const payer = usePay();
  const tier = serverTier(me?.server);
  const pending = usePendingMined(me);

  const claim = async () => {
    setBusy(true);
    const r = await act(() => zroMiningClaim({ data: { initData: initData() } }));
    if (r) { set(r.me); toast(`جمعت ${r.mined} GRAM من التعدين`); }
    setBusy(false);
  };
  const buyServer = async (id: string, price: number) => {
    if (await payer.pay("S", price, id)) toast("السيرفر الجديد اشتغل");
  };

  return (
    <ZroPage>
      {me && !me.verified && <ActivationCard />}

      <div className="surface flex flex-col gap-4 rounded-[28px] p-5">
        <div className="flex items-center gap-3">
          <img src={SERVER_IMAGES[tier.id]} alt={tier.name} className="h-16 w-12 shrink-0 rounded-2xl object-cover" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">سيرفرك الحالي</p>
            <p className="font-display text-lg font-extrabold">{tier.name}</p>
            <p className="text-xs text-muted-foreground">
              قوة <span dir="ltr" className="font-bold text-foreground">{formatPower(tier)}</span> ·{" "}
              <span dir="ltr">{tier.ratePerHour}</span> GRAM/ساعة ·{" "}
              <span dir="ltr">{serverDailyGram(tier)}</span> GRAM/يوم · تخزين {tier.storageHours} ساعة
            </p>
          </div>
          <div className="text-left">
            <p dir="ltr" className="font-display text-xl font-extrabold tabular-nums text-accent">{pending.toFixed(6)}</p>
            <p className="text-[11px] text-muted-foreground">GRAM جاهز للجمع</p>
          </div>
        </div>
        <button type="button" disabled={busy || !me?.verified || pending <= 0} onClick={claim} className="btn-glossy btn-accent pressable flex h-12 items-center justify-center rounded-full font-display text-base font-extrabold disabled:opacity-60">
          {me?.verified ? "اجمع التعدين" : "فعّل حسابك الأول عشان تعدّن"}
        </button>
      </div>

      <Section title="السيرفرات">
        <div className="flex flex-col gap-3">
          {SERVERS.map((sv) => {
            const current = me?.server === sv.id;
            return (
              <div key={sv.id} className={`surface flex items-stretch gap-4 overflow-hidden rounded-[26px] p-3 ${current ? "ring-2 ring-accent/70" : ""}`}>
                <img src={SERVER_IMAGES[sv.id]} alt={sv.name} className="h-32 w-24 shrink-0 rounded-[20px] object-cover" />
                <div className="flex min-w-0 flex-1 flex-col py-1">
                  <p className="font-display text-lg font-extrabold">{sv.name}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    قوة <span dir="ltr" className="font-bold text-foreground">{formatPower(sv)}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    <span dir="ltr">{sv.ratePerHour}</span> GRAM/ساعة · <span dir="ltr">{serverDailyGram(sv)}</span> GRAM/يوم
                  </p>
                  <p className="text-xs text-muted-foreground">
                    تخزين {sv.storageHours} ساعة
                    {sv.ratePerHour > tier.ratePerHour && (
                      <> · الترقية تزودك <span dir="ltr" className="font-bold text-accent">+{Math.round((sv.ratePerHour - tier.ratePerHour) * 24 * 1e6) / 1e6}</span> GRAM/يوم</>
                    )}
                  </p>
                  <div className="mt-auto pt-3">
                    {current ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-4 py-2 font-display text-sm font-bold text-accent">
                        <Check className="h-4 w-4" /> شغال دلوقتي
                      </span>
                    ) : sv.priceGram > 0 ? (
                      <button
                        type="button"
                        disabled={busy || payer.busy}
                        onClick={() => buyServer(sv.id, sv.priceGram)}
                        className="btn-glossy btn-accent pressable inline-flex items-center gap-1.5 rounded-full px-5 py-2 font-display text-sm font-extrabold disabled:opacity-60"
                      >
                        اشتري بـ <span dir="ltr">{sv.priceGram}</span>
                        <img src={GRAM_ICON} alt="GRAM" className="h-4 w-4 rounded-full" />
                      </button>
                    ) : (
                      <span className="inline-block rounded-full border border-border px-4 py-2 font-display text-sm font-bold text-muted-foreground">مجاني مع التفعيل</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <p className="text-center text-xs text-muted-foreground">لما ترقّي، التعدين اللي اتجمع بيتحول لرصيدك على طول.</p>
      </Section>
    </ZroPage>
  );
}
