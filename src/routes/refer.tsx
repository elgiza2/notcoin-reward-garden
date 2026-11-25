import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Copy, Share } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AppScreen } from "@/components/gram/AppScreen";
import rewardArt from "@/assets/reward-coins-lime.png";
import { UserHeader } from "@/components/gram/UserHeader";
import { useMining } from "@/hooks/use-mining";
import { useReferrals } from "@/hooks/use-referrals";
import { BOT_URL, inviteLink } from "@/lib/bot";
import { pricesQuery } from "@/lib/gram-price";
import { COIN_SYMBOL, REFERRAL_USD, usdToCoins } from "@/lib/mining";
import { haptic, openTelegramLink } from "@/lib/telegram";

export const Route = createFileRoute("/refer")({
  head: () => ({
    meta: [
      { title: "Invite friends — NOT Miner" },
      { name: "description", content: "Share your NOT Miner invite link and view referral rewards." },
      { property: "og:title", content: "Invite friends — NOT Miner" },
      { property: "og:description", content: "Share your NOT Miner invite link and view referral rewards." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(pricesQuery),
  component: ReferPage,
});

function ReferPage() {
  const { data: prices } = useSuspenseQuery(pricesQuery);
  const perFriend = usdToCoins(REFERRAL_USD, prices.coin);
  const { state } = useMining();
  const referrals = useReferrals();
  const link = referrals.data ? inviteLink(referrals.data.userId) : null;
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!link) return;
    haptic("light");
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  };

  const share = () => {
    if (!link) return;
    haptic("medium");
    const text = `Mine ${COIN_SYMBOL} with me and cash out in GRAM. You get a free $16 welcome gift.`;
    openTelegramLink(
      `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`,
    );
  };

  const earned = referrals.data?.earnedCoins ?? 0;

  return <AppScreen>
    <UserHeader balance={state.coins} />
    <header className="page-heading" data-enter><div><span className="kicker">03 / YOUR PEOPLE</span><h1>Better together.</h1></div></header>
    <section className="referral-stage" data-enter><img src={rewardArt} alt="NOT referral reward artwork" /><div><span className="kicker">PER QUALIFIED FRIEND</span><strong>+${REFERRAL_USD}</strong><p>{perFriend.toFixed(1)} {COIN_SYMBOL} at the live rate</p></div></section>
    <section className="referral-stats" data-enter><div><strong className="num text-accent">{referrals.data?.qualified ?? 0}</strong><span>QUALIFIED</span></div><div><strong className="num">{referrals.data?.pending ?? 0}</strong><span>PENDING</span></div><div><strong className="num">{earned.toFixed(1)}</strong><span>NOT EARNED</span></div></section>
    <section data-enter><span className="kicker">YOUR PERSONAL INVITE</span><div className="invite-link"><code>{link ?? (referrals.inTelegram ? "Loading your link…" : "Open in Telegram for your link")}</code><Button variant="ghost" size="icon" aria-label="Copy invite link" disabled={!link} onClick={copy}>{copied ? <Check /> : <Copy />}</Button></div><Button className="h-12 w-full" disabled={!link} onClick={share}><Share />Invite a friend</Button></section>
    {!referrals.inTelegram && <Button variant="outline" className="mt-3 h-12 w-full" onClick={() => openTelegramLink(BOT_URL)}>Open Telegram bot <Share /></Button>}
    {referrals.error && <div role="alert" className="mt-4 text-sm text-destructive">{referrals.error.message}<Button variant="ghost" onClick={() => void referrals.refetch()}>Retry</Button></div>}
    {(referrals.data?.awaitingPriceUsd ?? 0) > 0 && <p className="mt-4 text-xs text-muted-foreground">${referrals.data?.awaitingPriceUsd} awaiting NOT market price.</p>}
    <div className="section-line"><h2>The reward journey</h2><span>3 STEPS</span></div><ol className="referral-steps">{["Send your personal invitation", "Your friend joins and completes a verified withdrawal", `You earn $${REFERRAL_USD} in ${COIN_SYMBOL}`].map((step,index) => <li key={step}><span>0{index + 1}</span>{step}</li>)}</ol>
    {referrals.data && referrals.data.friends.length > 0 && <section className="mt-5"><div className="section-line"><h2>Your friends</h2><span>{referrals.data.total}</span></div><ul>{referrals.data.friends.map((friend,index) => <li key={`${friend.joinedAt}-${index}`} className="market-row"><strong>{friend.name || "Telegram friend"}</strong><span>{friend.qualified ? "Qualified" : "Pending withdrawal"}</span></li>)}</ul></section>}
  </AppScreen>;
}
