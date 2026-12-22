// Telegram webhook for @micaxabot: answers /start with the FIGGO Mine welcome and records invites.
import { APP_NAME, APP_VERSION, BOT_USERNAME, SITE_URL } from "@/lib/zro-brand";
import { plainButton, tgButton, type TgButton } from "@/lib/tg-buttons";

/** Owner tg_ids get an extra admin button in /start (mirrors OWNER_TG_IDS). */
const OWNER_TG_IDS = [6657246146];
import { createFileRoute } from "@tanstack/react-router";

const SITE = SITE_URL;
const APP_URL = SITE;
const E = { gem: "5449699825106829662", rocket: "5451622273943358160", wallet: "5449659783126730639", star: "5429523378715254219" };
const em = (id: string, fb: string) => `<tg-emoji emoji-id="${id}">${fb}</tg-emoji>`;

/** Keyed diagnostics/actions on GET health: same key as payout retry. */
async function healthKeyOk(request: Request): Promise<boolean> {
  const given = request.headers.get("x-retry-key") ?? "";
  const envKey = process.env["PAYOUT_RETRY_KEY"];
  if (envKey && given.length === envKey.length && given === envKey) return true;
  const token = process.env["NRG_BOT_TOKEN"]?.trim();
  if (!token || !given) return false;
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`nrg-payout-retry:${token}`));
  const expected = [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
  let diff = expected.length ^ given.length;
  for (let i = 0; i < Math.max(expected.length, given.length); i++)
    diff |= (expected.charCodeAt(i) || 0) ^ (given.charCodeAt(i) || 0);
  return diff === 0;
}

async function webhookSecret(token: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`nrg-webhook:${token}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// English only: there is no in-bot language selector, so the welcome/buttons
// never switch to Arabic (or ru/fa) from the Telegram language_code.
const COPY = { hi: "Welcome to", you: "friend", l1: "Open NOT boxes and win NOT coins", l2: "Buy figures with GRAM, complete sets, multiply mining", l3: "Your figures mine NOT — withdraw with no minimum and no withdrawal fees", l4: "Verify once with 0.05 GRAM to start earning.", play: "Play FIGGO Mine", invite: "Invite friends (+1 NOT)", community: "Community", withdrawals: "Withdrawals", admin: "Admin panel" };

function welcome(name: string, fancy: boolean, tg: number) {
  const c = COPY;
  const e = (k: keyof typeof E, fb: string) => (fancy ? em(E[k], fb) : fb);
  const text =
    `${e("gem", "🧸")} <b>${c.hi} ${APP_NAME}, ${name || c.you}!</b>\n\n` +
    `${e("rocket", "🎁")} <b>${c.l1}</b>\n` +
    `${e("star", "🧩")} <b>${c.l2}</b>\n` +
    `${e("wallet", "⛏️")} <b>${c.l3}</b> 💰\n\n${c.l4}\n\n` +
    `<b>Community:</b> <a href="https://t.me/adeyiio">@adeyiio</a>\n` +
    `<b>Withdrawals:</b> <a href="https://t.me/teslaiio">@teslaiio</a>`;
  const share = `https://t.me/share/url?url=${encodeURIComponent(`https://t.me/${BOT_USERNAME}?startapp=ref_${tg}`)}&text=${encodeURIComponent("Collect vinyl figures and mine NOT with me in FIGGO Mine!")}`;
  const defs: TgButton[][] = [
    [tgButton(`[${c.play} #g]`, { web_app: { url: APP_URL } }, E.rocket)],
    [tgButton(`[${c.invite} #p]`, { url: share }, E.gem)],
    [tgButton(`[${c.community} #p]`, { url: "https://t.me/adeyiio" }, E.star), tgButton(`[${c.withdrawals} #g]`, { url: "https://t.me/teslaiio" }, E.wallet)],
  ];
  if (OWNER_TG_IDS.includes(tg)) defs.push([tgButton(`[${c.admin} #p]`, { web_app: { url: `${SITE}/101` } }, E.star)]);
  const rows = fancy ? defs : defs.map((row) => row.map(plainButton));
  const reply_markup = { inline_keyboard: rows };
  return { text, reply_markup };
}

