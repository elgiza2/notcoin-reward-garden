/** Daily channel post. Public route, so the caller must send the derived secret as ?key=. */
import { createFileRoute } from "@tanstack/react-router";
import { dailyPost } from "@/lib/daily-posts";

async function postKey(token: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`daily-post:${token}`));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

async function run(request: Request) {
  const token = process.env["TELEGRAM_BOT_TOKEN"];
  if (!token) return new Response("Bot token missing", { status: 500 });
  if (new URL(request.url).searchParams.get("key") !== (await postKey(token))) return new Response("Unauthorized", { status: 401 });
  const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dailyPost(new Date())),
  });
  const body = await res.text();
  if (!res.ok) console.error(`Telegram sendPhoto failed [${res.status}]: ${body}`);
  return new Response(body, { status: res.ok ? 200 : 502, headers: { "Content-Type": "application/json" } });
}

export const Route = createFileRoute("/api/public/telegram/daily-post")({
  server: { handlers: { GET: ({ request }) => run(request), POST: ({ request }) => run(request) } },
});
