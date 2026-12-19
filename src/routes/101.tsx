import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import ZroPage, { Section } from "@/components/zro/ZroPage";
import { act, initData } from "@/hooks/use-zro";
import { toast } from "@/lib/notify";
import { t } from "@/lib/i18n";
import { isAdminReviewWithdrawal } from "@/lib/nrg-economy";
import { adminAddProfit, adminDeleteTask, adminMe, adminPayoutDecision, adminPool, adminRetryPayout, adminSaveTask, adminSetTaskAdmin, adminStats, adminTasks, adminProfitPost, adminTestChannelPost, adminFrostBroadcast, adminReferralContest, adminApproveReferralContest, adminPayReferralContestWinner } from "@/lib/zro-admin.functions";

export const Route = createFileRoute("/101")({
  component: AdminPage,
  head: () => ({ meta: [{ title: "FIGGO Mine Admin" }, { name: "robots", content: "noindex" }] }),
});

type Task = { id?: string; title: string; url: string; chat_id: string | null; active: boolean; expires_at?: string | null };
const EMPTY: Task = { title: "", url: "", chat_id: "", active: true };

function AdminPage() {
  const me = useQuery({ queryKey: ["zro-admin-me"], queryFn: () => adminMe({ data: { initData: initData() } }) });
  if (me.isLoading) return <ZroPage gate={false}><p className="surface animate-pulse rounded-[20px] p-6 text-center font-display font-bold">Loading admin…</p></ZroPage>;
  if (me.isError) return <ZroPage gate={false}><div className="surface rounded-[20px] p-5 text-center"><p className="font-bold">تعذر تحميل لوحة الأدمن</p><button type="button" onClick={() => me.refetch()} className="btn-glossy btn-accent pressable mt-3 rounded-full px-5 py-2 font-display font-bold">حاول تاني</button></div></ZroPage>;
  if (!me.data?.role) return (
    <ZroPage gate={false}>
      <div className="surface flex flex-col items-center gap-3 rounded-[20px] p-5 text-center">
        <p className="text-sm text-muted-foreground">لوحة الأدمن بتفتح من تيليجرام بس علشان نتأكد إنك المالك.</p>
        <a href="https://t.me/micaxabot?startapp=101" className="btn-glossy btn-invite pressable rounded-full px-5 py-2.5 font-display text-sm font-bold">افتح لوحة الأدمن من تيليجرام</a>
      </div>
    </ZroPage>
  );
  return (
    <ZroPage gate={false}>
      <p dir="ltr" className="pb-1 text-center text-[11px] text-muted-foreground">FIGGO Mine admin · {me.data.version}</p>
      {me.data.role === "owner" && <><Stats /><ReferralContestAdmin /><Pool /></>}
      <Tasks />
    </ZroPage>
  );
}

