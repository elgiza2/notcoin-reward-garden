// Admin panel (/101). Owners (by verified Telegram username) see everything;
// task admins (nrg_admins rows) can only list, add, edit and delete tasks.
import { createServerFn } from "@tanstack/react-start";
import { withdrawalProofTestText } from "./withdrawal-proof";
import { OWNER_TG_IDS, PREVIEW_PLAYER_ID, db, loadPool, markAdminReviewHold, recordProfit, recoverStuckPayout, tryAutoPayout, verifyUser } from "./zro.functions";
import { AUTO_WITHDRAWAL_MAX_NOT, isAdminReviewWithdrawal } from "./nrg-economy";
import { APP_VERSION } from "./zro-brand";
import { profitSummary } from "./admin-profit";
import { liabilitiesState, round } from "./nrg-economy";

type Input = { initData: string };
type Role = "owner" | "tasks" | null;

async function whoAmI(initData: string): Promise<{ role: Role; tg: number }> {
  const { user } = await verifyUser(initData);
  // Owner by tg_id ONLY: Telegram usernames are re-registerable, so a
  // username match would hand /101 to whoever next holds that name.
  if (OWNER_TG_IDS.includes(user.id)) return { role: "owner", tg: user.id };
  // Browser preview only, explicit opt-in (see verifyUser).
  if (!initData && user.id === PREVIEW_PLAYER_ID
    && process.env["NODE_ENV"] !== "production"
    && process.env["FIGGO_ALLOW_PREVIEW_PLAYER"] === "1") return { role: "owner", tg: user.id };
  const sb = await db();
  const { data } = await sb.from("nrg_admins").select("role").eq("tg_id", user.id).maybeSingle();
  return { role: data ? "tasks" : null, tg: user.id };
}
async function need(initData: string, min: "owner" | "tasks") {
  const me = await whoAmI(initData);
  if (!me.role || (min === "owner" && me.role !== "owner")) throw new Error("مش مسموح");
  return me;
}

export const adminMe = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => ({ role: (await whoAmI(data.initData)).role, version: APP_VERSION }));

export const adminStats = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    await need(data.initData, "owner");
    const sb = await db();
    const day = new Date(Date.now() - 86_400_000).toISOString();
    const c = (q: any) => q.then((r: any) => r.count ?? 0);
    const [users, users24, verified, withdrawals, pays] = await Promise.all([
      c(sb.from("nrg_users").select("tg_id", { count: "exact", head: true })),
      c(sb.from("nrg_users").select("tg_id", { count: "exact", head: true }).gte("created_at", day)),
      c(sb.from("nrg_users").select("tg_id", { count: "exact", head: true }).eq("verified", true)),
      c(sb.from("nrg_withdrawals").select("id", { count: "exact", head: true })),
      sb.from("nrg_payments").select("memo,tg_id,kind,ref,amount,created_at").order("created_at", { ascending: false }).limit(10000),
    ]);
    const list = (pays.data ?? []).filter((p: any) => p.kind !== "N"); // kind N = broadcast claim markers
    // Rewards are stored as negative amounts; purchases positive. "NOT paid"
    // is the reward total, not the net of both.
    const not = list.reduce((a: number, p: any) => a + Math.max(0, -Number(p.amount)), 0);
    const gram24 = list.filter((p: any) => p.created_at >= day).reduce((a: number, p: any) => a + Math.max(0, -Number(p.amount)), 0);
    const { data: admins } = await sb.from("nrg_admins").select("tg_id,username");
    const [outs, ledger, adsAll, ads24] = await Promise.all([
      sb.from("nrg_withdrawals").select("amount,status").limit(10000),
      (sb as any).from("nrg_profit_ledger").select("source,amount_gram").limit(10000),
      (sb as any).from("nrg_ad_views").select("id", { count: "exact", head: true }).eq("clicked", true),
      (sb as any).from("nrg_ad_views").select("id", { count: "exact", head: true }).eq("clicked", true).gte("created_at", day),
    ]);
    const profit = profitSummary(list, outs.data ?? [], ledger.data ?? [], adsAll.count ?? 0, ads24.count ?? 0, day);
    return { users, users24, verified, withdrawals, payments: list.length, not, gram24, recent: list.slice(0, 20), admins: admins ?? [], profit };
  });

