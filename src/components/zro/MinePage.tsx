import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "@/lib/notify";
import ZroPage, { Section } from "./ZroPage";
import { act, initData, useZro } from "@/hooks/use-zro";
import { usePendingMined } from "@/hooks/use-pending-mined";
import { FAR_CROWD, SERVER_IMAGES, ICONS, NOT_ICON, GRAM_ICON } from "@/lib/zro-assets";
import { formatNot } from "@/lib/zro-format";
import { MERGE_COST, RARITY, SERVERS } from "@/lib/nrg-economy";
import { zroBuyFigure, zroMerge, zroMiningClaim } from "@/lib/zro.functions";
import { usePay } from "@/hooks/use-pay";

/** Home = collection + figure shop only. Buy figures with NOT, merge 3 to evolve. */
export default function MinePage() {
  const { me, set } = useZro();
  const [busy, setBusy] = useState(false);
  const payer = usePay();
  const pending = usePendingMined(me);
  const counts = me?.collection ?? SERVERS.map(() => 0);
  const owned = counts.reduce((a, n) => a + n, 0);
  const bestIdx = Math.max(0, ...counts.map((n, i) => (n > 0 ? i : 0)));
  const best = SERVERS[bestIdx]!;
  const claim = async () => {
    setBusy(true);
    const r = await act(() => zroMiningClaim({ data: { initData: initData() } }));
    if (r) { set(r.me); toast(`Collected ${r.mined} NOT from your figures`); }
    setBusy(false);
  };
  const buy = async (tier: number) => {
    setBusy(true);
    const r = await act(() => zroBuyFigure({ data: { initData: initData(), tier } }));
    if (r) { set(r.me); toast(r.price > 0 ? `Bought ${SERVERS[r.figure]!.name} for ${formatNot(r.price)} NOT` : `${SERVERS[r.figure]!.name} is yours — free!`); }
    setBusy(false);
  };
  const merge = async (tier: number) => {
    setBusy(true);
    const r = await act(() => zroMerge({ data: { initData: initData(), tier } }));
    if (r) { set(r.me); toast(`Evolved into ${SERVERS[r.evolved]!.name}!`); }
    setBusy(false);
  };
  return (
    <ZroPage>
      <div className="figgo-card relative overflow-hidden rounded-[24px]" style={{ background: best.color }}>
        <img src={FAR_CROWD} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40" />
        <div className="relative px-4 pt-4 text-center">
          <p dir="ltr" className="figgo-word text-[44px] leading-none">MY COLLECTION</p>
          <p dir="ltr" className="mt-2 font-display text-5xl font-black italic tabular-nums text-white [text-shadow:3px_3px_0_#0A0A0A]">
            <span className="inline-flex items-center gap-2"><img src={NOT_ICON} alt="NOT" className="h-10 w-10 rounded-full" />{formatNot(me?.not ?? 0)} <span className="text-2xl">NOT</span></span>
          </p>
          <p className="figgo-chip mt-2 text-xs">{owned} figures · mining {me?.ratePerHour ?? 0} NOT/h · set bonus ×{me?.multiplier ?? 1}</p>
        </div>
        <img src={SERVER_IMAGES[best.id]} alt={best.name} className="relative mx-auto block h-[200px] object-contain drop-shadow-[6px_6px_0_rgba(0,0,0,0.3)]" />
      </div>
      <div className="surface flex flex-col gap-3 rounded-[28px] p-5 text-center">
        <p className="text-xs text-muted-foreground">NOT mined by your collection, ready to collect</p>
        <p dir="ltr" className="font-display text-4xl font-extrabold tabular-nums text-accent">{pending.toFixed(2)}</p>
        <button type="button" disabled={busy || pending <= 0} onClick={claim}
          className="btn-glossy btn-accent pressable flex h-14 items-center justify-center rounded-full font-display text-lg font-extrabold disabled:opacity-60">
          Collect NOT
        </button>
        <Link to="/boxes" className="pressable flex items-center justify-center gap-2 rounded-full border border-border py-3 font-display text-sm font-bold">
          <img src={ICONS.boxes} alt="" className="h-8 w-8 object-contain" /> Open a blind box{me?.dailyBox ? " — daily box ready!" : ""}
        </Link>
      </div>
      <Section title="Buy figures">
        <div className="grid grid-cols-2 gap-3">
          {SERVERS.map((sv, i) => {
            const n = counts[i] ?? 0;
            return (
              <div key={sv.id} className={`figgo-card overflow-hidden rounded-[24px] p-3 ${n ? "" : "opacity-45 grayscale"}`} style={{ background: sv.color }}>
                <img src={SERVER_IMAGES[sv.id]} alt={sv.name} className="mx-auto h-28 object-contain drop-shadow-[4px_4px_0_rgba(0,0,0,0.35)]" />
                <p dir="ltr" className="figgo-word text-center text-[22px]">{sv.name}</p>
                <p className="figgo-chip text-center text-[11px]">{RARITY[i]} · {sv.ratePerHour} NOT/h · ×{n}</p>
                <button type="button" disabled={busy || (sv.priceNot === 0 && n > 0) || (me?.not ?? 0) < sv.priceNot} onClick={() => buy(i)}
                  className="pressable mt-2 w-full rounded-full bg-black py-2.5 font-display text-sm font-extrabold text-white disabled:opacity-50">
                  {sv.priceNot === 0 ? (n > 0 ? "Owned" : "Get free") : <span className="inline-flex items-center gap-1">Buy · {formatNot(sv.priceNot)} <img src={NOT_ICON} alt="NOT" className="h-4 w-4 rounded-full" /></span>}
                </button>
                {sv.priceGram > 0 && (
                  <button type="button" disabled={busy || payer.busy} onClick={() => payer.pay("F", sv.priceNot, String(i))}
                    className="pressable mt-2 flex w-full items-center justify-center gap-1 rounded-full bg-white py-2.5 font-display text-sm font-extrabold text-black disabled:opacity-50">
                    Pay {sv.priceGram} <img src={GRAM_ICON} alt="GRAM" className="h-4 w-4 rounded-full" /> GRAM
                  </button>
                )}
                {n >= MERGE_COST && i < SERVERS.length - 1 && (
                  <button type="button" disabled={busy} onClick={() => merge(i)}
                    className="pressable mt-2 w-full rounded-full bg-black py-2 font-display text-xs font-extrabold text-[#FFD60A] disabled:opacity-60">
                    Merge {MERGE_COST} → {SERVERS[i + 1]!.name}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </Section>
    </ZroPage>
  );
}
