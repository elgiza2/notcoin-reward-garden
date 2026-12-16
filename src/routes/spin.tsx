import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "@/lib/notify";
import ZroPage, { Section } from "@/components/zro/ZroPage";
import { act, initData, showAd, useZro } from "@/hooks/use-zro";
import { ICONS } from "@/lib/zro-assets";
import {
  AD_MILESTONE100_ADS, AD_MILESTONE100_NOT, AD_MILESTONE_ADS, AD_MILESTONE_NOT,
  NOT_PER_NATIVE, PAID_SPIN_GRAM, PAID_SPIN_PACK_GRAM, PAID_SPIN_PRIZES, SPIN_PRIZES, STREAK_REWARDS,
} from "@/lib/nrg-economy";
import { zroClaimStreak, zroLuckyBox, zroSpin } from "@/lib/zro.functions";
import { usePay } from "@/hooks/use-pay";

export const Route = createFileRoute("/spin")({ beforeLoad: () => { throw redirect({ to: "/boxes" }); } });

const SEG_COLORS = ["#111111", "#FFD60A", "#F2479B", "#1F64E0", "#4FB81C", "#7A35E0", "#F03700"];
const fmt = (n: number) => (n === 0 ? "0" : n.toFixed(4).replace(/0+$/, "").replace(/\.$/, ""));