const esc = (s: string) => s.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!);

// Health-trigger drain guard: one automatic in-ceiling drain at a time and
// at most one per 30s per instance, so health polling cannot hammer chain
// providers. The keyed payout-retry endpoint and wallet load also drain.
let healthDrainInFlight = false;
let lastHealthDrainAt = 0;

// Figure Skin Drop announcement auto-tick (Hamza 2026-12-19, like
// Bo/Chery): every health GET — no key needed — posts once to the
// community and sends the next deduped broadcast chunk for the current
// drop week, until figureSkinAnnouncement.done. Claim-first dedupe in
// announceFigureSkinDrop means nobody/post ever repeats; it sends
// nothing until figgo-figure-skin.sql is applied (claim fails first).
// Throttled + one-at-a-time per instance so health polling cannot
// burst Telegram; the keyed POST skin-announce stays as manual drive.
let skinAnnounceInFlight = false;
let lastSkinAnnounceAt = 0;
let skinAnnounceDoneWeek = "";
async function figureSkinAnnouncementTick(): Promise<Record<string, unknown>> {
  const { currentFigureSkin } = await import("@/lib/figure-skin");
  const { weekKey } = currentFigureSkin();
  if (skinAnnounceDoneWeek === weekKey)
    return { done: true, weekKey, alreadyDone: true };
  if (skinAnnounceInFlight)
    return { done: false, weekKey, skipped: "in-flight" };
  if (Date.now() - lastSkinAnnounceAt < 5_000)
    return { done: false, weekKey, skipped: "throttled", retryAfterSec: 5 };
  skinAnnounceInFlight = true;
  lastSkinAnnounceAt = Date.now();
  try {
    const { db } = await import("@/lib/zro.functions");
    const { announceFigureSkinDrop } = await import("@/lib/figure-skin-announce.server");
    const r = await announceFigureSkinDrop(await db());
    if (r.done) skinAnnounceDoneWeek = r.weekKey;
    return { ...r };
  } catch (e) {
    return { done: false, weekKey, error: e instanceof Error ? e.message : String(e) };
  } finally {
    skinAnnounceInFlight = false;
  }
}

