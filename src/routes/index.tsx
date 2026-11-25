import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, ArrowRight, Gift, Users, Zap } from "lucide-react";
import { AppScreen } from "@/components/gram/AppScreen";
import { UserHeader } from "@/components/gram/UserHeader";
import { Button } from "@/components/ui/button";
import { useMining } from "@/hooks/use-mining";
import { formatUsd, GRAM_SWAP_URL, pricesQuery } from "@/lib/gram-price";
import { COIN_SYMBOL, dailyMiningCap, nextSessionReward, REFERRAL_USD, SESSION_MS, sessionProgress, usdToCoins, WELCOME_USD } from "@/lib/mining";
import { serverImages } from "@/lib/server-images";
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
    <header className="page-heading" data-enter><div><span className="kicker">01 / YOUR MINING SPACE</span><h1>Mine NOT.</h1></div><Zap className="heading-mark" /></header>
    <section className="mine-stage" data-enter>
      <div><span className="kicker">TOTAL BALANCE</span><h2 className="mine-total">{liveCoins.toLocaleString("en-US", { maximumFractionDigits: 3 })} <span className="text-accent">{COIN_SYMBOL}</span><small>≈ {usd != null ? formatUsd(usd) : "$—"}</small></h2></div>
      <div className={`not-emblem ${mining ? "is-mining" : ""}`}><Zap strokeWidth={1.5} /></div>
    </section>
    <section className="mining-control" data-enter>
      <div><div className="flex justify-between text-xs"><span>{mining ? "Session running" : "Ready when you are"}</span><span className="num text-accent">{mining ? formatRemaining(remainingMs) : "02:00:00"}</span></div><div className="mining-track"><div style={{ width: `${progress * 100}%` }} /></div></div>
      <Button onClick={onMainButton} disabled={mining && !done}><Zap />{done ? `Collect ${reward} ${COIN_SYMBOL}` : mining ? "Mining in progress" : reward > 0 ? "Start session" : "Daily limit reached"}</Button>
    </section>
    <div className="home-metrics" data-enter><div><strong className="num">+{reward}</strong><span>NOT / SESSION</span></div><div><strong className="num">{minedToday} / {dailyCap}</strong><span>MINED TODAY</span></div><div><strong className="num">{state.serverPurchases.length}</strong><span>YOUR RIGS</span></div></div>
    <article className="welcome-ticket" data-enter><div><h2>${WELCOME_USD}. All yours.</h2><p>{state.welcomeClaimed ? "Welcome reward collected" : `Your first ${COIN_SYMBOL} reward`}</p></div>{ready && !state.welcomeClaimed ? <Button disabled={welcomeCoins <= 0} onClick={() => { haptic("heavy"); claimWelcomeGift(welcomeCoins); }}><Gift />Collect</Button> : <Button asChild><Link to="/wallet"><ArrowUpRight />Wallet</Link></Button>}</article>
    <div className="section-line"><h2>Keep growing</h2><span>MORE NOT</span></div>
    <div className="explore-grid" data-enter><Link to="/servers" className="explore-item"><img src={serverImages[0]?.url} alt="Mining rig" /><div><h3 className="font-bold">Power up your mine</h3><p>Explore rigs · from 1 TON</p></div><ArrowRight /></Link><Link to="/refer" className="explore-item"><Users className="h-10 w-10 shrink-0 text-accent" /><div><h3 className="font-bold">Bring your people</h3><p>+${REFERRAL_USD} per qualified friend</p></div><ArrowRight /></Link></div>
    <a href={GRAM_SWAP_URL} target="_blank" rel="noreferrer" className="mt-6 flex items-center justify-between text-[11px] text-muted-foreground">STON.fi live price<span>1 {COIN_SYMBOL} = {prices.coin != null ? formatUsd(prices.coin) : "$—"} <ArrowUpRight className="inline h-3 w-3" /></span></a>
  </AppScreen>;
}

function formatRemaining(ms: number) {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 3600)}:${String(Math.floor((total % 3600) / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
