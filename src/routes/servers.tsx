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
      { title: "الشخصيات — Gram Garden" },
      { name: "description", content: "شخصيات تعدين GRAM: رقّي شخصيتك وعدّن أسرع." },
      { property: "og:title", content: "الشخصيات — Gram Garden" },
      { property: "og:description", content: "شخصيات تعدين GRAM: رقّي شخصيتك وعدّن أسرع." },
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
    if (await payer.pay("S", price, id)) toast("الشخصية الجديدة اشتغلت");
  };

  return (
    <ZroPage>
      {me && !me.verified && <ActivationCard />}

      <div className="figgo-card flex flex-col gap-4 rounded-[24px] p-5" style={{ background: tier.color }}>
        <div className="flex items-center gap-3">
          <img src={SERVER_IMAGES[tier.id]} alt={tier.name} className="h-24 w-[76px] shrink-0 rounded-2xl border-[3px] border-black object-cover" />
          <div className="min-w-0 flex-1">
            <p className="figgo-chip text-xs">شخصيتك الحالية</p>
            <p dir="ltr" className="figgo-word text-[34px]">{tier.name}</p>
            <p className="figgo-chip mt-1 text-xs">
              قوة <span dir="ltr">{formatPower(tier)}</span> · <span dir="ltr">{tier.ratePerHour}</span> GRAM/ساعة · تخزين {tier.storageHours} ساعة
            </p>
          </div>
          <div className="text-left">
            <p dir="ltr" className="font-display text-xl font-black italic tabular-nums text-white [text-shadow:2px_2px_0_#0A0A0A]">{pending.toFixed(6)}</p>
            <p className="figgo-chip text-[11px]">GRAM جاهز للجمع</p>
          </div>
        </div>
        <button type="button" disabled={busy || !me?.verified || pending <= 0} onClick={claim} className="btn-glossy btn-accent pressable flex h-12 items-center justify-center rounded-full font-display text-base font-extrabold disabled:opacity-60">
          {me?.verified ? "اجمع التعدين" : "فعّل حسابك الأول عشان تعدّن"}
        </button>
      </div>

      <Section title="الشخصيات">
        <div className="flex flex-col gap-3">
          {SERVERS.map((sv) => {
            const current = me?.server === sv.id;
            return (
              <div key={sv.id} className={`figgo-card flex items-stretch gap-4 overflow-hidden rounded-[24px] p-3 ${current ? "outline outline-4 outline-white" : ""}`} style={{ background: sv.color }}>
                <img src={SERVER_IMAGES[sv.id]} alt={sv.name} className="h-40 w-[104px] shrink-0 rounded-[18px] border-[3px] border-black object-cover" />
                <div className="flex min-w-0 flex-1 flex-col py-1">
                  <p dir="ltr" className="figgo-word text-[32px]">{sv.name}</p>
                  <p className="figgo-chip mt-2 text-sm">قوة <span dir="ltr">{formatPower(sv)}</span></p>
                  <p className="figgo-chip mt-1.5 text-xs">
                    <span dir="ltr">{sv.ratePerHour}</span> GRAM/ساعة · <span dir="ltr">{serverDailyGram(sv)}</span> GRAM/يوم
                  </p>
                  <p className="figgo-chip mt-1.5 text-xs">
                    تخزين {sv.storageHours} ساعة
                    {sv.ratePerHour > tier.ratePerHour && (
                      <> · +<span dir="ltr">{Math.round((sv.ratePerHour - tier.ratePerHour) * 24 * 1e6) / 1e6}</span> GRAM/يوم</>
                    )}
                  </p>
                  <div className="mt-auto pt-3">
                    {current ? (
                      <span className="inline-flex items-center gap-1 rounded-full border-[2.5px] border-black bg-[#00C853] px-4 py-2 font-display text-sm font-black italic text-white shadow-[3px_3px_0_#0A0A0A]">
                        <Check className="h-4 w-4" /> شغال دلوقتي
                      </span>
                    ) : sv.priceGram > 0 ? (
                      <button
                        type="button"
                        disabled={busy || payer.busy}
                        onClick={() => buyServer(sv.id, sv.priceGram)}
                        className="btn-glossy pressable inline-flex items-center gap-1.5 rounded-full bg-black px-5 py-2 font-display text-sm font-black italic text-[#FFD60A] disabled:opacity-60"
                      >
                        اشتري بـ <span dir="ltr">{sv.priceGram}</span>
                        <img src={GRAM_ICON} alt="GRAM" className="h-4 w-4 rounded-full" />
                      </button>
                    ) : (
                      <span className="figgo-chip px-4 py-2 font-display text-sm">مجاني مع التفعيل</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <p className="figgo-chip mx-auto text-center text-xs">لما ترقّي، التعدين اللي اتجمع بيتحول لرصيدك على طول.</p>
      </Section>
    </ZroPage>
  );
}
