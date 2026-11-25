/**
 * Adsgram Reward URL. Adsgram calls it server-to-server after a user finishes a rewarded ad:
 *   /api/public/adsgram/reward?userid=[userId]&key=<secret>
 * Public by placement, so the shared key is checked here before anything is written.
 */
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/adsgram/reward")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const { ADSGRAM_REWARD_KEY } = await import("@/lib/adsgram-key.server");
        const key = url.searchParams.get("key") ?? "";
        let diff = key.length ^ ADSGRAM_REWARD_KEY.length;
        for (let i = 0; i < ADSGRAM_REWARD_KEY.length; i++) diff |= (key.charCodeAt(i) || 0) ^ ADSGRAM_REWARD_KEY.charCodeAt(i);
        if (diff !== 0) return new Response("forbidden", { status: 403 });
        const userId = Number(url.searchParams.get("userid"));
        if (!Number.isSafeInteger(userId) || userId <= 0) return new Response("bad userid", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin.from("gemston_ad_views").insert({ telegram_id: userId });
        if (error) {
          console.error("Adsgram reward insert failed", error.code);
          return new Response("error", { status: 500 });
        }
        return new Response("ok");
      },
    },
  },
});
