// Every picture the Gram Garden app uses, in one place.
import energyBox from "@/assets/zro/energy-box.png";
import gift from "@/assets/zro/gift.png";
import gramCoin from "@/assets/zro/gram-coin.png";
import season from "@/assets/zro/season.png";
import wallet from "@/assets/zro/wallet.png";
import boLogo from "@/assets/garden-logo.png";
import figBubble from "@/assets/figures/bubble.png";
import figKai from "@/assets/figures/kai.png";
import figVolt from "@/assets/figures/volt.png";
import figPixel from "@/assets/figures/pixel.png";
import figRin from "@/assets/figures/rin.png";
import figOrbit from "@/assets/figures/orbit.png";
import figOni from "@/assets/figures/oni.png";
import figDrip from "@/assets/figures/drip.png";
import figOniX from "@/assets/figures/oni-x.png";
import figDripGold from "@/assets/figures/drip-gold.png";
import figCrowd from "@/assets/figures/crowd.jpg";
import figFar from "@/assets/figures/far.png";
import iconCollection from "@/assets/icons/collection.png";
import iconBoxes from "@/assets/icons/boxes.png";
import iconTasks from "@/assets/icons/tasks.png";
import iconFriends from "@/assets/icons/friends.png";
import iconSets from "@/assets/icons/sets.png";
import iconWallet from "@/assets/icons/wallet.png";
import iconTv from "@/assets/icons/tv.png";
import iconGift from "@/assets/icons/gift.png";
import iconCheck from "@/assets/icons/check.png";
import iconShare from "@/assets/icons/share.png";
import iconSpin from "@/assets/icons/spin.png";
import iconLucky from "@/assets/icons/lucky.png";
import iconStreak from "@/assets/icons/streak.png";


export const GRAM_ICON = gramCoin;
/** Gram Garden logo: white B-swirl mark. */
export const BO_LOGO = boLogo;
export const WALLET_ICON = iconWallet;
export const ICONS = { collection: iconCollection, boxes: iconBoxes, tasks: iconTasks, friends: iconFriends, sets: iconSets, wallet: iconWallet, tv: iconTv, gift: iconGift, check: iconCheck, share: iconShare, spin: iconSpin, lucky: iconLucky, streak: iconStreak };
export const GIFT = iconGift;
/** FIGGO figures ARE the mining tiers: one chunky vinyl figure per tier,
 *  flood colour per figure, black base (original art generated locally). */
export const SERVER_IMAGES: Record<string, string> = {
  s0: figBubble, s1: figKai, s2: figVolt, s3: figPixel, s4: figRin,
  s5: figOrbit, s6: figOni, s7: figDrip, s8: figOni, s9: figDrip,
};
/** The eight core figures in a crowd strip for the home hero. */
export const CROWD_IMAGE = figCrowd;
export const FAR_CROWD = figFar;

/** Bottom-nav icons: the original glossy 3D pictures. */
export const NAV_ITEMS = [
  { to: "/", label: "Figures", icon: iconCollection },
  { to: "/boxes", label: "Boxes", icon: iconBoxes },
  { to: "/tasks", label: "Tasks", icon: iconTasks },
  { to: "/friends", label: "Friends", icon: iconFriends },
  { to: "/spin", label: "Luck", icon: iconSpin },
  { to: "/sets", label: "Sets", icon: iconSets },
  { to: "/wallet", label: "Wallet", icon: iconWallet },
] as const;

/** Every app image, so the welcome screen can download and cache them up front. */
export const ALL_IMAGES: string[] = [boLogo, gramCoin, iconWallet, iconGift, iconCollection, iconBoxes, iconTasks, iconFriends, iconSets, season, figCrowd, ...Object.values(SERVER_IMAGES)];
