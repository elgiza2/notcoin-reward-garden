import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTonAddress, useTonConnectUI } from "@tonconnect/ui-react";
import { ArrowDownUp, ArrowUp, Check, ChevronRight, Loader2, Tv, ShieldCheck, Users, Wallet, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AppScreen } from "@/components/gram/AppScreen";
import { GramMark } from "@/components/gram/GramMark";
import { UserHeader } from "@/components/gram/UserHeader";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { useMining } from "@/hooks/use-mining";
import { useReferrals } from "@/hooks/use-referrals";
import { formatUsd, pricesQuery } from "@/lib/gram-price";
import {
  AD_USD,
  checkWithdrawal,
  usdToCoins,
  WITHDRAWAL_ADS,
  COIN_SYMBOL,
  coinsToGram,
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
      { name: "description", content: "Convert NOT to GRAM at live prices and withdraw to your TON wallet." },
      { property: "og:title", content: "Wallet — nors" },
      { property: "og:description", content: "Convert NOT to GRAM at live prices and withdraw to your TON wallet." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(pricesQuery),
  component: WalletPage,
});

function WalletPage() {
  const { data: prices } = useSuspenseQuery(pricesQuery);
  const { state, convert, markFeePaid, watchAd } = useMining();
  const referrals = useReferrals();
  const [tonConnectUI] = useTonConnectUI();
  const address = useTonAddress();
  const [token, setToken] = useState<"NOT" | "GRAM">("NOT");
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

  const gramUsd = state.gram * (prices.gram ?? 0);
  const coinsUsd = state.coins * (prices.coin ?? 0);

  return (
    <AppScreen>
      <UserHeader balance={state.coins} />

      <header className="page-heading" data-enter><div><h1>All yours.</h1><p>All your tokens, one place.</p></div><ShieldCheck className="h-6 w-6 text-primary" /></header>
      <div className="pocket-stage"><section data-enter><div className="segment-bar" role="group" aria-label="Balance currency">{(["NOT","GRAM"] as const).map(asset => <Button key={asset} variant={token === asset ? "default" : "secondary"} aria-pressed={token === asset} onClick={() => setToken(asset)}>{asset}</Button>)}</div><article className="token-face"><h2>{token === "NOT" ? "NOTCOIN" : "GRAM"}{token === "NOT" ? <span>N</span> : <GramMark />}</h2><strong className="num">{(token === "NOT" ? state.coins : state.gram).toLocaleString("en-US", { maximumFractionDigits: 3 })}</strong><small>Estimated value <bdi>{formatUsd(token === "NOT" ? coinsUsd : gramUsd)}</bdi></small><p className="mt-6">TON NETWORK</p></article><div className="pocket-actions"><Button onClick={() => { haptic("medium"); setWithdrawAsset(token); setSheet("withdraw"); }}><ArrowUp />Withdraw {token}</Button><Button variant="outline" onClick={() => { haptic("light"); setSheet("convert"); }}><ArrowDownUp />Swap</Button></div><p className="mt-3 text-[11px] text-muted-foreground">Local game balances. Real payouts are unavailable.</p></section>
      <section data-enter><div className="section-line"><h2>Market right now</h2><span className="text-primary">STON.fi</span></div><div className="market-row"><span>NOT</span><strong className="num">{prices.coin != null ? formatUsd(prices.coin) : "—"}</strong></div><div className="market-row"><span>GRAM</span><strong className="num">{prices.gram != null ? formatUsd(prices.gram) : "—"}</strong></div><div className="market-row"><span>Exchange rate</span><strong className="num">{prices.coin && prices.gram ? `${Math.round(prices.gram / prices.coin)} : 1` : "—"}</strong></div><div className="market-row"><span>Total balance value</span><strong className="num">{formatUsd(gramUsd + coinsUsd)}</strong></div></section></div>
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

function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()} shouldScaleBackground={false}>
      <DrawerContent dir="ltr" lang="en" className="sheet-surface mx-auto max-h-[90dvh] max-w-md overflow-y-auto rounded-t-xl border-border bg-popover px-5 pb-8">
        <div className="mt-4 flex items-center justify-between">
          <DrawerTitle className="text-2xl font-bold">{title}</DrawerTitle>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-muted-foreground"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        {children}
      </DrawerContent>
    </Drawer>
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
    <Sheet open={open} onClose={onClose} title={`Swap ${COIN_SYMBOL}`}>
      <div className="mt-6 rounded-lg border border-border bg-card p-4">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>You pay</span>
          <Button type="button" variant="link" className="h-auto p-0 font-medium text-accent" onClick={() => setAmount(String(coins))}>
            All {coins.toFixed(2)}
          </Button>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <input
            aria-label="Conversion amount"
            dir="ltr"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="0.00"
            className="min-w-0 flex-1 bg-transparent text-3xl font-extrabold tabular-nums outline-none placeholder:text-muted-foreground"
          />
          <span className="font-bold">{COIN_SYMBOL}</span>
        </div>
      </div>
      <div className="-my-3 flex justify-center">
        <span className="relative z-10 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card">
          <ArrowDownUp className="h-4 w-4" />
        </span>
      </div>
      <div className="rounded-lg border border-border bg-card p-4">
        <p className="text-sm text-muted-foreground">You receive</p>
        <div className="mt-2 flex items-center gap-3">
          <span className="flex-1 text-3xl font-extrabold tabular-nums">{receive.toFixed(4)}</span>
          <span className="font-bold">GRAM</span>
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
        className="mt-6 flex h-14 w-full items-center justify-center rounded-full bg-peach-gradient text-lg font-bold text-primary-foreground shadow-peach transition active:scale-[0.98] disabled:opacity-50"
      >
        Convert to GRAM
      </Button>
      <p className="mt-3 text-center text-xs text-muted-foreground">Live STON.fi rate · no hidden fees</p>
    </Sheet>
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
    <Sheet open={open} onClose={onClose} title={`Withdraw ${asset}`}>
      <div className="mt-5 grid grid-cols-2 gap-2" role="group" aria-label="Withdrawal currency">
        {(["NOT", "GRAM"] as const).map((currency) => (
          <Button key={currency} variant={currency === asset ? "default" : "outline"} aria-pressed={asset === currency} onClick={() => onAssetChange(currency)}>
            {currency}
          </Button>
        ))}
      </div>

      {check.nextStep === "fee" && (
        <StepBody
          icon={<Wallet className="h-6 w-6" />}
          title={`Withdrawal fee ${WITHDRAWAL_FEE.toFixed(2)} GRAM`}
          text="One-time payment from your TON wallet."
        >
          <div className="mt-5 rounded-lg border border-border bg-card p-4 text-left text-sm">
            <Line label="Fee" value={`${WITHDRAWAL_FEE.toFixed(2)} GRAM`} />
            <Line label="Wallet" value={address ? shortAddress(address) : "Not connected"} />
          </div>
          {error && <p className="mt-3 text-center text-sm text-destructive">{error}</p>}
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
          <div className="mt-5 rounded-lg border border-border bg-card p-5">
            <p className="text-4xl font-extrabold tabular-nums">
              {adsWatched} <span className="text-muted-foreground">/ {WITHDRAWAL_ADS}</span>
            </p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-peach-gradient" style={{ width: `${Math.min(100, (adsWatched / WITHDRAWAL_ADS) * 100)}%` }} />
            </div>
          </div>
          {error && <p className="mt-3 text-center text-sm text-destructive">{error}</p>}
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
          <div className="mt-5 rounded-lg border border-border bg-card p-5">
            <p className="text-xs font-semibold tracking-[0.2em] text-muted-foreground">INVITES</p>
            <p className="mt-1 text-4xl font-extrabold tabular-nums">
              {referrals} <span className="text-muted-foreground">/ {WITHDRAWAL_REFERRALS}</span>
            </p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-peach-gradient"
                style={{ width: `${Math.min(100, (referrals / WITHDRAWAL_REFERRALS) * 100)}%` }}
              />
            </div>
            <p className="mt-4 font-semibold text-accent">
              {WITHDRAWAL_REFERRALS - referrals} more friends to unlock withdrawals
            </p>
          </div>
          <Link
            to="/refer"
            onClick={onClose}
            className="mt-5 flex h-14 w-full items-center justify-center gap-1 rounded-full bg-peach-gradient text-lg font-bold text-primary-foreground shadow-peach"
          >
            Get my invite link <ChevronRight className="h-5 w-5" />
          </Link>
          <Button asChild variant="outline" className="mt-3 h-12 w-full"><Link to="/servers" onClick={onClose}>Buy a server · from 1 TON <ChevronRight /></Link></Button>
        </StepBody>
      )}

      {check.nextStep === "balance" && (
        <StepBody
          icon={<ArrowDownUp className="h-6 w-6" />}
          title={`No balance yet in ${asset}`}
          text="Start mining first. No minimum withdrawal."
        >
          <Link to="/" onClick={onClose} className="mt-5 block font-bold text-accent">Back to mining</Link>
        </StepBody>
      )}

      {check.nextStep === "ready" && (
        <StepBody
          icon={<Check className="h-6 w-6" />}
          title="Conditions completed"
          text={`${amount.toFixed(3)} ${asset}`}
        >
          <p role="status" className="mt-4 text-sm text-muted-foreground">Withdrawal service is currently unavailable.</p>
        </StepBody>
      )}
    </Sheet>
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
    <div className="mt-6 text-center">
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-xl bg-accent/12 text-accent ring-1 ring-accent/25">{icon}</span>
      <p className="mt-5 font-display text-3xl font-normal">{title}</p>
      <p className="mx-auto mt-2 max-w-xs text-muted-foreground">{text}</p>
      {children}
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono font-semibold">{value}</span>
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
      className="mt-5 flex h-14 w-full items-center justify-center gap-1 rounded-full bg-peach-gradient text-lg font-bold text-primary-foreground shadow-peach transition active:scale-[0.98] disabled:opacity-60"
    >
      {children}
    </Button>
  );
}
