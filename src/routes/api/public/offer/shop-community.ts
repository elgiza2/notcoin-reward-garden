// Keyed community post for shop offers. POST header x-retry-key: PAYOUT_RETRY_KEY
import { createFileRoute } from "@tanstack/react-router";
import { plainButton, tgButton } from "@/lib/tg-buttons";
import { SHOP_OFFER_TEXT } from "@/lib/shop-offer";
export const Route = createFileRoute("/api/public/offer/shop-community")({
  server: { handlers: { POST: async ({ request }) => {
    const envKey = process.env["PAYOUT_RETRY_KEY"];
    if (!envKey || request.headers.get("x-retry-key") !== envKey) return new Response("Unauthorized", { status: 401 });
    const token = process.env["NRG_BOT_TOKEN"]?.trim();
    const chat = process.env["COMMUNITY_CHANNEL_ID"] || "@adeyiio";
    if (!token || !chat) return Response.json({ ok: false, error: "bot token or COMMUNITY_CHANNEL_ID missing" });
    const origin = new URL(request.url).origin;
    const button = tgButton("[Open FIGGO Mine #g]", { url: "https://t.me/micaxabot?startapp=home" });
    // Upload bytes ourselves (Telegram URL fetch failed right after publish in Bo).
    const img = await fetch(`${origin}/shop-offer.jpg?v=${Date.now()}`).catch(() => null);
    const send = async (markup: unknown) => {
      if (img?.ok) {
        const fd = new FormData();
        fd.set("chat_id", chat); fd.set("caption", SHOP_OFFER_TEXT); fd.set("parse_mode", "HTML");
        fd.set("reply_markup", JSON.stringify(markup));
        fd.set("photo", new Blob([await img.clone().arrayBuffer()], { type: "image/jpeg" }), "shop-offer.jpg");
        const r = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: "POST", body: fd, signal: AbortSignal.timeout(20_000) });
        const j = (await r.json().catch(() => ({}))) as any;
        return { ok: r.ok && !!j.ok, messageId: j.result?.message_id ?? null, error: j.description ?? null };
      }
      const r = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chat, photo: `${origin}/shop-offer.jpg`, caption: SHOP_OFFER_TEXT, parse_mode: "HTML", reply_markup: markup }), signal: AbortSignal.timeout(15_000) });
      const j = (await r.json().catch(() => ({}))) as any;
      return { ok: r.ok && !!j.ok, messageId: j.result?.message_id ?? null, error: j.description ?? null };
    };
    let r = await send({ inline_keyboard: [[button]] });
    if (!r.ok) r = await send({ inline_keyboard: [[plainButton(button)]] });
    return Response.json({ ok: r.ok, channel: chat, messageId: r.messageId, error: r.error });
  } } },
});
