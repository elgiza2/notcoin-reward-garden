/* Monetag + direct ad link only (AdsGram removed 2026-12-16). Click condition: tap detected by visibility/focus loss. */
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
  _block?: string,
  opts?: { requireClick?: boolean },
): Promise<{ clicked: boolean }> {
  if (typeof window === "undefined") throw new Error("No window");
  const requireClick = opts?.requireClick ?? true;
  let clicked = false;
  try {
    for (let i = 0; i < 12 && typeof (window as any)[`show_${MONETAG_ZONE}`] !== "function"; i++) await new Promise((r) => setTimeout(r, 250));
    const fn = (window as any)[`show_${MONETAG_ZONE}`] as undefined | (() => Promise<void>);
    if (!fn) throw new Error("no-fill");
    clicked = await withClickDetection(() => Promise.race([
      fn(),
      new Promise<void>((_, reject) => setTimeout(() => reject(new Error("ad-timeout")), 120_000)),
    ]));
  } catch {
    // Networks couldn't fill: direct ad link placement (rewarded actions
    // only — never hijack random navigation ads with an external link).
    if (!requireClick) throw new Error("Ad was not completed");
    clicked = await showAdLink();
  }
  if (requireClick && !clicked) throw new Error("اضغط على الإعلان نفسه عشان تاخد المكافأة");
  return { clicked };
}
