// Server-only FIGGO 100 GRAM referral contest: activation, deduped
// community + broadcast announcement, live leaderboard, finalization,
// owner approval and GRAM payout, and the result announcement.
//
// Money rules (owner-funded liability, flagged everywhere it matters):
//  - the 100 GRAM prize is NOT from the NOT payout pool and NOT auto-paid;
//  - activation happens only through the keyed parent trigger, which is
//    the owner accepting the 100 GRAM liability and starting the 48h window;
//  - after the window, winners are frozen as pending_owner_approval;
//  - the owner approves in /101, then explicitly pays each winner;
//  - a pay tap refuses unless the shared payout wallet holds the amount
//    plus a native reserve, so an unfunded prize can never send;
//  - the result announcement only sends after every winner is paid
//    (or after the owner approves a no-winner result).
import { broadcastSend } from "./broadcast-send";
import { plainButton, tgButton } from "./tg-buttons";
import {
  REFERRAL_CONTEST_APP_URL,
  REFERRAL_CONTEST_BUTTON,
  REFERRAL_CONTEST_KEY,
  REFERRAL_CONTEST_MARKER_KIND,
  REFERRAL_CONTEST_PRIZE_GRAM,
  referralContestAnnouncementText,
  referralContestBroadcastMemo,
  referralContestBroadcastRef,
  referralContestCommunityKey,
  referralContestEndsAt,
  referralContestResultBroadcastMemo,
  referralContestResultBroadcastRef,
  referralContestResultCommunityKey,
  referralContestResultText,
  referralContestWinners,
  scoreReferralContest,
  type ReferralInvitee,
  type ReferralReferrer,
} from "./referral-contest";

type Sb = any;
type Row = Record<string, any>;
const PAGE = 1000;
const CHUNK = 150;
const CONCURRENCY = 10;
const PACE_MS = 350;
export const REFERRAL_CONTEST_GAS_RESERVE_GRAM = 0.05;

const esc = (s: string) => s.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!);
const isMissingTable = (e: any) =>
  /nrg_referral_contest|schema cache|does not exist|relation/i.test(String(e?.message ?? e ?? ""));

