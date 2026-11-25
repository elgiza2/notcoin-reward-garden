import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Consumes one Adsgram-confirmed view (recorded by the Reward URL) for the signed-in Telegram user. */
export const claimAdView = createServerFn({ method: "POST" })
  .inputValidator(z.object({ initData: z.string().min(1).max(16384), clicked: z.boolean() }))
  .handler(async ({ data }) => {
    if (!data.clicked) return { ok: false as const, reason: "click" as const };
    const token = process.env["TELEGRAM_BOT_TOKEN"];
    if (!token) throw new Error("Telegram is temporarily unavailable.");
    const { verifyTelegramInitData } = await import("./telegram-auth.server");
    const { user } = await verifyTelegramInitData(data.initData, token);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: view } = await supabaseAdmin
      .from("gemston_ad_views").select("id")
      .eq("telegram_id", user.id).is("claimed_at", null).gte("created_at", since)
      .order("created_at", { ascending: true }).limit(1).maybeSingle();
    if (!view) return { ok: false as const, reason: "pending" as const };
    const { data: claimed } = await supabaseAdmin
      .from("gemston_ad_views").update({ claimed_at: new Date().toISOString() })
      .eq("id", view.id).is("claimed_at", null).select("id").maybeSingle();
    return claimed ? { ok: true as const } : { ok: false as const, reason: "pending" as const };
  });
