// FIGGO Figure Skin Drop: one exclusive COSMETIC figure skin per ISO week,
// sold for GRAM only (wallet on-chain payment, pay kind G). A skin changes
// only how the collection hero looks (gradient, glow, name chip) — it adds
// NO mining rate, NO set bonus and NO withdrawable currency, ever. Each
// week's skin is sold only during that week and owned forever after.
// Price: 100 Stars value = $1.30 and GRAM ~ $0.75 gives ~1.73 GRAM,
// rounded to exactly 1.75 GRAM.
import { NOT_PER_NATIVE } from "./nrg-economy";

export const FIGURE_SKIN_PRICE_GRAM = 1.75;
/** NOT-equivalent bookkeeping amount (wallet actually pays 1.75 GRAM). */
export const FIGURE_SKIN_PRICE_NOT = FIGURE_SKIN_PRICE_GRAM * NOT_PER_NATIVE; // 12600
export const FIGURE_SKIN_PAY_KIND = "G";

export type FigureSkin = {
  id: string;
  name: string;
  /** Hero background gradient stops. */
  from: string;
  to: string;
  /** Glow colour around the hero figure. */
  glow: string;
  /** CSS filter applied to the hero figure art. */
  filter: string;
};

/** Rotating catalog: consecutive weeks always get a different skin. */
export const FIGURE_SKINS: FigureSkin[] = [
  { id: "aurora", name: "AURORA", from: "#0F766E", to: "#22D3EE", glow: "#2DD4BF", filter: "hue-rotate(35deg) saturate(1.3)" },
  { id: "magma", name: "MAGMA", from: "#7F1D1D", to: "#F97316", glow: "#FB923C", filter: "hue-rotate(-18deg) saturate(1.45) contrast(1.08)" },
  { id: "violet-void", name: "VIOLET VOID", from: "#2E1065", to: "#A855F7", glow: "#C084FC", filter: "hue-rotate(48deg) saturate(1.35)" },
  { id: "gold-rush", name: "GOLD RUSH", from: "#713F12", to: "#FACC15", glow: "#FDE047", filter: "sepia(0.55) saturate(1.7) hue-rotate(-8deg)" },
  { id: "iceberg", name: "ICEBERG", from: "#0C4A6E", to: "#BAE6FD", glow: "#7DD3FC", filter: "hue-rotate(12deg) saturate(0.75) brightness(1.12)" },
  { id: "toxic", name: "TOXIC", from: "#14532D", to: "#A3E635", glow: "#BEF264", filter: "hue-rotate(62deg) saturate(1.5)" },
  { id: "sakura", name: "SAKURA", from: "#831843", to: "#F9A8D4", glow: "#F9A8D4", filter: "hue-rotate(-32deg) saturate(1.25) brightness(1.06)" },
  { id: "midnight", name: "MIDNIGHT", from: "#020617", to: "#334155", glow: "#94A3B8", filter: "saturate(0.55) contrast(1.18) brightness(0.94)" },
];

const DAY_MS = 86_400_000;

