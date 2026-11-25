import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { getTelegramUser, type TgUser } from "@/lib/telegram";
import { COIN_SYMBOL } from "@/lib/mining";


export function UserHeader({ balance }: { balance: number }) {
  const [user, setUser] = useState<TgUser | null>(null);
  useEffect(() => setUser(getTelegramUser()), []);

  const name = user ? [user.first_name, user.last_name].filter(Boolean).join(" ") : "Miner";
  return <header className="user-header" data-enter>
    <div className="flex min-w-0 items-center gap-2.5">
      {user?.photo_url ? <img src={user.photo_url} alt={name} className="h-8 w-8 rounded-full object-cover" /> : <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">{name.charAt(0)}</div>}
      <p className="player-name truncate">Welcome back 👋 <strong>{name}</strong></p>
    </div>
    <Link to="/wallet" className="user-balance"><span className="truncate">{balance.toLocaleString("en-US", { maximumFractionDigits: 0 })} {COIN_SYMBOL}</span><ChevronRight className="h-3 w-3" /></Link>
  </header>;
}
