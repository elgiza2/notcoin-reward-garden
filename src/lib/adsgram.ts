/** Adsgram rewarded ads. Set the block id from the Adsgram dashboard. */
export const ADSGRAM_BLOCK_ID = "61913";
let adOpen = false;
export const isAdsgramOpen = () => adOpen;

interface AdController { show: () => Promise<{ done: boolean }> }
type AdsgramGlobal = { init: (o: { blockId: string }) => AdController };

/**
 * Shows a rewarded ad and reports whether the player tapped it.
 * Adsgram has no click event, so a tap is detected when the ad sends the player
 * out of the Mini App (page hidden / Telegram "deactivated") while the ad is open.
 */
export async function showAdsgramAd(): Promise<{ done: boolean; clicked: boolean }> {
  const sdk = (window as unknown as { Adsgram?: AdsgramGlobal }).Adsgram;
  if (!sdk || !ADSGRAM_BLOCK_ID) throw new Error("ads unavailable");
  if (adOpen) throw new Error("An ad is already open.");
  adOpen = true;
  let clicked = false;
  const mark = () => { if (document.visibilityState === "hidden") clicked = true; };
  const tg = (window as unknown as { Telegram?: { WebApp?: { onEvent?: (e: string, f: () => void) => void; offEvent?: (e: string, f: () => void) => void } } }).Telegram?.WebApp;
  const leave = () => { clicked = true; };
  document.addEventListener("visibilitychange", mark);
  window.addEventListener("blur", leave);
  tg?.onEvent?.("deactivated", leave);
  try {
    const result = await sdk.init({ blockId: ADSGRAM_BLOCK_ID }).show();
    return { done: !!result.done, clicked };
  } finally {
    adOpen = false;
    document.removeEventListener("visibilitychange", mark);
    window.removeEventListener("blur", leave);
    tg?.offEvent?.("deactivated", leave);
  }
}

