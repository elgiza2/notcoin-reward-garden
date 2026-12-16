// Keyed one-shot Telegram bot setup for FIGGO Mine (@micaxabot): applies the
// bot name, description, short description, menu button, commands and the
// webhook (with its secret) through the Bot API, so the profile always
// matches the app branding without manual BotFather steps.
//   POST /api/public/zro/setup
//   header: x-retry-key: PAYOUT_RETRY_KEY secret, or
//           sha256("nrg-payout-retry:" + NRG_BOT_TOKEN) (same key as payout retry)
// Returns each Bot API call's ok/error; never returns the token.
import { createFileRoute } from "@tanstack/react-router";
import { APP_NAME, BOT_DESCRIPTION, BOT_MENU_TEXT, BOT_NAME, BOT_SHORT_DESCRIPTION, SITE_URL } from "@/lib/zro-brand";

async function sha256(text: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const Route = createFileRoute("/api/public/zro/setup")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = process.env["NRG_BOT_TOKEN"]?.trim();
        if (!token) return Response.json({ ok: false, error: "NRG_BOT_TOKEN secret missing" }, { status: 500 });
        const envKey = process.env["PAYOUT_RETRY_KEY"];
        const given = request.headers.get("x-retry-key") ?? "";
        const authorized =
          (!!envKey && given.length === envKey.length && given === envKey) ||
          given === (await sha256(`nrg-payout-retry:${token}`));
        if (!authorized) return new Response("Unauthorized", { status: 401 });

        const origin = new URL(request.url).origin || SITE_URL;
        const call = async (method: string, body: Record<string, unknown>) => {
          try {
            const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
              signal: AbortSignal.timeout(15_000),
            });
            const j = (await r.json().catch(() => ({}))) as { ok?: boolean; description?: string; result?: unknown };
            return { ok: r.ok && !!j.ok, error: j.ok ? null : (j.description ?? `HTTP ${r.status}`), result: method === "getMe" ? j.result ?? null : undefined };
          } catch (e) {
            return { ok: false, error: e instanceof Error ? e.message : String(e), result: undefined };
          }
        };

        const results: Record<string, { ok: boolean; error: string | null }> = {};
        const me = await call("getMe", {});
        results["getMe"] = { ok: me.ok, error: me.error };
        results["setMyName"] = await call("setMyName", { name: BOT_NAME });
        results["setMyDescription"] = await call("setMyDescription", { description: BOT_DESCRIPTION });
        results["setMyShortDescription"] = await call("setMyShortDescription", { short_description: BOT_SHORT_DESCRIPTION });
        results["setChatMenuButton"] = await call("setChatMenuButton", {
          menu_button: { type: "web_app", text: BOT_MENU_TEXT, web_app: { url: `${origin}/` } },
        });
        results["setMyCommands"] = await call("setMyCommands", {
          commands: [
            { command: "start", description: `Play ${APP_NAME} — mine NOT` },
            { command: "play", description: `Open ${APP_NAME}` },
            { command: "help", description: `How ${APP_NAME} works` },
          ],
        });
        results["setWebhook"] = await call("setWebhook", {
          url: `${origin}/api/public/zro/bot`,
          secret_token: await sha256(`nrg-webhook:${token}`),
          allowed_updates: ["message", "callback_query"],
          drop_pending_updates: false,
        });
        const bot = me.result as { username?: string; first_name?: string } | null;
        return Response.json({
          ok: Object.values(results).every((r) => r.ok),
          app: APP_NAME,
          bot: bot ? { username: bot.username ?? null, name: bot.first_name ?? null } : null,
          applied: { name: BOT_NAME, menuText: BOT_MENU_TEXT, webhook: `${origin}/api/public/zro/bot` },
          results,
        });
      },
    },
  },
});
