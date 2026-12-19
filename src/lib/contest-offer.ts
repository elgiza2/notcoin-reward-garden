// Paid NOT contest announcement copy (English only) + broadcast chunking.
export const CONTEST_TEXT = [
  "<b>WIN UP TO 1,000,000 NOT</b>",
  "",
  "Our paid contest is live in FIGGO Mine.",
  "",
  "Entry is <b>0.5 GRAM</b>.",
  "Top 10 win, ranked by clicked ads.",
  "",
  "Invite a friend who joins the contest",
  "and you get <b>1 free ticket</b>.",
  "",
  "Ends December 24.",
  "",
  "Join from the Friends page in the app.",
].join("\n");

export const CONTEST_CAPTION = CONTEST_TEXT;
export const CONTEST_BUTTON = "[Join contest #g]";
export const CONTEST_URL = "https://t.me/micaxabot?startapp=contests";

// Broadcast chunking: looping every user in one request outlives proxy
// timeouts (~30s), so keyed broadcasts accept offset+limit and the
// caller walks nextOffset until done.
export const BROADCAST_DEFAULT_LIMIT = 150;
export const BROADCAST_MAX_LIMIT = 500;

export function parseBroadcastChunk(
  query: URLSearchParams,
  body: unknown,
): { offset: number; limit: number } {
  const fromBody = (body ?? {}) as { offset?: unknown; limit?: unknown };
  const pick = (name: "offset" | "limit"): number | null => {
    const raw = query.get(name) ?? fromBody[name];
    if (raw === null || raw === undefined || raw === "") return null;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.floor(n) : null;
  };
  const offset = Math.max(0, pick("offset") ?? 0);
  const limit = Math.min(
    BROADCAST_MAX_LIMIT,
    Math.max(1, pick("limit") ?? BROADCAST_DEFAULT_LIMIT),
  );
  return { offset, limit };
}

export function broadcastChunkMeta(total: number, offset: number, sliceLength: number) {
  const next = offset + sliceLength;
  const done = next >= total;
  return { nextOffset: done ? null : next, done };
}

export function offerKeyOk(request: Request): boolean {
  const envKey = process.env["PAYOUT_RETRY_KEY"];
  const given = request.headers.get("x-retry-key") ?? "";
  return !!envKey && given.length === envKey.length && given === envKey;
}

// Announcement trigger auth, same fallback as Chery's Paw Pass trigger:
// PAYOUT_RETRY_KEY secret when set, OR sha256("<prefix>:" + bot token)
// (the payout-retry derived key) so the parent can tick it even when
// PAYOUT_RETRY_KEY was never set in Lovable secrets.
export async function announcementKeyOk(
  request: Request,
  token: string | undefined,
  prefix: string,
): Promise<boolean> {
  if (offerKeyOk(request)) return true;
  const clean = token?.trim();
  if (!clean) return false;
  const given = request.headers.get("x-retry-key") ?? "";
  const d = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${prefix}:${clean}`),
  );
  const derived = [...new Uint8Array(d)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return given.length === derived.length && given === derived;
}
