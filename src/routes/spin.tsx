import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "@/lib/notify";
import ZroPage, { Section } from "@/components/zro/ZroPage";
import { act, initData, showAd, useZro } from "@/hooks/use-zro";
import { ICONS, SERVER_IMAGES } from "@/lib/zro-assets";
import {
  AD_MILESTONE100_ADS, AD_MILESTONE100_GRAM, AD_MILESTONE_ADS, AD_MILESTONE_GRAM,
  SERVERS, SPIN_PRIZES, STREAK_REWARDS,
} from "@/lib/nrg-economy";
import { zroClaimStreak, zroLuckyBox, zroSpin } from "@/lib/zro.functions";

export const Route = createFileRoute("/spin")({
  component: LuckPage,
  head: () => ({ meta: [{ title: "Luck — FIGGO Mine" }, { name: "description", content: "Spin the wheel, open lucky boxes, keep your daily streak and earn GRAM." }] }),
});

const SEG_COLORS = ["#111111", "#FFD60A", "#F2479B", "#1F64E0", "#4FB81C", "#7A35E0", "#F03700"];
const fmt = (n: number) => (n === 0 ? "0" : n.toFixed(4).replace(/0+$/, "").replace(/\.$/, ""));

function LuckPage() {
  const { me, set } = useZro();
  const [busy, setBusy] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [lucky, setLucky] = useState<{ gram: number; figure: number | null } | null>(null);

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
        toast(r.prize > 0 ? `You won ${fmt(r.prize)} GRAM!` : "No prize this time — spin again!");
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
      set(r.me); setLucky({ gram: r.gram, figure: r.figure });
      toast(r.figure !== null ? `Lucky! You pulled ${SERVERS[r.figure]!.name}` : `Lucky box: +${fmt(r.gram)} GRAM`);
    }
    setBusy(false);
  };

  const claimStreak = async () => {
    setBusy(true);
    const r = await act(() => zroClaimStreak({ data: { initData: initData() } }));
    if (r) { set(r.me); toast(`Day ${r.day} streak: +${fmt(r.reward)} GRAM`); }
    setBusy(false);
  };

  const seg = 360 / SPIN_PRIZES.length;
  const wheelBg = `conic-gradient(${SPIN_PRIZES.map((_, i) => `${SEG_COLORS[i]} ${i * seg}deg ${(i + 1) * seg}deg`).join(", ")})`;

  return (
    <ZroPage>
      <div className="figgo-card relative overflow-hidden rounded-[24px] bg-[#7A35E0] p-5 text-center">
        <p dir="ltr" className="figgo-word text-[44px] leading-none">SPIN & WIN</p>
        <p className="figgo-chip mt-2 text-xs">One free spin every day. Win up to 0.01 GRAM.</p>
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
        <p className="figgo-chip mt-3 text-xs">Balance: {fmt(me?.gram ?? 0)} GRAM</p>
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

      <Section title="Lucky box">
        <div className="figgo-card rounded-[24px] bg-[#4FB81C] p-4 text-center">
          {lucky?.figure !== null && lucky?.figure !== undefined ? (
            <>
              <img src={SERVER_IMAGES[SERVERS[lucky.figure]!.id]} alt={SERVERS[lucky.figure]!.name} className="mx-auto h-36 object-contain drop-shadow-[6px_6px_0_rgba(0,0,0,0.35)]" />
              <p dir="ltr" className="figgo-word text-[32px]">{SERVERS[lucky.figure]!.name}</p>
            </>
          ) : (
            <img src={ICONS.lucky} alt="" className="mx-auto h-28 object-contain" />
          )}
          <p className="figgo-chip mt-2 text-xs">
            {lucky && lucky.figure === null ? `+${fmt(lucky.gram)} GRAM` : "Small GRAM or a surprise figure inside"}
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
            {me?.streakClaimedToday ? "Claimed — back tomorrow" : `Claim +${fmt(me?.streakReward ?? 0)} GRAM`}
          </button>
        </div>
      </Section>

      <Section title="Ad milestones">
        <div className="surface flex flex-col gap-4 rounded-[24px] p-4">
          {[
            { label: `Every ${AD_MILESTONE100_ADS} ads`, reward: AD_MILESTONE100_GRAM, progress: me?.adMilestone100 ?? 0, total: AD_MILESTONE100_ADS },
            { label: `Every ${AD_MILESTONE_ADS} ads`, reward: AD_MILESTONE_GRAM, progress: me?.adMilestone ?? 0, total: AD_MILESTONE_ADS },
          ].map((m) => (
            <div key={m.label}>
              <div className="flex items-center justify-between">
                <p className="font-display text-sm font-bold">{m.label}</p>
                <p dir="ltr" className="text-xs font-bold">+{fmt(m.reward)} GRAM · {m.progress}/{m.total}</p>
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
