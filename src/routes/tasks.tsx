import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "@/lib/notify";
import ZroPage, { Section } from "@/components/zro/ZroPage";
import { act, initData, showAd, useZro } from "@/hooks/use-zro";
import { NOT_ICON, ICONS } from "@/lib/zro-assets";
import { zroAd, zroClaimTask, zroTasks } from "@/lib/zro.functions";
import { FriendsSection } from "./friends";

export const Route = createFileRoute("/tasks")({
  component: TasksPage,
  head: () => ({ meta: [{ title: "Tasks & Friends — FIGGO Mine" }, { name: "description", content: "Tasks and referral: earn NOT, invite friends, no fees." }] }),
});
function TasksPage() {
  return (<ZroPage><TasksSection embedded /><FriendsSection embedded /></ZroPage>);
}
type Task = { id: string; title: string; url: string | null; rewardNot: number; done: boolean };

export function TasksSection({ embedded = false }: { embedded?: boolean }) {
  const { set } = useZro();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [opened, setOpened] = useState<Map<string, number>>(new Map());
  const [adDone, setAdDone] = useState(0);
  const load = () => { setLoading(true); setLoadFailed(false); act(() => zroTasks({ data: { initData: initData() } })).then((t) => { if (t) setTasks(t as Task[]); else setLoadFailed(true); setLoading(false); }); };
  useEffect(() => { load(); }, []);
  const claim = async (t: Task) => {
    if (t.url && !opened.has(t.id)) {
      const tg = (window as any).Telegram?.WebApp;
      if (tg?.openTelegramLink && /^https:\/\/t\.me\//.test(t.url)) tg.openTelegramLink(t.url);
      else if (tg?.openLink) tg.openLink(t.url);
      else window.open(t.url, "_blank");
      setOpened(new Map(opened).set(t.id, Date.now())); toast("Finish it, wait 15s, then tap Verify"); return;
    }
    if (t.url && !t.url.includes('t.me/') && Date.now() - (opened.get(t.id) ?? 0) < 15000) { toast('Wait 15 seconds after opening, then Verify'); return; }
    setBusy(t.id);
    const me = await act(() => zroClaimTask({ data: { initData: initData(), taskId: t.id } }));
    if (me) { set(me); toast(`+${t.rewardNot} NOT`); load(); }
    setBusy(null);
  };
  const sponsored = async (i: number) => {
    setBusy(`ad-${i}`);
    const ad = await showAd();
    if (ad) {
      const me = await act(() => zroAd({ data: { initData: initData(), purpose: "task", clicked: ad.clicked } }));
      if (me) { set(me as never); toast("+0.5 NOT"); setAdDone(adDone + 1); }
    }
    setBusy(null);
  };
  return (
    <ZroPage embedded={embedded}>
      <div className="figgo-card rounded-[24px] bg-[#0E9F5A] p-5 text-center">
        <img src={ICONS.tasks} alt="" className="mx-auto h-20 w-20 object-contain" />
        <p dir="ltr" className="figgo-word text-[44px] leading-none">TASKS</p>
        <p className="figgo-chip mt-2 text-xs">Finish a task, grab the NOT. No fees, ever.</p>
      </div>
      <Section title="Sponsored">
        <div className="flex flex-col gap-2">
          {Array.from({ length: 10 }, (_, k) => { const i = adDone + k; return (
            <div key={i} className="surface flex items-center gap-3 rounded-[20px] p-3">
              <img src={ICONS.tv} alt="" className="h-11 w-11 object-contain" />
              <p className="flex-1 truncate font-display text-sm font-bold">Watch a sponsored ad</p>
              <span className="figgo-chip flex items-center gap-1 text-xs">+0.5 <img src={NOT_ICON} alt="" className="h-4 w-4 rounded-full object-cover" /></span>
              <button type="button" disabled={busy !== null} onClick={() => sponsored(i)}
                className="btn-glossy btn-accent pressable rounded-full px-4 py-2 font-display text-sm font-extrabold disabled:opacity-60">
                {busy === `ad-${i}` ? "…" : "Start"}
              </button>
            </div>
          ); })}
        </div>
        {adDone > 0 && <p className="text-center text-xs font-bold text-muted-foreground">{adDone} sponsored tasks done — a fresh one appears each time</p>}
      </Section>
      <Section title="Quests">
        <div className="flex flex-col gap-2">
          {loading && <p className="surface animate-pulse rounded-[20px] p-4 text-center text-sm font-bold">Loading quests…</p>}
          {!loading && loadFailed && <button type="button" onClick={load} className="surface pressable rounded-[20px] p-4 text-center font-display text-sm font-extrabold">Could not load quests — tap to retry</button>}
          {!loading && !loadFailed && tasks.length === 0 && <p className="surface rounded-[20px] p-4 text-center text-sm text-muted-foreground">No quests right now — sponsored tasks above always pay.</p>}
          {tasks.map((t) => (
            <div key={t.id} className="surface flex items-center gap-3 rounded-[20px] p-3">
              <img src={t.done ? ICONS.check : ICONS.tasks} alt="" className="h-11 w-11 object-contain" />
              <p className="flex-1 truncate font-display text-sm font-bold">{t.title}</p>
              <span className="figgo-chip flex items-center gap-1 text-xs">+{t.rewardNot} <img src={NOT_ICON} alt="" className="h-4 w-4 rounded-full object-cover" /></span>
              <button type="button" disabled={t.done || busy !== null} onClick={() => claim(t)}
                className="btn-glossy btn-accent pressable rounded-full px-4 py-2 font-display text-sm font-extrabold disabled:opacity-50">
                {t.done ? "Done" : busy === t.id ? "…" : t.url && !opened.has(t.id) ? "Open" : "Verify"}
              </button>
            </div>
          ))}
        </div>
      </Section>
    </ZroPage>
  );
}
