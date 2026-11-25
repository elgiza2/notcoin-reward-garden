import { Link } from "@tanstack/react-router";
import { ClipboardCheck, Cpu, Users, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { GramMark } from "./GramMark";

const items: { to: "/" | "/tasks" | "/refer" | "/wallet" | "/servers"; label: string; icon: ReactNode; dot?: boolean }[] = [
  { to: "/", label: "Home", icon: <GramMark className="h-5 w-5" /> },
  { to: "/tasks", label: "Tasks", icon: <ClipboardCheck className="h-5 w-5" />, dot: true },
  { to: "/refer", label: "Refer", icon: <Users className="h-5 w-5" /> },
  { to: "/servers", label: "Servers", icon: <Cpu className="h-5 w-5" /> },
  { to: "/wallet", label: "Wallet", icon: <Wallet className="h-5 w-5" />, dot: true },
];

export function BottomNav() {
  return (
    <nav aria-label="Quick navigation" className="bottom-nav pb-safe fixed inset-x-0 bottom-0 z-40 px-4">
      <ul className="mx-auto grid max-w-md grid-cols-5 gap-1 rounded-2xl border border-border bg-card/90 p-1.5 shadow-peach backdrop-blur-xl">
        {items.map((item) => (
          <li key={item.to}>
            <Link
              to={item.to}
              className="group relative flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10px] font-semibold tracking-wide text-muted-foreground transition-colors data-[status=active]:bg-primary data-[status=active]:text-primary-foreground"
              activeOptions={{ exact: true }}
            >
              <span className="relative">
                {item.icon}
                {item.dot && (
                  <span className="absolute -top-1 -right-1.5 h-1.5 w-1.5 rounded-full bg-destructive" />
                )}
              </span>
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
