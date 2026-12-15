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
  const [detail, setDetail] = useState<(typeof SERVERS)[number] | null>(null);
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
          <img src={SERVER_IMAGES[tier.id]} alt={tier.name} className="h-28 w-[84px] shrink-0 object-contain drop-shadow-[4px_4px_0_rgba(0,0,0,0.35)]" />
          <div className="min-w-0 flex-1">
            <p className="figgo-chip text-xs">Your figure — شخصيتك</p>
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

      <Section title="Sets — المجموعات">
        <div className="flex flex-col gap-3">
          {SERVERS.map((sv, i) => {
            const current = me?.server === sv.id;
            return (
              <div key={sv.id} className="contents">
              {(i === 0 || SERVERS[i - 1].set !== sv.set) && (
                <p dir="ltr" className="figgo-word pt-2 text-[26px] [text-shadow:2.5px_2.5px_0_#0A0A0A]" style={{ color: sv.color }}>{sv.set}</p>
              )}
              <div className={`figgo-card flex items-stretch gap-4 overflow-hidden rounded-[24px] p-3 ${current ? "outline outline-4 outline-white" : ""}`} style={{ background: sv.color }}>
                <button type="button" onClick={() => setDetail(sv)} className="pressable shrink-0"><img src={SERVER_IMAGES[sv.id]} alt={sv.name} className="h-40 w-[104px] object-contain drop-shadow-[4px_4px_0_rgba(0,0,0,0.35)]" /></button>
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
                        <Check className="h-4 w-4" /> Owned — عندك
                      </span>
                    ) : sv.priceGram > 0 ? (
                      <button
                        type="button"
                        disabled={busy || payer.busy}
                        onClick={() => buyServer(sv.id, sv.priceGram)}
                        className="btn-glossy pressable inline-flex items-center gap-1.5 rounded-full bg-black px-5 py-2 font-display text-sm font-black italic text-[#FFD60A] disabled:opacity-60"
                      >
                        Collect — اجمعها بـ <span dir="ltr">{sv.priceGram}</span>
                        <img src={GRAM_ICON} alt="GRAM" className="h-4 w-4 rounded-full" />
                      </button>
                    ) : (
                      <span className="figgo-chip px-4 py-2 font-display text-sm">مجاني مع التفعيل</span>
                    )}
                  </div>
                </div>
              </div>
              </div>
            );
          })}
        </div>
        <p className="figgo-chip mx-auto text-center text-xs">لما ترقّي، التعدين اللي اتجمع بيتحول لرصيدك على طول.</p>
      </Section>

      {detail && (
        <div className="fixed inset-0 z-[500000] flex flex-col overflow-hidden" style={{ background: detail.color }}>
          <button type="button" onClick={() => setDetail(null)} className="pressable absolute end-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full border-[2.5px] border-black bg-white font-display text-xl font-black text-black shadow-[3px_3px_0_#0A0A0A]">×</button>
          <p dir="ltr" className="figgo-word px-4 pt-10 text-center text-[64px] leading-none">{detail.series}</p>
          <img src={SERVER_IMAGES[detail.id]} alt={detail.name} className="mx-auto mt-2 h-[46vh] object-contain drop-shadow-[8px_8px_0_rgba(0,0,0,0.3)]" />
          <div className="mx-4 mb-6 mt-auto rounded-t-[6px] bg-white p-5 font-mono text-sm text-black shadow-[6px_6px_0_#0A0A0A]">
            <p dir="ltr" className="text-center font-display text-2xl font-black italic">{detail.name}</p>
            <p className="mt-1 text-center text-xs">*** FIGGO RECEIPT ***</p>
            <div className="my-3 border-t border-dashed border-black/50" />
            <p dir="ltr" className="flex justify-between"><span>SET</span><b>{detail.set}</b></p>
            <p dir="ltr" className="flex justify-between"><span>POWER</span><b>{formatPower(detail)}</b></p>
            <p dir="ltr" className="flex justify-between"><span>MINES / HOUR</span><b>{detail.ratePerHour} GRAM</b></p>
            <p dir="ltr" className="flex justify-between"><span>MINES / DAY</span><b>{serverDailyGram(detail)} GRAM</b></p>
            <p dir="ltr" className="flex justify-between"><span>STORAGE</span><b>{detail.storageHours}h</b></p>
            <div className="my-3 border-t border-dashed border-black/50" />
            <p dir="ltr" className="flex justify-between text-base"><span>PRICE</span><b>{detail.priceGram === 0 ? "FREE" : `${detail.priceGram} GRAM`}</b></p>
          </div>
        </div>
      )}
    </ZroPage>
  );
}
