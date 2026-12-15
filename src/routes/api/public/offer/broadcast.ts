// Keyed broadcast of the 7-day referral offer to every nrg_users member.
//   POST /api/public/offer/broadcast   header: x-retry-key: PAYOUT_RETRY_KEY
import { createFileRoute } from "@tanstack/react-router";
import { plainButton, tgButton } from "@/lib/tg-buttons";
import { OFFER_BUTTON, OFFER_TEXT, OFFER_URL, offerKeyOk } from "@/lib/offer";

export const Route = createFileRoute("/api/public/offer/broadcast")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!offerKeyOk(request)) return new Response("Unauthorized", { status: 401 });
        const token = process.env["NRG_BOT_TOKEN"];
        if (!token) return Response.json({ ok: false, error: "NRG_BOT_TOKEN secret missing" }, { status: 500 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: users, error } = await (supabaseAdmin as any).from("nrg_users").select("tg_id");
        if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
        const button = tgButton(OFFER_BUTTON, { url: OFFER_URL });
        let sent = 0, failed = 0;
        for (const u of users ?? []) {
          const send = async (markup: unknown) => {
            const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: u.tg_id, text: OFFER_TEXT, parse_mode: "HTML", reply_markup: markup }),
              signal: AbortSignal.timeout(15_000),
            }).catch(() => null);
            const j = (await r?.json().catch(() => ({}))) as any;
            return !!(r?.ok && j?.ok);
          };
          let ok = await send({ inline_keyboard: [[button]] });
          if (!ok) ok = await send({ inline_keyboard: [[plainButton(button)]] });
          if (ok) sent++; else failed++;
          await new Promise((res) => setTimeout(res, 60));
        }
        return Response.json({ ok: true, total: users?.length ?? 0, sent, failed });
      },
    },
  },
});