function Stats() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["zro-admin-stats"], queryFn: () => adminStats({ data: { initData: initData() } }), refetchInterval: 30_000 });
  const [name, setName] = useState("");
  const d = q.data;
  const setAdmin = async (username: string, remove = false) => {
    const r = await act(() => adminSetTaskAdmin({ data: { initData: initData(), username, remove } }));
    if (r) { setName(""); qc.invalidateQueries({ queryKey: ["zro-admin-stats"] }); toast.success("تم"); }
  };
  const box = (label: string, value: string | number) => (
    <div className="surface rounded-[20px] p-3"><p className="text-xs text-muted-foreground">{label}</p><p dir="ltr" className="text-start font-display text-xl font-extrabold">{value}</p></div>
  );
  return (
    <>
      <Section title="الإحصائيات">
        <div className="grid grid-cols-2 gap-3">
          {box("المستخدمين", d?.users ?? "…")}{box("جداد آخر 24 ساعة", d?.users24 ?? "…")}
          {box("مفعّلين", d?.verified ?? "…")}{box("أدمن المهام", d?.admins?.length ?? "…")}
          {box("المدفوعات", d?.payments ?? "…")}{box("طلبات السحب", d?.withdrawals ?? "…")}
          {box("NOT اتدفع", d ? d.not.toFixed(2) : "…")}{box("NOT آخر 24 ساعة", d ? d.gram24.toFixed(2) : "…")}
        </div>
      </Section>
      <Section title="الأرباح بالـGRAM">
        <div className="grid grid-cols-2 gap-3">
          {box("صافي الربح GRAM", d?.profit ? d.profit.netGram : "…")}
          {box("مدفوعات داخلة GRAM", d?.profit ? d.profit.paymentsInGram : "…")}
          {box("داخل آخر 24 ساعة GRAM", d?.profit ? d.profit.paymentsIn24Gram : "…")}
          {box("رسوم التفعيل GRAM", d?.profit ? d.profit.verifyFeesGram : "…")}
          {box("دخول المسابقات GRAM", d?.profit ? d.profit.contestEntriesGram : "…")}
          {box("مشتركين المسابقة", d?.profit ? d.profit.contestEntrants : "…")}
          {box("أرباح إعلانات تقديرية GRAM", d?.profit ? d.profit.adRevenueEstGram : "…")}
          {box("إعلانات متكليكة", d?.profit ? d.profit.clickedAds : "…")}
          {box("إعلانات آخر 24 ساعة", d?.profit ? d.profit.clickedAds24 : "…")}
          {box("أرباح إعلانات مسجلة GRAM", d?.profit ? d.profit.recordedAdsGram : "…")}
          {box("سحوبات اتدفعت GRAM", d?.profit ? d.profit.payoutPaidGram : "…")}
          {box("سحوبات مستنية GRAM", d?.profit ? d.profit.payoutPendingGram : "…")}
          {box("رسوم شبكة GRAM", d?.profit ? d.profit.feesGram : "…")}
          {box("سعر التحويل", d?.profit ? `1 GRAM = ${d.profit.rate} NOT` : "…")}
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">الصافي = مدفوعات داخلة + أرباح إعلانات تقديرية (أقل تقدير) − سحوبات اتدفعت − رسوم شبكة. كل الأرقام بالـGRAM.</p>
      </Section>
      <Section title="آخر المدفوعات">
        <div className="surface flex flex-col divide-y divide-border rounded-[20px] px-3">
          {(d?.recent ?? []).map((p: any) => (
            <div key={p.memo} dir="ltr" className="flex items-center justify-between py-2 text-xs">
              <span>{p.kind}{p.ref ? `·${p.ref}` : ""} · {p.tg_id}</span><b>{Number(p.amount)} NOT{d?.profit && d.profit.rate > 1 ? ` = ${(Number(p.amount) / d.profit.rate).toFixed(4)} GRAM` : ""}</b>
            </div>
          ))}
          {d && d.recent.length === 0 && <p className="py-3 text-center text-xs text-muted-foreground">مفيش مدفوعات لسه</p>}
        </div>
      </Section>
      <Section title="أدمن المهام">
        <div className="surface flex flex-col gap-2 rounded-[20px] p-3">
          <div className="flex gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} dir="ltr" placeholder="@username" className="min-w-0 flex-1 rounded-2xl bg-muted px-3 py-2 text-sm outline-none" />
            <button type="button" disabled={!name.trim()} onClick={() => name.trim() && setAdmin(name.trim())} className="btn-glossy btn-invite pressable rounded-full px-4 font-display text-sm font-bold">أضف</button>
          </div>
          {(d?.admins ?? []).map((a: any) => (
            <div key={a.tg_id} className="flex items-center justify-between text-sm">
              <span dir="ltr">@{a.username ?? a.tg_id}</span>
              <button type="button" aria-label="شيل" onClick={() => setAdmin(a.username ?? "", true)} className="pressable text-destructive"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}

/** 100 GRAM referral contest: OWNER-FUNDED liability (never the NOT pool,
 *  never auto-paid). Approve after the window, fund the shared payout
 *  wallet, then pay each winner explicitly. */
function ReferralContestAdmin() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["figgo-referral-contest"], queryFn: () => adminReferralContest({ data: { initData: initData() } }), refetchInterval: 30_000 });
  const [busy, setBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["figgo-referral-contest"] });
  const approve = async () => {
    if (!confirm("اعتماد الفائزين؟ الاعتماد مش بيبعت فلوس — لازم تموّل محفظة الدفع بـ100 GRAM وبعدين تدفع لكل فائز بنفسك.")) return;
    setBusy(true);
    const r = await act(() => adminApproveReferralContest({ data: { initData: initData() } }));
    setBusy(false); refresh();
    if (r) toast.success(r.status === "no_winner" ? "اتعتمد: مفيش فائز" : "اتعتمد الفائزون — موّل المحفظة وادفع لكل واحد");
  };
  const pay = async (winnerId: string, amount: number) => {
    if (!confirm(`دفع ${amount} GRAM من محفظة الدفع المشتركة دلوقتي؟ لو المحفظة مش ممولة كفاية الدفع هيترفض ومفيش حاجة هتتبعت.`)) return;
    setBusy(true);
    const r = await act(() => adminPayReferralContestWinner({ data: { initData: initData(), winnerId } }));
    setBusy(false); refresh();
    if (r) toast.success("اتبعتت الـGRAM على المحفظة");
  };
  const d: any = q.data;
  const c = d?.contest;
  return (
    <Section title="مسابقة الإحالات 100 GRAM">
      <p className="rounded-[20px] bg-destructive/10 p-3 text-xs font-bold text-destructive">
        التزام على المالك: 100 GRAM من جيب المالك، مش من صندوق NOT، ومفيش دفع تلقائي أبدًا.
        بعد انتهاء اليومين اعتمد الفائزين هنا، موّل محفظة الدفع المشتركة، وبعدين ادفع لكل فائز بضغطة صريحة.
        إعلان النتيجة بيتبعت بالتريجر بس بعد الدفع (أو بعد اعتماد «مفيش فائز»).
      </p>
      {q.isLoading && <p className="py-3 text-center text-xs text-muted-foreground">بنحمل المسابقة…</p>}
      {q.isError && <button type="button" onClick={() => q.refetch()} className="py-3 font-display text-sm font-bold underline">تعذر التحميل — طبّق figgo-referral-contest.sql الأول وبعدين اضغط للمحاولة</button>}
      {d && !c && <p className="py-3 text-center text-xs text-muted-foreground">لسه ما اتفعلتش — التفعيل بالتريجر المفتاحي بعد النشر وتطبيق SQL، ونافذة اليومين بتبدأ من لحظة التفعيل.</p>}
      {c && (
        <div className="mt-3 flex flex-col gap-2 text-sm">
          <p dir="ltr" className="text-start text-xs font-bold">{c.status} · {c.startsAt} → {c.endsAt} · prize {c.prizeGram} GRAM · liability: {c.liabilitySource}</p>
          {(d.board ?? []).map((b: any) => (
            <p key={b.tg} dir="ltr" className="flex justify-between border-b border-border py-1 text-start text-xs font-bold">
              <span>#{b.rank} {b.name} · {b.tg}</span><span>{b.score}</span>
            </p>
          ))}
          {(d.exclusions ?? []).length > 0 && (
            <p dir="ltr" className="text-start text-[11px] text-muted-foreground">
              Excluded (anti-fraud): {(d.exclusions as any[]).map((x) => `${x.invitee}→${x.referrer}: ${x.reason}`).join(" · ")}
            </p>
          )}
          {c.status === "pending_owner_approval" && (
            <button type="button" disabled={busy} onClick={approve} className="btn-glossy btn-success pressable rounded-full px-4 py-2.5 font-display text-sm font-bold disabled:opacity-50">
              {(d.winners ?? []).length ? "اعتماد الفائزين (مش بيبعت فلوس)" : "اعتماد: مفيش فائز"}
            </button>
          )}
          {(d.winners ?? []).map((w: any) => (
            <div key={w.id} className="flex items-center gap-2 border-b border-border py-2">
              <div className="min-w-0 flex-1">
                <p dir="ltr" className="text-start font-display text-sm font-extrabold">{w.name} · {w.amountGram} GRAM · {w.score} referrals · {w.status}</p>
                <p dir="ltr" className="truncate text-start text-[11px] text-muted-foreground">{w.tg} · {w.wallet ?? "no wallet set yet"}{w.txHash ? ` · tx ${w.txHash}` : ""}</p>
                {w.payoutError && <p dir="ltr" className="text-start text-[11px] font-bold text-destructive">{w.payoutError}</p>}
                {w.status === "processing" && <p className="text-[11px] font-bold text-destructive">الدفع شغال أو وقف في النص — اتأكد على الشبكة قبل أي إعادة بعد 15 دقيقة علشان ما تدفعش مرتين.</p>}
              </div>
              {w.status === "approved" && (
                <button type="button" disabled={busy || !w.wallet} onClick={() => pay(w.id, w.amountGram)} className="btn-glossy btn-invite pressable shrink-0 rounded-full px-3 py-1.5 font-display text-xs font-bold disabled:opacity-50">
                  ادفع {w.amountGram} GRAM
                </button>
              )}
            </div>
          ))}
          {c.status === "paid" && <p className="text-xs font-bold">اتدفع كل الفائزين — شغّل تريجر إعلان النتيجة (?action=result) لحد done.</p>}
          {c.status === "no_winner" && <p className="text-xs font-bold">مفيش فائز معتمد — شغّل تريجر إعلان النتيجة (?action=result) لحد done.</p>}
        </div>
      )}
    </Section>
  );
}

