// Telegram start_param resolution for the root chrome. The SDK value alone
// is not reliable: it can be empty on first mount (script race) and some
// clients pass the param only in the URL (tgWebAppStartParam / tgWebAppData
// in hash or query, or a plain ?startapp= on a direct web_app link).

export type StartParamSources = {
  sdkStartParam?: string | null;
  search?: string;
  hash?: string;
};

/** First start_param found across SDK + URL sources, or "". */
export function parseStartParam({ sdkStartParam, search = "", hash = "" }: StartParamSources): string {
  if (sdkStartParam) return String(sdkStartParam);
  for (const src of [hash.replace(/^#/, ""), search.replace(/^\?/, "")]) {
    if (!src) continue;
    const params = new URLSearchParams(src);
    const direct = params.get("tgWebAppStartParam") || params.get("startapp");
    if (direct) return direct;
    const data = params.get("tgWebAppData");
    if (data) {
      const inner = new URLSearchParams(data).get("start_param");
      if (inner) return inner;
    }
  }
  return "";
}

/** startapp=101 / startapp=admin opens the admin panel. */
export const isAdminStartParam = (sp: string): boolean => sp === "101" || sp === "admin";

/**
 * Where the root chrome should send the user on app open, or null to stay.
 * Admin wins over welcome; `adminHandled` is per app-open (in-memory), so
 * reopening with startapp=101 lands on /101 every time, while navigating
 * away from /101 inside the same open does not bounce back.
 */
export function initialRoute(opts: {
  pathname: string;
  startParam: string;
  welcomed: boolean;
  adminHandled: boolean;
}): "/101" | "/welcome" | "/friends" | null {
  if (opts.startParam === "contests" && opts.pathname !== "/friends") return "/friends";
  const admin = isAdminStartParam(opts.startParam) || opts.pathname === "/101";
  if (admin && opts.pathname !== "/101" && !opts.adminHandled) return "/101";
  if (!admin && !opts.welcomed && opts.pathname !== "/welcome") return "/welcome";
  return null;
}
