import { createFileRoute } from "@tanstack/react-router";
import { toast } from "@/lib/notify";
import { dateLocale } from "@/lib/i18n";
import { useEffect, useState } from "react";
import ZroPage, { Section } from "@/components/zro/ZroPage";
import { act, initData, useZro } from "@/hooks/use-zro";
import { NOT_ICON, ICONS, WALLET_ICON } from "@/lib/zro-assets";
import { formatNot } from "@/lib/zro-format";
import { usePay } from "@/hooks/use-pay";
import { CHARACTER_VERIFY_GRAM, CHARACTER_VERIFY_NOT } from "@/lib/nrg-economy";
import { zroRetryWithdrawals, zroSetWallet, zroWithdraw, zroWithdrawals } from "@/lib/zro.functions";
import { shortAddress, useTonWallet } from "@/hooks/use-ton-wallet";

export const Route = createFileRoute("/wallet")({
  component: WalletPage,
  head: () => ({
    meta: [
      { title: "Wallet — FIGGO Mine" },
      { name: "description", content: "Your NOT balance in FIGGO Mine. Withdraw to your wallet with no minimum and no withdrawal fees." },
      { property: "og:title", content: "Wallet — FIGGO Mine" },
      { property: "og:description", content: "Your NOT balance. Withdraw with no minimum and no withdrawal fees." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function WalletPage() {
  const { me, set } = useZro();
  const wallet = useTonWallet();
  const payer = usePay();
  const [sheet, setSheet] = useState(false);
  const [amount, setAmount] = useState("");
  const [manualAddr, setManualAddr] = useState("");
  const [busy, setBusy] = useState(false);
  const [histLoading, setHistLoading] = useState(true);
  const [histFailed, setHistFailed] = useState(false);
  const [history, setHistory] = useState<Array<{ id: string; amount: number; status: string; reason: string | null; createdAt: string; txHash: string | null }>>([]);

  const loadHistory = () => {
    setHistFailed(false);
    act(() => zroWithdrawals({ data: { initData: initData() } })).then((rows) => { if (rows) setHistory(rows); else setHistFailed(true); setHistLoading(false); });
  };
  useEffect(() => {
    loadHistory();
    // Auto-retry pending approved withdrawals, then refresh the history.
    act(() => zroRetryWithdrawals({ data: { initData: initData() } })).then((r) => { if (r?.paid) loadHistory(); });
  }, []);

  // Save the connected wallet address on the player's account.
  useEffect(() => {
    if (wallet.address && me && wallet.address !== me.wallet) {
      act(() => zroSetWallet({ data: { initData: initData(), wallet: wallet.address } })).then((m) => m && set(m));
    }
  }, [wallet.address, me?.wallet]);

  const withdrawalsUsed = me?.withdrawalsUsed24h ?? 0;
  const withdrawalsLimit = me?.withdrawalsLimit24h ?? 2;
  const withdrawalsRemaining = me?.withdrawalsRemaining24h ?? Math.max(0, withdrawalsLimit - withdrawalsUsed);
  const amt = Number(amount);
  const amtError = !amount ? "" : !(amt > 0) ? "اكتب مبلغ صحيح" : amt > (me?.not ?? 0) ? "المبلغ أكبر من رصيدك" : !wallet.address && !me?.wallet ? "اربط محفظتك الأول" : "";
  const withdraw = async () => {
    if (amtError || !(amt > 0)) { toast(amtError || "اكتب مبلغ السحب"); return; }
    setBusy(true);
    const m = await act(() => zroWithdraw({ data: { initData: initData(), amount: Number(amount) } }));
    if (m) {
      set(m); setSheet(false); setAmount(""); loadHistory();
      toast(m.withdrawPaid ? "السحب اتبعت على محفظتك"
        : m.withdrawStatus === "review" ? "طلب السحب قيد المراجعة، تابع حالته في سجل السحب"
        : "طلب السحب قيد المعالجة، تابع حالته في سجل السحب");
    }
    setBusy(false);
  };

  return (
    <ZroPage profile={false}>
      <div className="flex flex-col items-center gap-1 py-6 text-center">
        <img src={NOT_ICON} alt="NOT" className="h-20 w-20 rounded-full object-cover" />
        <p className="mt-2 text-xs text-muted-foreground">رصيدك</p>
        <p dir="ltr" className="font-display text-5xl font-extrabold tabular-nums">
          {formatNot(me?.not ?? 0)} <span className="text-2xl text-accent">NOT</span>
        </p>
      </div>

      
      {me?.accountFrozen && (
        <div className="surface flex flex-col gap-2 rounded-[24px] p-4 text-center">
          <p className="font-display text-lg font-extrabold text-destructive">Account temporarily frozen</p>
          <p className="text-sm font-bold">Repeated withdrawals close to the old 20 NOT limit were detected. Withdrawals up to 360 NOT (0.05 GRAM equivalent) still auto-send; buy the verification character for {CHARACTER_VERIFY_GRAM} GRAM to unfreeze earning and larger withdrawals.</p>
          <button type="button" disabled={payer.busy}
            onClick={() => (payer.connected ? payer.pay("K", CHARACTER_VERIFY_NOT, "verify") : payer.connect())}
            className="btn-glossy btn-accent pressable h-12 rounded-full font-display text-base font-extrabold disabled:opacity-70">
            {payer.connected ? `Buy verification character — ${CHARACTER_VERIFY_GRAM} GRAM` : "Connect wallet to verify"}
          </button>
        </div>
      )}

      {!wallet.address && (
        <button type="button" onClick={wallet.connect} className="btn-glossy btn-invite pressable flex h-14 items-center justify-center rounded-[20px] font-display text-base font-bold">
          ربط المحفظة
        </button>
      )}

      <p className="text-center text-xs font-bold text-muted-foreground">
        Withdrawals: {withdrawalsUsed}/{withdrawalsLimit} in the last 24 hours
        {withdrawalsRemaining <= 0 ? " — limit reached, try again after 24 hours from your first withdrawal" : ` — ${withdrawalsRemaining} left`}
      </p>

      <div className="grid grid-cols-2 gap-3">
        <button type="button" disabled={withdrawalsRemaining <= 0} onClick={() => setSheet(true)} className="surface pressable flex h-14 items-center justify-center gap-2 rounded-[20px] font-display font-bold disabled:opacity-50">
          <img src={ICONS.share} alt="" className="h-7 w-7 object-contain" /> سحب
        </button>
        <button type="button" onClick={wallet.address ? async () => { try { await navigator.clipboard.writeText(wallet.address!); toast("اتنسخ عنوان محفظتك — ابعت عليه GRAM لشراء الشخصيات"); } catch { toast(wallet.address!); } } : wallet.connect} className="surface pressable flex h-14 items-center justify-center gap-2 rounded-[20px] font-display font-bold">
          <img src={ICONS.wallet} alt="" className="h-7 w-7 object-contain" /> إيداع
        </button>
      </div>

      <div className="surface flex items-center gap-3 rounded-[26px] p-4">
        <img src={WALLET_ICON} alt="" className="h-12 w-12 object-contain" />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">محفظة NOT</p>
          <p dir="ltr" className="truncate text-right font-display text-base font-bold">{wallet.address ? shortAddress(wallet.address) : "غير متصلة"}</p>
        </div>
        <button type="button" onClick={wallet.address ? wallet.disconnect : wallet.connect} className="btn-glossy btn-invite pressable rounded-full px-4 py-2 font-display text-sm font-bold">
          {wallet.address ? "فصل" : "ربط المحفظة"}
        </button>
      </div>

      <Section title="سجل السحب">
        <div className="surface flex flex-col divide-y divide-border rounded-[24px] px-4">
          {histLoading && <p className="py-4 text-center text-xs font-bold text-muted-foreground">بنحمل سجل السحب…</p>}
          {!histLoading && histFailed && <button type="button" onClick={loadHistory} className="pressable py-4 text-center font-display text-xs font-extrabold underline">Could not load history — tap to retry</button>}
          {!histLoading && !histFailed && history.length === 0 && <p className="py-4 text-center text-xs text-muted-foreground">لسه ما سحبتش حاجة</p>}
          {history.map((w) => {
            const label = w.status === "paid" ? "وصل ✓"
              : w.status === "rejected" ? "اترفض ورجع الرصيد"
              : w.status === "processing" ? "بيتبعت دلوقتي"
              : w.reason === "frozen" ? "مجمد — اشتري شخصية التحقق"
              : w.reason === "review" ? "قيد المراجعة"
              : "قيد المعالجة";
            return (
              <div key={w.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p dir="ltr" className="text-right font-display text-base font-extrabold tabular-nums">
                    {formatNot(w.amount)} <span className="text-xs text-accent">NOT</span>
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {new Date(w.createdAt).toLocaleString(dateLocale(), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`rounded-full px-2.5 py-1 font-display text-[11px] font-bold ${w.status === "paid" ? "bg-accent/15 text-accent" : w.status === "rejected" ? "bg-destructive/15 text-destructive" : "bg-foreground/10 text-muted-foreground"}`}>
                    {label}
                  </span>
                  {w.status === "paid" && w.txHash && (
                    <a href={`https://tonviewer.com/transaction/${w.txHash}`} target="_blank" rel="noreferrer" className="text-[11px] font-bold text-accent underline">
                      رابط المعاملة
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      {sheet && (
        <div className="fixed inset-0 z-[500000] flex items-end bg-background/70" onClick={() => setSheet(false)}>
          <div className="pb-tg-safe mx-auto flex w-full max-w-[430px] flex-col gap-3 rounded-t-[30px] border-t border-border bg-background p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="font-display text-xl font-extrabold">سحب NOT</p>
              <button type="button" aria-label="إغلاق" onClick={() => setSheet(false)} className="surface pressable grid h-9 w-9 place-items-center rounded-full"><span className="font-display text-lg font-extrabold">×</span></button>
            </div>
            <input dir="ltr" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.0" className="surface h-12 rounded-2xl px-4 text-right font-display text-lg font-bold outline-none" />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>السحب بلا حد أدنى وبدون رسوم. حتى 360 NOT (0.05 GRAM) بيتبعت تلقائيًا على محفظتك، وأكثر من 360 NOT بيروح لمراجعة الأدمن.</span><span>Max {withdrawalsLimit} withdrawals per 24 hours ({withdrawalsUsed}/{withdrawalsLimit} used).</span>
              <button type="button" onClick={() => setAmount(String(me?.not ?? 0))} className="font-display font-extrabold text-accent underline">الكل ({formatNot(me?.not ?? 0)})</button>
            </div>
            {amtError && <p className="text-xs font-bold text-destructive">{amtError}</p>}
            {!wallet.address && !me?.wallet && (<>
              <button type="button" onClick={wallet.connect} className="btn-glossy btn-invite pressable h-12 rounded-full font-display text-base font-extrabold">Connect wallet first</button>
              <div className="flex gap-2">
                <input dir="ltr" value={manualAddr} onChange={(e) => setManualAddr(e.target.value.trim())} placeholder="Or paste your TON wallet address (UQ…/EQ…)" className="surface h-12 min-w-0 flex-1 rounded-2xl px-4 font-display text-sm font-bold outline-none" />
                <button type="button" disabled={!manualAddr} onClick={async () => { const m = await act(() => zroSetWallet({ data: { initData: initData(), wallet: manualAddr } })); if (m) { set(m); toast("Wallet saved"); } }} className="btn-glossy btn-accent pressable h-12 shrink-0 rounded-full px-5 font-display font-extrabold disabled:opacity-50">Save</button>
              </div>
            </>)}
            {withdrawalsRemaining <= 0 && <p className="text-xs font-bold text-destructive">Withdrawal limit reached: max {withdrawalsLimit} per 24 hours.</p>}
            <button type="button" disabled={busy || !(amt > 0) || !!amtError || withdrawalsRemaining <= 0} onClick={withdraw} className="btn-glossy btn-accent pressable mb-2 h-12 rounded-full font-display text-lg font-extrabold disabled:opacity-50">اسحب</button>
          </div>
        </div>
      )}
    </ZroPage>
  );
}
