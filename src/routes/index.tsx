import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Gift, Zap } from "lucide-react";
import { AppScreen } from "@/components/gram/AppScreen";
import { UserHeader } from "@/components/gram/UserHeader";
import { Button } from "@/components/ui/button";
import { useMining } from "@/hooks/use-mining";
import { pricesQuery } from "@/lib/gram-price";
import { dailyMiningCap, nextSessionReward, walletValueUsd, formatWithdrawalCountdown, SESSION_MS, sessionProgress, usdToCoins, WELCOME_USD } from "@/lib/mining";
import hourglass from "@/assets/mining-hourglass.png";
import { RewardEntry } from "@/components/gram/RewardEntry";
import { CoinIcon } from "@/components/gram/CoinIcon";
import { haptic } from "@/lib/telegram";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "nors — Your mining overview" },
    { name: "description", content: "Your NOT mining overview. Collect your welcome gift, mine, explore servers and manage your TON wallet." },
    { property: "og:title", content: "nors — Your mining overview" },
    { property: "og:description", content: "Mine NOT, collect rewards and manage your wallet at live market prices." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(pricesQuery),
  component: HomePage,
});

function HomePage() {
  const { data: prices } = useSuspenseQuery(pricesQuery);
  const { state, now, ready, start, claimWelcomeGift } = useMining();
  const progress = sessionProgress(state, now);
  const mining = state.sessionStartedAt != null;
  const reward = nextSessionReward(state, now);
  const usd = walletValueUsd(state.coins, state.gram, prices.coin, prices.gram);
  const minedToday = state.minedDay === new Date(now || Date.now()).toISOString().slice(0, 10) ? state.minedToday : 0;
  const remainingMs = mining ? Math.max(0, SESSION_MS - (now - (state.sessionStartedAt ?? now))) : 0;
  const welcomeCoins = usdToCoins(WELCOME_USD, prices.coin);
  const dailyCap = dailyMiningCap(state);
  const onMainButton = () => { haptic("medium"); if (!mining) start(); };
  const countdownText = formatWithdrawalCountdown(now || Date.now());

  return <AppScreen home>
    <UserHeader balance={state.coins} />
    <header className="simple-home-heading"><h1>nors</h1><Button asChild variant="outline"><Link to="/wallet">{usd != null ? `$${usd.toFixed(2)}` : "$—"}<ArrowUpRight /></Link></Button></header>
    <section className="simple-mining" data-enter>
      <img src={hourglass} alt="Lime mining hourglass" />
      <span className="kicker">{mining ? "MINING IN PROGRESS" : "READY WHEN YOU ARE"}</span>
      <h2 className="mining-heading"><CoinIcon coin="NOT" className="h-8 w-8" />+{reward.toLocaleString("en-US")} NOT</h2>
      <p>Per 2-hour session</p>
      <Button disabled={!ready || mining || reward <= 0} onClick={onMainButton}><Zap />{mining ? formatRemaining(remainingMs) : reward > 0 ? "Start mining" : "Daily limit reached"}</Button>
      <div className="session-meter"><div style={{ width: `${(mining ? progress : 0) * 100}%` }} /></div>
      <div className="mining-summary"><span>Today</span><bdi>{minedToday.toLocaleString("en-US")} / {dailyCap.toLocaleString("en-US")} NOT</bdi></div>
    </section>
    <RewardEntry />
    {!state.welcomeClaimed && <article className="simple-gift"><Gift /><div><h2>${WELCOME_USD} welcome gift</h2><p>Your first NOT reward</p></div><Button disabled={!ready || welcomeCoins <= 0} onClick={() => { haptic("heavy"); claimWelcomeGift(welcomeCoins); }}>Collect<ArrowUpRight /></Button></article>}
    <div className="home-shortcuts"><Button asChild variant="outline"><Link to="/tasks">Missions<ArrowUpRight /></Link></Button><Button asChild variant="outline"><Link to="/servers">Mining servers<ArrowUpRight /></Link></Button></div>
    {countdownText && <p className="withdrawal-line">{countdownText}</p>}
  </AppScreen>;
}

function formatRemaining(ms: number) {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 3600)}:${String(Math.floor((total % 3600) / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
