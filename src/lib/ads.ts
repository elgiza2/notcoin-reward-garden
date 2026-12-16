/* AdsNot ads (SDK sad.min.js loaded in the root head) with the existing
   Monetag zone as fallback. Three AdsNot blocks, one per placement:
   reward (main watch button), interstitial (navigation), task
   (sponsored-task web component on the friends page — never init/show).
   Click condition: a reward only counts if the player tapped the ad itself.
   Neither network exposes a click event, so a tap is detected by the app
   losing visibility/focus while the ad is showing (the ad link opens). */
// TODO(HOR): placeholder block ids from the NOT app — Hamza will create this
// app's own AdsNot blocks (reward/interstitial/task) and replace them.
export const ADSNOT_BLOCKS = {
  interstitial: "int-65378",
  reward: "65380",
  task: "task-65381",
} as const;
/** Existing Monetag rewarded zone, used only when AdsNot can't fill. */
export const MONETAG_ZONE = "12288175";
/** Hamza's direct ad link (2026-12-16), final fallback placement for
    rewarded ad actions + sponsored tasks in this app only. */
export const AD_LINK = "https://uplcm.com/4/8586234";

/**
 * Opens the direct ad link. Click condition: the tap opens the link, and
 * the reward only counts once the player comes back to the app after
 * actually visiting it (>=4s away). Instant return = no credit.
 */
async function showAdLink(): Promise<boolean> {
  const tg = (window as { Telegram?: { WebApp?: { openLink?: (u: string) => void } } }).Telegram?.WebApp;
  const started = Date.now();
  let left = false;
  const onHidden = () => { if (document.visibilityState === "hidden") left = true; };
  const onBlur = () => { left = true; };
  document.addEventListener("visibilitychange", onHidden);
  window.addEventListener("blur", onBlur);
  try {
    if (tg?.openLink) tg.openLink(AD_LINK);
    else window.open(AD_LINK, "_blank");
    // Wait for the player to leave and come back (max 3 min).
    await new Promise<void>((resolve) => {
      const iv = setInterval(() => {
        const back = document.visibilityState === "visible" && document.hasFocus();
        if ((left && back) || Date.now() - started > 180_000) { clearInterval(iv); resolve(); }
      }, 400);
    });
  } finally {
    document.removeEventListener("visibilitychange", onHidden);
    window.removeEventListener("blur", onBlur);
  }
  return left && Date.now() - started >= 4_000;
}

interface AdsgramController { show: () => Promise<{ error?: boolean; description?: string }>; destroy?: () => void }
declare global {
  interface Window {
    Adsgram?: { init: (opts: { blockId: string }) => AdsgramController };
    [k: string]: unknown;
  }
}
const controllers = new Map<string, AdsgramController>();
function controller(block: string): AdsgramController {
  let c = controllers.get(block);
  if (!c) { c = window.Adsgram!.init({ blockId: block }); controllers.set(block, c); }
  return c;
}
export const adsReady = () => typeof window !== "undefined" && typeof window.Adsgram?.init === "function";

/** Runs `show` while watching for the tap (visibility/focus loss). */
async function withClickDetection(show: () => Promise<void>): Promise<boolean> {
  let clicked = false;
  const onHidden = () => { if (document.visibilityState === "hidden") clicked = true; };
  const onBlur = () => { clicked = true; };
  document.addEventListener("visibilitychange", onHidden);
  window.addEventListener("blur", onBlur);
  try { await show(); } finally {
    document.removeEventListener("visibilitychange", onHidden);
    window.removeEventListener("blur", onBlur);
  }
  return clicked;
}

/**
 * Shows a rewarded ad. Resolves { clicked } — with requireClick (default) it
 * throws when the player never tapped the ad, so no reward is credited.
 * Random navigation ads pass requireClick:false and credit nothing.
 */
export async function showRewardedAd(
  block: string = ADSNOT_BLOCKS.interstitial,
  opts?: { requireClick?: boolean },
): Promise<{ clicked: boolean }> {
  if (typeof window === "undefined") throw new Error("No window");
  for (let i = 0; i < 12 && !adsReady(); i++) await new Promise((r) => setTimeout(r, 250));
  const requireClick = opts?.requireClick ?? true;
  let clicked = false;
  try {
    if (adsReady()) {
      clicked = await withClickDetection(async () => {
        const result = await controller(block).show();
        if (result?.error) throw new Error(result.description || "Ad was not completed");
      });
    } else {
      const fn = window[`show_${MONETAG_ZONE}`] as undefined | (() => Promise<void>);
      if (!fn) throw new Error("no-fill");
      clicked = await withClickDetection(() => fn());
    }
  } catch {
    // Networks couldn't fill: direct ad link placement (rewarded actions
    // only — never hijack random navigation ads with an external link).
    if (!requireClick) throw new Error("Ad was not completed");
    clicked = await showAdLink();
  }
  if (requireClick && !clicked) throw new Error("اضغط على الإعلان نفسه عشان تاخد المكافأة");
  return { clicked };
}
