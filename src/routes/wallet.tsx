import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTonAddress, useTonConnectUI } from "@tonconnect/ui-react";
import { ArrowDownUp, ArrowUp, Check, ChevronRight, Clock, Loader2, Tv, ShieldCheck, Users, Wallet } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AppScreen } from "@/components/gram/AppScreen";
import { PopSheet } from "@/components/gram/PopSheet";
import { CoinIcon } from "@/components/gram/CoinIcon";
import { UserHeader } from "@/components/gram/UserHeader";
import { Button } from "@/components/ui/button";
import { useMining } from "@/hooks/use-mining";
import { useReferrals } from "@/hooks/use-referrals";
import { pricesQuery } from "@/lib/gram-price";
import {
  AD_USD,
  checkWithdrawal,
  formatWithdrawalCountdown,
  usdToCoins,
  withdrawalCountdown,
  COIN_SYMBOL,
  coinsToGram,
  walletValueUsd,
  WITHDRAWAL_ADS,
  WITHDRAWAL_FEE,
  WITHDRAWAL_REFERRALS,
} from "@/lib/mining";
import { shortAddress, withdrawalFeeTx } from "@/lib/payments";
import { getWebApp, haptic } from "@/lib/telegram";
import { showAdsgramAd } from "@/lib/adsgram";
import { claimAdView } from "@/lib/ads.functions";

