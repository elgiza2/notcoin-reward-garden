import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Copy, Share } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AppScreen } from "@/components/gram/AppScreen";
import rewardArt from "@/assets/friend-bubbles.png";
import { UserHeader } from "@/components/gram/UserHeader";
import { useMining } from "@/hooks/use-mining";
import { useReferrals } from "@/hooks/use-referrals";
import { BOT_URL, inviteLink } from "@/lib/bot";
import { pricesQuery } from "@/lib/gram-price";
import { COIN_SYMBOL, REFERRAL_USD, usdToCoins } from "@/lib/mining";
import { CoinIcon } from "@/components/gram/CoinIcon";
import { haptic, openTelegramLink } from "@/lib/telegram";

export const Route = createFileRoute("/refer")({
  head: () => ({
    meta: [
      { title: "Invite friends — nors" },
      { name: "description", content: "Share your nors invite link and view referral rewards." },
      { property: "og:title", content: "Invite friends — nors" },
      { property: "og:description", content: "Share your nors invite link and view referral rewards." },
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

  return <AppScreen><UserHeader balance={state.coins} /><header className="page-heading" data-enter><div><h1>Good company.</h1><p>A little invitation goes a long way.</p></div></header>
    <div className="friend-dashboard"><section className="invite-spotlight" data-enter><img src={rewardArt} alt="Friend invitation rewards" /><h2>Bring a friend.<br />Earn <b><bdi>${REFERRAL_USD}</bdi></b> in NOT.</h2><p className="coin-line"><CoinIcon coin="NOT" className="h-4 w-4" /><bdi>{perFriend.toFixed(1)} NOT</bdi> at the live rate · after your friend’s first verified withdrawal</p><Button disabled={!link} onClick={share}><Share />Send invitation</Button><div className="invite-link"><code>{link ?? (referrals.inTelegram ? "Preparing your link…" : "Your personal link is available inside Telegram")}</code><Button variant="ghost" size="icon" aria-label="Copy invite link" disabled={!link} onClick={copy}>{copied ? <Check /> : <Copy />}</Button></div>{!referrals.inTelegram && <Button variant="outline" onClick={() => openTelegramLink(BOT_URL)}>Open Telegram bot</Button>}</section>
    <section className="friend-stats" data-enter><div><span>Referral rewards · NOT</span><strong className="num coin-line"><CoinIcon coin="NOT" className="h-5 w-5" />{earned.toFixed(1)}</strong></div><div><span>Qualified friends</span><strong className="num">{referrals.data?.qualified ?? 0}</strong></div><div><span>Awaiting first withdrawal</span><strong className="num">{referrals.data?.pending ?? 0}</strong></div><div className="section-line"><h2>The referral journey</h2></div><ol className="referral-steps">{["Share your personal link", "Your friend joins and completes a verified withdrawal", `Earn $${REFERRAL_USD} in NOT`].map((step,i) => <li key={step}><span>{i+1}</span>{step}</li>)}</ol></section></div>
    {referrals.error && <div role="alert" className="mt-4 text-sm text-destructive">{referrals.error.message}<Button variant="ghost" onClick={() => void referrals.refetch()}>Retry</Button></div>}
    {(referrals.data?.awaitingPriceUsd ?? 0) > 0 && <p className="mt-4 text-xs text-muted-foreground"><bdi>${referrals.data?.awaitingPriceUsd}</bdi> awaiting the market price.</p>}
    <div className="section-line"><h2>Your friends</h2><span>{referrals.data?.total ?? 0} friends</span></div>{referrals.data?.friends.length ? <ul>{referrals.data.friends.map((friend,index) => <li key={`${friend.joinedAt}-${index}`} className="market-row"><strong>{friend.name || "Telegram friend"}</strong><span>{friend.qualified ? "Qualified" : "Pending withdrawal"}</span></li>)}</ul> : <p className="empty-view">Your first friend starts with an invitation.</p>}
  </AppScreen>;
}
