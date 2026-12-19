// FIGGO 100 GRAM referral contest (2 days from activation).
//
// Prize is 100 GRAM (native), NOT NOT. It is an OWNER-FUNDED liability:
// it is never paid from the NOT payout pool, never auto-paid, and a winner
// is only sent GRAM after the owner approves the finalized winners in
// /101 and explicitly taps pay for that winner while the shared payout
// wallet actually holds enough native GRAM (see referral-contest.server).
//
// A referral counts only when ALL of these hold inside the 48h window
// [startsAt, endsAt):
//  - the invitee is a NEW account created in the window via the
//    referrer's link (ref_by = referrer, never self-referral);
//  - the invitee PAID the 0.05 GRAM verification (nrg_payments kind V)
//    in the window — fake accounts are not free;
//  - the invitee was ACTIVE in the window (clicked ad, or an in-app
//    earning activity such as a box/spin/streak/task claim);
//  - anti-fraud: no referral loop (invitee also referred the referrer),
//    invitee wallet != referrer wallet, and only the first verified
//    invitee per shared wallet counts;
//  - the referrer is verified and is not an owner account.
// Top score wins the whole 100 GRAM; a tie splits it equally (nano-exact).
// A top score of 0 means no winner and no payout.

export const REFERRAL_CONTEST_KEY = "figgo-referral-100gram-v1";
export const REFERRAL_CONTEST_PRIZE_GRAM = 100;
export const REFERRAL_CONTEST_DURATION_MS = 2 * 86_400_000; // exactly 2 days
export const REFERRAL_CONTEST_BUTTON = "[Open FIGGO Mine #g]";
export const REFERRAL_CONTEST_MARKER_KIND = "N"; // broadcast claim markers
export const REFERRAL_CONTEST_APP_URL = "https://t.me/micaxabot?startapp=friends";

export const referralContestEndsAt = (startsAtMs: number): number =>
  startsAtMs + REFERRAL_CONTEST_DURATION_MS;

export const referralContestCommunityKey = (contestId: string): string =>
  `figgo-refcontest-community-${contestId}`;
export const referralContestResultCommunityKey = (contestId: string): string =>
  `figgo-refcontest-result-community-${contestId}`;
export const referralContestBroadcastRef = (contestId: string): string =>
  `refcontest-${contestId}`;
export const referralContestResultBroadcastRef = (contestId: string): string =>
  `refcontest-result-${contestId}`;
export const referralContestBroadcastMemo = (contestId: string, tgId: number): string =>
  `REFCONTEST-BROADCAST-${contestId}-${tgId}`;
export const referralContestResultBroadcastMemo = (contestId: string, tgId: number): string =>
  `REFCONTEST-RESULT-BROADCAST-${contestId}-${tgId}`;

/** Equal split of the prize in nanoGRAM: shares differ by at most 1 nano
 *  and always sum to exactly the prize. */
export function referralContestSplitNano(winnerCount: number, prizeGram = REFERRAL_CONTEST_PRIZE_GRAM): bigint[] {
  if (!Number.isInteger(winnerCount) || winnerCount <= 0) return [];
  const total = BigInt(Math.round(prizeGram * 1e9));
  const base = total / BigInt(winnerCount);
  const remainder = Number(total % BigInt(winnerCount));
  return Array.from({ length: winnerCount }, (_, i) => base + (i < remainder ? 1n : 0n));
}
export const nanoToGram = (nano: bigint): number => Number(nano) / 1e9;

export type ReferralInvitee = {
  tg: number;
  refBy: number | null;
  createdAt: string;
  /** Earliest kind-V verification payment time, or null. */
  verifiedPaidAt: string | null;
  activeInWindow: boolean;
  wallet: string | null;
};
export type ReferralReferrer = {
  tg: number;
  verified: boolean;
  wallet: string | null;
  /** Who referred this referrer (loop detection). */
  refBy: number | null;
};
export type ReferralScore = { tg: number; score: number; countedInvitees: number[] };
export type ReferralExclusion = { invitee: number; referrer: number; reason: string };

const inWindow = (iso: string | null, startsMs: number, endsMs: number): boolean => {
  if (!iso) return false;
  const t = Date.parse(iso);
  return Number.isFinite(t) && t >= startsMs && t < endsMs;
};
const normWallet = (w: string | null | undefined): string => (w ?? "").trim();

/** Pure scoring: deterministic order (score desc, then earliest counted
 *  verification, then tg id) so ties and the board never flap. */
