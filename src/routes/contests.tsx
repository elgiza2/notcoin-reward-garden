import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import ZroPage, { Section } from "@/components/zro/ZroPage";
import { act, initData } from "@/hooks/use-zro";
import { ICONS, NOT_ICON } from "@/lib/zro-assets";
import { BOT_USERNAME } from "@/lib/zro-brand";
import { toast } from "@/lib/notify";
import { zroContests, zroPaidContest, zroUseContestTicket } from "@/lib/zro.functions";
import { usePay } from "@/hooks/use-pay";
import { PAID_CONTEST_ENTRY_NOT, PAID_CONTEST_REF } from "@/lib/nrg-economy";

export const Route = createFileRoute("/contests")({ beforeLoad: () => { throw redirect({ to: "/friends" }); } });

type Board = { rank: number; name: string; photo: string | null; score: number; me: boolean };
type Contest = { kind: "invites" | "ads"; startsAt: string; endsAt: string; board: Board[]; myScore: number; myRank: number | null };
const daysLeft = (endsAt: string) => Math.max(0, Math.ceil((Date.parse(endsAt) - Date.now()) / 86_400_000));

type PaidBoard = { rank: number; name: string; photo: string | null; score: number; prize: number; me: boolean };
type Paid = { tg: number; entryGram: number; entryNot: number; pool: number; entrants: number; tickets: number; ticketsEarned: number; endsAt: string; active: boolean; entered: boolean; myScore: number; myRank: number | null; board: PaidBoard[] };
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** Paid contest card (English only): entry 0.5 GRAM on-chain, prize NOT,
 *  pool 70% of paid entries up to 1,000,000 NOT, top 10 by clicked ads. */
