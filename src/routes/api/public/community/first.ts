// Keyed welcome community post: English only (Hamza 2026-12-16: no Arabic
// text in the post), app-design poster /community-welcome.jpg (flood pink +
// yellow, figures, giant white italic word, logo), bold headline, spaced,
// no emoji, no bot username in the text, coloured markdown button.
// Repost: POST again; pass ?delete=<oldMessageId> to delete the old post first.
//   POST /api/public/community/first?delete=164   header: x-retry-key
import { createFileRoute } from "@tanstack/react-router";
import { plainButton, tgButton } from "@/lib/tg-buttons";

const CAPTION = [
  "<b>Welcome to FIGGO Mine</b>",
  "",
  "Mine NOT right inside Telegram.",
  "",
  "Collect figures, open NOT boxes, watch ads, invite friends and join the 14-day contests.",
  "",
  "Start earning free. No verification fee, no withdrawal fee.",
  "",
  "Start mining with the button below",
].join("\n");

export const Route = createFileRoute("/api/public/community/first")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const envKey = process.env["PAYOUT_RETRY_KEY"];
        const given = request.headers.get("x-retry-key") ?? "";
        if (!envKey || given.length !== envKey.length || given !== envKey)
          return new Response("Unauthorized", { status: 401 });
        const token = process.env["NRG_BOT_TOKEN"];
        if (!token) return Response.json({ ok: false, error: "NRG_BOT_TOKEN secret missing" }, { status: 500 });
        const url = new URL(request.url);
        const origin = url.origin;
        const chat = process.env["COMMUNITY_CHANNEL_ID"] || "@adeyiio";

        // Delete the old welcome post when asked (bot is admin in the channel).
        let deleted: boolean | null = null;
        let deleteError: string | null = null;
        const deleteId = Number(url.searchParams.get("delete") ?? "");
        if (Number.isInteger(deleteId) && deleteId > 0) {
          try {
            const r = await fetch(`https://api.telegram.org/bot${token}/deleteMessage`, {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: chat, message_id: deleteId }),
              signal: AbortSignal.timeout(15_000),
            });
            const j = (await r.json().catch(() => ({}))) as any;
            deleted = !!(r.ok && j.ok);
            deleteError = deleted ? null : (j.description ?? `HTTP ${r.status}`);
          } catch (e) { deleted = false; deleteError = String(e); }
        }

        const button = tgButton("[Start mining #g]", { url: "https://t.me/micaxabot?startapp=home" });
        // Multipart upload of the fresh poster (avoids Telegram/CDN caching the old image).
        const send = async (markup: unknown) => {
          try {
            const img = await fetch(`${origin}/community-welcome.jpg?v=${Date.now()}`, { signal: AbortSignal.timeout(15_000) });
            if (!img.ok) throw new Error(`image HTTP ${img.status}`);
            const fd = new FormData();
            fd.set("chat_id", chat);
            fd.set("caption", CAPTION);
            fd.set("parse_mode", "HTML");
            fd.set("reply_markup", JSON.stringify(markup));
            fd.set("photo", new Blob([await img.arrayBuffer()], { type: "image/jpeg" }), "community-welcome.jpg");
            const r = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
              method: "POST", body: fd, signal: AbortSignal.timeout(20_000),
            });
            const j = (await r.json().catch(() => ({}))) as any;
            return { ok: r.ok && !!j.ok, messageId: j.result?.message_id ?? null, error: j.description ?? null };
          } catch (e) {
            return { ok: false, messageId: null, error: String(e) };
          }
        };
        let r = await send({ inline_keyboard: [[button]] });
        if (!r.ok) r = await send({ inline_keyboard: [[plainButton(button)]] });
        return Response.json({ ok: r.ok, channel: chat, messageId: r.messageId, error: r.error, deleted, deleteError });
      },
    },
  },
});
