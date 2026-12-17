// Keyed chunked contest broadcast. POST ?offset=&limit=
// header: x-retry-key: PAYOUT_RETRY_KEY. Walk nextOffset until done.
import { createFileRoute } from "@tanstack/react-router";
import { plainButton, tgButton } from "@/lib/tg-buttons";
import { CONTEST_BUTTON, CONTEST_TEXT, CONTEST_URL, broadcastChunkMeta, offerKeyOk, parseBroadcastChunk } from "@/lib/contest-offer";
export const Route = createFileRoute("/api/public/offer/contest-broadcast")({
  server: { handlers: { POST: async ({ request }) => {
    if (!offerKeyOk(request)) return new Response("Unauthorized", { status: 401 });
    const token = process.env["NRG_BOT_TOKEN"]?.trim();
    if (!token) return Response.json({ ok: false, error: "NRG_BOT_TOKEN missing" });
    const body = await request.json().catch(() => null);
    const { offset, limit } = parseBroadcastChunk(new URL(request.url).searchParams, body);
    const { db } = await import("@/lib/zro.functions");
    const sb = await db();
    const { data, count } = await sb.from("nrg_users").select("tg_id", { count: "exact" })
      .order("tg_id", { ascending: true }).range(offset, offset + limit - 1);
    const ids = [...new Set((data ?? []).map((u: any) => Number(u.tg_id)).filter(Boolean))];
    const total = count ?? ids.length;
    const button = tgButton(CONTEST_BUTTON, { url: CONTEST_URL });
    let sent = 0, failed = 0;
    for (const id of ids) {
      const send = (markup: unknown) => fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: id, text: CONTEST_TEXT, parse_mode: "HTML", reply_markup: markup }), signal: AbortSignal.timeout(10_000) }).then((r) => r.ok).catch(() => false);
      let ok = await send({ inline_keyboard: [[button]] });
      if (!ok) ok = await send({ inline_keyboard: [[plainButton(button)]] });
      if (ok) sent++; else failed++;
      await new Promise((r) => setTimeout(r, 40));
    }
    return Response.json({ ok: true, total, offset, limit, sent, failed, ...broadcastChunkMeta(total, offset, ids.length) });
  } } },
});
