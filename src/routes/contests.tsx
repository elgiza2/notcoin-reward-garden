import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Trophy, Users, Tv, Timer } from "lucide-react";
import ZroPage from "@/components/zro/ZroPage";
import { initData } from "@/hooks/use-zro";
import { GRAM_ICON } from "@/lib/zro-assets";
import { CONTEST_SPLIT } from "@/lib/nrg-economy";
import { zroContests } from "@/lib/zro.functions";

export const Route = createFileRoute("/contests")({
  component: ContestsPage,
  head: () => ({
    meta: [
      { title: "المسابقات — Gram Garden" },
      { name: "description", content: "مسابقتين كل أسبوعين بجوائز لحد 10,000 GRAM: أفضل الداعين وأكتر مشاهدين إعلانات." },
    ],
  }),
});

function useCountdown(endsAt?: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(id); }, []);
  if (!endsAt) return "";
  const ms = Math.max(0, new Date(endsAt).getTime() - now);
  const d = Math.floor(ms / 86_400_000), h = Math.floor((ms % 86_400_000) / 3_600_000);
  return d > 0 ? `${d} يوم و${h} ساعة` : `${h} ساعة`;
}

const META = {
  invites: { icon: Users, title: "مسابقة الدعوات", rule: "النقطة لما اللي دعوته يدفع التفعيل 0.05 GRAM", unit: "دعوة مدفوعة" },
  ads: { icon: Tv, title: "مسابقة الإعلانات", rule: "النقطة للإعلان اللي ضغطت عليه بنفسك", unit: "إعلان مضغوط" },
} as const;

function ContestsPage() {
  const q = useQuery({ queryKey: ["hor-contests"], queryFn: () => zroContests({ data: { initData: initData() } }) });
  const contests = q.data ?? [];
  const left = useCountdown(contests[0]?.endsAt);

  return (
    <ZroPage>
      <div className="bg-hero flex flex-col items-center gap-2 rounded-[28px] px-5 py-6 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-background/40">
          <Trophy className="h-7 w-7" />
        </span>
        <p className="font-display text-2xl font-extrabold leading-tight">مسابقتين كل أسبوعين</p>
        <p className="flex items-center gap-1.5 text-sm">
          جوائز لحد <b dir="ltr">10,000</b>
          <img src={GRAM_ICON} alt="GRAM" className="h-5 w-5 rounded-full" />
          GRAM لأول 10 في كل مسابقة
        </p>
        {left && (
          <p className="mt-1 flex items-center gap-1.5 rounded-full bg-background/60 px-3.5 py-1.5 font-display text-sm font-bold">
            <Timer className="h-4 w-4" /> فاضل {left}
          </p>
        )}
      </div>

      {q.isLoading && <p className="py-6 text-center text-sm text-muted-foreground">بنحمّل المسابقات…</p>}
      {q.isError && <p className="py-6 text-center text-sm text-muted-foreground">مش قادرين نحمّل المسابقات دلوقتي، جرب تاني</p>}

      {contests.map((c) => {
        const m = META[c.kind];
        return (
          <section key={c.kind} className="surface flex flex-col gap-4 rounded-[28px] p-5">
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-foreground/5">
                <m.icon className="h-6 w-6 text-accent" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-lg font-extrabold leading-tight">{m.title}</h2>
                <p className="text-xs text-muted-foreground">{m.rule}</p>
              </div>
              <span className="surface-strong flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 font-display text-xs font-bold">
                لحد <span dir="ltr">10,000</span>
                <img src={GRAM_ICON} alt="GRAM" className="h-4 w-4 rounded-full" />
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="surface-strong rounded-2xl px-3 py-2.5">
                <p className="text-[11px] text-muted-foreground">نقاطك</p>
                <p dir="ltr" className="font-display text-lg font-extrabold tabular-nums">{c.myScore}</p>
              </div>
              <div className="surface-strong rounded-2xl px-3 py-2.5">
                <p className="text-[11px] text-muted-foreground">ترتيبك</p>
                <p className="font-display text-lg font-extrabold">{c.myRank ? `#${c.myRank}` : "لسه بره"}</p>
              </div>
            </div>

            <div className="flex flex-col">
              {c.board.length === 0 && (
                <p className="py-4 text-center text-sm text-muted-foreground">لسه مفيش مشاركين، كن أول واحد</p>
              )}
              {c.board.map((b) => (
                <div
                  key={b.rank}
                  className={`flex items-center gap-3 rounded-2xl px-2.5 py-2 ${b.me ? "bg-accent/15" : ""}`}
                >
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-sm font-extrabold ${
                    b.rank === 1 ? "bg-accent text-accent-foreground" : "bg-foreground/5"
                  }`}>{b.rank}</span>
                  {b.photo ? (
                    <img src={b.photo} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" loading="lazy" />
                  ) : (
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent/20 font-display text-sm font-extrabold">
                      {(b.name.replace(/^@/, "").trim()[0] ?? "؟").toUpperCase()}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate font-display text-sm font-bold">
                    {b.name}{b.me ? " (أنت)" : ""}
                  </span>
                  <span dir="ltr" className="shrink-0 text-xs text-muted-foreground">{CONTEST_SPLIT[b.rank - 1]}%</span>
                  <span className="shrink-0 text-end">
                    <span dir="ltr" className="font-display text-sm font-extrabold tabular-nums">{b.score}</span>
                    <span className="block text-[10px] leading-none text-muted-foreground">{m.unit}</span>
                  </span>
                </div>
              ))}
            </div>
          </section>
        );
      })}

      {contests.length > 0 && (
        <p className="px-2 text-center text-xs leading-relaxed text-muted-foreground">
          الجوائز تتوزع تلقائيًا في نهاية كل أسبوعين على أول 10،
          والأول بياخد {CONTEST_SPLIT[0]}% من جائزة مسابقته.
        </p>
      )}
    </ZroPage>
  );
}
