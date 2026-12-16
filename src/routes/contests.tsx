import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import ZroPage, { Section } from "@/components/zro/ZroPage";
import { act, initData } from "@/hooks/use-zro";
import { ICONS, NOT_ICON } from "@/lib/zro-assets";
import { zroContests } from "@/lib/zro.functions";

export const Route = createFileRoute("/contests")({
  component: () => (<ZroPage><ContestsSection embedded /></ZroPage>),
  head: () => ({ meta: [{ title: "Contests — FIGGO Mine" }, { name: "description", content: "Two 14-day contests: top inviters and top ad watchers win NOT." }] }),
});

type Board = { rank: number; name: string; photo: string | null; score: number; me: boolean };
type Contest = { kind: "invites" | "ads"; startsAt: string; endsAt: string; board: Board[]; myScore: number; myRank: number | null };
const daysLeft = (endsAt: string) => Math.max(0, Math.ceil((Date.parse(endsAt) - Date.now()) / 86_400_000));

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
      <div className="figgo-card rounded-[24px] bg-[#7A35E0] p-5 text-center">
        <img src={ICONS.gift} alt="" className="mx-auto h-20 w-20 object-contain" />
        <p dir="ltr" className="figgo-word text-[44px] leading-none">CONTESTS</p>
        <p className="figgo-chip mt-2 text-xs">Two contests every 14 days. Top 10 in each win NOT — up to 10,000 NOT per contest.</p>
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
