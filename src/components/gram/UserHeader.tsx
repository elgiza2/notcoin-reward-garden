import { Link } from "@tanstack/react-router";
import { Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { getTelegramUser, type TgUser } from "@/lib/telegram";
import { COIN_SYMBOL } from "@/lib/mining";


export function UserHeader({ balance }: { balance: number }) {
  const [user, setUser] = useState<TgUser | null>(null);
  useEffect(() => setUser(getTelegramUser()), []);

  const name = user ? [user.first_name, user.last_name].filter(Boolean).join(" ") : "Miner";
  return <header className="user-header" data-enter>
    <div className="flex min-w-0 items-center gap-3">
      {user?.photo_url ? <img src={user.photo_url} alt={name} className="player-avatar shrink-0 object-cover" /> : <div className="player-avatar shrink-0">N</div>}
      <p className="player-name min-w-0 truncate"><strong className="truncate">{name}</strong>NOT miner</p>
    </div>
    <Link to="/wallet" className="user-balance shrink-0" title={`Wallet · ${balance.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${COIN_SYMBOL}`} aria-label="Open wallet"><Wallet className="h-5 w-5" /></Link>
  </header>;
}
