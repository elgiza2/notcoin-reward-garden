import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { initData, waitInitData } from "@/hooks/use-zro";
import { zroMe } from "@/lib/zro.functions";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useLocation,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode } from "react";
import { initialRoute, parseStartParam } from "@/lib/start-param";
import { InlineNotices } from "@/lib/notify";
import { startI18n } from "@/lib/i18n";
import BottomNav from "@/components/zro/BottomNav";
import AutoAds from "@/components/zro/AutoAds";
import { ensureAdsgramSdk } from "@/lib/ads";

import { runBackOverride } from "@/lib/tg-back";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-7xl font-extrabold">404</h1>
        <p className="mt-2 text-sm text-muted-foreground">الصفحة دي مش موجودة.</p>
        <Link to="/" className="btn-glossy btn-accent mt-6 inline-flex rounded-full px-6 py-2.5 font-display font-bold">
          ارجع للتعدين
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-xl font-bold">حصلت مشكلة في التحميل</h1>
        <button
          onClick={() => {
            router.invalidate();
            reset();
          }}
          className="btn-glossy btn-accent mt-6 inline-flex rounded-full px-6 py-2.5 font-display font-bold"
        >
          حاول تاني
        </button>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover",
      },
      { name: "theme-color", content: "#06231a" },
      { title: "FIGGO Mine — Mine NOT" },
      { name: "description", content: "Collect vinyl figures, open NOT boxes and mine NOT. Verify once with 0.05 GRAM." },
      { property: "og:title", content: "FIGGO Mine — Mine NOT" },
      { property: "og:description", content: "Collect vinyl figures and mine NOT in Telegram. Daily NOT box, verify once with 0.05 GRAM, no withdrawal fees." },
      { property: "og:image", content: "https://notcoin-reward-garden.lovable.app/figgo-start.jpg" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Baloo+Bhaijaan+2:wght@500;600;700;800&family=Rubik:wght@400;500;600;700&display=swap",
      },
    ],
    scripts: [
      { src: "https://telegram.org/js/telegram-web-app.js" },
      { src: "https://sad.adsgram.ai/js/sad.min.js", async: true },
      { src: "https://libtl.com/sdk.js", "data-zone": "12369124", "data-sdk": "show_12369124", async: true } as any,
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <InlineNotices />
      <TelegramChrome />
      <Outlet />
      <AutoAds />
      <BottomNav />
    </QueryClientProvider>
  );
}

/** Full-screen Telegram app: Telegram's own back button replaces in-app back links. */
function TelegramChrome() {
  const { pathname } = useLocation();
  const router = useRouter();
  const qc = useQueryClient();
  // Warm every page's data once at app open so switching tabs is instant.
  useEffect(() => {
    const pre = [["zro-me", async () => zroMe({ data: { initData: await waitInitData() } })]] as const;
    for (const [k, fn] of pre) qc.prefetchQuery({ queryKey: [k], queryFn: fn as () => Promise<unknown> });
    for (const r of ["/", "/tasks", "/boxes", "/friends", "/wallet"]) router.preloadRoute({ to: r as any }).catch(() => {});
  }, [qc, router]);
  // Start after hydration settles so translated text never clashes with server HTML.
  useEffect(() => { const id = setTimeout(startI18n, 400); ensureAdsgramSdk().catch(() => {}); return () => clearTimeout(id); }, []);
  useEffect(() => {
    const tg = (window as any).Telegram?.WebApp;
    tg?.ready?.();
    tg?.expand?.();
    tg?.disableVerticalSwipes?.();
    try { if (tg?.isVersionAtLeast?.("8.0")) tg.requestFullscreen?.(); } catch { /* older client */ }
    if (tg?.platform && tg.platform !== "unknown") document.documentElement.classList.add("tg-app");
  }, []);
  // App-open routing: startapp=101/admin (or a direct /101 web_app link)
  // lands on the admin panel; first visit otherwise goes to welcome.
  // The start_param is polled briefly because the Telegram SDK can populate
  // it after mount, and URL sources are checked too. `adminHandled` is
  // in-memory per app open — reopening with startapp=101 works every time
  // (the old sessionStorage flag blocked every open after the first).
  const adminHandled = useRef(false);
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  useEffect(() => {
    let stop = false;
    const check = () => {
      if (stop) return true;
      initData(); // capture+cache before any navigation strips the hash
      const sp = parseStartParam({
        sdkStartParam: (window as any).Telegram?.WebApp?.initDataUnsafe?.start_param,
        search: window.location.search, hash: window.location.hash,
      });
      const to = initialRoute({
        pathname: pathnameRef.current, startParam: sp,
        welcomed: !!localStorage.getItem("zro_welcomed"), adminHandled: adminHandled.current,
      });
      if (to === "/101" || pathnameRef.current === "/101") adminHandled.current = true;
      if (to) router.navigate({ to });
      return !!sp; // keep polling only while the SDK may still deliver it
    };
    if (check()) return;
    const id = setInterval(() => { if (check()) clearInterval(id); }, 150);
    const timeout = setTimeout(() => clearInterval(id), 3000);
    return () => { stop = true; clearInterval(id); clearTimeout(timeout); };
  }, [router]);
  useEffect(() => {
    const bb = (window as any).Telegram?.WebApp?.BackButton;
    if (!bb) return;
    const back = () => { if (runBackOverride()) return; if (window.history.length > 1) router.history.back(); else router.navigate({ to: "/" }); };
    if (pathname === "/" || pathname === "/welcome") bb.hide(); else bb.show();
    bb.onClick(back);
    return () => bb.offClick(back);
  }, [pathname, router]);
  return null;
}