export const Route = createFileRoute("/wallet")({
  head: () => ({
    meta: [
      { title: "Wallet — nors" },
      { name: "description", content: "View your combined NOT and GRAM balance in dollars and quickly swap at live market prices." },
      { property: "og:title", content: "Wallet — nors" },
      { property: "og:description", content: "View your combined NOT and GRAM balance in dollars and quickly swap at live market prices." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(pricesQuery),
  component: WalletPage,
});

function WalletPage() {
  const { data: prices } = useSuspenseQuery(pricesQuery);
  const { state, now, convert, markFeePaid, watchAd } = useMining();
  const referrals = useReferrals();
  const [tonConnectUI] = useTonConnectUI();
  const address = useTonAddress();
  const [sheet, setSheet] = useState<"convert" | "withdraw" | null>(null);
  const [withdrawAsset, setWithdrawAsset] = useState<"NOT" | "GRAM">("GRAM");
  const resumeWithdrawal = useRef(false);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  useEffect(() => tonConnectUI.onModalStateChange((modal) => {
    setWalletModalOpen(modal.status === "opened");
    if (modal.status === "closed" && resumeWithdrawal.current) {
      resumeWithdrawal.current = false;
      setSheet("withdraw");
    }
  }), [tonConnectUI]);
  const connectForWithdrawal = async () => {
    resumeWithdrawal.current = true;
    setWalletModalOpen(true);
    try {
      await tonConnectUI.openModal();
    } catch {
      resumeWithdrawal.current = false;
      setWalletModalOpen(false);
      setSheet("withdraw");
    }
  };

  const totalUsd = walletValueUsd(state.coins, state.gram, prices.coin, prices.gram);
  const clock = now || Date.now();
  const countdownText = formatWithdrawalCountdown(clock);
  const withdrawalsOpen = withdrawalCountdown(clock).open;

  return (
    <AppScreen>
      <UserHeader balance={state.coins} />

      <header className="page-heading"><div><h1>Your wallet.</h1></div><ShieldCheck className="h-6 w-6 text-primary" /></header>
      <section className="unified-balance" data-enter>
        <span className="balance-coin"><CoinIcon coin="NOT" className="h-20 w-20" /></span>
        <span className="kicker">TOTAL BALANCE · USD</span>
        <h2 className="num" aria-label="Total balance in dollars">{totalUsd != null ? `$${totalUsd.toFixed(2)}` : "$—"}</h2>
        <p>Estimated game balance · TON network</p>
        <div className="pocket-actions"><Button onClick={() => { haptic("medium"); setWithdrawAsset(state.gram > 0 ? "GRAM" : "NOT"); setSheet("withdraw"); }}><ArrowUp />Withdraw</Button><Button variant="outline" onClick={() => { haptic("light"); setSheet("convert"); }}><ArrowDownUp />Swap</Button></div>
      </section>
      <div className="asset-breakdown" data-enter>
        <div><span className="asset-symbol"><CoinIcon coin="NOT" /></span><div><strong>NOT</strong><small>{state.coins.toLocaleString("en-US", { maximumFractionDigits: 4 })} NOT</small></div><bdi>{prices.coin != null ? `$${(state.coins * prices.coin).toFixed(2)}` : "$—"}</bdi></div>
        <div><span className="asset-symbol"><CoinIcon coin="GRAM" /></span><div><strong>GRAM</strong><small>{state.gram.toLocaleString("en-US", { maximumFractionDigits: 6 })} GRAM</small></div><bdi>{prices.gram != null ? `$${(state.gram * prices.gram).toFixed(2)}` : "$—"}</bdi></div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Local game balance, not a USD deposit.</p>
      {countdownText && <p className="withdrawal-note-inline"><Clock className="h-3.5 w-3.5 shrink-0" />{countdownText}</p>}
      <section className="wallet-connection" data-enter><Wallet className="h-6 w-6 shrink-0 text-primary" /><div className="min-w-0 flex-1"><p>{address ? "Wallet connected" : "Connect your TON wallet"}</p><small>{address ? shortAddress(address) : "Your wallet stays under your control"}</small></div><Button variant="outline" aria-label={address ? "Disconnect wallet" : "Connect wallet"} onClick={() => address ? tonConnectUI.disconnect() : tonConnectUI.openModal()}>{address ? "Disconnect" : "Connect"}<ChevronRight /></Button></section><p className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground"><ShieldCheck className="h-3 w-3" />Never share your seed phrase or private key.</p>
      <ConvertSheet
        open={sheet === "convert"}
        onClose={() => setSheet(null)}
        coins={state.coins}
        coinUsd={prices.coin}
        gramUsd={prices.gram}
        onConvert={(amount) => convert(amount, prices.coin, prices.gram)}
      />

      <WithdrawSheet
        open={sheet === "withdraw" && !walletModalOpen}
        onClose={() => setSheet(null)}
        asset={withdrawAsset}
        amount={withdrawAsset === "GRAM" ? state.gram : state.coins}
        onAssetChange={setWithdrawAsset}
        feePaid={state.feePaid}
        referrals={referrals.data?.qualified ?? 0}
        adsWatched={state.adsWatched}
        onWatchAd={async () => {
          const { done, clicked } = await showAdsgramAd();
          if (!done) throw new Error("Watch the ad to the end.");
          if (!clicked) throw new Error("Tap the ad to receive your reward.");
          const res = await claimAdView({ data: { initData: getWebApp()?.initData ?? "", clicked } });
          if (!res.ok) throw new Error("Reward not confirmed yet. Try again in a moment.");
          watchAd(usdToCoins(AD_USD, prices.coin));
        }}
        purchasedServer={state.serverPurchases.length > 0}
        countdownText={countdownText}
        withdrawalsOpen={withdrawalsOpen}
        address={address}
        onConnect={connectForWithdrawal}
        onPayFee={async () => {
          await tonConnectUI.sendTransaction(withdrawalFeeTx());
          markFeePaid();
        }}
      />
    </AppScreen>
  );
}

function ConvertSheet({
  open,
  onClose,
  coins,
  coinUsd,
  gramUsd,
  onConvert,
}: {
  open: boolean;
  onClose: () => void;
  coins: number;
  coinUsd: number | null;
  gramUsd: number | null;
  onConvert: (amount: number) => void;
}) {
  const [amount, setAmount] = useState("");
  const value = Math.min(Number(amount) || 0, coins);
  const receive = coinsToGram(value, coinUsd, gramUsd);

  return (
    <PopSheet
      open={open}
      onClose={onClose}
      kicker="QUICK SWAP"
      title="Swap at live prices"
      subtitle={`${COIN_SYMBOL} turns into GRAM at the live STON.fi rate.`}
      tone="aqua"
    >
      <div className="pop-field">
        <span className="pop-label">You pay</span>
        <div className="pop-amount">
          <input
            aria-label="Conversion amount"
            dir="ltr"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="0.00"
            className="pop-input"
          />
          <span className="pop-unit"><CoinIcon coin="NOT" className="h-5 w-5" />{COIN_SYMBOL}</span>
          <Button type="button" variant="link" className="h-auto p-0 text-xs font-bold text-primary" onClick={() => setAmount(String(coins))}>
            All
          </Button>
        </div>
      </div>
      <div className="swap-presets" role="group" aria-label="Quick conversion amount">
        {[25, 50, 100].map((percent) => <Button key={percent} variant="outline" onClick={() => setAmount(String(coins * percent / 100))}>{percent === 100 ? "Max" : `${percent}%`}</Button>)}
      </div>
      <div className="pop-arrow"><span><ArrowDownUp className="h-4 w-4" /></span></div>
      <div className="pop-field">
        <span className="pop-label">You receive</span>
        <div className="pop-amount">
          <span className="pop-total">{receive.toFixed(4)}</span>
          <span className="pop-unit"><CoinIcon coin="GRAM" className="h-5 w-5" />GRAM</span>
        </div>
      </div>
      <Button
        type="button"
        disabled={value <= 0 || receive <= 0}
        onClick={() => {
          haptic("heavy");
          onConvert(value);
          setAmount("");
          onClose();
        }}
        className="pop-primary bg-peach-gradient text-lg font-bold text-primary-foreground shadow-peach transition active:scale-[0.98] disabled:opacity-50"
      >
        Convert to GRAM
      </Button>
      <p className="pop-note">Live STON.fi rate · no hidden fees</p>
    </PopSheet>
  );
}

function WithdrawSheet({
  open,
  onClose,
  asset,
  amount,
  onAssetChange,
  feePaid,
  referrals,
  adsWatched,
  onWatchAd,
  purchasedServer,
  countdownText,
  withdrawalsOpen,
  address,
  onConnect,
  onPayFee,
}: {
  open: boolean;
  onClose: () => void;
  asset: "NOT" | "GRAM";
  amount: number;
  onAssetChange: (asset: "NOT" | "GRAM") => void;
  feePaid: boolean;
  referrals: number;
  adsWatched: number;
  onWatchAd: () => Promise<void>;
  purchasedServer: boolean;
  countdownText: string;
  withdrawalsOpen: boolean;
  address: string;
  onConnect: () => void;
  onPayFee: () => Promise<void>;
}) {
  const check = checkWithdrawal({ balance: amount, feePaid, referrals, purchasedServer, adsWatched });
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const payFee = async () => {
    setError(null);
    setPaying(true);
    try {
      await onPayFee();
      haptic("heavy");
    } catch {
      setError("Payment was cancelled. Try again when ready.");
    } finally {
      setPaying(false);
    }
  };

  return (
    <PopSheet
      open={open}
      onClose={onClose}
      kicker="WITHDRAWAL"
      title={`Withdraw ${asset}`}
      subtitle="Finish the steps below and payouts unlock for this balance."
      tone="lime"
      locked={paying}
    >
      <div className="pop-toggle" role="group" aria-label="Withdrawal currency">
        {(["NOT", "GRAM"] as const).map((currency) => (
          <Button key={currency} variant={currency === asset ? "default" : "outline"} aria-pressed={asset === currency} onClick={() => onAssetChange(currency)}>
            <CoinIcon coin={currency} className="h-5 w-5" />{currency}
          </Button>
        ))}
      </div>

      {countdownText && (
        <div className="pop-countdown">
          <Clock className="h-4 w-4 shrink-0 text-primary" />
          <p>{countdownText}</p>
        </div>
      )}

      {check.nextStep === "fee" && (
        <StepBody
          icon={<Wallet className="h-6 w-6" />}
          title={`Withdrawal fee ${WITHDRAWAL_FEE.toFixed(2)} GRAM`}
          text="One-time payment from your TON wallet."
        >
          <div className="pop-lines">
            <div className="pop-line"><span>Fee</span><b>{WITHDRAWAL_FEE.toFixed(2)} GRAM</b></div>
            <div className="pop-line"><span>Wallet</span><b>{address ? shortAddress(address) : "Not connected"}</b></div>
          </div>
          {error && <p className="pop-error">{error}</p>}
          <PrimaryButton onClick={address ? payFee : onConnect} disabled={paying}>
            {paying ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : address ? (
              <>Pay {WITHDRAWAL_FEE.toFixed(2)} GRAM</>
            ) : (
              <>Connect wallet <ChevronRight className="h-5 w-5" /></>
            )}
          </PrimaryButton>
        </StepBody>
      )}

      {check.nextStep === "ads" && (
        <StepBody icon={<Tv className="h-6 w-6" />} title={`Watch ${WITHDRAWAL_ADS} ads`} text="Finish each ad and tap it to count it.">
          <div className="pop-meter">
            <p className="pop-meter-value">
              {adsWatched} <span className="text-muted-foreground">/ {WITHDRAWAL_ADS}</span>
            </p>
            <div className="pop-track"><div style={{ width: `${Math.min(100, (adsWatched / WITHDRAWAL_ADS) * 100)}%` }} /></div>
          </div>
          {error && <p className="pop-error">{error}</p>}
          <PrimaryButton
            disabled={paying}
            onClick={async () => {
              setError(null);
              setPaying(true);
              try { await onWatchAd(); haptic("light"); } catch (e) { setError(e instanceof Error && e.message !== "ads unavailable" ? e.message : "Ad unavailable. Please try again."); } finally { setPaying(false); }
            }}
          >
            {paying ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Watch ad</>}
          </PrimaryButton>
        </StepBody>
      )}

      {check.nextStep === "invites" && (
        <StepBody
          icon={<Users className="h-6 w-6" />}
          title={`Invite ${WITHDRAWAL_REFERRALS} friends or buy a server`}
          text="A friend counts after a verified withdrawal."
        >
          <div className="pop-meter">
            <span className="pop-label">Invites</span>
            <p className="pop-meter-value">
              {referrals} <span className="text-muted-foreground">/ {WITHDRAWAL_REFERRALS}</span>
            </p>
            <div className="pop-track"><div style={{ width: `${Math.min(100, (referrals / WITHDRAWAL_REFERRALS) * 100)}%` }} /></div>
            <p className="mt-4 font-semibold text-primary">
              {WITHDRAWAL_REFERRALS - referrals} more friends to unlock withdrawals
            </p>
          </div>
          <Link
            to="/refer"
            onClick={onClose}
            className="pop-primary bg-peach-gradient inline-flex items-center justify-center gap-1 text-lg font-bold text-primary-foreground shadow-peach"
          >
            Get my invite link <ChevronRight className="h-5 w-5" />
          </Link>
          <Button asChild variant="outline" className="mt-3 h-12 w-full rounded-full"><Link to="/servers" onClick={onClose}>Buy a server · from 1 TON <ChevronRight /></Link></Button>
        </StepBody>
      )}

      {check.nextStep === "balance" && (
        <StepBody
          icon={<ArrowDownUp className="h-6 w-6" />}
          title={`No balance yet in ${asset}`}
          text="Start mining first. No minimum withdrawal."
        >
          <Link to="/" onClick={onClose} className="mt-5 block font-bold text-primary">Back to mining</Link>
        </StepBody>
      )}

      {check.nextStep === "ready" && (
        <StepBody
          icon={<Check className="h-6 w-6" />}
          title="Conditions completed"
          text={`${amount.toFixed(3)} ${asset}`}
        >
          <p role="status" className="pop-countdown">
            {withdrawalsOpen ? "Withdrawal service is currently unavailable." : countdownText || "Withdrawal service is currently unavailable."}
          </p>
        </StepBody>
      )}
    </PopSheet>
  );
}

function StepBody({
  icon,
  title,
  text,
  children,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <div className="pop-step">
      <span className="pop-step-icon">{icon}</span>
      <p className="pop-step-title">{title}</p>
      <p className="pop-step-text">{text}</p>
      {children}
    </div>
  );
}

function PrimaryButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="pop-primary flex items-center justify-center gap-1 bg-peach-gradient text-lg font-bold text-primary-foreground shadow-peach transition active:scale-[0.98] disabled:opacity-60"
    >
      {children}
    </Button>
  );
}
