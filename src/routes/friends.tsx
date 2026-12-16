import { createFileRoute } from "@tanstack/react-router";
import { ContestsSection } from "./contests";
import { useEffect, useState } from "react";
import { toast } from "@/lib/notify";
import ZroPage, { Section } from "@/components/zro/ZroPage";
import { act, initData } from "@/hooks/use-zro";
import { NOT_ICON, ICONS } from "@/lib/zro-assets";
import { BOT_USERNAME } from "@/lib/zro-brand";
import { zroClaimOffer, zroInvites } from "@/lib/zro.functions";
import { OFFER_TIERS, offerClaimTier } from "@/lib/nrg-economy";
import { useZro } from "@/hooks/use-zro";

export const Route = createFileRoute("/friends")({
  component: () => (<ZroPage><FriendsSection embedded /><ContestsSection embedded /></ZroPage>),
  head: () => ({ meta: [{ title: "Friends & Contests — FIGGO Mine" }, { name: "description", content: "Invite friends, referral offer and 14-day contests — win NOT." }] }),
});

export function FriendsSection({ embedded = false }: { embedded?: boolean }) {
  const { set } = useZro();
  const [info, setInfo] = useState<{ count: number; verifiedCount: number; tg: number; offerVerified: number; offerEndsAt: string; offerActive: boolean } | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const load = () => { setLoadFailed(false); act(() => zroInvites({ data: { initData: initData() } })).then((r) => { if (r) setInfo(r); else setLoadFailed(true); }); };
  useEffect(() => { load(); }, []);
  const link = `https://t.me/${BOT_USERNAME}?startapp=ref_${info?.tg ?? ""}`;
  const share = () => {
    const url = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent("Collect vinyl figures and mine NOT with me in FIGGO Mine!")}`;
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.openTelegramLink) tg.openTelegramLink(url); else window.open(url, "_blank");
  };
  const copy = async () => { try { await navigator.clipboard.writeText(link); toast("Invite link copied"); } catch { toast(link); } };
  const claimOffer = async () => { setClaiming(true); const me = await act(() => zroClaimOffer({ data: { initData: initData() } })); if (me) { set(me.me); toast(`Offer tier claimed: +${me.claimed} NOT!`); load(); } setClaiming(false); };
  return (
    <ZroPage embedded={embedded}>
      <div className="figgo-card rounded-[24px] bg-[#1F64E0] p-5 text-center">
        <img src={ICONS.friends} alt="" className="mx-auto h-20 w-20 object-contain" />
        <p dir="ltr" className="figgo-word text-[44px] leading-none">FRIENDS</p>
        <p className="figgo-chip mt-2 text-xs">You get paid when your friend verifies with 0.05 GRAM.</p>
        <p className="mt-3 flex items-center justify-center gap-2 font-display text-2xl font-extrabold text-white">
          +1 <img src={NOT_ICON} alt="" className="h-7 w-7 rounded-full object-cover" /> <span className="text-sm font-bold">per verified friend</span>
        </p>
      </div>
      <div className="surface rounded-[24px] p-4 text-center">
        <p className="font-display text-4xl font-extrabold">{info ? info.count : "…"}</p>
        <p className="text-xs text-muted-foreground">friends joined · {info?.verifiedCount ?? 0} verified (paid 0.05 GRAM)</p>
        <p dir="ltr" className="mt-3 truncate rounded-full bg-black/5 px-4 py-2 text-xs font-bold">{link}</p>
      </div>
      {loadFailed && !info && <button type="button" onClick={load} className="surface pressable h-12 rounded-full font-display text-sm font-extrabold">Could not load your invite link — tap to retry</button>}
      <button type="button" disabled={!info} onClick={share}
        className="btn-glossy btn-accent pressable flex h-14 items-center justify-center gap-2 rounded-full font-display text-lg font-extrabold">
        <img src={ICONS.share} alt="" className="h-8 w-8 object-contain" /> Invite friends
      </button>
      <button type="button" disabled={!info} onClick={copy}
        className="surface pressable h-12 rounded-full font-display text-sm font-extrabold">Copy invite link</button>
      {info?.offerActive && (
        <Section title="7-day referral offer">
          <div className="figgo-card rounded-[24px] bg-[#F2479B] p-4 text-center">
            <p className="font-display font-extrabold text-white">{info.offerVerified} verified referrals in the offer</p>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {OFFER_TIERS.map((t) => <span key={t.at} className="figgo-chip text-xs">{t.at} = {t.total} NOT</span>)}
            </div>
            <p className="mt-2 text-xs font-bold text-white">Claim one tier, or wait for a higher one. Claiming resets your offer count. Ends {new Date(info.offerEndsAt).toLocaleDateString()}.</p>
            <button type="button" disabled={claiming || !offerClaimTier(info.offerVerified)} onClick={claimOffer}
              className="pressable mt-3 rounded-full bg-black px-6 py-3 font-display font-extrabold text-[#FFD60A] disabled:opacity-60">
              {offerClaimTier(info.offerVerified) ? `Claim ${offerClaimTier(info.offerVerified)!.not} NOT` : "Reach 10 referrals to claim"}
            </button>
          </div>
        </Section>
      )}
      <Section title="How it works">
        <div className="surface flex flex-col gap-2 rounded-[24px] p-4 text-sm font-bold">
          <p>1. Share your link anywhere.</p>
          <p>2. Your friend verifies with 0.05 GRAM — then you get paid.</p>
          <p>3. You get +1 NOT the moment they verify.</p>
        </div>
      </Section>
    </ZroPage>
  );
}