export const adminTasks = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    await need(data.initData, "tasks");
    const sb = await db();
    const { data: rows } = await sb.from("nrg_tasks").select("id,title,url,chat_id,active,expires_at").order("sort");
    return rows ?? [];
  });

type TaskIn = { id?: string; title: string; url: string; chat_id?: string | null; active: boolean };
export const adminSaveTask = createServerFn({ method: "POST" }).inputValidator((i: Input & { task: TaskIn }) => i)
  .handler(async ({ data }) => {
    const me = await need(data.initData, "tasks");
    const t = data.task;
    const title = String(t.title ?? "").trim().slice(0, 80);
    const url = String(t.url ?? "").trim();
    if (title.length < 2 || !/^https:\/\/\S+$/.test(url)) throw new Error("اكتب اسم ورابط صح");
    // Task reward is a flat TASK_REWARD_NOT for every task; reward_energy is legacy.
    const chatId = t.chat_id?.trim() || null;
    if (chatId && !/^@[A-Za-z0-9_]{4,}$/.test(chatId)) throw new Error("chat_id لازم يكون @username");
    const row = { title, url, chat_id: chatId, active: !!t.active };
    const sb = await db();
    let wasActive = false;
    if (t.id) {
      const { data: cur } = await sb.from("nrg_tasks").select("active").eq("id", t.id).maybeSingle();
      wasActive = !!cur?.active;
    }
    if (t.id && me.role !== "owner") {
      // Editing a task's URL/chat would make it claimable again by
      // everyone (new URL = new reward); task admins may only retitle
      // or deactivate. Owners keep full edit.
      const { data: existing } = await sb.from("nrg_tasks").select("url,chat_id").eq("id", t.id).maybeSingle();
      if (!existing) throw new Error("المهمة مش موجودة");
      if (existing.url !== url || (existing.chat_id ?? null) !== chatId)
        throw new Error("مش مسموح تغيير رابط المهمة");
    }
    if (row.active && !wasActive) { // task admins can't flood paid tasks
      const { count } = await sb.from("nrg_tasks").select("id", { count: "exact", head: true }).eq("active", true);
      if ((count ?? 0) >= 50) throw new Error("وصلنا لحد المهام النشطة");
    }
    const r = t.id ? await sb.from("nrg_tasks").update(row).eq("id", t.id) : await sb.from("nrg_tasks").insert({ ...row, sort: 50 });
    if (r.error) throw new Error(r.error.message);
    return { ok: true };
  });

export const adminDeleteTask = createServerFn({ method: "POST" }).inputValidator((i: Input & { id: string }) => i)
  .handler(async ({ data }) => {
    await need(data.initData, "tasks");
    const sb = await db();
    // Soft-delete only: hard-deleting wiped nrg_task_claims, so a
    // delete+recreate cycle let every user claim the reward again.
    const r = await sb.from("nrg_tasks").update({ active: false }).eq("id", data.id);
    if (r.error) throw new Error(r.error.message);
    return { ok: true };
  });

/** Owners add/remove task admins by Telegram username (the person must have opened the app once). */
export const adminSetTaskAdmin = createServerFn({ method: "POST" }).inputValidator((i: Input & { username: string; remove?: boolean }) => i)
  .handler(async ({ data }) => {
    await need(data.initData, "owner");
    const name = String(data.username ?? "").replace(/^@/, "").trim();
    const sb = await db();
    const { data: u } = await sb.from("nrg_users").select("tg_id,username").ilike("username", name).maybeSingle();
    if (!u) throw new Error("المستخدم ده لازم يفتح التطبيق الأول");
    const r = data.remove ? await sb.from("nrg_admins").delete().eq("tg_id", u.tg_id)
      : await sb.from("nrg_admins").upsert({ tg_id: u.tg_id, username: u.username, role: "tasks" });
    if (r.error) throw new Error(r.error.message);
    return { ok: true };
  });

