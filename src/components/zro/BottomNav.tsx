import { Link, useRouterState } from "@tanstack/react-router";
import { NAV_ITEMS } from "@/lib/zro-assets";

/** Five clean tabs: Figures / Tasks / Boxes / Friends / Wallet. */
export default function BottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname === "/welcome") return null;
  return (
    <nav className="pb-tg-safe pointer-events-none fixed inset-x-0 bottom-0 z-[400000] px-3">
      <div className="figgo-card pointer-events-auto mx-auto grid max-w-[430px] grid-cols-5 rounded-[22px] bg-black px-1 py-1.5">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-label={item.label}
              className={`pressable flex min-w-0 flex-col items-center gap-0.5 rounded-[16px] px-0.5 py-1 ${active ? "bg-white/10" : ""}`}
            >
              <img
                src={item.icon}
                alt=""
                className={`h-7 w-7 object-contain transition-transform ${active ? "scale-110" : "opacity-90"}`}
              />
              <span className={`whitespace-nowrap font-display text-[9px] leading-none ${active ? "font-bold text-[#FFD60A]" : "text-white/70"}`}>
                {item.label}
              </span>
              <span className={`h-[3px] w-2 rounded-full ${active ? "bg-[#FF2E88]" : "bg-transparent"}`} />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
