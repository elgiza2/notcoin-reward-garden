// Keyed broadcast to all users. POST header x-retry-key: PAYOUT_RETRY_KEY
import { createFileRoute } from "@tanstack/react-router";
import { plainButton, tgButton } from "@/lib/tg-buttons";
import { SHOP_OFFER_TEXT } from "@/lib/shop-offer";
export const Route = createFileRoute("/api/public/offer/shop-broadcast")({
  server: { handlers: { POST: async ({ request }) => {
    const envKey = process.env["PAYOUT_RETRY_KEY"];
    if (!envKey || request.headers.get("x-retry-key") !== envKey) return new Response("Unauthorized", { status: 401 });
    const token = process.env["NRG_BOT_TOKEN"]?.trim();
    if (!token) return Response.json({ ok: false, error: "NRG_BOT_TOKEN missing" });
    const { db } = await import("@/lib/zro.functions");
    const sb = await db();
    const { data } = await sb.from("nrg_users").select("tg_id");
    const ids = [...new Set((data ?? []).map((u: any) => Number(u.tg_id)).filter(Boolean))];
    const button = tgButton("[Open FIGGO Mine #g]", { url: "https://t.me/micaxabot?startapp=home" });
    let sent = 0, failed = 0;
    for (const id of ids) {
      const send = (markup: unknown) => fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: id, text: SHOP_OFFER_TEXT, parse_mode: "HTML", reply_markup: markup }), signal: AbortSignal.timeout(10_000) }).then((r) => r.ok).catch(() => false);
      let ok = await send({ inline_keyboard: [[button]] });
      if (!ok) ok = await send({ inline_keyboard: [[plainButton(button)]] });
      if (ok) sent++; else failed++;
      await new Promise((r) => setTimeout(r, 40));
    }
    return Response.json({ ok: true, total: ids.length, sent, failed });
  } } },
});