async function chunked<T>(ids: number[], size: number, fn: (part: number[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += size) out.push(...(await fn(ids.slice(i, i + size))));
  return out;
}

export async function getReferralContest(sb: Sb): Promise<Row | null> {
  const { data, error } = await sb.from("nrg_referral_contests")
    .select("*").eq("key", REFERRAL_CONTEST_KEY).maybeSingle();
  if (error) {
    if (isMissingTable(error)) return null;
    throw new Error(error.message);
  }
  return data ?? null;
}

/** Live board from source rows. Invitee must be new in the window, pay
 *  verification in the window, and be active in the window (pure scorer). */
export async function computeReferralBoard(sb: Sb, contest: Row, ownerTgIds: readonly number[]) {
  const startsAt = String(contest.starts_at);
  const endsAt = String(contest.ends_at);
  const { data: inviteeRows, error } = await sb.from("nrg_users")
    .select("tg_id,ref_by,created_at,wallet_address")
    .gte("created_at", startsAt).lt("created_at", endsAt)
    .not("ref_by", "is", null).limit(100000);
  if (error) throw new Error(error.message);
  const inviteesRaw = (inviteeRows ?? []) as Row[];
  const inviteeIds = inviteesRaw.map((r) => Number(r.tg_id)).filter(Boolean);
  const referrerIds = [...new Set(inviteesRaw.map((r) => Number(r.ref_by)).filter(Boolean))];

  const [referrerRows, referrerVpays, inviteeVpays, adRows, activityRows] = await Promise.all([
    chunked(referrerIds, 500, async (part) =>
      (await sb.from("nrg_users").select("tg_id,ref_by,wallet_address,username,first_name,photo_url").in("tg_id", part)).data ?? []),
    chunked(referrerIds, 500, async (part) =>
      (await sb.from("nrg_payments").select("tg_id").eq("kind", "V").in("tg_id", part).lt("created_at", endsAt).limit(10000)).data ?? []),
    chunked(inviteeIds, 500, async (part) =>
      (await sb.from("nrg_payments").select("tg_id,created_at").eq("kind", "V").in("tg_id", part)
        .gte("created_at", startsAt).lt("created_at", endsAt).order("created_at", { ascending: true }).limit(10000)).data ?? []),
    chunked(inviteeIds, 500, async (part) =>
      (await sb.from("nrg_ad_views").select("tg_id").eq("clicked", true).in("tg_id", part)
        .gte("created_at", startsAt).lt("created_at", endsAt).limit(10000)).data ?? []),
    chunked(inviteeIds, 500, async (part) =>
      (await sb.from("nrg_payments").select("tg_id,kind").in("tg_id", part)
        .gte("created_at", startsAt).lt("created_at", endsAt).limit(10000)).data ?? []),
  ]);

  const verifiedReferrers = new Set((referrerVpays as Row[]).map((r) => Number(r.tg_id)));
  const referrers = new Map<number, ReferralReferrer>();
  const names = new Map<number, { name: string; photo: string | null }>();
  for (const r of referrerRows as Row[]) {
    const tg = Number(r.tg_id);
    referrers.set(tg, {
      tg,
      verified: verifiedReferrers.has(tg),
      wallet: (r.wallet_address as string | null) ?? null,
      refBy: r.ref_by ? Number(r.ref_by) : null,
    });
    names.set(tg, {
      name: r.first_name || (r.username ? `@${r.username}` : "Player"),
      photo: (r.photo_url as string | null) ?? null,
    });
  }
  const verifiedAt = new Map<number, string>();
  for (const p of inviteeVpays as Row[]) {
    const tg = Number(p.tg_id);
    if (!verifiedAt.has(tg)) verifiedAt.set(tg, String(p.created_at));
  }
  const active = new Set<number>((adRows as Row[]).map((r) => Number(r.tg_id)));
  for (const p of activityRows as Row[]) {
    // Any in-app earning activity counts; verification itself and
    // broadcast markers do not.
    if (p.kind !== "V" && p.kind !== REFERRAL_CONTEST_MARKER_KIND) active.add(Number(p.tg_id));
  }
  const invitees: ReferralInvitee[] = inviteesRaw.map((r) => ({
    tg: Number(r.tg_id),
    refBy: r.ref_by ? Number(r.ref_by) : null,
    createdAt: String(r.created_at),
    verifiedPaidAt: verifiedAt.get(Number(r.tg_id)) ?? null,
    activeInWindow: active.has(Number(r.tg_id)),
    wallet: (r.wallet_address as string | null) ?? null,
  }));
  const { board, exclusions } = scoreReferralContest({ startsAt, endsAt, invitees, referrers, ownerTgIds });
  return {
    board: board.map((b, i) => ({
      rank: i + 1, tg: b.tg, score: b.score,
      name: names.get(b.tg)?.name ?? "Player",
      photo: names.get(b.tg)?.photo ?? null,
      countedInvitees: b.countedInvitees,
    })),
    exclusions,
  };
}

async function ensureWinnerRows(sb: Sb, contest: Row, ownerTgIds: readonly number[]) {
  const { board } = await computeReferralBoard(sb, contest, ownerTgIds);
  const winners = referralContestWinners(board);
  for (const w of winners) {
    const { data: u } = await sb.from("nrg_users").select("wallet_address").eq("tg_id", w.tg).maybeSingle();
    const { error } = await sb.from("nrg_referral_contest_winners").upsert({
      contest_id: contest.id, tg_id: w.tg, rank: 1, score: w.score,
      amount_gram: w.amountGram, wallet_address: u?.wallet_address ?? null,
      status: contest.status === "approved" || contest.status === "paid" ? "approved" : "pending_owner_approval",
    }, { onConflict: "contest_id,tg_id", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }
  return { board, winners };
}

/** Freeze winners after the window. Never pays, never announces. */
export async function finalizeReferralContest(sb: Sb, ownerTgIds: readonly number[]): Promise<Row | null> {
  let contest = await getReferralContest(sb);
  if (!contest) return null;
  if (contest.status === "active" && Date.now() >= Date.parse(String(contest.ends_at))) {
    const { board } = await computeReferralBoard(sb, contest, ownerTgIds);
    const finalBoard = board.slice(0, 10).map(({ rank, tg, score, name, photo }) => ({ rank, tg, score, name, photo }));
    const { data: claimed, error } = await sb.from("nrg_referral_contests")
      .update({ status: "pending_owner_approval", final_board: finalBoard, updated_at: new Date().toISOString() })
      .eq("id", contest.id).eq("status", "active").select("*");
    if (error) throw new Error(error.message);
    if (claimed?.length) contest = claimed[0];
    else contest = (await getReferralContest(sb)) ?? contest;
  }
  const current: Row = contest!; // non-null: returned above when missing
  if (["pending_owner_approval", "approved"].includes(String(current.status)))
    await ensureWinnerRows(sb, current, ownerTgIds);
  return current;
}

export async function referralContestState(sb: Sb, tg: number, ownerTgIds: readonly number[]) {
  let contest: Row | null = null;
  try {
    contest = await finalizeReferralContest(sb, ownerTgIds);
  } catch (e) {
    if (isMissingTable(e)) contest = null;
    else throw e;
  }
  if (!contest) {
    return {
      status: "not_started" as const, prizeGram: REFERRAL_CONTEST_PRIZE_GRAM,
      startsAt: null, endsAt: null, board: [], myScore: 0, myRank: null, winners: [],
    };
  }
  const { board } = await computeReferralBoard(sb, contest, ownerTgIds);
  const myIdx = board.findIndex((b) => b.tg === tg);
  const displayBoard = contest.status === "active" || !contest.final_board
    ? board.slice(0, 10)
    : (contest.final_board as Row[]);
  const { data: winnerRows } = await sb.from("nrg_referral_contest_winners")
    .select("tg_id,score,amount_gram,status,tx_hash").eq("contest_id", contest.id).order("tg_id");
  const winnerIds = (winnerRows ?? []).map((w: Row) => Number(w.tg_id));
  const { data: winnerUsers } = winnerIds.length
    ? await sb.from("nrg_users").select("tg_id,username,first_name").in("tg_id", winnerIds)
    : { data: [] };
  const winnerName = new Map((winnerUsers ?? []).map((u: Row) =>
    [Number(u.tg_id), u.first_name || (u.username ? `@${u.username}` : "Player")]));
  return {
    status: String(contest.status),
    prizeGram: Number(contest.prize_gram ?? REFERRAL_CONTEST_PRIZE_GRAM),
    startsAt: String(contest.starts_at),
    endsAt: String(contest.ends_at),
    board: displayBoard.map((b: Row) => ({
      rank: Number(b.rank), name: String(b.name ?? "Player"),
      photo: (b.photo as string | null) ?? null, score: Number(b.score),
      me: Number(b.tg) === tg,
    })),
    myScore: myIdx >= 0 ? board[myIdx]!.score : 0,
    myRank: myIdx >= 0 ? myIdx + 1 : null,
    winners: (winnerRows ?? []).map((w: Row) => ({
      name: winnerName.get(Number(w.tg_id)) ?? "Player",
      score: Number(w.score), amountGram: Number(w.amount_gram),
      status: String(w.status), me: Number(w.tg_id) === tg,
      txHash: (w.tx_hash as string | null) ?? null,
    })),
  };
}

// --- Deduped announcement (community claim + broadcast claim markers) ---

async function allIds(sb: Sb, table: string, apply?: (q: Sb) => Sb): Promise<number[]> {
  const ids: number[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = sb.from(table).select("tg_id").order("tg_id", { ascending: true }).range(from, from + PAGE - 1);
    if (apply) q = apply(q);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    ids.push(...(data ?? []).map((r: Row) => Number(r.tg_id)).filter(Boolean));
    if (!data || data.length < PAGE) break;
  }
  return ids;
}

async function postCommunityOnce(sb: Sb, token: string, key: string, text: string) {
  const channel = process.env["COMMUNITY_CHANNEL_ID"] || "@adeyiio";
  const { data: claimed, error } = await sb.from("nrg_announcements")
    .upsert({ key, channel }, { onConflict: "key", ignoreDuplicates: true }).select("key");
  if (error) throw new Error(`announcement claim failed (apply figgo-referral-contest.sql first): ${error.message}`);
  if (!claimed?.length)
    return { channel, posted: false, deduped: true, messageId: null as number | null, error: null as string | null };
  const button = tgButton(REFERRAL_CONTEST_BUTTON, { url: REFERRAL_CONTEST_APP_URL });
  const send = async (markup: unknown) => {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: channel, text, parse_mode: "HTML", reply_markup: markup }),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
    const j = (await r?.json().catch(() => ({}))) as any;
    return { ok: !!r?.ok && !!j?.ok, messageId: (j?.result?.message_id ?? null) as number | null, error: (j?.description ?? null) as string | null };
  };
  let r = await send({ inline_keyboard: [[button]] });
  if (!r.ok) r = await send({ inline_keyboard: [[plainButton(button)]] });
  await sb.from("nrg_announcements")
    .update({ message_id: r.messageId, error: r.error, sent_at: r.ok ? new Date().toISOString() : null })
    .eq("key", key);
  return { channel, posted: r.ok, deduped: false, messageId: r.messageId, error: r.error };
}

async function broadcastChunk(sb: Sb, token: string, contestId: string, text: string, result: boolean) {
  const ref = result ? referralContestResultBroadcastRef(contestId) : referralContestBroadcastRef(contestId);
  const memoOf = result ? referralContestResultBroadcastMemo : referralContestBroadcastMemo;
  const [userIds, markedIds] = await Promise.all([
    allIds(sb, "nrg_users"),
    allIds(sb, "nrg_payments", (q) => q.eq("kind", REFERRAL_CONTEST_MARKER_KIND).eq("ref", ref)),
  ]);
  const marked = new Set(markedIds);
  const total = new Set(userIds).size;
  const chunk: number[] = [];
  for (const id of userIds) {
    if (marked.has(id) || chunk.includes(id)) continue;
    chunk.push(id);
    if (chunk.length >= CHUNK) break;
  }
  if (!chunk.length)
    return { total, alreadyMarked: marked.size, claimed: 0, sent: 0, failed: 0, remaining: 0, done: true };
  const { data: claimedRows, error } = await sb.from("nrg_payments").upsert(
    chunk.map((tgId) => ({
      memo: memoOf(contestId, tgId), tg_id: tgId,
      kind: REFERRAL_CONTEST_MARKER_KIND, ref, amount: 0,
    })),
    { onConflict: "memo", ignoreDuplicates: true },
  ).select("tg_id");
  if (error) throw new Error(error.message);
  const claimed: number[] = [...new Set<number>((claimedRows ?? []).map((r: Row) => Number(r.tg_id)).filter((n: number) => n > 0))];
  const button = tgButton(REFERRAL_CONTEST_BUTTON, { url: REFERRAL_CONTEST_APP_URL });
  const { sent, failed } = claimed.length
    ? await broadcastSend(token, claimed, text, button, CONCURRENCY, PACE_MS)
    : { sent: 0, failed: 0 };
  const remaining = Math.max(0, total - marked.size - claimed.length);
  return { total, alreadyMarked: marked.size, claimed: claimed.length, sent, failed, remaining, done: remaining === 0 };
}

/** Parent trigger tick: first tick ACTIVATES (48h window starts now,
 *  owner-funded 100 GRAM liability), then community post + one broadcast
 *  chunk. Repeat only until done:true; extra ticks never re-send and
 *  never move the window. */
export async function activateAndAnnounceReferralContest(sb: Sb, now = Date.now(), activatedBy = "keyed-trigger") {
  const token = process.env["NRG_BOT_TOKEN"]?.trim();
  if (!token) throw new Error("NRG_BOT_TOKEN missing");
  let contest = await getReferralContest(sb);
  let activatedNow = false;
  if (!contest) {
    const startsAt = new Date(now).toISOString();
    const endsAt = new Date(referralContestEndsAt(now)).toISOString();
    const ins = await sb.from("nrg_referral_contests").insert({
      key: REFERRAL_CONTEST_KEY, prize_gram: REFERRAL_CONTEST_PRIZE_GRAM,
      starts_at: startsAt, ends_at: endsAt, status: "active",
      liability_source: "owner", activated_by: activatedBy,
    }).select("*").maybeSingle();
    if (ins.error) {
      contest = await getReferralContest(sb); // parallel activation won
      if (!contest) throw new Error(`contest activation failed (apply figgo-referral-contest.sql first): ${ins.error.message}`);
    } else {
      contest = ins.data;
      activatedNow = true;
    }
  }
  if (!contest) throw new Error("contest activation failed");
  const active: Row = contest;
  const text = referralContestAnnouncementText(String(active.starts_at), String(active.ends_at));
  const community = await postCommunityOnce(sb, token, referralContestCommunityKey(String(active.id)), text);
  const broadcast = await broadcastChunk(sb, token, String(active.id), text, false);
  return {
    ok: true, contestId: String(active.id), status: String(active.status),
    startsAt: String(active.starts_at), endsAt: String(active.ends_at),
    prizeGram: REFERRAL_CONTEST_PRIZE_GRAM,
    liability: "owner-funded 100 GRAM — not the NOT pool, never auto-paid; owner approval + explicit pay in /101 after the window",
    activatedNow, community, broadcast, done: broadcast.done,
  };
}

/** Result announcement tick. Refuses until winners are PAID (or the owner
 *  approved a no-winner result), so the public result never promises
 *  unfunded GRAM. Deduped community + broadcast chunk, repeat to done. */
export async function announceReferralContestResult(sb: Sb, ownerTgIds: readonly number[]) {
  const token = process.env["NRG_BOT_TOKEN"]?.trim();
  if (!token) throw new Error("NRG_BOT_TOKEN missing");
  const contest = await finalizeReferralContest(sb, ownerTgIds);
  if (!contest) throw new Error("referral contest was never activated");
  if (!["paid", "no_winner"].includes(String(contest.status))) {
    return {
      ok: false, done: false, contestId: String(contest.id), status: String(contest.status),
      reason: contest.status === "active"
        ? "contest is still running"
        : "result announcement waits for owner approval and GRAM payout in /101",
    };
  }
  const { data: winnerRows } = await sb.from("nrg_referral_contest_winners")
    .select("tg_id,score,amount_gram,status").eq("contest_id", contest.id).order("tg_id");
  const ids = (winnerRows ?? []).map((w: Row) => Number(w.tg_id));
  const { data: users } = ids.length
    ? await sb.from("nrg_users").select("tg_id,username,first_name").in("tg_id", ids)
    : { data: [] };
  const nameOf = new Map((users ?? []).map((u: Row) =>
    [Number(u.tg_id), esc(String(u.first_name || (u.username ? `@${u.username}` : "Player")))]));
  const text = referralContestResultText({
    winners: (winnerRows ?? []).map((w: Row) => ({
      name: nameOf.get(Number(w.tg_id)) ?? "Player",
      score: Number(w.score), amountGram: Number(w.amount_gram),
    })),
    paid: contest.status === "paid",
  });
  const community = await postCommunityOnce(sb, token, referralContestResultCommunityKey(String(contest.id)), text);
  const broadcast = await broadcastChunk(sb, token, String(contest.id), text, true);
  if (broadcast.done)
    await sb.from("nrg_referral_contests")
      .update({ result_announced_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", contest.id);
  return {
    ok: true, contestId: String(contest.id), status: String(contest.status),
    community, broadcast, done: broadcast.done,
  };
}

// --- Owner approval + payout (called only from owner-gated /101) ---

export async function adminReferralContestState(sb: Sb, ownerTgIds: readonly number[]) {
  const contest = await finalizeReferralContest(sb, ownerTgIds).catch((e) => {
    if (isMissingTable(e)) return null;
    throw e;
  });
  if (!contest) return { contest: null, board: [], exclusions: [], winners: [], liabilityGram: REFERRAL_CONTEST_PRIZE_GRAM };
  const { board, exclusions } = await computeReferralBoard(sb, contest, ownerTgIds);
  const { data: winners } = await sb.from("nrg_referral_contest_winners")
    .select("*").eq("contest_id", contest.id).order("tg_id");
  const ids = [...new Set([...board.map((b) => b.tg), ...(winners ?? []).map((w: Row) => Number(w.tg_id))])];
  const { data: users } = ids.length
    ? await sb.from("nrg_users").select("tg_id,username,first_name,wallet_address").in("tg_id", ids)
    : { data: [] };
  const userOf = new Map<number, Row>((users ?? []).map((u: Row) => [Number(u.tg_id), u]));
  const label = (tg: number) => {
    const u = userOf.get(tg);
    return u?.first_name || (u?.username ? `@${u.username}` : String(tg));
  };
  return {
    contest: {
      id: String(contest.id), status: String(contest.status),
      startsAt: String(contest.starts_at), endsAt: String(contest.ends_at),
      prizeGram: Number(contest.prize_gram), liabilitySource: String(contest.liability_source ?? "owner"),
      ownerApprovedAt: contest.owner_approved_at ?? null,
      resultAnnouncedAt: contest.result_announced_at ?? null,
    },
    liabilityGram: REFERRAL_CONTEST_PRIZE_GRAM,
    board: board.slice(0, 10).map((b) => ({ rank: b.rank, tg: b.tg, name: label(b.tg), score: b.score })),
    exclusions: exclusions.slice(0, 50),
    winners: (winners ?? []).map((w: Row) => ({
      id: String(w.id), tg: Number(w.tg_id), name: label(Number(w.tg_id)),
      score: Number(w.score), amountGram: Number(w.amount_gram),
      status: String(w.status),
      wallet: (userOf.get(Number(w.tg_id))?.wallet_address as string | null) ?? (w.wallet_address as string | null) ?? null,
      txHash: (w.tx_hash as string | null) ?? null,
      payoutError: (w.payout_error as string | null) ?? null,
    })),
  };
}

export async function approveReferralContest(sb: Sb, ownerTg: number, ownerTgIds: readonly number[]) {
  const contest = await finalizeReferralContest(sb, ownerTgIds);
  if (!contest) throw new Error("referral contest was never activated");
  if (contest.status === "approved" || contest.status === "paid" || contest.status === "no_winner")
    return { ok: true, status: String(contest.status), alreadyApproved: true };
  if (contest.status !== "pending_owner_approval")
    throw new Error("contest is still running — approval opens after it ends");
  const { data: winners } = await sb.from("nrg_referral_contest_winners")
    .select("id,amount_gram").eq("contest_id", contest.id);
  const nowIso = new Date().toISOString();
  const nextStatus = winners?.length ? "approved" : "no_winner";
  const { data: claimed, error } = await sb.from("nrg_referral_contests").update({
    status: nextStatus, owner_approved_at: nowIso, owner_approved_by: ownerTg, updated_at: nowIso,
  }).eq("id", contest.id).eq("status", "pending_owner_approval").select("id");
  if (error) throw new Error(error.message);
  if (!claimed?.length) throw new Error("contest state changed — reload /101");
  if (winners?.length)
    await sb.from("nrg_referral_contest_winners")
      .update({ status: "approved", approved_at: nowIso, approved_by: ownerTg, updated_at: nowIso })
      .eq("contest_id", contest.id).eq("status", "pending_owner_approval");
  return {
    ok: true, status: nextStatus, winners: winners?.length ?? 0,
    liabilityGram: winners?.length ? REFERRAL_CONTEST_PRIZE_GRAM : 0,
    note: winners?.length
      ? "Approved only — nothing sent. Fund the shared payout wallet with the GRAM, then pay each winner explicitly."
      : "No winner approved — the result announcement trigger can now send.",
  };
}

/** Explicit owner pay tap for ONE winner. Refuses when unapproved, when
 *  the winner has no wallet, or when the shared payout wallet is
 *  underfunded (sendGramPayout checks amount + reserve before signing). */
export async function payReferralContestWinner(sb: Sb, winnerId: string, ownerTg: number) {
  const { data: winner } = await sb.from("nrg_referral_contest_winners")
    .select("*").eq("id", winnerId).maybeSingle();
  if (!winner) throw new Error("winner not found");
  if (winner.status === "paid") return { ok: true, alreadyPaid: true, txHash: winner.tx_hash ?? null };
  const { data: contest } = await sb.from("nrg_referral_contests")
    .select("*").eq("id", winner.contest_id).maybeSingle();
  if (!contest || !["approved", "paid"].includes(String(contest.status)) || !contest.owner_approved_at)
    throw new Error("owner approval is required before any GRAM payout");
  const staleProcessing = winner.status === "processing"
    && Date.now() - Date.parse(String(winner.updated_at ?? winner.created_at)) > 15 * 60_000;
  if (winner.status !== "approved" && !staleProcessing)
    throw new Error(`winner is ${winner.status} — reload /101`);
  const { data: user } = await sb.from("nrg_users")
    .select("wallet_address").eq("tg_id", winner.tg_id).maybeSingle();
  const wallet = (user?.wallet_address as string | null) ?? (winner.wallet_address as string | null);
  if (!wallet) throw new Error("winner has no wallet set in the app yet — nothing sent");

  const nowIso = new Date().toISOString();
  let claim = sb.from("nrg_referral_contest_winners")
    .update({ status: "processing", wallet_address: wallet, payout_error: null, updated_at: nowIso })
    .eq("id", winnerId);
  claim = staleProcessing
    ? claim.eq("status", "processing").eq("updated_at", winner.updated_at)
    : claim.eq("status", "approved");
  const { data: claimed, error: claimError } = await claim.select("id");
  if (claimError) throw new Error(claimError.message);
  if (!claimed?.length) throw new Error("payout already in progress — reload /101");

  try {
    const { sendGramPayout } = await import("./payout.server");
    const txHash = await sendGramPayout(wallet, Number(winner.amount_gram), REFERRAL_CONTEST_GAS_RESERVE_GRAM);
    const paidAt = new Date().toISOString();
    await sb.from("nrg_referral_contest_winners").update({
      status: "paid", tx_hash: txHash || null, paid_at: paidAt, paid_by: ownerTg, updated_at: paidAt,
    }).eq("id", winnerId).eq("status", "processing");
    const { data: rest } = await sb.from("nrg_referral_contest_winners")
      .select("id,status").eq("contest_id", contest.id);
    const allPaid = (rest ?? []).length > 0 && (rest ?? []).every((w: Row) => w.status === "paid");
    if (allPaid)
      await sb.from("nrg_referral_contests")
        .update({ status: "paid", updated_at: paidAt }).eq("id", contest.id).eq("status", "approved");
    return { ok: true, paid: true, txHash: txHash || null, allPaid, amountGram: Number(winner.amount_gram) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await sb.from("nrg_referral_contest_winners").update({
      status: "approved", payout_error: message.slice(0, 500), updated_at: new Date().toISOString(),
    }).eq("id", winnerId).eq("status", "processing");
    throw new Error(message);
  }
}
