/* AdsGram ONLY in this app (Hamza 2026-12-17): Monetag is for new apps
   only, and there is no direct-link fallback here. Three blocks, one per
   placement: reward, interstitial (navigation), task (web component).
   Click condition: reward counts only if the player tapped the ad itself,
   detected by visibility/focus loss while the ad is showing. */
export const ADSGRAM_BLOCKS = {
  interstitial: "int-64014",
  reward: "64995",
  task: "task-65381",
} as const;
interface AdsgramController { show: () => Promise<{ error?: boolean; description?: string }>; destroy?: () => void }
declare global {
  interface Window {
    Adsgram?: { init: (opts: { blockId: string }) => AdsgramController };
    [k: string]: unknown;
  }
}
export const adsReady = () => typeof window !== "undefined" && typeof window.Adsgram?.init === "function";
let sdkPromise: Promise<boolean> | null = null;
/** Ensure AdsGram SDK actually loaded (async head script can fail/be late in
    Telegram webview): inject it ourselves if missing, wait up to 10s. */
export function ensureAdsgramSdk(): Promise<boolean> {
  if (adsReady()) return Promise.resolve(true);
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<boolean>((resolve) => {
    const started = Date.now();
    if (!document.querySelector('script[src*="sad.adsgram.ai"]')) {
      const el = document.createElement("script");
      el.src = "https://sad.adsgram.ai/js/sad.min.js";
      el.async = true;
      document.head.appendChild(el);
    }
    const iv = setInterval(() => {
      if (adsReady()) { clearInterval(iv); resolve(true); }
      else if (Date.now() - started > 10_000) { clearInterval(iv); sdkPromise = null; resolve(false); }
    }, 200);
  });
  return sdkPromise;
}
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
async function showAdsgram(block: string): Promise<boolean> {
  if (!(await ensureAdsgramSdk())) throw new Error("no-fill");
  // Suppress AdsGram SDK's own "no ads" Telegram popup so a no-fill is
  // silent (no popup spam), especially on navigation interstitials.
  const tg = (window as any).Telegram?.WebApp;
  const origAlert = tg?.showAlert, origPopup = tg?.showPopup, origWinAlert = window.alert;
  const swallow = (_msg?: unknown, cb?: () => void) => { try { cb?.(); } catch {} };
  if (tg) { tg.showAlert = swallow; tg.showPopup = (_p: unknown, cb?: () => void) => swallow(undefined, cb); }
  window.alert = () => {};
  try {
    return await withClickDetection(async () => {
      // Fresh controller per show: a cached controller is destroyed after
      // show()/error and reusing it makes every later ad fail (this is what
      // stopped Bo navigation ads after the first attempt).
      const c = window.Adsgram!.init({ blockId: block });
      try {
        const result = await Promise.race([
          c.show(),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error("ad-timeout")), 45_000)),
        ]);
        if (result?.error) throw new Error(result.description || "Ad was not completed");
      } finally { try { c.destroy?.(); } catch { /* ignore */ } }
    });
  } finally {
    if (tg) { tg.showAlert = origAlert; tg.showPopup = origPopup; }
    window.alert = origWinAlert;
  }
}
/**
 * Shows an AdsGram ad. Resolves { clicked } — with requireClick (default)
 * it throws when the player never tapped, so no reward is credited.
 * Random navigation ads pass requireClick:false and credit nothing.
 */
export async function showRewardedAd(
  block: string = ADSGRAM_BLOCKS.reward,
  opts?: { requireClick?: boolean },
): Promise<{ clicked: boolean }> {
  if (typeof window === "undefined") throw new Error("No window");
  const requireClick = opts?.requireClick ?? true;
  const clicked = await showAdsgram(block);
  if (requireClick && !clicked) throw new Error("اضغط على الإعلان نفسه عشان تاخد المكافأة");
  return { clicked };
}

/** Clean a sponsored-task title scraped from AdsGram shadow DOM.
    Garbage like "go._task..." / URLs / long tokens = no title. */
export function cleanSponsoredTitle(raw: string): string {
  const clean = raw.replace(/ابدأ|تحقق|خلصت ✓|Start|Verify|Done/g, " ").replace(/\s+/g, " ").trim();
  if (clean.length < 3 || clean.length > 80) return "";
  if (/go\.|_task|https?:|www\.|[A-Za-z0-9_-]{24,}|[{}<>]|adsgram/i.test(clean)) return "";
  if (!/[A-Za-z\u0600-\u06FF]{3,}/.test(clean)) return "";
  return clean;
}