function PaidContestCard() {
  const [c, setC] = useState<Paid | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => { act(() => zroPaidContest({ data: { initData: initData() } })).then((r) => { if (r) setC(r as Paid); }); };
  useEffect(() => { load(); }, []);
  const payer = usePay();
  const join = async () => {
    if (!payer.connected) { payer.connect(); return; }
    setBusy(true);
    if (await payer.pay("C", PAID_CONTEST_ENTRY_NOT, PAID_CONTEST_REF)) { toast("You joined the contest — good luck!"); load(); }
    setBusy(false);
  };
  const useTicket = async () => {
    setBusy(true);
    const r = await act(() => zroUseContestTicket({ data: { initData: initData() } }));
    if (r) { toast(r.alreadyEntered ? "You are already in the contest" : "Free ticket used — you are in!"); load(); }
    setBusy(false);
  };
  const share = () => {
    const link = `https://t.me/${BOT_USERNAME}?startapp=ref_${c?.tg ?? ""}`;
    const url = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent("Join the FIGGO contest — win up to 1,000,000 NOT! Entry 0.5 GRAM, top 10 win.")}`;
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.openTelegramLink) tg.openTelegramLink(url); else window.open(url, "_blank");
  };
  return (
    <div dir="ltr" className="figgo-card rounded-[24px] bg-black p-5 text-center">
      <p className="figgo-chip text-xs">PAID CONTEST · ENTRY OPEN NOW</p>
      <p className="figgo-word mt-2 text-[40px] leading-[0.95] text-[#FFD60A]">WIN UP TO<br />1,000,000 NOT</p>
      <p className="mt-3 text-sm font-bold text-white">Entry 0.5 GRAM · Prize pool grows with every entry (70%) · Top 10 win, ranked by clicked ads · Ends Dec 24, 09:00 Cairo</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-[18px] bg-white/10 p-3">
          <p className="font-display text-3xl font-extrabold text-white">{c ? fmt(c.pool) : "…"}</p>
          <p className="text-xs font-bold text-white/70">NOT prize pool now</p>
        </div>
        <div className="rounded-[18px] bg-white/10 p-3">
          <p className="font-display text-3xl font-extrabold text-white">{c ? fmt(c.entrants) : "…"}</p>
          <p className="text-xs font-bold text-white/70">entrants</p>
        </div>
      </div>
      {c?.entered
        ? <p className="mt-4 rounded-full bg-[#FFD60A] px-4 py-3 font-display font-extrabold text-black">You are in{c.myRank ? ` · #${c.myRank}` : ""} · {c.myScore} clicked ads</p>
        : <button type="button" disabled={busy || !c?.active} onClick={join}
            className="btn-glossy btn-accent pressable mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-full font-display text-lg font-extrabold disabled:opacity-60">
            <img src={NOT_ICON} alt="" className="h-7 w-7 rounded-full object-cover" /> Join contest — 0.5 GRAM
          </button>}
      {!!c && c.tickets > 0 && !c.entered && (
        <button type="button" disabled={busy || !c.active} onClick={useTicket}
          className="pressable mt-2 h-12 w-full rounded-full bg-white font-display font-extrabold text-black disabled:opacity-60">
          Use ticket — free entry ({c.tickets})
        </button>
      )}
      <p className="mt-3 text-xs font-bold text-white/80">Free tickets: {c?.tickets ?? 0} · Invite a friend who joins the contest and you get 1 free ticket.</p>
      <button type="button" onClick={share}
        className="pressable mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FFD60A] font-display font-extrabold text-black">
        <img src={ICONS.share} alt="" className="h-7 w-7 object-contain" /> Share &amp; invite friends
      </button>
      {!!c?.board.length && (
        <div className="mt-4 flex flex-col gap-2 text-left">
          {c.board.map((b) => (
            <div key={b.rank} className={`flex items-center gap-3 rounded-[18px] bg-white/10 p-3 ${b.me ? "outline outline-2 outline-[#FFD60A]" : ""}`}>
              <span className="figgo-chip w-9 text-center text-xs">#{b.rank}</span>
              {b.photo
                ? <img src={b.photo} alt="" className="h-10 w-10 rounded-full object-cover" />
                : <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FFD60A] font-display text-sm font-extrabold text-black">{b.name.slice(0, 1).toUpperCase()}</span>}
              <p className="flex-1 truncate font-display text-sm font-bold text-white">{b.name}{b.me ? " (you)" : ""}</p>
              <span className="text-xs font-bold text-white/80">{b.score} ads · {fmt(b.prize)} NOT</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ContestsSection({ embedded = false }: { embedded?: boolean }) {
  const [contests, setContests] = useState<Contest[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setLoading(true); setFailed(false);
    act(() => zroContests({ data: { initData: initData() } })).then((c) => {
      if (c) setContests(c as Contest[]); else setFailed(true);
      setLoading(false);
    });
  };
  useEffect(() => { load(); }, []);
  return (
    <ZroPage embedded={embedded}>
      <PaidContestCard />
      <div className="figgo-card rounded-[24px] bg-[#7A35E0] p-5 text-center">
        <img src={ICONS.gift} alt="" className="mx-auto h-20 w-20 object-contain" />
        <p dir="ltr" className="figgo-word text-[44px] leading-none">CONTESTS</p>
        <p className="figgo-chip mt-2 text-xs">Two contests every 14 days. Top 10 in each win NOT — prizes up to 10,000 NOT per contest.</p>
      </div>
      {loading && <p className="surface animate-pulse rounded-[20px] p-4 text-center text-sm font-bold">Loading contests…</p>}
      {!loading && failed && <button type="button" onClick={load} className="surface pressable rounded-[20px] p-4 text-center font-display text-sm font-extrabold">Could not load contests — tap to retry</button>}
      {contests.map((c) => (
        <Section key={c.kind} title={c.kind === "invites" ? "Top inviters" : "Top ad watchers"}>
          <div className="flex flex-col gap-2">
            <p className="surface rounded-[20px] p-3 text-center text-sm font-bold">
              {c.kind === "invites" ? "Invite friends who join — most invites wins." : "Watch ads and tap them — most verified views wins."}
              {" "}Ends in {daysLeft(c.endsAt)} day{daysLeft(c.endsAt) === 1 ? "" : "s"}.
              {c.myRank ? ` You: #${c.myRank} (${c.myScore})` : ` Your score: ${c.myScore}`}
            </p>
            {c.board.length === 0 && <p className="surface rounded-[20px] p-4 text-center text-sm text-muted-foreground">No scores yet — be the first on the board.</p>}
            {c.board.map((b) => (
              <div key={b.rank} className={`surface flex items-center gap-3 rounded-[20px] p-3 ${b.me ? "outline outline-2 outline-[#FFD60A]" : ""}`}>
                <span className="figgo-chip w-9 text-center text-xs">#{b.rank}</span>
                {b.photo
                  ? <img src={b.photo} alt="" className="h-11 w-11 rounded-full object-cover" />
                  : <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black font-display text-sm font-extrabold text-[#FFD60A]">{b.name.slice(0, 1).toUpperCase()}</span>}
                <p className="flex-1 truncate font-display text-sm font-bold">{b.name}{b.me ? " (you)" : ""}</p>
                <span className="figgo-chip flex items-center gap-1 text-xs">{b.score} {c.kind === "invites" ? "invites" : "ads"}</span>
              </div>
            ))}
            <p className="flex items-center justify-center gap-1 text-center text-xs text-muted-foreground">
              Prizes paid in <img src={NOT_ICON} alt="" className="h-4 w-4 rounded-full object-cover" /> NOT automatically when the contest ends. Split: 40/25/15/10/5/2/1/1/0.5/0.5%.
            </p>
          </div>
        </Section>
      ))}
    </ZroPage>
  );
}
