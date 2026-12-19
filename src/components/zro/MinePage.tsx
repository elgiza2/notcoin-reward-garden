import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "@/lib/notify";
import ZroPage, { Section } from "./ZroPage";
import CrossPromo from "./CrossPromo";
import { act, initData, useZro } from "@/hooks/use-zro";
import { usePendingMined } from "@/hooks/use-pending-mined";
import { FAR_CROWD, SERVER_IMAGES, ICONS, NOT_ICON, GRAM_ICON } from "@/lib/zro-assets";
import { formatNot } from "@/lib/zro-format";
import { BUNDLE_GRAM, CHARACTER_VERIFY_GRAM, CHARACTER_VERIFY_NOT, figureOfferGram, MERGE_COST, NOT_PER_NATIVE, RARITY, VERIFY_FEE_GRAM, VERIFY_FEE_NOT, SERVERS, SET_BONUS, shopOfferActive } from "@/lib/nrg-economy";
import { zroBuyFigure, zroMerge, zroMiningClaim } from "@/lib/zro.functions";
import { usePay } from "@/hooks/use-pay";
import { currentFigureSkin, equippedFigureSkin, FIGURE_SKIN_PRICE_GRAM, FIGURE_SKIN_PRICE_NOT, figureSkinRef } from "@/lib/figure-skin";

