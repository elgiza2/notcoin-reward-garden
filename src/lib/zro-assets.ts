// Every picture the Gram Garden app uses, in one place.
import bolt from "@/assets/zro/bolt.png";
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

export const GRAM_ICON = gramCoin;
/** Gram Garden logo: white B-swirl mark. */
export const BO_LOGO = boLogo;
export const WALLET_ICON = wallet;
export const GIFT = gift;
/** FIGGO figures ARE the mining tiers: one chunky vinyl figure per tier,
 *  flood colour per figure, black base (original art generated locally). */
export const SERVER_IMAGES: Record<string, string> = {
  s0: figBubble, s1: figKai, s2: figVolt, s3: figPixel, s4: figRin,
  s5: figOrbit, s6: figOni, s7: figDrip, s8: figOniX, s9: figDripGold,
};
/** The eight core figures in a crowd strip for the home hero. */
export const CROWD_IMAGE = figCrowd;

/** Bottom-nav icons: the original glossy 3D pictures. */
export const NAV_ITEMS = [
  { to: "/", label: "التعدين", icon: bolt },
  { to: "/servers", label: "الشخصيات", icon: energyBox },
  { to: "/contests", label: "المسابقات", icon: gift },
  { to: "/rewards", label: "الأصدقاء", icon: season },
  { to: "/wallet", label: "المحفظة", icon: wallet },
] as const;

/** Every app image, so the welcome screen can download and cache them up front. */
export const ALL_IMAGES: string[] = [boLogo, gramCoin, wallet, gift, bolt, energyBox, season, figCrowd, ...Object.values(SERVER_IMAGES)];
