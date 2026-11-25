import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Cpu, Gift, Users, Wallet, Zap } from "lucide-react";
import { AppScreen } from "@/components/gram/AppScreen";
import { UserHeader } from "@/components/gram/UserHeader";
import { Button } from "@/components/ui/button";
import { useMining } from "@/hooks/use-mining";
import { formatUsd, GRAM_SWAP_URL, pricesQuery } from "@/lib/gram-price";
import { COIN_SYMBOL, dailyMiningCap, nextSessionReward, REFERRAL_USD, SESSION_MS, sessionProgress, usdToCoins, WELCOME_USD } from "@/lib/mining";
import rewardArt from "@/assets/reward-coins-lime.png";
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
    <section className="mine-scene" data-enter><img src={rewardArt} alt="Metal NOT coins" /><h1 dir="ltr">NOT<span className="text-primary">.</span></h1><span className="scene-tag"><i />{mining ? "Mining is active" : "Ready for a new session"}</span></section>
    <section className="mining-overview" data-enter><div><span className="kicker">Your mining balance</span><strong className="num">{liveCoins.toLocaleString("en-US", { maximumFractionDigits: 3 })} <span className="text-primary">{COIN_SYMBOL}</span></strong><small>≈ <bdi>{usd != null ? formatUsd(usd) : "$—"}</bdi> · {minedToday} / {dailyCap} NOT today</small></div><div className="session-dock"><p><span>Two-hour session</span><bdi className="num">{mining ? formatRemaining(remainingMs) : `+${reward} NOT`}</bdi></p><div className="session-meter"><div style={{ width: `${progress * 100}%` }} /></div><Button disabled={mining && !done} onClick={onMainButton}><Zap />{done ? `Collect ${reward} NOT` : mining ? "Mining in progress…" : reward > 0 ? "Start mining" : "Daily limit reached"}</Button></div></section>
    <div className="quick-paths" data-enter><Link to="/tasks"><Gift />Rewards</Link><Link to="/servers"><Cpu />Upgrade</Link><Link to="/wallet"><Wallet />Wallet</Link></div>
    <article className="gift-strip" data-enter><div className="flex items-center gap-3"><Gift className="h-7 w-7 shrink-0" /><div><strong>Welcome gift <bdi>${WELCOME_USD}</bdi></strong><p>{state.welcomeClaimed ? "Welcome reward added to your balance" : "Your first NOT reward is waiting"}</p></div></div>{ready && !state.welcomeClaimed ? <Button disabled={welcomeCoins <= 0} onClick={() => { haptic("heavy"); claimWelcomeGift(welcomeCoins); }}>Collect gift</Button> : <Button asChild variant="outline"><Link to="/wallet">Wallet</Link></Button>}</article>
    <div className="section-line"><h2>Good company pays off</h2><Users className="h-5 w-5 text-accent" /></div><Button asChild variant="outline" className="h-12 w-full"><Link to="/refer">Invite friends · <bdi>+${REFERRAL_USD}</bdi> per qualified friend <ArrowUpRight /></Link></Button>
    <a href={GRAM_SWAP_URL} target="_blank" rel="noreferrer" className="mt-6 flex justify-between gap-3 text-[11px] text-muted-foreground"><span>Live price · STON.fi</span><bdi>1 NOT = {prices.coin != null ? formatUsd(prices.coin) : "$—"}</bdi></a>
  </AppScreen>;
}

function formatRemaining(ms: number) {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 3600)}:${String(Math.floor((total % 3600) / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