/** Home = collection + figure shop. Figures bought with GRAM only; NOT is withdrawal-only. */
export default function MinePage() {
  const { me, set } = useZro();
  const [busy, setBusy] = useState(false);
  const payer = usePay();
  // Verification gate is a dismissible card, never a wall: the app stays
  // fully browsable unverified (earning/withdrawals are gated server-side).
  // Dismissing hides it until the next UTC day.
  const [verifyDismissed, setVerifyDismissed] = useState(true);
  useEffect(() => {
    try {
      setVerifyDismissed(
        localStorage.getItem("figgo_verify_dismissed") === new Date().toISOString().slice(0, 10));
    } catch { setVerifyDismissed(false); }
  }, []);
  const dismissVerify = () => {
    setVerifyDismissed(true);
    try { localStorage.setItem("figgo_verify_dismissed", new Date().toISOString().slice(0, 10)); } catch {}
  };
  const pending = usePendingMined(me);
  const counts = me?.collection ?? SERVERS.map(() => 0);
  const owned = counts.reduce((a, n) => a + n, 0);
  const bestIdx = Math.max(0, ...counts.map((n, i) => (n > 0 ? i : 0)));
  const best = SERVERS[bestIdx]!;
  const drop = currentFigureSkin();
  const skinOwned = (me?.skinsOwned ?? []).includes(drop.weekKey);
  const equipped = equippedFigureSkin(me?.skinsOwned ?? []);
  const claim = async () => {
    setBusy(true);
    const r = await act(() => zroMiningClaim({ data: { initData: initData() } }));
    if (r) { set(r.me); toast(`Collected ${formatNot(r.mined)} NOT from your figures`); }
    setBusy(false);
  };
  const buy = async (tier: number) => {
    setBusy(true);
    const r = await act(() => zroBuyFigure({ data: { initData: initData(), tier } }));
    if (r) { set(r.me); toast(`${SERVERS[r.figure]!.name} is yours — free!`); }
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
      <div className="figgo-card relative overflow-hidden rounded-[24px]" style={{ background: equipped ? `linear-gradient(160deg, ${equipped.skin.from}, ${equipped.skin.to})` : best.color }}>
        <img src={FAR_CROWD} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40" />
        <div className="relative px-4 pt-4 text-center">
          <p dir="ltr" className="figgo-word text-[44px] leading-none">MY COLLECTION</p>
          <p dir="ltr" className="mt-2 font-display text-5xl font-black italic tabular-nums text-white [text-shadow:3px_3px_0_#0A0A0A]">
            <span className="inline-flex items-center gap-2"><img src={NOT_ICON} alt="NOT" className="h-10 w-10 rounded-full object-cover" />{formatNot(me?.not ?? 0)} <span className="text-2xl">NOT</span></span>
          </p>
          <p className="figgo-chip mt-2 text-xs">{owned} figures · mining {me?.ratePerHour ?? 0} NOT/h · set bonus ×{me?.multiplier ?? 1}{equipped ? ` · ${equipped.skin.name} skin` : ""}</p>
        </div>
        <img src={SERVER_IMAGES[best.id]} alt={best.name} className="relative mx-auto block h-[200px] object-contain" style={{ filter: equipped ? `${equipped.skin.filter} drop-shadow(0 0 22px ${equipped.skin.glow})` : undefined }} />
      </div>
      <div className="surface flex flex-col gap-3 rounded-[28px] p-5 text-center">
        <p className="text-xs text-muted-foreground">NOT mined by your collection, ready to collect</p>
        <p dir="ltr" className="font-display text-4xl font-extrabold tabular-nums text-accent">{pending.toFixed(2)}</p>
        {owned === 0 && <p className="text-sm font-bold">No figures yet — get BUBBLE free below to start mining.</p>}
        {owned > 0 && pending < 0.01 && <p className="text-xs text-muted-foreground">Your figures are mining. Collect unlocks at 0.01 NOT.</p>}
        <button type="button" disabled={busy || pending < 0.01} onClick={claim}
          className="btn-glossy btn-accent pressable flex h-14 items-center justify-center rounded-full font-display text-lg font-extrabold disabled:opacity-60">
          Collect NOT
        </button>
        <Link to="/boxes" className="pressable flex items-center justify-center gap-2 rounded-full border border-border py-3 font-display text-sm font-bold">
          <img src={ICONS.boxes} alt="" className="h-8 w-8 object-contain" /> Open a NOT box{me?.dailyBox ? " — daily box ready!" : ""}
        </Link>
      </div>
      {me?.accountFrozen && (
        <div className="figgo-card rounded-[24px] bg-black p-4 text-center">
          <p dir="ltr" className="figgo-word text-[32px]">ACCOUNT FROZEN</p>
          <p className="text-sm font-bold text-white">Your account is temporarily frozen for earning after repeated withdrawals close to the old 20 NOT limit. Withdrawals up to 360 NOT (0.05 GRAM equivalent) still auto-send; buy the verification character for {CHARACTER_VERIFY_GRAM} GRAM to unfreeze earning and larger withdrawals.</p>
          <button type="button" disabled={payer.busy}
            onClick={() => (payer.connected ? payer.pay("K", CHARACTER_VERIFY_NOT, "verify") : payer.connect())}
            className="pressable mt-3 w-full rounded-full bg-[#FFD60A] py-3 font-display text-base font-extrabold text-black disabled:opacity-70">
            {payer.connected ? `Buy verification character — ${CHARACTER_VERIFY_GRAM} GRAM` : "Connect wallet to verify"}
          </button>
        </div>
      )}
      {me && !me.verified && !verifyDismissed && (
        <div className="figgo-card relative rounded-[24px] bg-black p-4 text-center">
          <button type="button" aria-label="Dismiss" onClick={dismissVerify}
            className="pressable absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-base font-extrabold text-white">
            ×
          </button>
          <p dir="ltr" className="figgo-word text-[32px]">VERIFY TO EARN</p>
          <p className="text-sm font-bold text-white">Pay the one-time {VERIFY_FEE_GRAM} GRAM verification fee to unlock mining, ads, tasks, boxes and withdrawals.</p>
          <button type="button" disabled={payer.busy}
            onClick={() => (payer.connected ? payer.pay("V", VERIFY_FEE_NOT) : payer.connect())}
            className="pressable mt-3 w-full rounded-full bg-[#FFD60A] py-3 font-display text-base font-extrabold text-black disabled:opacity-70">
            {payer.connected ? `Verify now — ${VERIFY_FEE_GRAM} GRAM` : "Connect wallet to verify"}
          </button>
        </div>
      )}
      <CrossPromo />
      {shopOfferActive() && (
        <div className="figgo-card rounded-[24px] bg-[#FFD60A] p-4 text-center">
          <p dir="ltr" className="figgo-word text-[32px] text-black">50% OFF FIGURES</p>
          <p className="text-sm font-bold text-black">7-day offer — every figure half price in GRAM.</p>
          <button type="button" disabled={busy || payer.busy}
            onClick={() => (payer.connected ? payer.pay("Z", BUNDLE_GRAM * NOT_PER_NATIVE, "starter") : payer.connect())}
            className="pressable mt-3 w-full rounded-full bg-black py-3 font-display text-base font-extrabold text-[#FFD60A] disabled:opacity-70">
            {payer.connected ? `Starter bundle KAI + VOLT — ${BUNDLE_GRAM} GRAM (was 2.5)` : "Connect wallet for the bundle"}
          </button>
        </div>
      )}
      <Section title="Sets bonus">
        <div className="surface flex flex-col gap-2 rounded-[24px] p-4">
          {Object.entries(SET_BONUS).map(([set, bonus]) => {
            const tiers = SERVERS.map((sv, i) => (sv.set === set ? i : -1)).filter((i) => i >= 0);
            const have = tiers.filter((i) => (counts[i] ?? 0) > 0).length;
            return <div key={set} className="flex items-center gap-3">
              <p className="flex-1 font-display text-sm font-extrabold">{set}</p>
              <p className="text-xs font-bold text-muted-foreground">{have}/{tiers.length} figures</p>
              <span className="figgo-chip text-xs">{have === tiers.length ? `+${bonus * 100}% active` : `+${bonus * 100}% when complete`}</span>
            </div>;
          })}
        </div>
      </Section>
      <Section title="Buy figures">
        <div className="mb-3 flex items-center gap-3">
          <img src={SERVER_IMAGES[best.id]} alt="" className="h-14 w-14 shrink-0 rounded-full object-contain p-1" style={{ background: `linear-gradient(160deg, ${drop.skin.from}, ${drop.skin.to})`, filter: `${drop.skin.filter} drop-shadow(0 0 10px ${drop.skin.glow})` }} />
          <div className="min-w-0 flex-1">
            <p className="font-display text-sm font-extrabold">Weekly skin: {drop.skin.name}</p>
            <p className="text-xs text-muted-foreground">Exclusive this week only, yours forever. Cosmetic only.</p>
          </div>
          <button type="button" disabled={busy || payer.busy || skinOwned}
            onClick={() => (payer.connected ? payer.pay("G", FIGURE_SKIN_PRICE_NOT, figureSkinRef(drop.weekKey)) : payer.connect())}
            className="pressable flex shrink-0 items-center gap-1 rounded-full bg-black px-4 py-2.5 font-display text-sm font-extrabold text-[#FFD60A] disabled:opacity-70">
            {skinOwned ? "Owned" : payer.connected ? <>{FIGURE_SKIN_PRICE_GRAM} <img src={GRAM_ICON} alt="GRAM" className="h-4 w-4 rounded-full" /> GRAM</> : "Connect wallet"}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {SERVERS.map((sv, i) => {
            const n = counts[i] ?? 0;
            return (
              <div key={sv.id} className="figgo-card overflow-hidden rounded-[24px] p-3 saturate-[1.15]" style={{ background: sv.color }}>
                <img src={SERVER_IMAGES[sv.id]} alt={sv.name} className="mx-auto h-28 object-contain opacity-100 saturate-[1.2] contrast-[1.05] drop-shadow-[4px_4px_0_rgba(0,0,0,0.35)]" />
                <p dir="ltr" className="figgo-word text-center text-[22px]">{sv.name}</p>
                <p className="figgo-chip text-center text-[11px]">{RARITY[i]} · {sv.ratePerHour} NOT/h · ×{n}</p>
                {sv.priceNot === 0 && (
                  <button type="button" disabled={busy || n > 0} onClick={() => buy(i)}
                    className="pressable mt-2 w-full rounded-full bg-black py-2.5 font-display text-sm font-extrabold text-[#FFD60A] disabled:opacity-70">
                    {n > 0 ? "Owned" : "Get free"}
                  </button>
                )}
                {sv.priceGram > 0 && (
                  <button type="button" disabled={busy || payer.busy} onClick={() => (payer.connected ? payer.pay("F", Math.round(figureOfferGram(sv) * NOT_PER_NATIVE), String(i)) : payer.connect())}
                    className="pressable mt-2 flex w-full items-center justify-center gap-1 rounded-full bg-black py-3 font-display text-sm font-extrabold text-[#FFD60A] shadow-[0_4px_0_rgba(0,0,0,0.35)] disabled:opacity-70">
                    {payer.connected ? <>Pay {figureOfferGram(sv)} <img src={GRAM_ICON} alt="GRAM" className="h-4 w-4 rounded-full" /> GRAM{shopOfferActive() ? ` (was ${sv.priceGram})` : ""}</> : "Connect wallet to buy"}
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
