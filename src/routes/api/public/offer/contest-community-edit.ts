// Keyed edit of already-posted contest poster captions to the current
// caption (English only, no country/timezone mention).
//   POST /api/public/offer/contest-community-edit (defaults @adeyiio 166, @teslaiio 169;
//   override with ?adeyiio=<messageId>&teslaiio=<messageId>)
//   header: x-retry-key: PAYOUT_RETRY_KEY
// Message IDs come from the contest-community response. Idempotent:
// "message is not modified" counts as ok.
import { createFileRoute } from "@tanstack/react-router";
import { plainButton, tgButton } from "@/lib/tg-buttons";
import { CONTEST_BUTTON, CONTEST_CAPTION, CONTEST_URL, offerKeyOk } from "@/lib/contest-offer";

type EditResult = { channel: string; messageId: number; ok: boolean; error: string | null };

export const Route = createFileRoute("/api/public/offer/contest-community-edit")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!offerKeyOk(request)) return new Response("Unauthorized", { status: 401 });
        const token = process.env["NRG_BOT_TOKEN"]?.trim();
        if (!token) return Response.json({ ok: false, error: "NRG_BOT_TOKEN missing" }, { status: 500 });

        const q = new URL(request.url).searchParams;
        const targets = [
          { channel: process.env["COMMUNITY_CHANNEL_ID"] || "@adeyiio", messageId: Number(q.get("adeyiio") ?? q.get("community") ?? 166) },
          { channel: process.env["WITHDRAWALS_CHANNEL_ID"] || "@teslaiio", messageId: Number(q.get("teslaiio") ?? q.get("withdrawals") ?? 169) },
        ].filter((t) => Number.isInteger(t.messageId) && t.messageId > 0);
        if (!targets.length)
          return Response.json(
            { ok: false, error: "Pass message IDs: ?adeyiio=<id>&teslaiio=<id>" },
            { status: 400 },
          );

        const button = tgButton(CONTEST_BUTTON, { url: CONTEST_URL });
        const edit = async (channel: string, messageId: number, markup: unknown) => {
          const r = await fetch(`https://api.telegram.org/bot${token}/editMessageCaption`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: channel,
              message_id: messageId,
              caption: CONTEST_CAPTION,
              parse_mode: "HTML",
              reply_markup: markup,
            }),
            signal: AbortSignal.timeout(15_000),
          });
          const j = (await r.json().catch(() => ({}))) as any;
          const error: string | null = j.description ?? null;
          const notModified = !!error && /message is not modified/i.test(error);
          return { ok: (r.ok && !!j.ok) || notModified, error: notModified ? null : error };
        };

        const results: EditResult[] = [];
        for (const t of targets) {
          try {
            let r = await edit(t.channel, t.messageId, { inline_keyboard: [[button]] });
            if (!r.ok) r = await edit(t.channel, t.messageId, { inline_keyboard: [[plainButton(button)]] });
            results.push({ channel: t.channel, messageId: t.messageId, ok: r.ok, error: r.error });
          } catch (e) {
            results.push({
              channel: t.channel,
              messageId: t.messageId,
              ok: false,
              error: e instanceof Error ? e.message : "editMessageCaption failed",
            });
          }
        }
        return Response.json({ ok: results.every((r) => r.ok), results });
      },
    },
  },
});