// Referral contest auto-activation (Hamza approved all five): first
// health GET after publish+SQL activates exactly once (unique contest
// key + claim-first dedupe), then announcement chunks until done.
let referralContestInFlight=false,lastReferralContestAt=0,referralContestDone=false;
async function referralContestTick():Promise<Record<string,unknown>>{
 if(referralContestDone)return{done:true,alreadyDone:true};
 if(referralContestInFlight)return{done:false,skipped:"in-flight"};
 if(Date.now()-lastReferralContestAt<5_000)return{done:false,skipped:"throttled",retryAfterSec:5};
 referralContestInFlight=true;lastReferralContestAt=Date.now();
 try{const{db}=await import("@/lib/zro.functions");const{activateAndAnnounceReferralContest}=await import("@/lib/referral-contest.server");const r=await activateAndAnnounceReferralContest(await db(),Date.now(),"health-auto");if(r.done)referralContestDone=true;return{...r};}
 catch(e){return{done:false,error:e instanceof Error?e.message:String(e)};}
 finally{referralContestInFlight=false;}
}
export const Route = createFileRoute("/api/public/zro/bot")({
  server: {
    handlers: {
      // Deploy health check: confirms the live build + that secrets exist
      // (never values). It is also a payout trigger: pending withdrawals
      // in-ceiling (<= 360 NOT) rows drain here (pre-existing included);
      // above-ceiling rows are marked owner/admin-review holds and never
      // auto-send. And it is the
      // Frost video broadcast auto-tick (Hamza 2026-12-22, campaign
      // frost-video-2026-12-22, fresh dedupe ref/memo): the first keyed
      // health hit after publish starts the one-time Frost video blast
      // (private sendVideo, single [Open Frost #g] button, no channel
      // buttons/post), each eligible hit sends the next paced chunk
      // (claim-first dedupe, nobody twice), until frostBroadcast.done —
      // keep hitting until done:true.
      // The Figure Skin Drop announcement also auto-fires here on every
      // GET with NO key (Hamza 2026-12-19, like Bo/Chery): deduped
      // community post + broadcast chunk per hit until
      // figureSkinAnnouncement.done.
      GET: async ({ request }) => {
        // Prize-3000 private photo broadcast (Hamza 2026-12-20): next
        // batch of <=100 FIGGO users per hit, deduped + sealed; hit
        // again while prize3000Broadcast.remaining > 0. No channel post.
        let prize3000Broadcast: unknown = null;
        try {
          const { db } = await import("@/lib/zro.functions");
          const { sendPrize3000Tick } = await import("@/lib/prize-3000-broadcast.server");
          prize3000Broadcast = await sendPrize3000Tick(await db());
        } catch (e) {
          prize3000Broadcast = { done: false, error: e instanceof Error ? e.message : String(e) };
        }
        const figureSkinAnnouncement = await figureSkinAnnouncementTick();
        const referralContest = await referralContestTick();
        // Public health is minimal. The drain/broadcast triggers and
        // wallet/balance diagnostics require the retry key — they were
        // unauthenticated (anyone could force payout sends + read the
        // payout wallet balances/addresses). The skin announcement above
        // is the one no-key auto-tick: it can only ever send its own
        // deduped announcement, never payouts or diagnostics.
        if (!(await healthKeyOk(request)))
          return Response.json({ ok: true, app: APP_NAME, version: APP_VERSION, referralContest, prize3000Broadcast, figureSkinAnnouncement });
        let frostBroadcast: unknown = null;
        try {
          const { db } = await import("@/lib/zro.functions");
          const { runFrostAutoTick } = await import("@/lib/frost-broadcast.server");
          frostBroadcast = await runFrostAutoTick(await db());
        } catch (e) {
          frostBroadcast = { ok: false, sent: 0, remaining: null, done: false, error: e instanceof Error ? e.message : String(e) };
        }
        let payoutDrain: unknown = null;
        if (healthDrainInFlight || Date.now() - lastHealthDrainAt < 30_000) {
          payoutDrain = { skipped: "health drain cooldown/in-flight; use wallet load or keyed payout retry" };
        } else {
          healthDrainInFlight = true; lastHealthDrainAt = Date.now();
          try {
            const { db, drainPendingAutoPayouts } = await import("@/lib/zro.functions");
            payoutDrain = await drainPendingAutoPayouts(await db(), { limit: 10 });
          } catch (e) {
            payoutDrain = { error: e instanceof Error ? e.message : String(e) };
          } finally { healthDrainInFlight = false; }
        }
        let payout: unknown = null;
        if (process.env["PAYOUT_WALLET_MNEMONIC"]) {
          try {
            const { payoutWalletInfo } = await import("@/lib/payout.server");
            payout = await payoutWalletInfo();
          } catch (e) {
            payout = { error: e instanceof Error ? e.message : String(e) };
          }
        }
        let channel: unknown = null;
        try {
          const { withdrawalsChannelHealth } = await import("@/lib/withdrawal-channel.server");
          channel = await withdrawalsChannelHealth();
        } catch (e) { channel = { ok: false, error: e instanceof Error ? e.message : String(e) }; }
        let dbCheck: unknown = null;
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { error, count } = await supabaseAdmin.from("nrg_users").select("tg_id,gram", { count: "exact", head: true });
          dbCheck = error ? { ok: false, error: error.message } : { ok: true, users: count };
        } catch (e) { dbCheck = { ok: false, error: e instanceof Error ? e.message : String(e) }; }
        // Diagnostic: which bot does the configured token actually belong to?
        // id/username only, never the token. Expected @micaxabot = 9154363751;
        // a mismatch means NRG_BOT_TOKEN is another bot's token, which makes
        // every initData hash check fail with "invalid telegram data".
        let botId: number | null = null;
        let botUsername: string | null = null;
        const healthToken = process.env["NRG_BOT_TOKEN"]?.trim();
        if (healthToken) {
          try {
            const r = await fetch(`https://api.telegram.org/bot${healthToken}/getMe`, { signal: AbortSignal.timeout(5000) });
            const j = (await r.json()) as any;
            if (j?.ok) { botId = j.result?.id ?? null; botUsername = j.result?.username ?? null; }
          } catch { /* diagnostic only */ }
        }
        let pendingWithdrawals: number | null = null;
        let pendingAutoSend: number | null = null;
        let pendingAdminReview: number | null = null;
        let toncenterKey = false;
        try {
          const { toncenterKeyConfigured } = await import("@/lib/ton-chain");
          toncenterKey = toncenterKeyConfigured();
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const base = () => (supabaseAdmin.from("nrg_withdrawals") as any)
            .select("id", { count: "exact", head: true }).eq("coin", "not").eq("status", "pending");
          const [all, auto, review] = await Promise.all([
            base(), base().gt("amount", 0).lt("amount", 20), base().gte("amount", 20),
          ]);
          pendingWithdrawals = all.count ?? null;
          pendingAutoSend = auto.count ?? null;
          pendingAdminReview = review.count ?? null;
        } catch { /* diagnostic only */ }
        return Response.json({
          ok: true, app: APP_NAME, version: APP_VERSION, db: dbCheck,
          pendingWithdrawals, pendingAutoSend, pendingAdminReview, payoutDrain, frostBroadcast, prize3000Broadcast, figureSkinAnnouncement, referralContest,
          toncenterKeyConfigured: toncenterKey,
          botToken: !!process.env["NRG_BOT_TOKEN"], botId, botUsername,
          payoutWallet: !!process.env["PAYOUT_WALLET_MNEMONIC"],
          payout, channel,
        });
      },
      POST: async ({ request }) => {
        const token = process.env["NRG_BOT_TOKEN"];
        if (!token) return new Response("not configured", { status: 500 });
        {
          const given = request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
          const expected = await webhookSecret(token);
          let diff = expected.length ^ given.length;
          for (let i = 0; i < Math.max(expected.length, given.length); i++)
            diff |= (expected.charCodeAt(i) || 0) ^ (given.charCodeAt(i) || 0);
          if (diff !== 0) return new Response("Unauthorized", { status: 401 });
        }
        const update = (await request.json()) as any;
        const msg = update?.message;
        const text: string = msg?.text ?? "";
        if (!msg?.chat?.id || !msg.from?.id || !/^\/(start|help|play)(@\w+)?(\s|$)/.test(text)) return Response.json({ ok: true });
        const from = msg.from ?? {};
        const arg = text.split(" ")[1] ?? "";
        const ref = /^ref_?\d+$/.test(arg) ? Number(arg.replace(/\D/g, "")) : null;

        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: exists } = await supabaseAdmin.from("nrg_users").select("tg_id").eq("tg_id", from.id).maybeSingle();
          if (!exists) {
            const refBy = ref && ref !== from.id ? ref : null;
            await supabaseAdmin.from("nrg_users").insert({
              tg_id: from.id, username: from.username ?? null, first_name: from.first_name ?? null, ref_by: refBy,
            });
            // NO invite reward on join (emergency 2026-12-19): paying +1
            // NOT per bot /start made fake-account referral farming free.
            // The reward pays once, only when the invitee pays the 0.05
            // GRAM verification (zroPayConfirm kind V, ledger-claimed).
          }
        } catch (e) { console.error("figgo bot join record failed", e); }

        const send = (fancy: boolean) => {
          const w = welcome(esc(from.first_name ?? ""), fancy, from.id);
          return fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: msg.chat.id, parse_mode: "HTML", photo: `${SITE}/figgo-start.jpg?v=13`, caption: w.text, reply_markup: w.reply_markup }),
          });
        };
        const r = await send(true);
        // Custom emoji or coloured buttons can be refused for some bots; fall back to plain,
        // then to a text message so /start never answers with silence.
        if (!r.ok) {
          console.error("figgo bot fancy send failed", r.status, await r.text());
          const r2 = await send(false);
          if (!r2.ok) {
            console.error("figgo bot plain send failed", r2.status, await r2.text());
            const w = welcome(esc(from.first_name ?? ""), false, from.id);
            const r3 = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: msg.chat.id, parse_mode: "HTML", text: w.text, reply_markup: w.reply_markup }),
            });
            if (!r3.ok) console.error("figgo bot text send failed", r3.status, await r3.text());
          }
        }
        return Response.json({ ok: true });
      },
    },
  },
});
