import { useEffect, useRef, type ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import { BottomNav } from "./BottomNav";
import { useReferrals } from "@/hooks/use-referrals";
import { useRandomAds } from "@/hooks/use-random-ads";
import { RandomRewardOffer } from "./RandomRewardOffer";
import { RewardEntry } from "./RewardEntry";

export function AppScreen({ children, home = false }: { children: ReactNode; home?: boolean }) {
  useReferrals();
  const ads = useRandomAds();
  const screen = useRef<HTMLDivElement>(null);
  const location = useLocation();
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animations = Array.from(screen.current?.querySelectorAll("[data-enter]") ?? []).map((element, index) =>
      element.animate([{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 450, delay: Math.min(index * 30, 180), easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
    return () => animations.forEach((animation) => animation.cancel());
  }, [location.pathname]);
  return (
    <div dir="ltr" lang="en" ref={screen} className={`gem-app ${home ? "is-home" : "is-content"}`}>
      <main className="app-main">
        <div className="page-body">{!home && <RewardEntry />}{children}</div>
      </main>
      <BottomNav />
      {ads.offered && <RandomRewardOffer onClose={ads.dismiss} />}
    </div>
  );
}
