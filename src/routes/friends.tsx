import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "@/lib/notify";
import ZroPage, { Section } from "@/components/zro/ZroPage";
import { act, initData } from "@/hooks/use-zro";
import { GRAM_ICON, ICONS } from "@/lib/zro-assets";
import { BOT_USERNAME } from "@/lib/zro-brand";
import { zroInvites } from "@/lib/zro.functions";

export const Route = createFileRoute("/friends")({
  component: FriendsPage,
  head: () => ({ meta: [{ title: "Friends — FIGGO Mine" }, { name: "description", content: "Invite friends, earn GRAM for every join." }] }),
});

function FriendsPage() {
  const [info, setInfo] = useState<{ count: number; tg: number } | null>(null);
  useEffect(() => { act(() => zroInvites({ data: { initData: initData() } })).then((r) => r && setInfo(r)); }, []);
  const link = `https://t.me/${BOT_USERNAME}?startapp=ref_${info?.tg ?? ""}`;
  const share = () => {
    const url = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent("Collect vinyl figures and mine GRAM with me in FIGGO Mine!")}`;
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.openTelegramLink) tg.openTelegramLink(url); else window.open(url, "_blank");
  };
  const copy = async () => { await navigator.clipboard?.writeText(link); toast("Invite link copied"); };
  return (
    <ZroPage>
      <div className="figgo-card rounded-[24px] bg-[#1F64E0] p-5 text-center">
        <img src={ICONS.friends} alt="" className="mx-auto h-20 w-20 object-contain" />
        <p dir="ltr" className="figgo-word text-[44px] leading-none">FRIENDS</p>
        <p className="figgo-chip mt-2 text-xs">Every friend who joins pays you instantly. No fees.</p>
        <p className="mt-3 flex items-center justify-center gap-2 font-display text-2xl font-extrabold text-white">
          +0.001 <img src={GRAM_ICON} alt="" className="h-7 w-7" /> <span className="text-sm font-bold">per friend</span>
        </p>
      </div>
      <div className="surface rounded-[24px] p-4 text-center">
        <p className="font-display text-4xl font-extrabold">{info?.count ?? 0}</p>
        <p className="text-xs text-muted-foreground">friends joined with your link</p>
        <p dir="ltr" className="mt-3 truncate rounded-full bg-black/5 px-4 py-2 text-xs font-bold">{link}</p>
      </div>
      <button type="button" onClick={share}
        className="btn-glossy btn-accent pressable flex h-14 items-center justify-center gap-2 rounded-full font-display text-lg font-extrabold">
        <img src={ICONS.share} alt="" className="h-8 w-8 object-contain" /> Invite friends
      </button>
      <button type="button" onClick={copy}
        className="surface pressable h-12 rounded-full font-display text-sm font-extrabold">Copy invite link</button>
      <Section title="How it works">
        <div className="surface flex flex-col gap-2 rounded-[24px] p-4 text-sm font-bold">
          <p>1. Share your link anywhere.</p>
          <p>2. Your friend opens FIGGO Mine — no activation fee for them.</p>
          <p>3. You get +0.001 GRAM the moment they join.</p>
        </div>
      </Section>
    </ZroPage>
  );
}
