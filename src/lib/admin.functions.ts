import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { GramTask } from "./tasks";

async function checkPassword(password: string) {
  const { ADMIN_PASSWORD } = await import("./admin-password.server");
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([password, ADMIN_PASSWORD].map((v) => crypto.subtle.digest("SHA-256", enc.encode(v))));
  const x = new Uint8Array(a!), y = new Uint8Array(b!);
  let diff = 0; for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!;
  if (diff !== 0) throw new Error("Wrong password");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const listTasks = createServerFn({ method: "GET" }).handler(async (): Promise<GramTask[]> => {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  const db = createClient(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization"); h.set("apikey", key); return fetch(input, { ...init, headers: h }); } },
  });
  const { data, error } = await db.from("nors_tasks").select("id,title,handle,url,kind").order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []) as GramTask[];
});
export const tasksQuery = queryOptions({ queryKey: ["nors-tasks"], queryFn: () => listTasks(), staleTime: 60_000 });

const pw = z.object({ password: z.string().max(200) });

export const adminStats = createServerFn({ method: "POST" }).inputValidator((d) => pw.parse(d)).handler(async ({ data }) => {
  const db = await checkPassword(data.password);
  const count = async (t: string) => (await db.from(t as never).select("*", { count: "exact", head: true })).count ?? 0;
  const [players, adViews, referrals, withdrawals, tasks] = await Promise.all(
    ["gemston_players", "gemston_ad_views", "gemston_referral_rewards", "gemston_verified_withdrawals", "nors_tasks"].map(count));
  return { players, adViews, referrals, withdrawals, tasks };
});

export const adminAddTask = createServerFn({ method: "POST" })
  .inputValidator((d) => pw.extend({ title: z.string().trim().min(1).max(120), handle: z.string().trim().max(64), url: z.string().url().max(500), kind: z.enum(["channel", "app", "x"]) }).parse(d))
  .handler(async ({ data }) => {
    const db = await checkPassword(data.password);
    const id = `t-${Date.now().toString(36)}`;
    const { error } = await db.from("nors_tasks" as never).insert({ id, title: data.title, handle: data.handle, url: data.url, kind: data.kind } as never);
    if (error) throw new Error(error.message);
    return { id };
  });

export const adminDeleteTask = createServerFn({ method: "POST" })
  .inputValidator((d) => pw.extend({ id: z.string().max(100) }).parse(d))
  .handler(async ({ data }) => {
    const db = await checkPassword(data.password);
    const { error } = await db.from("nors_tasks" as never).delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