function Tasks() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["zro-admin-tasks"], queryFn: () => adminTasks({ data: { initData: initData() } }) });
  const [edit, setEdit] = useState<Task | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["zro-admin-tasks"] }); qc.invalidateQueries({ queryKey: ["zro-tasks"] }); };
  const save = async () => {
    if (!edit) return;
    const r = await act(() => adminSaveTask({ data: { initData: initData(), task: edit } }));
    if (r) { setEdit(null); refresh(); toast.success("اتحفظت"); }
  };
  const del = async (id: string) => {
    if (!confirm(t("تمسح المهمة؟"))) return;
    const r = await act(() => adminDeleteTask({ data: { initData: initData(), id } }));
    if (r) { refresh(); toast.success("اتمسحت"); }
  };
  const field = "rounded-2xl bg-muted px-3 py-2 text-sm outline-none";
  return (
    <Section title="المهام">
      {edit ? (
        <div className="surface flex flex-col gap-2 rounded-[20px] p-3">
          <input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder="اسم المهمة" className={field} />
          <input value={edit.url} onChange={(e) => setEdit({ ...edit, url: e.target.value })} dir="ltr" placeholder="https://t.me/..." className={field} />
          <input value={edit.chat_id ?? ""} onChange={(e) => setEdit({ ...edit, chat_id: e.target.value })} dir="ltr" placeholder="@channel (للتحقق من الانضمام)" className={field} />
          <p className="text-xs text-muted-foreground">مكافأة كل مهمة ثابتة: 0.5 NOT</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> ظاهرة</label>
          <div className="flex gap-2">
            <button type="button" disabled={!edit.title.trim() || !edit.url.trim()} onClick={save} className="btn-glossy btn-success pressable flex-1 rounded-full py-2 font-display text-sm font-bold">احفظ</button>
            <button type="button" onClick={() => setEdit(null)} className="surface pressable flex-1 rounded-full py-2 font-display text-sm font-bold">إلغاء</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setEdit({ ...EMPTY })} className="btn-glossy btn-invite pressable w-full rounded-full py-2.5 font-display text-sm font-bold">مهمة جديدة</button>
      )}
      <div className="surface mt-3 flex flex-col divide-y divide-border rounded-[20px] px-3">
        {q.isLoading && <p className="py-3 text-center text-xs text-muted-foreground">بنحمل المهام…</p>}
        {q.isError && <button type="button" onClick={() => q.refetch()} className="py-3 font-display text-sm font-bold underline">تعذر التحميل — حاول تاني</button>}
        {q.data && q.data.length === 0 && <p className="py-3 text-center text-xs text-muted-foreground">مفيش مهام لسه، اعمل أول مهمة</p>}
        {(q.data ?? []).map((t: any) => (
          <div key={t.id} className="flex items-center gap-2 py-2.5">
            <div className="min-w-0 flex-1">
              <p className={`truncate text-sm font-bold ${t.active ? "" : "opacity-50"}`}>{t.title}</p>
              <p dir="ltr" className="truncate text-start text-[11px] text-muted-foreground">{t.url}</p>
            </div>
            <button type="button" aria-label="تعديل" onClick={() => setEdit({ ...t })} className="pressable p-1"><Pencil className="h-4 w-4" /></button>
            <button type="button" aria-label="مسح" onClick={() => del(t.id)} className="pressable p-1 text-destructive"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
    </Section>
  );
}

/** Payout pool, ad-revenue profit entry, and the pending payout queue. */
function Pool() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["hor-admin-pool"], queryFn: () => adminPool({ data: { initData: initData() } }), refetchInterval: 30_000 });
  const [amount, setAmount] = useState("");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["hor-admin-pool"] }); };
  const addProfit = async () => {
    const r = await act(() => adminAddProfit({ data: { initData: initData(), amount: Number(amount), source: "ads" } }));
    if (r) { setAmount(""); refresh(); toast.success("اتسجل الربح"); }
  };
  const retry = async (id: string) => {
    const r = await act(() => adminRetryPayout({ data: { initData: initData(), id } }));
    refresh();
    if (r) toast[r.paid ? "success" : "error"](r.paid ? "اتبعت على المحفظة" : "الإرسال فشل، شوف سبب الخطأ تحت الطلب");
  };
  const decide = async (id: string, paid: boolean) => {
    const r = await act(() => adminPayoutDecision({ data: { initData: initData(), id, paid } }));
    if (r) { refresh(); toast.success(paid ? "اتعلم مدفوع" : "اترفض ورجع الرصيد"); }
  };
  const profitPost = async () => {
    const r = await act(() => adminProfitPost({ data: { initData: initData() } }));
    if (r) toast.success("اتنشر بوست الأرباح في مجتمع فيجو");
  };
  const [frostBusy, setFrostBusy] = useState(false);
  const [frostResult, setFrostResult] = useState<string | null>(null);
  const frostBroadcast = async () => {
    if (frostBusy) return;
    setFrostBusy(true);
    const r = await act(() => adminFrostBroadcast({ data: { initData: initData() } }));
    setFrostBusy(false);
    if (r) {
      const msg = r.done
        ? `خلصت: اتبعت لـ${r.sent} (فشل ${r.failed}) من إجمالي ${r.total} مستخدم — الضغط تاني مش هيبعت لحد.`
        : `اتبعت لـ${r.sent} (فشل ${r.failed}) — فاضل ${r.remaining} من ${r.total}، اضغط تاني للباقي.`;
      setFrostResult(msg);
      toast.success(msg);
    }
  };
  const testChannel = async () => {
    const r = await act(() => adminTestChannelPost({ data: { initData: initData() } }));
    if (r) toast.success("اتنشر بوست الاختبار في قناة السحوبات");
  };
  const pool = q.data?.pool;
  const box = (label: string, value: number) => (
    <div className="surface rounded-[20px] p-3"><p className="text-xs text-muted-foreground">{label}</p><p dir="ltr" className="text-start font-display text-xl font-extrabold">{value}</p></div>
  );
  return (
    <>
      <Section title="صندوق الدفع (10% من الأرباح)">
        <div className="grid grid-cols-2 gap-3">
          {box("إجمالي الأرباح NOT", pool?.totalProfit ?? 0)}{box("الصندوق NOT", pool?.poolTotal ?? 0)}
          {box("اتدفع NOT", pool?.paidOut ?? 0)}{box("متاح NOT", pool?.available ?? 0)}
          {box("التزامات المستخدمين NOT", q.data?.liabilities?.liabilities ?? 0)}
          {box("غير مغطى من الصندوق NOT", q.data?.liabilities?.uncovered ?? 0)}
        </div>
        {q.data?.liabilities?.alert && (
          <p className="mt-3 rounded-[20px] bg-destructive/10 p-3 text-xs font-bold text-destructive">
            تنبيه محاسبي بس: أرصدة المستخدمين أكبر من الصندوق — السحب مش بيقف على الصندوق، بيقف بس لو محفظة الدفع فاضية.
          </p>
        )}
        <div className="surface mt-3 flex gap-2 rounded-[20px] p-3">
          <input value={amount} onChange={(e) => setAmount(e.target.value)} dir="ltr" inputMode="decimal" placeholder="أرباح إعلانات NOT" className="min-w-0 flex-1 rounded-2xl bg-muted px-3 py-2 text-sm outline-none" />
          <button type="button" disabled={!(Number(amount) > 0)} onClick={addProfit} className="btn-glossy btn-invite pressable rounded-full px-4 font-display text-sm font-bold">سجّل ربح</button>
        </div>
      </Section>
      <Section title="منشور الأرباح">
        <p className="text-xs text-muted-foreground">بينشر بوست زيادة الأرباح في قناة المجتمع بضغطة واحدة.</p>
        <button type="button" onClick={profitPost} className="btn-glossy btn-invite pressable mt-2 rounded-full px-4 py-2 font-display text-sm font-bold">انشر بوست الأرباح في مجتمع فيجو</button>
      </Section>
      <Section title="برودكاست Frost">
        <p className="text-xs text-muted-foreground">بيبعت لكل مستخدمين FIGGO رسالة عن مهمة Frost (فتح Frost + المجتمع + قناة السحوبات) بأزرار Open Frost وCommunity وWithdrawals. بيبدأ لوحده بعد النشر من فحص الصحة (health tick) على دفعات 150، والزرار ده يدوي احتياطي — كل ضغطة بتبعت لحد 150 مستخدم جديد بس، ومحدش بيوصله الرسالة مرتين مهما ضغطت.</p>
        <button type="button" disabled={frostBusy} onClick={frostBroadcast} className="btn-glossy btn-invite pressable mt-2 rounded-full px-4 py-2 font-display text-sm font-bold disabled:opacity-50">{frostBusy ? "بيبعت…" : "ابعت برودكاست Frost"}</button>
        {frostResult && <p className="mt-2 text-xs font-bold">{frostResult}</p>}
      </Section>
      <Section title="قناة إثبات السحوبات">
        <p className="text-xs text-muted-foreground">
          {`القناة: ${q.data?.withdrawalsChannel ?? "(not set)"} — كل سحب يوصل بيتنشر فيها بالمبلغ ورابط المعاملة. (WITHDRAWALS_CHANNEL_ID في أسرار Lovable بيغيرها، ولازم البوت يكون أدمن في القناة.)`}
        </p>
        <button type="button" onClick={testChannel} className="btn-glossy btn-invite pressable mt-2 rounded-full px-4 py-2 font-display text-sm font-bold">بوست اختبار في القناة</button>
      </Section>
      <Section title="طلبات سحب مستنية">
        <div className="surface flex flex-col divide-y divide-border rounded-[20px] px-3">
          {(q.data?.pending ?? []).map((w: any) => (
            <div key={w.id} className="flex items-center gap-2 py-2.5">
              <div className="min-w-0 flex-1">
                <p dir="ltr" className="text-start font-display text-sm font-extrabold">{Number(w.amount)} {String(w.coin).toUpperCase()}</p>
                <p dir="ltr" className="truncate text-start text-[11px] text-muted-foreground">{w.tg_id} · {w.address}</p>
                {String(w.payout_error ?? "").startsWith("held: account frozen") && (
                  <p className="text-[11px] font-extrabold text-destructive">⛔ حساب مجمد للكسب والسحوبات الكبيرة — لازم يشتري شخصية التحقق بـ2 GRAM (السحب حتى 360 NOT بيتبعت تلقائيًا)</p>
                )}
                {isAdminReviewWithdrawal(Number(w.amount)) && (
                  <p className="text-[11px] font-extrabold text-destructive">🛑 مراجعة مالك/أدمن — أكثر من 360 NOT (أكثر من 0.05 GRAM)، لا يُرسل تلقائيًا</p>
                )}
                {w.risk_reasons && <p className="text-[11px] font-bold text-destructive">مراجعة ({w.risk_score}): {w.risk_reasons}</p>}
                {!w.risk_reasons && !isAdminReviewWithdrawal(Number(w.amount)) && (
                  <p className="text-[11px] font-bold text-destructive">مستني: الإرسال التلقائي فشل (محفظة الدفع/الرصيد) — راجع الأسرار واشحن المحفظة</p>
                )}
                {w.payout_error && <p dir="ltr" className="text-start text-[11px] font-bold text-destructive">payout_error: {w.payout_error}</p>}
              </div>
              <button type="button" onClick={() => retry(w.id)} className="btn-glossy btn-invite pressable rounded-full px-3 py-1.5 font-display text-xs font-bold">{isAdminReviewWithdrawal(Number(w.amount)) ? "اعتماد وإرسال" : "إعادة إرسال"}</button>
              <button type="button" onClick={() => decide(w.id, true)} className="btn-glossy btn-success pressable rounded-full px-3 py-1.5 font-display text-xs font-bold">اتدفع</button>
              <button type="button" onClick={() => decide(w.id, false)} className="surface pressable rounded-full px-3 py-1.5 font-display text-xs font-bold text-destructive">رفض</button>
            </div>
          ))}
          {q.data && q.data.pending.length === 0 && <p className="py-3 text-center text-xs text-muted-foreground">مفيش طلبات مستنية</p>}
        </div>
      </Section>
    </>
  );
}