export function scoreReferralContest(args: {
  startsAt: string;
  endsAt: string;
  invitees: ReferralInvitee[];
  referrers: Map<number, ReferralReferrer> | Record<number, ReferralReferrer>;
  ownerTgIds?: readonly number[];
}): { board: ReferralScore[]; exclusions: ReferralExclusion[] } {
  const startsMs = Date.parse(args.startsAt);
  const endsMs = Date.parse(args.endsAt);
  const owners = new Set(args.ownerTgIds ?? []);
  const referrerOf = (tg: number): ReferralReferrer | undefined =>
    args.referrers instanceof Map ? args.referrers.get(tg) : args.referrers[tg];
  const exclusions: ReferralExclusion[] = [];
  const counted = new Map<number, { invitee: number; verifiedMs: number }[]>();
  const seenInvitee = new Set<number>();
  const walletFirstInvitee = new Map<string, number>();

  // Earliest verification first, so the shared-wallet rule keeps the
  // first real invitee and drops later clones deterministically.
  const ordered = [...args.invitees].sort((a, b) =>
    String(a.verifiedPaidAt ?? "").localeCompare(String(b.verifiedPaidAt ?? "")) || a.tg - b.tg);

  for (const inv of ordered) {
    const ref = inv.refBy;
    if (!ref || ref === inv.tg) continue; // no referrer / self-referral
    const drop = (reason: string) => exclusions.push({ invitee: inv.tg, referrer: ref, reason });
    if (seenInvitee.has(inv.tg)) { drop("duplicate invitee"); continue; }
    seenInvitee.add(inv.tg);
    if (owners.has(ref)) { drop("owner account cannot win"); continue; }
    const referrer = referrerOf(ref);
    if (!referrer?.verified) { drop("referrer is not verified"); continue; }
    if (!inWindow(inv.createdAt, startsMs, endsMs)) { drop("invitee joined outside the contest window"); continue; }
    if (!inWindow(inv.verifiedPaidAt, startsMs, endsMs)) { drop("invitee did not pay verification in the window"); continue; }
    if (!inv.activeInWindow) { drop("invitee was not active in the window"); continue; }
    if (referrer.refBy === inv.tg) { drop("referral loop"); continue; }
    const wallet = normWallet(inv.wallet);
    if (wallet && wallet === normWallet(referrer.wallet)) { drop("invitee wallet matches referrer wallet"); continue; }
    if (wallet) {
      const first = walletFirstInvitee.get(wallet);
      if (first !== undefined && first !== inv.tg) { drop("shared wallet with an earlier counted invitee"); continue; }
      walletFirstInvitee.set(wallet, inv.tg);
    }
    const list = counted.get(ref) ?? [];
    list.push({ invitee: inv.tg, verifiedMs: Date.parse(inv.verifiedPaidAt!) });
    counted.set(ref, list);
  }

  const board = [...counted.entries()]
    .map(([tg, list]) => ({
      tg,
      score: list.length,
      countedInvitees: list.map((x) => x.invitee),
      firstVerifiedMs: Math.min(...list.map((x) => x.verifiedMs)),
    }))
    .sort((a, b) => b.score - a.score || a.firstVerifiedMs - b.firstVerifiedMs || a.tg - b.tg)
    .map(({ tg, score, countedInvitees }) => ({ tg, score, countedInvitees }));
  return { board, exclusions };
}

/** Winners = everyone tied at the top score (> 0), with equal shares. */
export function referralContestWinners(board: ReferralScore[]): { tg: number; score: number; amountGram: number }[] {
  const top = board[0]?.score ?? 0;
  if (top <= 0) return [];
  const tied = board.filter((b) => b.score === top);
  const shares = referralContestSplitNano(tied.length);
  return tied.map((b, i) => ({ tg: b.tg, score: b.score, amountGram: nanoToGram(shares[i]!) }));
}

const fmtDateUtc = (iso: string): string => {
  const d = new Date(iso);
  return Number.isFinite(d.getTime())
    ? d.toUTCString().replace("GMT", "UTC")
    : iso;
};
export const fmtGram = (n: number): string =>
  n.toLocaleString("en-US", { maximumFractionDigits: 9 });

// Clean copy: spaced, bold, no emoji, no raw link (link lives in button).
export function referralContestAnnouncementText(startsAt: string, endsAt: string): string {
  return [
    "<b>100 GRAM Referral Contest</b>",
    "",
    "Invite friends to FIGGO Mine for <b>2 days</b>.",
    "The top referrer wins <b>100 GRAM</b>.",
    "If referrers tie at the top, they split the 100 GRAM equally.",
    "",
    "<b>How a referral counts</b>",
    "Your friend joins as a new player with your invite link,",
    "verifies with <b>0.05 GRAM</b>, and stays active in the app,",
    "all inside the contest window.",
    "Fake, duplicate, loop and shared-wallet referrals do not count.",
    "You must be verified too, and the winner needs a wallet set in the app.",
    "",
    `<b>Starts:</b> ${fmtDateUtc(startsAt)}`,
    `<b>Ends:</b> ${fmtDateUtc(endsAt)}`,
    "",
    "Open Friends in the app, share your invite link,",
    "and follow the live leaderboard there.",
  ].join("\n");
}

export function referralContestResultText(args: {
  winners: { name: string; score: number; amountGram: number }[];
  paid: boolean;
}): string {
  if (!args.winners.length) {
    return [
      "<b>100 GRAM Referral Contest — Result</b>",
      "",
      "The contest has ended.",
      "No verified and active referral was counted,",
      "so there is no winner this time.",
      "",
      "Thank you to everyone who invited friends to FIGGO Mine.",
    ].join("\n");
  }
  const lines = [
    "<b>100 GRAM Referral Contest — Result</b>",
    "",
    args.winners.length === 1
      ? "The contest has ended. We have a winner:"
      : "The contest has ended. The top referrers tied, so the prize is split equally:",
    "",
    ...args.winners.map((w) =>
      `<b>${w.name}</b> — ${w.score} verified and active referral${w.score === 1 ? "" : "s"} — <b>${fmtGram(w.amountGram)} GRAM</b>`),
    "",
    args.paid
      ? "The GRAM prize has been sent to the winner wallet."
      : "The GRAM prize is approved and will be sent to the winner wallet.",
    "",
    "Thank you to everyone who invited friends to FIGGO Mine.",
  ];
  return lines.join("\n");
}
