// Keyed first community post (Hamza 2026-12-15: «يلا انشر ف الكومينتي
// اول منشور»): posts Day 1 from COMMUNITY-POSTS-30.md to the community channel —
// image community-images/post-01.jpg (served as /garden-start.jpg),
// exact English-primary caption, #p blue markdown button opening the app
// via startapp, no emoji, no bot username in the text.
//   POST /api/public/community/first   header: x-retry-key: PAYOUT_RETRY_KEY
import { createFileRoute } from "@tanstack/react-router";
import { plainButton, tgButton } from "@/lib/tg-buttons";

const CAPTION = [
  "<b>Welcome to FIGGO Mine</b>",
  "Mine GRAM right inside Telegram: open blind boxes, pull vinyl figures, merge duplicates and complete sets — free from the start, and withdraw with no fees.",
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
        const origin = new URL(request.url).origin;
        const button = tgButton("[Start mining #p]", { url: "https://t.me/tuoisbot?startapp=home" });
        const send = async (markup: unknown) => {
          const r = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: process.env["COMMUNITY_CHANNEL_ID"] || "",
              photo: `${origin}/garden-start.jpg`,
              caption: CAPTION, parse_mode: "HTML", reply_markup: markup,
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
