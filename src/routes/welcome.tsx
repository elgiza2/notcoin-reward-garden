import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Wordmark } from "@/components/zro/ZroPage";
import { ALL_IMAGES, GIFT, NOT_ICON, WALLET_ICON } from "@/lib/zro-assets";

export const Route = createFileRoute("/welcome")({
  component: WelcomePage,
  head: () => ({
    meta: [
      { title: "Welcome to FIGGO Mine — Mine NOT" },
      { name: "description", content: "Collect vinyl figures, open NOT boxes and mine NOT. Start earning free — no verification or withdrawal fees." },
      { property: "og:title", content: "Welcome to FIGGO Mine — Mine NOT" },
      { property: "og:description", content: "Collect vinyl figures, open NOT boxes and mine NOT. Start earning free — no verification or withdrawal fees." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const TABS = [
  { icon: NOT_ICON, title: "افتح الصندوق", body: "صندوق NOT مجاني كل يوم، وصناديق زيادة من الإعلانات. ابدأ الكسب مجانًا من غير رسوم تحقق." },
  { icon: GIFT, title: "اجمع الشخصيات", body: "الشخصيات بتتشري بـGRAM وبتعدن NOT. ادمج 3 نسخ عشان تطوّر، وكمل المجموعات عشان تضاعف التعدين." },
  { icon: WALLET_ICON, title: "اسحب على محفظتك", body: "شخصياتك تعدّن NOT، واسحبه على محفظتك من غير رسوم سحب." },
];

/** Downloads every app image into the browser cache, reporting progress 0..1. */
function usePreload() {
  const [done, setDone] = useState(0);
  useEffect(() => {
    let n = 0;
    const tick = () => setDone(++n);
    ALL_IMAGES.forEach((src) => {
      const img = new Image();
      img.onload = img.onerror = tick;
      img.src = src;
    });
    // Also keep a copy in Cache Storage so images load instantly next time.
    if ("caches" in window) caches.open("figgo-images-v1").then((c) => c.addAll(ALL_IMAGES)).catch(() => {});
    // A hung image request must never lock the Start button: give up waiting.
    const giveUp = setTimeout(() => setDone(ALL_IMAGES.length), 6000);
    return () => clearTimeout(giveUp);
  }, []);
  return ALL_IMAGES.length ? Math.min(1, done / ALL_IMAGES.length) : 1;
}

function WelcomePage() {
  const [tab, setTab] = useState(0);
  const progress = usePreload();
  const navigate = useNavigate();
  const last = tab === TABS.length - 1;
  const next = () => {
    if (!last) return setTab(tab + 1);
    try { localStorage.setItem("zro_welcomed", "1"); } catch {}
    navigate({ to: "/" });
  };
  const t = TABS[tab]!;
  return (
    <div className="pt-tg-safe pb-tg-safe mx-auto flex min-h-screen max-w-[430px] flex-col px-5">
      <Wordmark />
      <div className="relative mt-6 flex flex-1 flex-col items-center justify-center">
        <div className="absolute h-64 w-64 rounded-full bg-primary/30 blur-3xl" />
        <img key={tab} src={t.icon} alt="" className="relative h-44 w-44 rounded-full object-contain drop-shadow-2xl" />
      </div>
      <div className="flex flex-col gap-2 pb-4">
        <h1 className="font-display text-[34px] font-extrabold leading-tight">{t.title}</h1>
        <p className="text-base text-muted-foreground">{t.body}</p>
      </div>
      <div className="mb-4 flex justify-center gap-2">
        {TABS.map((_, i) => (
          <button key={i} type="button" aria-label={`صفحة ${i + 1}`} onClick={() => setTab(i)}
            className={`h-2 rounded-full transition-all ${i === tab ? "w-7 bg-foreground" : "w-2 bg-foreground/25"}`} />
        ))}
      </div>
      {!last && <button type="button" onClick={() => { try { localStorage.setItem("zro_welcomed", "1"); } catch {} navigate({ to: "/" }); }} className="mb-2 font-display text-sm font-bold text-muted-foreground underline">Skip</button>}
      <button type="button" onClick={next} disabled={last && progress < 1}
        className="btn-glossy btn-invite pressable mb-6 flex h-14 items-center justify-center gap-2 rounded-full font-display text-lg font-extrabold disabled:opacity-70">
        {last ? (progress < 1 ? `بنجهز التطبيق ${Math.round(progress * 100)}%` : "يلا نبدأ") : "التالي"}
        {!(last && progress < 1) && <span className="font-display text-xl font-extrabold">←</span>}
      </button>
    </div>
  );
}
