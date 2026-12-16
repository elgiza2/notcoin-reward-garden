// Telegram webhook for @tuoisbot: answers /start with the FIGGO Mine welcome and records invites.
import { APP_NAME, APP_VERSION } from "@/lib/zro-brand";
import { plainButton, tgButton, type TgButton } from "@/lib/tg-buttons";

/** Owner tg_ids get an extra admin button in /start (mirrors OWNER_TG_IDS). */
const OWNER_TG_IDS = [6657246146];
import { createFileRoute } from "@tanstack/react-router";

const SITE = "https://notcoin-reward-garden.lovable.app";
const APP_URL = SITE;
const E = { gem: "5449699825106829662", rocket: "5451622273943358160", wallet: "5449659783126730639", star: "5429523378715254219" };
const em = (id: string, fb: string) => `<tg-emoji emoji-id="${id}">${fb}</tg-emoji>`;

async function webhookSecret(token: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`nrg-webhook:${token}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// English only: there is no in-bot language selector, so the welcome/buttons
// never switch to Arabic (or ru/fa) from the Telegram language_code.
const COPY = { hi: "Welcome", you: "friend", l1: "Open blind boxes and pull vinyl figures", l2: "Merge duplicates, complete sets, multiply mining", l3: "Your figures mine NOT — withdraw with no fees", play: "Open a box", invite: "Invite friends", admin: "Admin panel" };

function welcome(name: string, fancy: boolean, tg: number) {
  const c = COPY;
  const e = (k: keyof typeof E, fb: string) => (fancy ? em(E[k], fb) : fb);
  const text =
    `${e("gem", "🧸")} <b>${c.hi} ${name || c.you} — ${APP_NAME}</b>\n\n` +
    `${e("rocket", "🎁")} <b>${c.l1}</b>\n\n` +
    `${e("star", "🧩")} <b>${c.l2}</b>\n` +
    `${e("wallet", "⛏️")} <b>${c.l3}</b> 💰`;
  const share = `https://t.me/share/url?url=${encodeURIComponent(`https://t.me/tuoisbot?startapp=ref_${tg}`)}`;
  const defs: TgButton[][] = [
    [tgButton(`[${c.play} #g]`, { web_app: { url: APP_URL } }, E.rocket)],
    [tgButton(`[${c.invite} #p]`, { url: share }, E.gem)],
  ];
  if (OWNER_TG_IDS.includes(tg)) defs.push([tgButton(`[${c.admin} #p]`, { web_app: { url: `${SITE}/101` } }, E.star)]);
  const rows = fancy ? defs : defs.map((row) => row.map(plainButton));
  const reply_markup = { inline_keyboard: rows };
  return { text, reply_markup };
}

const esc = (s: string) => s.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!);

export const Route = createFileRoute("/api/public/zro/bot")({
  server: {
    handlers: {
      // Deploy health check: confirms the live build + that secrets exist (never values).
      GET: async () => {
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
        return Response.json({
          ok: true, app: APP_NAME, version: APP_VERSION, db: dbCheck,
          botToken: !!process.env["NRG_BOT_TOKEN"], payoutWallet: !!process.env["PAYOUT_WALLET_MNEMONIC"],
          payout, channel,
        });
      },
      POST: async ({ request }) => {
        const token = process.env["NRG_BOT_TOKEN"];
        if (!token) return new Response("not configured", { status: 500 });
        if (request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== (await webhookSecret(token))) {
          return new Response("Unauthorized", { status: 401 });
        }
        const update = (await request.json()) as any;
        const msg = update?.message;
        const text: string = msg?.text ?? "";
        if (!msg?.chat?.id || !text.startsWith("/start")) return Response.json({ ok: true });
        const from = msg.from ?? {};
        const arg = text.split(" ")[1] ?? "";
        const ref = /^ref_?\d+$/.test(arg) ? Number(arg.replace(/\D/g, "")) : null;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: exists } = await supabaseAdmin.from("nrg_users").select("tg_id").eq("tg_id", from.id).maybeSingle();
        if (!exists) {
          const refBy = ref && ref !== from.id ? ref : null;
          const ins = await supabaseAdmin.from("nrg_users").insert({
            tg_id: from.id, username: from.username ?? null, first_name: from.first_name ?? null, ref_by: refBy,
          });
          // Invite reward is paid server-side only when the invitee actually
          // pays activation (zroPayConfirm) — fake signups earn nothing.
          void ins;
        }

        const send = (fancy: boolean) => {
          const w = welcome(esc(from.first_name ?? ""), fancy, from.id);
          return fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: msg.chat.id, parse_mode: "HTML", photo: `${SITE}/garden-start.jpg`, caption: w.text, reply_markup: w.reply_markup }),
          });
        };
        const r = await send(true);
        // Custom emoji or coloured buttons can be refused for some bots; fall back to plain.
        if (!r.ok) {
          console.error("not miner bot fancy send failed", r.status, await r.text());
          const r2 = await send(false);
          if (!r2.ok) console.error("not miner bot plain send failed", r2.status, await r2.text());
        }
        return Response.json({ ok: true });
      },
    },
  },
});
