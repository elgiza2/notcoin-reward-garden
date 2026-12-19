// Anti-scam review context for a withdrawal. Deterministic rules produce a
// risk score + reasons; when AI_REVIEW_API_KEY is configured an OpenAI-
// compatible model also reviews borderline/large requests. This review
// only runs for above-ceiling (> 360 NOT = 0.05 GRAM equivalent) requests,
// which are always held for owner/admin review in /101 regardless of this
// verdict; <= 360 NOT auto-sends with no fraud hold (see nrg-economy.ts).
import { AD_MILESTONE_ADS, AD_MILESTONE_NOT, INVITE_REWARD_NOT, TASK_REWARD_NOT, serverTier } from "./nrg-economy";

export type ReviewFacts = {
  amount: number;
  accountAgeHours: number;
  adsLastHour: number;
  adsLastDay: number;
  adsWatchedTotal: number;
  sameWalletAccounts: number;
  referralLoop: boolean;
  invitees: number;
  verifiedInvitees: number;
  taskClaims: number;
  contestPrizes: number;
  paidWithdrawalsTotal: number;
  withdrawalsLastDay: number;
  miningServer: string | null;
  balanceBefore: number;
};
export type Review = { score: number; reasons: string[]; verdict: "approve" | "hold"; ai?: string };

/** Upper bound of what this account could legitimately have earned. Per ad
 *  at most TASK_REWARD_NOT (sponsored task; also covers legacy chest NOT
 *  earned before its 2026-12-15 cancellation) plus the milestone rate. */
export function earningsBound(f: ReviewFacts): number {
  const ads = f.adsWatchedTotal * (TASK_REWARD_NOT + AD_MILESTONE_NOT / AD_MILESTONE_ADS);
  const mining = f.accountAgeHours * serverTier(f.miningServer).ratePerHour;
  return ads + mining + f.taskClaims * TASK_REWARD_NOT + f.invitees * INVITE_REWARD_NOT + f.contestPrizes;
}

export function scoreReview(f: ReviewFacts): Review {
  const reasons: string[] = [];
  let score = 0;
  const add = (points: number, reason: string) => { score += points; reasons.push(reason); };

  // Ad velocity vs the server caps (30/hour, 100/day since 2026-12-19):
  // counts above them are historical/scripted, never a real clicked ad.
  if (f.adsLastHour > 60) add(60, `سرعة إعلانات مستحيلة: ${f.adsLastHour} إعلان مضغوط في ساعة`);
  else if (f.adsLastHour > 30) add(35, `سرعة إعلانات عالية جدًا: ${f.adsLastHour} في ساعة`);
  if (f.adsLastDay > 100) add(40, `${f.adsLastDay} إعلان مضغوط في يوم واحد`);

  // Fresh account pulling near-threshold money out (NOT scale: the old
  // 1500/15000 thresholds were legacy GRAM-era and never fired).
  if (f.accountAgeHours < 1 && f.amount >= 10) add(35, "حساب عمره أقل من ساعة وبيسحب مبلغ كبير");
  else if (f.accountAgeHours < 24 && f.amount >= 18) add(25, "حساب جديد (أقل من يوم) وبيسحب مبلغ كبير");

  // Same payout wallet shared by many accounts (multi-account farm).
  if (f.sameWalletAccounts > 4) add(45, `نفس المحفظة مربوطة بـ ${f.sameWalletAccounts} حسابات`);
  else if (f.sameWalletAccounts > 2) add(25, `نفس المحفظة مربوطة بـ ${f.sameWalletAccounts} حسابات`);

  if (f.referralLoop) add(40, "حلقة إحالة: الداعي والمدعو بيدعوا بعض");

  // Referral farm: many invitees, almost none paid activation, big withdraw.
  if (f.invitees >= 20 && f.verifiedInvitees / f.invitees < 0.05 && f.amount >= 10)
    add(20, `مدعوين كتير (${f.invitees}) وقلة منهم فعّلوا (${f.verifiedInvitees})`);

  // Balance far above anything the account could have earned.
  const bound = earningsBound(f);
  const lifetime = f.amount + f.paidWithdrawalsTotal;
  if (lifetime > bound * 3 + 100) add(60, `السحب (${lifetime.toFixed(2)}) أكبر بكتير من أقصى كسب ممكن (${bound.toFixed(2)})`);
  else if (lifetime > bound * 2 + 50) add(30, `السحب (${lifetime.toFixed(2)}) أعلى من الكسب المتوقع (${bound.toFixed(2)})`);

  if (f.withdrawalsLastDay >= 5) add(20, `${f.withdrawalsLastDay} طلبات سحب في يوم واحد`);

  score = Math.min(100, score);
  return { score, reasons, verdict: score >= 50 ? "hold" : "approve" };
}

/** Optional AI second opinion (OpenAI-compatible). Never overrides a hard
    rules hold; can only turn a borderline approve into a hold. */
export async function aiReview(f: ReviewFacts, rules: Review): Promise<Review> {
  const key = process.env["AI_REVIEW_API_KEY"];
  if (!key || rules.verdict === "hold") return rules;
  if (rules.score === 0 && f.amount < 1) return rules; // legit small: don't spend AI calls
  const url = process.env["AI_REVIEW_URL"] ?? "https://api.openai.com/v1/chat/completions";
  const model = process.env["AI_REVIEW_MODEL"] ?? "gpt-4o-mini";
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        model, temperature: 0, response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "You review crypto mini-app withdrawal requests for fraud. Reply JSON only: {\"verdict\":\"approve\"|\"hold\",\"reason\":\"short\"}. Hold only on clear scam signals; normal small withdrawals approve." },
          { role: "user", content: JSON.stringify({ facts: f, rulesScore: rules.score, rulesReasons: rules.reasons, earningsBound: earningsBound(f) }) },
        ],
      }),
    });
    if (!r.ok) return rules;
    const j = (await r.json()) as any;
    const out = JSON.parse(j.choices?.[0]?.message?.content ?? "{}");
    if (out.verdict === "hold")
      return { ...rules, verdict: "hold", ai: String(out.reason ?? "AI hold"), reasons: [...rules.reasons, `مراجعة ذكاء اصطناعي: ${out.reason ?? "اشتباه"}`] };
    return { ...rules, ai: String(out.reason ?? "AI approve") };
  } catch {
    return rules; // AI down -> rules decide, payouts don't stall
  }
}
