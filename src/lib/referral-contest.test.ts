import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  REFERRAL_CONTEST_DURATION_MS,
  REFERRAL_CONTEST_PRIZE_GRAM,
  nanoToGram,
  referralContestAnnouncementText,
  referralContestBroadcastMemo,
  referralContestCommunityKey,
  referralContestEndsAt,
  referralContestResultBroadcastMemo,
  referralContestResultText,
  referralContestSplitNano,
  referralContestWinners,
  scoreReferralContest,
  type ReferralInvitee,
  type ReferralReferrer,
} from "./referral-contest";

const START = "2026-12-20T10:00:00.000Z";
const END = new Date(Date.parse(START) + REFERRAL_CONTEST_DURATION_MS).toISOString();
const inWin = "2026-12-20T12:00:00.000Z";

const invitee = (tg: number, refBy: number, over: Partial<ReferralInvitee> = {}): ReferralInvitee => ({
  tg, refBy, createdAt: inWin, verifiedPaidAt: inWin, activeInWindow: true, wallet: `w-${tg}`, ...over,
});
const referrers = (...rows: Partial<ReferralReferrer>[]): Map<number, ReferralReferrer> =>
  new Map(rows.map((r, i) => {
    const tg = r.tg ?? 100 + i;
    return [tg, { tg, verified: true, wallet: `ref-w-${tg}`, refBy: null, ...r }];
  }));

