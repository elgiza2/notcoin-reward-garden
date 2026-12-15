// Lets a full-screen view (like a running game) take over Telegram's Back button.
// The root layout calls `runBackOverride()` first and only navigates when nothing claimed it.
let override: (() => void) | null = null;

export function setBackOverride(fn: (() => void) | null) {
  override = fn;
  const bb = (window as any).Telegram?.WebApp?.BackButton;
  if (fn) bb?.show?.();
}

export function runBackOverride(): boolean {
  if (!override) return false;
  override();
  return true;
}

/** True inside Telegram, where the native Back button exists. */
export const hasTgBack = () => {
  const tg = (window as any).Telegram?.WebApp;
  return !!tg?.BackButton && !!tg?.platform && tg.platform !== "unknown";
};
