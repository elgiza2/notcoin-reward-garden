// Keyed contest poster to @adeyiio + @teslaiio via bot sendPhoto.
// POST header: x-retry-key: PAYOUT_RETRY_KEY. Poster: /contest-not.jpg
import { createFileRoute } from "@tanstack/react-router";
import { plainButton, tgButton } from "@/lib/tg-buttons";
import { CONTEST_BUTTON, CONTEST_CAPTION, CONTEST_URL, offerKeyOk } from "@/lib/contest-offer";
export const Route = createFileRoute("/api/public/offer/contest-community")({
  server: { handlers: { POST: async ({ request }) => {
    if (!offerKeyOk(request)) return new Response("Unauthorized", { status: 401 });
    const token = process.env["NRG_BOT_TOKEN"]?.trim();
    if (!token) return Response.json({ ok: false, error: "NRG_BOT_TOKEN missing" });
    const channels = [
      process.env["COMMUNITY_CHANNEL_ID"] || "@adeyiio",
      process.env["WITHDRAWALS_CHANNEL_ID"] || "@teslaiio",
    ];
    const origin = new URL(request.url).origin;
    const button = tgButton(CONTEST_BUTTON, { url: CONTEST_URL });
    // Upload bytes ourselves (Telegram URL fetch failed right after publish in Bo).
    const img = await fetch(`${origin}/contest-not.jpg?v=${Date.now()}`).catch(() => null);
    const imgBytes = img?.ok ? await img.arrayBuffer() : null;
    const send = async (chat: string, markup: unknown) => {
      if (imgBytes) {
        const fd = new FormData();
        fd.set("chat_id", chat); fd.set("caption", CONTEST_CAPTION); fd.set("parse_mode", "HTML");
        fd.set("reply_markup", JSON.stringify(markup));
        fd.set("photo", new Blob([imgBytes], { type: "image/jpeg" }), "contest-not.jpg");
        const r = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: "POST", body: fd, signal: AbortSignal.timeout(20_000) });
        const j = (await r.json().catch(() => ({}))) as any;
        return { ok: r.ok && !!j.ok, messageId: j.result?.message_id ?? null, error: j.description ?? null };
      }
      const r = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chat, photo: `${origin}/contest-not.jpg`, caption: CONTEST_CAPTION, parse_mode: "HTML", reply_markup: markup }), signal: AbortSignal.timeout(15_000) });
      const j = (await r.json().catch(() => ({}))) as any;
      return { ok: r.ok && !!j.ok, messageId: j.result?.message_id ?? null, error: j.description ?? null };
    };
    const results = [];
    for (const chat of channels) {
      let r = await send(chat, { inline_keyboard: [[button]] });
      if (!r.ok) r = await send(chat, { inline_keyboard: [[plainButton(button)]] });
      results.push({ channel: chat, ...r });
    }
    return Response.json({ ok: results.every((r) => r.ok), results, upload: imgBytes ? "multipart" : "url" });
  } } },
});
