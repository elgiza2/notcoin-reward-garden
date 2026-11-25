/** One clean daily channel post: bold text, no emoji, picture, open-app button. Rotates by day. */
import welcomeAsset from "@/assets/nors-welcome.jpg.asset.json";
import rewardsAsset from "@/assets/nors-rewards.jpg.asset.json";
import { MINI_APP_URL, BOT_URL } from "./bot";
import { withdrawalOpenDateLabel } from "./mining";

export const COMMUNITY_CHAT_ID = -1004311142881;
const photos = [welcomeAsset.url, rewardsAsset.url].map((u) => new URL(u, MINI_APP_URL).href);
const texts = [
  "A new day, a new mining session. Open nors and start mining NOT now.",
  "Your mining sessions credit NOT automatically. Check your balance today.",
  "Complete missions in nors and grow your NOT balance at live prices.",
  "Invite your friends to nors and earn rewards together.",
  "Upgrade with a mining server and boost every session reward.",
  "Watch an ad, tap it and earn extra rewards in nors.",
  "Keep mining every day and stay ready for withdrawals.",
];

export const dailyPost = (date: Date) => {
  const day = Math.floor(date.getTime() / 86_400_000);
  return {
    chat_id: COMMUNITY_CHAT_ID,
    photo: photos[day % photos.length],
    caption: `<b>${texts[day % texts.length]}\n\nWithdrawals open on ${withdrawalOpenDateLabel()}.</b>`,
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: [[{ text: "Open the app", url: `${BOT_URL}?startapp` }]] },
  };
};
