import { createFileRoute } from "@tanstack/react-router";
import ZroPage, { Section } from "@/components/zro/ZroPage";
import { useZro } from "@/hooks/use-zro";
import { SERVER_IMAGES } from "@/lib/zro-assets";
import { RARITY, SERVERS, SET_BONUS } from "@/lib/nrg-economy";

export const Route = createFileRoute("/sets")({
  component: SetsPage,
  head: () => ({ meta: [{ title: "Sets — FIGGO Mine" }, { name: "description", content: "Complete figure sets to multiply your GRAM mining." }] }),
});

function SetsPage() {
  const { me } = useZro();
  const counts = me?.collection ?? SERVERS.map(() => 0);
  return (
    <ZroPage>
      <div className="figgo-card rounded-[24px] bg-[#111111] p-5 text-center">
        <p dir="ltr" className="figgo-word text-[44px] leading-none">SETS</p>
        <p className="figgo-chip mt-2 text-xs">Complete a set, multiply all mining. Now ×{me?.multiplier ?? 1}</p>
      </div>
      {Object.entries(SET_BONUS).map(([set, bonus]) => {
        const tiers = SERVERS.map((s, i) => ({ s, i })).filter(({ s }) => s.set === set);
        const done = tiers.every(({ i }) => (counts[i] ?? 0) > 0);
        return (
          <Section key={set} title={`${set} — +${Math.round(bonus * 100)}% mining${done ? " · complete" : ""}`}>
            <div className="grid grid-cols-3 gap-3">
              {tiers.map(({ s, i }) => (
                <div key={s.id} className={`figgo-card rounded-[20px] p-2 ${(counts[i] ?? 0) ? "" : "opacity-45 grayscale"}`} style={{ background: s.color }}>
                  <img src={SERVER_IMAGES[s.id]} alt={s.name} className="mx-auto h-24 object-contain" />
                  <p dir="ltr" className="figgo-word text-center text-[16px]">{s.name}</p>
                  <p className="figgo-chip text-center text-[10px]">{RARITY[i]} · ×{counts[i] ?? 0}</p>
                </div>
              ))}
            </div>
          </Section>
        );
      })}
      <p className="text-center text-xs text-muted-foreground">Duplicates are not waste: merge any 3 copies into the next figure.</p>
    </ZroPage>
  );
}
