// 7-day referral offer announcement copy. Well-spaced on purpose
// (Hamza: «انت كنت لازق الكلام ف بعضه ف اظبط الدنيا اكتر») — blank line
// between every block, no emoji, no bot username in the text.
export const OFFER_TEXT = [
  "<b>7-Day Referral Offer</b>",
  "",
  "Invite your friends to Gram Garden.",
  "",
  "Every verified referral counts.",
  "",
  "<b>10 verified referrals</b>",
  "= 0.10 GRAM",
  "",
  "<b>20 verified referrals</b>",
  "= 0.25 GRAM",
  "",
  "<b>50 verified referrals</b>",
  "= 0.6 GRAM",
  "",
  "<b>100 verified referrals</b>",
  "= 1.5 GRAM",
  "",
  "Claim one tier, or wait for a higher one.",
  "Claiming resets your offer count to zero.",
  "",
  "A referral is verified when your friend",
  "pays the one-time verification fee.",
  "",
  "The offer ends on 23 December.",
  "",
  "Start inviting with the button below.",
].join("\n");

export const OFFER_BUTTON = "[Invite friends #g]";
export const OFFER_URL = "https://t.me/GramGardenBot?startapp=home";

export function offerKeyOk(request: Request): boolean {
  const envKey = process.env["PAYOUT_RETRY_KEY"];
  const given = request.headers.get("x-retry-key") ?? "";
  return !!envKey && given.length === envKey.length && given === envKey;
}
