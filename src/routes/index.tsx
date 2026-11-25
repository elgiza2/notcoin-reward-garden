import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Cpu, Gift, Users, Wallet, Zap } from "lucide-react";
import { AppScreen } from "@/components/gram/AppScreen";
import { UserHeader } from "@/components/gram/UserHeader";
import { Button } from "@/components/ui/button";
import { useMining } from "@/hooks/use-mining";
import { formatUsd, GRAM_SWAP_URL, pricesQuery } from "@/lib/gram-price";
import { COIN_SYMBOL, dailyMiningCap, nextSessionReward, REFERRAL_USD, SESSION_MS, sessionProgress, usdToCoins, WELCOME_USD } from "@/lib/mining";
import { haptic } from "@/lib/telegram";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "NOT — Your mining overview" },
    { name: "description", content: "Your NOT mining overview. Collect your welcome gift, mine, explore servers and manage your TON wallet." },
    { property: "og:title", content: "NOT — Your mining overview" },
    { property: "og:description", content: "Mine NOT, collect rewards and manage your wallet at live market prices." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(pricesQuery),
  component: HomePage,
});

function HomePage() {
  const { data: prices } = useSuspenseQuery(pricesQuery);
  const { state, now, ready, start, claim, claimWelcomeGift } = useMining();
  const progress = sessionProgress(state, now);
  const mining = state.sessionStartedAt != null;
  const done = mining && progress >= 1;
  const reward = nextSessionReward(state, now);
  const liveCoins = state.coins + (mining ? reward * progress : 0);
  const usd = prices.coin != null ? liveCoins * prices.coin : null;
  const minedToday = state.minedDay === new Date(now || Date.now()).toISOString().slice(0, 10) ? state.minedToday : 0;
  const remainingMs = mining ? Math.max(0, SESSION_MS - (now - (state.sessionStartedAt ?? now))) : 0;
  const welcomeCoins = usdToCoins(WELCOME_USD, prices.coin);
  const dailyCap = dailyMiningCap(state);
  const onMainButton = () => { haptic("medium"); if (done) claim(); else if (!mining) start(); };

  return <AppScreen home>
    <UserHeader balance={state.coins} />

    <section className="hero-copy">
      <p className="balance-label" data-enter>YOUR BALANCE</p>
      <h1 className="mining-balance" data-enter>{liveCoins.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: mining ? 5 : 3 })}<span>{COIN_SYMBOL}</span></h1>
      <p className="balance-usd" data-enter>≈ {usd != null ? formatUsd(usd) : "$—"}</p>
      <a className="hero-eyebrow" href={GRAM_SWAP_URL} target="_blank" rel="noreferrer" data-enter><i className="animate-live" /> 1 {COIN_SYMBOL} = {prices.coin != null ? formatUsd(prices.coin) : "$—"}<ArrowUpRight className="h-3 w-3" /></a>

      <div className="mining-status" data-enter><span>{mining ? "SESSION PROGRESS" : "MINED TODAY"}</span><span>{mining ? `${Math.floor(progress * 100)}% · 2h session` : `${minedToday} / ${dailyCap} ${COIN_SYMBOL}`}</span></div>
      <div className="mining-track"><div style={{ width: `${Math.min(100, Math.max(0, (mining ? progress : minedToday / dailyCap) * 100))}%` }} /></div>

      <div className="hero-actions" data-enter>
        <Button className="glow-cta" onClick={onMainButton} disabled={mining && !done}>
          {done ? <Gift /> : <Zap />}
          {done ? `Claim ${reward} ${COIN_SYMBOL}` : mining ? `Mining · ${formatRemaining(remainingMs)}` : reward > 0 ? "Start mining" : "Daily limit reached"}
        </Button>
        <Button asChild variant="outline"><Link to="/servers">Servers <ArrowUpRight /></Link></Button>
      </div>

      <div className="hero-stats">
        <div className="hero-stat" data-enter><strong>{reward}</strong><span>NOT / 2H</span></div>
        <div className="hero-stat" data-enter><strong>{minedToday}</strong><span>MINED TODAY</span></div>
        <div className="hero-stat" data-enter><strong>{state.serverPurchases.length.toString().padStart(2, "0")}</strong><span>SERVERS</span></div>
      </div>
    </section>

    <section className="mt-6 grid gap-3 sm:grid-cols-2" data-enter>
      <article className="panel flex items-center gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent ring-1 ring-accent/25"><Gift className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="kicker">WELCOME GIFT</p>
          <p className="mt-1 font-semibold">${WELCOME_USD} in {COIN_SYMBOL}</p>
        </div>
        {ready && !state.welcomeClaimed ? (
          <Button className="glow-cta h-10 shrink-0 rounded-full px-4 text-xs" disabled={welcomeCoins <= 0} onClick={() => { haptic("heavy"); claimWelcomeGift(welcomeCoins); }}>Claim</Button>
        ) : (
          <Button asChild variant="outline" className="h-10 shrink-0 rounded-full px-4 text-xs"><Link to="/wallet">Wallet <ArrowUpRight className="h-3 w-3" /></Link></Button>
        )}
      </article>

      <article className="panel flex items-center gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent ring-1 ring-accent/25"><Cpu className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="kicker">MINING RIGS</p>
          <p className="mt-1 font-semibold">From 1 TON</p>
        </div>
        <Button asChild variant="outline" className="h-10 shrink-0 rounded-full px-4 text-xs"><Link to="/servers">Browse <ArrowUpRight className="h-3 w-3" /></Link></Button>
      </article>
    </section>

    <section className="home-overview" data-enter>
      <div className="overview-item"><Wallet /><div><p>GRAM</p><strong className="num">{state.gram.toFixed(3)}</strong></div></div>
      <div className="overview-item"><Users /><div><p>REFERRALS</p><strong><Link to="/refer">Invite · +${REFERRAL_USD} <ArrowUpRight className="inline h-3 w-3" /></Link></strong></div></div>
      <div className="overview-item"><Zap /><div><p>MINING</p><strong>2h sessions</strong></div></div>
    </section>
  </AppScreen>;
}
function formatRemaining(ms: number) {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 3600)}:${String(Math.floor((total % 3600) / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
