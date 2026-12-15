/* AdsGram ads (SDK sad.min.js loaded in the root head) with the existing
   Monetag zone as fallback. Three AdsGram blocks, one per placement:
   reward (main watch button), interstitial (navigation), task
   (sponsored-task web component on the friends page — never init/show).
   Click condition: a reward only counts if the player tapped the ad itself.
   Neither network exposes a click event, so a tap is detected by the app
   losing visibility/focus while the ad is showing (the ad link opens). */
// TODO(HOR): placeholder block ids from the GRAM app — Hamza will create this
// app's own AdsGram blocks (reward/interstitial/task) and replace them.
export const ADSGRAM_BLOCKS = {
  interstitial: "int-65378",
  reward: "65380",
  task: "task-65381",
} as const;
/** Existing Monetag rewarded zone, used only when AdsGram can't fill. */
export const MONETAG_ZONE = "12288175";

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
  block: string = ADSGRAM_BLOCKS.interstitial,
  opts?: { requireClick?: boolean },
): Promise<{ clicked: boolean }> {
  if (typeof window === "undefined") throw new Error("No window");
  for (let i = 0; i < 12 && !adsReady(); i++) await new Promise((r) => setTimeout(r, 250));
  const requireClick = opts?.requireClick ?? true;
  let clicked = false;
  if (adsReady()) {
    clicked = await withClickDetection(async () => {
      const result = await controller(block).show();
      if (result?.error) throw new Error(result.description || "Ad was not completed");
    });
  } else {
    const fn = window[`show_${MONETAG_ZONE}`] as undefined | (() => Promise<void>);
    if (!fn) throw new Error("الإعلان مش جاهز، جرب كمان شوية");
    clicked = await withClickDetection(() => fn());
  }
  if (requireClick && !clicked) throw new Error("اضغط على الإعلان نفسه عشان تاخد المكافأة");
  return { clicked };
}
