/* AdsGram first (FIGGO blocks, Hamza 2026-12-16), Monetag second,
   direct ad link last. Click condition on every placement: tap
   detected by visibility/focus loss; no tap = no credit. */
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
async function showAdsgram(block: string): Promise<boolean> {
  if (!(await ensureAdsgramSdk())) throw new Error("no-fill");
  // Suppress AdsGram SDK's own "no ads" Telegram popup: intercept
  // showAlert/showPopup/alert during show so no-fill falls through
  // immediately to Monetag/direct instead of blocking on a dialog.
  const tg = (window as any).Telegram?.WebApp;
  const origAlert = tg?.showAlert, origPopup = tg?.showPopup, origWinAlert = window.alert;
  const swallow = (msg?: unknown, cb?: () => void) => { try { cb?.(); } catch {} };
  if (tg) { tg.showAlert = swallow; tg.showPopup = (_p: unknown, cb?: () => void) => swallow(undefined, cb); }
  window.alert = () => {};
  try {
  return await withClickDetection(async () => {
    // Fresh controller per show: a cached controller is destroyed after
    // show()/error and reusing it makes every later ad fail.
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
/** FIGGO Monetag rewarded zone (Hamza 2026-12-17), used only when AdsNot can't fill. */
export const MONETAG_ZONE = "12369124";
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
        // Never left (link blocked / not tapped): give up fast instead of
        // locking every ad button for 3 minutes.
        if ((left && back) || (!left && Date.now() - started > 20_000) || Date.now() - started > 180_000) { clearInterval(iv); resolve(); }
      }, 400);
    });
  } finally {
    document.removeEventListener("visibilitychange", onHidden);
    window.removeEventListener("blur", onBlur);
  }
  return left && Date.now() - started >= 4_000;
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

/**
 * Shows a rewarded ad. Resolves { clicked } — with requireClick (default) it
 * throws when the player never tapped the ad, so no reward is credited.
 * Random navigation ads pass requireClick:false and credit nothing.
 */
export async function showRewardedAd(
  block: string = ADSGRAM_BLOCKS.reward,
  opts?: { requireClick?: boolean },
): Promise<{ clicked: boolean }> {
  if (typeof window === "undefined") throw new Error("No window");
  const requireClick = opts?.requireClick ?? true;
  let clicked = false;
  try {
    clicked = await showAdsgram(block);
  } catch {
   try {
    for (let i = 0; i < 40 && typeof (window as any)[`show_${MONETAG_ZONE}`] !== "function"; i++) await new Promise((r) => setTimeout(r, 250));
    const fn = (window as any)[`show_${MONETAG_ZONE}`] as undefined | (() => Promise<void>);
    if (!fn) throw new Error("no-fill");
    clicked = await withClickDetection(() => Promise.race([
      fn(),
      new Promise<void>((_, reject) => setTimeout(() => reject(new Error("ad-timeout")), 45_000)),
    ]));
   } catch {
    // Networks couldn't fill: direct ad link placement (rewarded actions
    // only — never hijack random navigation ads with an external link).
    if (!requireClick) throw new Error("Ad was not completed");
    clicked = await showAdLink();
   }
  }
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