/** Payout pool + pending withdrawal queue (owners approve/reject real payouts). */
export const adminPool = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    await need(data.initData, "owner");
    const sb = await db();
    // Persist the owner/admin hold marker on pre-existing pending
    // above-ceiling (> 360 NOT) rows
    // so they are unmistakable in the queue below (never sends anything).
    const { data: heldRows } = await (sb.from("nrg_withdrawals") as any)
      .select("id,amount,risk_reasons,review_verdict,payout_error")
      .eq("coin", "not").eq("status", "pending").gt("amount", AUTO_WITHDRAWAL_MAX_NOT).limit(50);
    for (const w of heldRows ?? []) if (isAdminReviewWithdrawal(Number(w.amount))) await markAdminReviewHold(sb, w);
    const pool = await loadPool(sb);
    let { data: pending, error } = await (sb.from("nrg_withdrawals") as any)
      .select("id,tg_id,coin,amount,address,created_at,risk_score,risk_reasons,review_verdict,payout_error")
      .in("status", ["pending", "processing"]).order("created_at");
    if (error) { // payout_error column not migrated yet
      ({ data: pending } = await (sb.from("nrg_withdrawals") as any)
        .select("id,tg_id,coin,amount,address,created_at,risk_score,risk_reasons,review_verdict")
        .in("status", ["pending", "processing"]).order("created_at"));
    }
    const [{ data: balances }, { data: outs }] = await Promise.all([
      sb.from("nrg_users").select("gram"),
      sb.from("nrg_withdrawals").select("amount").in("status", ["pending", "processing"]).eq("coin", "not"),
    ]);
    const liabilities = liabilitiesState(
      (balances ?? []).reduce((a: number, r: any) => a + Number(r.gram), 0),
      (outs ?? []).reduce((a: number, r: any) => a + Number(r.amount), 0),
      pool.poolTotal, pool.paidOut);
    return { pool, pending: pending ?? [], liabilities, withdrawalsChannel: process.env["WITHDRAWALS_CHANNEL_ID"] || "@teslaiio" };
  });

/** Owners log ad-network revenue (or any off-chain profit) into the ledger. */
export const adminAddProfit = createServerFn({ method: "POST" }).inputValidator((i: Input & { amount: number; source?: string }) => i)
  .handler(async ({ data }) => {
    await need(data.initData, "owner");
    const amount = Number(data.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) throw new Error("مبلغ غير صالح");
    const sb = await db();
    await recordProfit(sb, (data.source ?? "ads").slice(0, 40) || "ads", amount, null);
    return { ok: true, pool: await loadPool(sb) };
  });

/** Approve (paid) or reject (refunds the balance) a pending payout. */
export const adminPayoutDecision = createServerFn({ method: "POST" }).inputValidator((i: Input & { id: string; paid: boolean }) => i)
  .handler(async ({ data }) => {
    await need(data.initData, "owner");
    const sb = await db();
    const { data: w } = await sb.from("nrg_withdrawals").select("*").eq("id", data.id).eq("status", "pending").maybeSingle();
    if (!w) throw new Error("الطلب ده اتعالج قبل كده");
    const { data: claimed } = await sb.from("nrg_withdrawals")
      .update({ status: data.paid ? "paid" : "rejected" }).eq("id", data.id).eq("status", "pending").select("id");
    if (!claimed?.length) throw new Error("الطلب ده اتعالج قبل كده");
    if (!data.paid) {
      // Balance column is `gram` (legacy schema); w.coin ("not") is not a column.
      for (let attempt = 0; attempt < 4; attempt++) {
        const { data: u } = await sb.from("nrg_users").select("gram").eq("tg_id", w.tg_id).maybeSingle();
        if (!u) break;
        const { data: done } = await sb.from("nrg_users")
          .update({ gram: round(Number(u.gram) + Number(w.amount)) })
          .eq("tg_id", w.tg_id).eq("gram", u.gram).select("tg_id");
        if (done?.length) break;
      }
    }
    return { ok: true };
  });

