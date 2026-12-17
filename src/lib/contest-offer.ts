// Paid NOT contest announcement copy (English only) + broadcast chunking.
export const CONTEST_TEXT = [
  "<b>WIN UP TO 1,000,000 NOT</b>",
  "",
  "Our paid contest is live in FIGGO Mine.",
  "",
  "Entry is <b>0.5 GRAM</b>.",
  "The prize pool grows with every entry (70%).",
  "Top 10 win, ranked by clicked ads.",
  "",
  "Invite a friend who joins the contest",
  "and you get <b>1 free ticket</b>.",
  "",
  "Ends December 24 at 09:00 Cairo time.",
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