export function LuckSection({ embedded = false }: { embedded?: boolean }) {
  const { me, set } = useZro();
  const [busy, setBusy] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [lucky, setLucky] = useState<{ not: number } | null>(null);
  const payer = usePay();

  const spin = async (source: "daily" | "ad") => {
    setBusy(true);
    let clicked = false;
    if (source === "ad") {
      const ad = await showAd();
      if (!ad) { setBusy(false); return; }
      clicked = ad.clicked;
    }
    const r = await act(() => zroSpin({ data: { initData: initData(), source, clicked } }));
    if (r) {
      const segAngle = 360 / SPIN_PRIZES.length;
      const target = 360 * 6 - (r.segment * segAngle + segAngle / 2);
      setRotation((prev) => prev - (prev % 360) + target);
      setTimeout(() => {
        set(r.me);
        toast(r.prize > 0 ? `You won ${fmt(r.prize)} NOT!` : "No prize this time — spin again!");
        setBusy(false);
      }, 2600);
    } else setBusy(false);
  };

  const openLucky = async () => {
    setBusy(true); setLucky(null);
    const ad = await showAd();
    if (!ad) { setBusy(false); return; }
    const r = await act(() => zroLuckyBox({ data: { initData: initData(), clicked: ad.clicked } }));
    if (r) {
      set(r.me); setLucky({ not: r.not });
      toast(`Lucky box: +${fmt(r.not)} NOT`);
    }
    setBusy(false);
  };

  const claimStreak = async () => {
    setBusy(true);
    const r = await act(() => zroClaimStreak({ data: { initData: initData() } }));
    if (r) { set(r.me); toast(`Day ${r.day} streak: +${fmt(r.reward)} NOT`); }
    setBusy(false);
  };

  const seg = 360 / SPIN_PRIZES.length;
  const wheelBg = `conic-gradient(${SPIN_PRIZES.map((_, i) => `${SEG_COLORS[i]} ${i * seg}deg ${(i + 1) * seg}deg`).join(", ")})`;

  return (
    <ZroPage embedded={embedded}>
      <div className="figgo-card relative overflow-hidden rounded-[24px] bg-[#7A35E0] p-5 text-center">
        <p dir="ltr" className="figgo-word text-[44px] leading-none">SPIN & WIN</p>
        <p className="figgo-chip mt-2 text-xs">One free spin every day. Win up to 15 NOT.</p>
        <div className="relative mx-auto mt-4 h-64 w-64">
          <div className="absolute left-1/2 top-[-6px] z-10 -translate-x-1/2 text-2xl text-black">▼</div>
          <div
            className="h-full w-full rounded-full border-4 border-black shadow-[6px_6px_0_rgba(0,0,0,0.35)]"
            style={{ background: wheelBg, transform: `rotate(${rotation}deg)`, transition: "transform 2.5s cubic-bezier(.15,.9,.25,1)" }}
          >
            {SPIN_PRIZES.map((p, i) => (
              <span key={i} dir="ltr"
                className="absolute left-1/2 top-1/2 font-display text-[11px] font-extrabold text-white drop-shadow-[1px_1px_0_rgba(0,0,0,0.8)]"
                style={{ transform: `translate(-50%,-50%) rotate(${i * seg + seg / 2}deg) translateY(-102px)` }}>
                {p === 0 ? "0" : fmt(p)}
              </span>
            ))}
          </div>
          <img src={ICONS.spin} alt="" className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 object-contain" />
        </div>
        <p className="figgo-chip mt-3 text-xs">Balance: {fmt(me?.not ?? 0)} NOT</p>
      </div>

      <button type="button" disabled={busy || !me?.dailySpin} onClick={() => spin("daily")}
        className="btn-glossy btn-accent pressable flex h-14 items-center justify-center gap-2 rounded-full font-display text-lg font-extrabold disabled:opacity-60">
        <img src={ICONS.spin} alt="" className="h-8 w-8 object-contain" />
        {me?.dailySpin ? "Free daily spin" : "Free spin used — back tomorrow"}
      </button>
      <button type="button" disabled={busy} onClick={() => spin("ad")}
        className="surface pressable flex items-center gap-3 rounded-[24px] p-4 disabled:opacity-60">
        <img src={ICONS.tv} alt="" className="h-11 w-11 shrink-0 object-contain" />
        <span className="flex-1 text-start">
          <span className="block font-display text-sm font-bold">Watch an ad, spin again</span>
          <span className="block text-xs text-muted-foreground">Tap the ad itself. Unlimited spins.</span>
        </span>
      </button>

      <div className="figgo-card rounded-[24px] bg-[#111111] p-4 text-center">
        <p dir="ltr" className="figgo-word text-[32px]">MEGA SPIN</p>
        <p className="figgo-chip mt-2 text-xs">Win up to 2,000 NOT. Paid in GRAM.</p>
        <div className="mt-3 flex flex-col gap-2">
          <button type="button" disabled={busy || payer.busy} onClick={() => (payer.connected ? payer.pay("Y", PAID_SPIN_GRAM * NOT_PER_NATIVE, "mega") : payer.connect())}
            className="pressable w-full rounded-full bg-[#FFD60A] py-3 font-display text-base font-extrabold text-black disabled:opacity-70">
            {payer.connected ? `Mega spin — ${PAID_SPIN_GRAM} GRAM` : "Connect wallet to spin"}
          </button>
          <button type="button" disabled={busy || payer.busy} onClick={() => (payer.connected ? payer.pay("Y", PAID_SPIN_PACK_GRAM * NOT_PER_NATIVE, "pack10") : payer.connect())}
            className="pressable w-full rounded-full bg-white py-3 font-display text-base font-extrabold text-black disabled:opacity-70">
            {payer.connected ? `10 mega spins — ${PAID_SPIN_PACK_GRAM} GRAM (save 20%)` : "Connect wallet for 10 spins"}
          </button>
        </div>
        <p dir="ltr" className="mt-2 text-[11px] font-bold text-white">{PAID_SPIN_PRIZES.join(" · ")} NOT</p>
      </div>
      <Section title="Lucky box">
        <div className="figgo-card rounded-[24px] bg-[#4FB81C] p-4 text-center">
          <img src={ICONS.lucky} alt="" className="mx-auto h-28 object-contain" />
          <p className="figgo-chip mt-2 text-xs">
            {lucky ? `+${fmt(lucky.not)} NOT` : "NOT coins inside — win up to 15 NOT"}
          </p>
          <button type="button" disabled={busy} onClick={openLucky}
            className="btn-glossy pressable mx-auto mt-3 flex h-12 items-center justify-center gap-2 rounded-full bg-black px-6 font-display text-base font-extrabold text-white disabled:opacity-60">
            <img src={ICONS.tv} alt="" className="h-7 w-7 object-contain" /> Watch ad & open
          </button>
        </div>
      </Section>

      <Section title="Daily streak">
        <div className="surface rounded-[24px] p-4">
          <div className="flex items-center gap-3">
            <img src={ICONS.streak} alt="" className="h-12 w-12 object-contain" />
            <div className="flex-1">
              <p className="font-display text-sm font-bold">
                {me?.streakClaimedToday ? `Streak: ${me.streak} day${me.streak === 1 ? "" : "s"} — claimed today` : `Claim day ${me?.streakNextDay ?? 1} reward`}
              </p>
              <p className="text-xs text-muted-foreground">Come back every day. Miss a day and the streak restarts.</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1.5">
            {STREAK_REWARDS.map((r, i) => {
              const day = i + 1;
              const done = me?.streakClaimedToday ? day <= (me?.streak ?? 0) : day < (me?.streakNextDay ?? 1);
              const next = !me?.streakClaimedToday && day === (me?.streakNextDay ?? 1);
              return (
                <div key={day} className={`rounded-[12px] border-2 border-black px-1 py-2 text-center ${done ? "bg-[#4FB81C] text-white" : next ? "bg-[#FFD60A]" : "bg-white/60"}`}>
                  <p className="font-display text-[10px] font-extrabold">D{day}</p>
                  <p dir="ltr" className="text-[10px] font-bold">{fmt(r)}</p>
                </div>
              );
            })}
          </div>
          <button type="button" disabled={busy || me?.streakClaimedToday} onClick={claimStreak}
            className="btn-glossy btn-accent pressable mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full font-display text-base font-extrabold disabled:opacity-60">
            <img src={ICONS.gift} alt="" className="h-7 w-7 object-contain" />
            {me?.streakClaimedToday ? "Claimed — back tomorrow" : `Claim +${fmt(me?.streakReward ?? 0)} NOT`}
          </button>
        </div>
      </Section>

      <Section title="Ad milestones">
        <div className="surface flex flex-col gap-4 rounded-[24px] p-4">
          {[
            { label: `Every ${AD_MILESTONE100_ADS} ads`, reward: AD_MILESTONE100_NOT, progress: me?.adMilestone100 ?? 0, total: AD_MILESTONE100_ADS },
            { label: `Every ${AD_MILESTONE_ADS} ads`, reward: AD_MILESTONE_NOT, progress: me?.adMilestone ?? 0, total: AD_MILESTONE_ADS },
          ].map((m) => (
            <div key={m.label}>
              <div className="flex items-center justify-between">
                <p className="font-display text-sm font-bold">{m.label}</p>
                <p dir="ltr" className="text-xs font-bold">+{fmt(m.reward)} NOT · {m.progress}/{m.total}</p>
              </div>
              <div className="mt-1.5 h-3 overflow-hidden rounded-full border-2 border-black bg-white/60">
                <div className="h-full bg-[#F2479B]" style={{ width: `${Math.min(100, (m.progress / m.total) * 100)}%` }} />
              </div>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">{me?.ads ?? 0} click-verified ads watched in total. Milestones repeat forever.</p>
        </div>
      </Section>
    </ZroPage>
  );
}