/** Owner approve/send: the ONLY path that sends an above-ceiling
    (> 360 NOT) withdrawal, as an explicit reviewed action in /101
    (ownerOverride). Also retries in-ceiling rows. No pool/cap/reserve
    gate — wallet balance only; failure lands in payout_error. */
export const adminRetryPayout = createServerFn({ method: "POST" }).inputValidator((i: Input & { id: string }) => i)
  .handler(async ({ data }) => {
    await need(data.initData, "owner");
    const sb = await db();
    const { data: w } = await (sb.from("nrg_withdrawals") as any).select("*").eq("id", data.id).maybeSingle();
    if (!w || (w.status !== "pending" && w.status !== "processing")) throw new Error("الطلب ده اتعالج قبل كده");
    if (w.status === "processing" && !(await recoverStuckPayout(sb, w))) throw new Error("الإرسال شغال دلوقتي، استنى شوية");
    const r = await tryAutoPayout(sb, w, { ownerOverride: true });
    if (r.skipped) throw new Error(r.skipped);
    return { paid: r.paid };
  });

/** Owner test post to the withdrawals proof channel (the withdrawals channel;
    bot must be a channel admin). Surfaces Telegram's exact refusal. */
export const adminTestChannelPost = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    await need(data.initData, "owner");
    const { postToWithdrawalsChannel, withdrawalsChannelHealth } = await import("./withdrawal-channel.server");
    const health = await withdrawalsChannelHealth();
    const r = await postToWithdrawalsChannel(withdrawalProofTestText());
    if (!r.ok) throw new Error(`Telegram refused to post: ${r.error} (health: ${JSON.stringify(health)})`);
    return { ok: true, messageId: r.messageId ?? null, health };
  });

/** Owner one-tap profit post to the community channel from /101 (no key). */
export const adminProfitPost = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    await need(data.initData, "owner");
    const { postProfitCommunity } = await import("./profit-post.server");
    const r = await postProfitCommunity();
    if (!r.ok) throw new Error(`Telegram refused to post: ${r.error ?? "unknown"}`);
    return { ok: true, channel: r.channel, messageId: r.messageId };
  });

/** Owner one-tap Frost broadcast chunk from /101 (no key). Claim-first
 *  markers make re-taps idempotent: nobody is messaged twice. Tap again
 *  while remaining > 0; when done, further taps send nothing. */
export const adminFrostBroadcast = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    await need(data.initData, "owner");
    const sb = await db();
    const { sendFrostBroadcastChunk } = await import("./frost-broadcast.server");
    return sendFrostBroadcastChunk(sb);
  });

/** 100 GRAM referral contest (owner only): contest, board, anti-fraud
 *  exclusions, winners and the OWNER-FUNDED 100 GRAM liability. Loading
 *  after the window freezes winners as pending approval; it never pays. */
export const adminReferralContest = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    await need(data.initData, "owner");
    const sb = await db();
    const { adminReferralContestState } = await import("./referral-contest.server");
    return adminReferralContestState(sb, OWNER_TG_IDS);
  });

/** Owner approval of the finalized winners (or of a no-winner result).
 *  Approval sends nothing: fund the shared payout wallet with the GRAM,
 *  then pay each winner explicitly below. */
export const adminApproveReferralContest = createServerFn({ method: "POST" }).inputValidator((i: Input) => i)
  .handler(async ({ data }) => {
    const me = await need(data.initData, "owner");
    const sb = await db();
    const { approveReferralContest } = await import("./referral-contest.server");
    return approveReferralContest(sb, me.tg, OWNER_TG_IDS);
  });

/** Explicit owner pay tap for ONE approved winner. Refuses while the
 *  shared payout wallet does not hold amount + reserve in native GRAM. */
export const adminPayReferralContestWinner = createServerFn({ method: "POST" })
  .inputValidator((i: Input & { winnerId: string }) => i)
  .handler(async ({ data }) => {
    const me = await need(data.initData, "owner");
    const sb = await db();
    const { payReferralContestWinner } = await import("./referral-contest.server");
    return payReferralContestWinner(sb, String(data.winnerId), me.tg);
  });
