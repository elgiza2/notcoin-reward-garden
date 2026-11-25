import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Cpu, Gift, Users, Wallet, Zap } from "lucide-react";
import { AppScreen } from "@/components/gram/AppScreen";
import { UserHeader } from "@/components/gram/UserHeader";
import { Button } from "@/components/ui/button";
import { useMining } from "@/hooks/use-mining";
import { formatUsd, GRAM_SWAP_URL, pricesQuery } from "@/lib/gram-price";
import { COIN_SYMBOL, dailyMiningCap, nextSessionReward, REFERRAL_USD, SESSION_MS, sessionProgress, usdToCoins, WELCOME_USD } from "@/lib/mining";
import hourglass from "@/assets/mining-hourglass.png";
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
    <article className="home-banner" data-enter><div className="min-w-0"><h2 className="wordmark">WIN NOT</h2><p>{state.welcomeClaimed ? "Welcome reward added to your balance" : `$${WELCOME_USD} welcome gift. Your first reward.`}</p></div>{ready && !state.welcomeClaimed ? <Button disabled={welcomeCoins <= 0} onClick={() => { haptic("heavy"); claimWelcomeGift(welcomeCoins); }}>Collect gift <ArrowUpRight /></Button> : <Button asChild><Link to="/wallet">Wallet <ArrowUpRight /></Link></Button>}</article>
    <div className="quick-paths" data-enter><Link to="/tasks"><Gift />Missions</Link><Link to="/servers"><Cpu />Servers</Link><Link to="/refer"><Users />Friends</Link><Link to="/wallet"><Wallet />Wallet</Link></div>
    <section className="mining-focus" data-enter><img src={hourglass} alt="Hand-drawn mining hourglass" /><span className="kicker">{mining ? "YOUR SESSION" : "A LITTLE TIME. MORE NOT."}</span><h1>{liveCoins.toLocaleString("en-US", { maximumFractionDigits: 3 })} {COIN_SYMBOL}</h1><p>≈ {usd != null ? formatUsd(usd) : "$—"} · +{reward} NOT per session</p><Button variant="secondary" disabled={mining && !done} onClick={onMainButton}><Zap />{done ? `Collect ${reward} NOT` : mining ? `Mining · ${formatRemaining(remainingMs)}` : reward > 0 ? "Start mining" : "Daily limit reached"}</Button></section>
    <section className="usage-row" data-enter><h2>{mining ? "Session progress" : "Mined today"}</h2><span className="num">{mining ? `${Math.floor(progress * 100)}%` : `${minedToday} of ${dailyCap}`}</span><div className="session-meter"><div style={{ width: `${Math.min(100,(mining ? progress : minedToday / dailyCap)*100)}%` }} /></div></section>
    <div className="section-line"><h2>Better with friends</h2><span>+${REFERRAL_USD}</span></div><Button asChild variant="outline" className="h-12 w-full rounded-full"><Link to="/refer">Send an invitation <ArrowUpRight /></Link></Button>
    <a href={GRAM_SWAP_URL} target="_blank" rel="noreferrer" className="mt-6 flex justify-between gap-3 text-[11px] text-muted-foreground"><span>Live price · STON.fi</span><bdi>1 NOT = {prices.coin != null ? formatUsd(prices.coin) : "$—"}</bdi></a>
  </AppScreen>;
}

function formatRemaining(ms: number) {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 3600)}:${String(Math.floor((total % 3600) / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