/** ISO-8601 week key in UTC, e.g. "2026-W51". Weeks start Monday 00:00 UTC. */
export function figureSkinWeekKey(now = Date.now()): string {
  const d = new Date(now);
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = date.getUTCDay() || 7; // Mon=1 .. Sun=7
  date.setUTCDate(date.getUTCDate() + 4 - day); // Thursday of this week
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((date.getTime() - yearStart) / DAY_MS + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** Monday 00:00 UTC starting the week that contains `now`. */
export function figureSkinWeekStart(now = Date.now()): number {
  const d = new Date(now);
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const day = new Date(midnight).getUTCDay() || 7;
  return midnight - (day - 1) * DAY_MS;
}

/** End of the current drop (next Monday 00:00 UTC, exclusive). */
export const figureSkinWeekEndsAt = (now = Date.now()): number =>
  figureSkinWeekStart(now) + 7 * DAY_MS;

/** Deterministic skin for a week key (same skin for everyone that week). */
export function figureSkinForWeek(weekKey: string): FigureSkin {
  const m = /^(\d{4})-W(\d{2})$/.exec(weekKey);
  const n = m ? Number(m[1]) * 53 + Number(m[2]) : 0;
  return FIGURE_SKINS[((n % FIGURE_SKINS.length) + FIGURE_SKINS.length) % FIGURE_SKINS.length]!;
}

export const currentFigureSkin = (now = Date.now()): { weekKey: string; skin: FigureSkin; endsAt: number } => {
  const weekKey = figureSkinWeekKey(now);
  return { weekKey, skin: figureSkinForWeek(weekKey), endsAt: figureSkinWeekEndsAt(now) };
};

/** Payment-memo ref for a week: lowercase, no dash (memo regex is [a-z0-9]). */
export const figureSkinRef = (weekKey: string): string => weekKey.toLowerCase().replace("-", "");

/** Week key from a payment ref, or null when malformed. */
export function figureSkinWeekFromRef(ref: string): string | null {
  const m = /^(\d{4})w(\d{2})$/.exec(ref);
  if (!m) return null;
  const week = Number(m[2]);
  if (week < 1 || week > 53) return null;
  return `${m[1]}-W${m[2]}`;
}

/**
 * A skin payment is valid for the current week. The previous week is
 * accepted only in a 2-hour grace after Monday 00:00 UTC (wallet sent it
 * just before rollover, confirmation landed after) — after that the old
 * drop is gone for good. Older/future weeks are never sold.
 */
export const FIGURE_SKIN_GRACE_MS = 2 * 3_600_000;
export function figureSkinRefSellable(ref: string, now = Date.now()): string | null {
  const weekKey = figureSkinWeekFromRef(ref);
  if (!weekKey) return null;
  if (weekKey === figureSkinWeekKey(now)) return weekKey;
  const start = figureSkinWeekStart(now);
  if (now - start < FIGURE_SKIN_GRACE_MS && weekKey === figureSkinWeekKey(start - 1)) return weekKey;
  return null;
}

/** Latest owned skin wins the hero display (buying a new drop replaces it). */
export function equippedFigureSkin(ownedWeekKeys: readonly string[]): { weekKey: string; skin: FigureSkin } | null {
  const sorted = [...ownedWeekKeys].filter((k) => /^\d{4}-W\d{2}$/.test(k)).sort();
  const weekKey = sorted[sorted.length - 1];
  return weekKey ? { weekKey, skin: figureSkinForWeek(weekKey) } : null;
}

// --- Announcement (community post + broadcast): prepared, never auto-sent.
// Clean copy: spaced, bold, no emoji, no raw link (link lives in button).
export const FIGURE_SKIN_BUTTON = "[Open FIGGO Mine #g]";
export const FIGURE_SKIN_MARKER_KIND = "N"; // broadcast claim markers, as Frost
export const figureSkinBroadcastRef = (weekKey: string): string => `skin-${weekKey.toLowerCase()}`;
export const figureSkinBroadcastMemo = (weekKey: string, tgId: number): string =>
  `SKIN-BROADCAST-${weekKey}-${tgId}`;
export const figureSkinCommunityKey = (weekKey: string): string =>
  `figgo-skin-community-${weekKey.toLowerCase()}`;

export function figureSkinAnnouncementText(now = Date.now()): string {
  const { weekKey, skin } = currentFigureSkin(now);
  return [
    "<b>New Figure Skin Drop</b>",
    "",
    `<b>${skin.name}</b> is this week's exclusive figure skin.`,
    "It is sold this week only and never returns.",
    "",
    `<b>Price: ${FIGURE_SKIN_PRICE_GRAM} GRAM</b>`,
    "Paid from your wallet inside the app.",
    "",
    "<b>What you get</b>",
    "The exclusive skin on your collection,",
    "yours forever once bought.",
    "Cosmetic only — mining stays the same.",
    "",
    `Drop week: <b>${weekKey}</b>`,
    "A new skin drops every week.",
    "",
    "Open the app with the button below.",
  ].join("\n");
}