describe("100 GRAM referral contest rules", () => {
  it("prize is 100 GRAM and the window is exactly 2 days from activation", () => {
    expect(REFERRAL_CONTEST_PRIZE_GRAM).toBe(100);
    expect(referralContestEndsAt(Date.parse(START)) - Date.parse(START)).toBe(48 * 3_600_000);
  });

  it("counts only new + verified-paid + active invitees inside the window", () => {
    const { board, exclusions } = scoreReferralContest({
      startsAt: START, endsAt: END,
      referrers: referrers({ tg: 1 }),
      invitees: [
        invitee(11, 1),
        invitee(12, 1, { createdAt: "2026-12-19T12:00:00.000Z" }), // old account
        invitee(13, 1, { verifiedPaidAt: null }), // never paid verification
        invitee(14, 1, { verifiedPaidAt: END }), // paid at/after end (exclusive)
        invitee(15, 1, { activeInWindow: false }), // verified but inactive
        invitee(16, 1, { createdAt: START, verifiedPaidAt: START }), // boundary counts
      ],
    });
    expect(board).toEqual([{ tg: 1, score: 2, countedInvitees: [16, 11] }]);
    expect(exclusions.map((x) => x.invitee).sort()).toEqual([12, 13, 14, 15]);
  });

  it("anti-fraud: self, loop, shared wallet, referrer wallet, unverified and owner referrers never count", () => {
    const { board, exclusions } = scoreReferralContest({
      startsAt: START, endsAt: END,
      ownerTgIds: [9],
      referrers: referrers(
        { tg: 1, wallet: "mine" },
        { tg: 2, refBy: 21 }, // 21 referred 2, so 21 counting for 2 is a loop
        { tg: 3, verified: false },
        { tg: 9 },
      ),
      invitees: [
        invitee(1, 1), // self
        invitee(17, 1, { wallet: "mine" }), // referrer's own wallet
        invitee(18, 1, { wallet: "shared" }),
        invitee(19, 1, { wallet: "shared", verifiedPaidAt: "2026-12-20T13:00:00.000Z" }), // clone wallet
        invitee(21, 2), // loop
        invitee(31, 3), // unverified referrer
        invitee(91, 9), // owner
        invitee(18, 1, { wallet: "other" }), // duplicate invitee row
      ],
    });
    expect(board).toEqual([{ tg: 1, score: 1, countedInvitees: [18] }]);
    expect(exclusions.length).toBeGreaterThanOrEqual(6);
  });

  it("top referrer wins all 100 GRAM; ties split equally, nano-exact", () => {
    expect(referralContestWinners([{ tg: 1, score: 5, countedInvitees: [] }, { tg: 2, score: 3, countedInvitees: [] }]))
      .toEqual([{ tg: 1, score: 5, amountGram: 100 }]);
    const tied = referralContestWinners([
      { tg: 1, score: 4, countedInvitees: [] },
      { tg: 2, score: 4, countedInvitees: [] },
      { tg: 3, score: 4, countedInvitees: [] },
      { tg: 4, score: 1, countedInvitees: [] },
    ]);
    expect(tied.map((w) => w.tg)).toEqual([1, 2, 3]);
    expect(tied.reduce((a, w) => a + Math.round(w.amountGram * 1e9), 0)).toBe(100_000_000_000);
    expect(referralContestSplitNano(3).map(nanoToGram)).toEqual([33.333333334, 33.333333333, 33.333333333]);
    expect(referralContestWinners([])).toEqual([]);
    expect(referralContestWinners([{ tg: 1, score: 0, countedInvitees: [] }])).toEqual([]);
  });

  it("announcement and result copy are clean: bold, no emoji, no raw link, GRAM not NOT prize", () => {
    const text = referralContestAnnouncementText(START, END);
    expect(text).toContain("<b>100 GRAM Referral Contest</b>");
    expect(text).toContain("split the 100 GRAM equally");
    expect(text).toContain("verifies with <b>0.05 GRAM</b>");
    expect(text).not.toMatch(/https?:\/\/|t\.me\//);
    expect(text).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
    const result = referralContestResultText({
      winners: [{ name: "Aya", score: 7, amountGram: 100 }], paid: true,
    });
    expect(result).toContain("<b>Aya</b> — 7 verified and active referrals — <b>100 GRAM</b>");
    expect(result).toContain("has been sent");
    expect(result).not.toMatch(/https?:\/\/|t\.me\//);
    expect(referralContestResultText({ winners: [], paid: false })).toContain("no winner");
  });

  it("dedupe keys are deterministic per contest/user", () => {
    expect(referralContestCommunityKey("abc")).toBe("figgo-refcontest-community-abc");
    expect(referralContestBroadcastMemo("abc", 42)).toBe("REFCONTEST-BROADCAST-abc-42");
    expect(referralContestResultBroadcastMemo("abc", 42)).toBe("REFCONTEST-RESULT-BROADCAST-abc-42");
  });
});

describe("referral contest wiring (no auto-pay, owner approval, health auto-activate)", () => {
  const server = readFileSync("src/lib/referral-contest.server.ts", "utf8");
  const route = readFileSync("src/routes/api/public/offer/referral-contest.ts", "utf8");
  const friends = readFileSync("src/routes/friends.tsx", "utf8");
  const sql = readFileSync("figgo-referral-contest.sql", "utf8");

  it("health tick auto-activates once and result waits for payout", () => {
    const bot = readFileSync("src/routes/api/public/zro/bot.ts", "utf8");
    expect(bot).toContain("referralContestTick");
    expect(bot).toContain('"health-auto"');
    expect(bot.indexOf("referralContestTick()")).toBeLessThan(bot.indexOf("if (!(await healthKeyOk(request)))"));
    expect(route).toContain("announcementKeyOk");
    expect(route).toContain('action === "result"');
    expect(server).toContain("owner-funded 100 GRAM");
    expect(server).toContain('!["paid", "no_winner"].includes');
    expect(server).toContain("pending_owner_approval");
    expect(server).toContain("owner approval is required before any GRAM payout");
    expect(server).toContain("sendGramPayout");
  });

  it("leaderboard UI has no extra cards/boxes in the contest section", () => {
    const section = friends.slice(friends.indexOf("function ReferralContestSection"), friends.indexOf("export function FriendsSection"));
    expect(section).toContain("WIN 100 GRAM");
    expect(section).not.toContain("figgo-card");
    expect(section).not.toContain("surface rounded");
  });

  it("SQL is idempotent, nrg_-prefixed, 48h window and owner liability", () => {
    expect(sql).toContain("create table if not exists public.nrg_referral_contests");
    expect(sql).toContain("create table if not exists public.nrg_referral_contest_winners");
    expect(sql).toContain("interval '48 hours'");
    expect(sql).toContain("liability_source = 'owner'");
    expect(sql).toContain("enable row level security");
    expect(sql).not.toMatch(/insert into/i); // applying SQL never activates/sends
  });
});
