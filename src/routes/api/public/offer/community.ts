// Keyed community post of the 7-day referral offer to the community channel with the
// clean offer image (public/offer.jpg), spaced caption, green button.
//   POST /api/public/offer/community   header: x-retry-key: PAYOUT_RETRY_KEY
import { createFileRoute } from "@tanstack/react-router";
import { plainButton, tgButton } from "@/lib/tg-buttons";
import { OFFER_BUTTON, OFFER_TEXT, OFFER_URL, offerKeyOk } from "@/lib/offer";

export const Route = createFileRoute("/api/public/offer/community")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!offerKeyOk(request)) return new Response("Unauthorized", { status: 401 });
        const token = process.env["NRG_BOT_TOKEN"];
        if (!token) return Response.json({ ok: false, error: "NRG_BOT_TOKEN secret missing" }, { status: 500 });
        const origin = new URL(request.url).origin;
        const button = tgButton(OFFER_BUTTON, { url: OFFER_URL });
        const send = async (markup: unknown) => {
          const r = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: process.env["COMMUNITY_CHANNEL_ID"] || "", photo: `${origin}/offer.jpg`,
              caption: OFFER_TEXT, parse_mode: "HTML", reply_markup: markup,
            }),
            signal: AbortSignal.timeout(15_000),
          });
          const j = (await r.json().catch(() => ({}))) as any;
          return { ok: r.ok && !!j.ok, messageId: j.result?.message_id ?? null, error: j.description ?? null };
        };
        let r = await send({ inline_keyboard: [[button]] });
        if (!r.ok) r = await send({ inline_keyboard: [[plainButton(button)]] });
        return Response.json({ ok: r.ok, channel: process.env["COMMUNITY_CHANNEL_ID"] || null, messageId: r.messageId, error: r.error });
      },
    },
  },
});
