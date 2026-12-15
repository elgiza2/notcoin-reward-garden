// Every picture the Gram Garden app uses, in one place.
import bolt from "@/assets/zro/bolt.png";
import energyBox from "@/assets/zro/energy-box.png";
import gift from "@/assets/zro/gift.png";
import gramCoin from "@/assets/zro/gram-coin.png";
import season from "@/assets/zro/season.png";
import wallet from "@/assets/zro/wallet.png";
import boLogo from "@/assets/garden-logo.png";
import serverS0 from "@/assets/servers/s0.jpg";
import serverS1 from "@/assets/servers/s1.jpg";
import serverS2 from "@/assets/servers/s2.jpg";
import serverS3 from "@/assets/servers/s3.jpg";
import serverS4 from "@/assets/servers/s4.jpg";
import serverS5 from "@/assets/servers/s5.jpg";
import serverS6 from "@/assets/servers/s6.jpg";
import serverS7 from "@/assets/servers/s7.svg";
import serverS8 from "@/assets/servers/s8.svg";
import serverS9 from "@/assets/servers/s9.svg";

export const GRAM_ICON = gramCoin;
/** Gram Garden logo: white B-swirl mark. */
export const BO_LOGO = boLogo;
export const WALLET_ICON = wallet;
export const GIFT = gift;
/** One tall gradient image per mining server tier (s0-s6: Hamza's uploads as-is; s7-s9: same style). */
export const SERVER_IMAGES: Record<string, string> = {
  s0: serverS0, s1: serverS1, s2: serverS2, s3: serverS3, s4: serverS4,
  s5: serverS5, s6: serverS6, s7: serverS7, s8: serverS8, s9: serverS9,
};

/** Bottom-nav icons: the original glossy 3D pictures. */
export const NAV_ITEMS = [
  { to: "/", label: "التعدين", icon: bolt },
  { to: "/servers", label: "السيرفرات", icon: energyBox },
  { to: "/contests", label: "المسابقات", icon: gift },
  { to: "/rewards", label: "الأصدقاء", icon: season },
  { to: "/wallet", label: "المحفظة", icon: wallet },
] as const;

/** Every app image, so the welcome screen can download and cache them up front. */
export const ALL_IMAGES: string[] = [boLogo, gramCoin, wallet, gift, bolt, energyBox, season, serverS0, serverS1, serverS2, serverS3, serverS4, serverS5, serverS6, serverS7, serverS8, serverS9];
