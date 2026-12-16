import { useEffect, useState, type ReactNode } from "react";
import ProfileHeader from "./ProfileHeader";
import { useZro } from "@/hooks/use-zro";
import { getTelegramUserSync, type TelegramUserInfo } from "@/lib/telegram-user";
import { APP_NAME } from "@/lib/zro-brand";

/** FIGGO poster wordmark: giant white italic word on a black strip. */
export function Wordmark() {
  return (
    <h1 dir="ltr" className="figgo-card -rotate-1 bg-black px-4 py-2.5 text-center">
      <span className="flex items-center justify-center gap-3"><img src="/figgo-logo.jpg" alt="" className="h-10 w-10 rounded-full object-cover" /><span className="figgo-word text-[34px]">{APP_NAME}</span></span>
    </h1>
  );
}

/** Shell for every page: wordmark on top, profile row, scrolling content. */
export default function ZroPage({ children, profile = true, embedded = false, gate = true }: { children: ReactNode; profile?: boolean; embedded?: boolean; gate?: boolean }) {
  const [user, setUser] = useState<TelegramUserInfo | null>(null);
  useEffect(() => setUser(getTelegramUserSync()), []);
  const { me, loading, error, refetch } = useZro();
  if (embedded) return <div className="flex flex-col gap-4">{children}</div>;
  if (gate && loading && !me) return (
    <div className="pt-tg-safe mx-auto flex min-h-screen max-w-[430px] flex-col gap-4 px-4 pb-32">
      <Wordmark />
      <div className="surface animate-pulse rounded-[24px] p-8 text-center font-display font-extrabold">Loading your figures…</div>
      <div className="grid grid-cols-2 gap-3">{[0,1,2,3].map(i=><div key={i} className="surface h-40 animate-pulse rounded-[24px]" />)}</div>
    </div>);
  if (gate && error && !me) return (
    <div className="pt-tg-safe mx-auto flex min-h-screen max-w-[430px] flex-col gap-4 px-4 pb-32">
      <Wordmark />
      <div className="surface flex flex-col items-center gap-3 rounded-[24px] p-6 text-center">
        <p className="font-display text-lg font-extrabold">Could not load your account</p>
        <p className="text-sm text-muted-foreground">Open FIGGO Mine from Telegram, or try again.</p>
        {error instanceof Error && error.message && <p dir="ltr" className="max-w-full break-words text-[11px] text-muted-foreground">{error.message}</p>}
        <button type="button" onClick={() => refetch()} className="btn-glossy btn-accent pressable rounded-full px-6 py-3 font-display font-extrabold">Try again</button>
        <a href="https://t.me/micaxabot" className="font-display text-sm font-bold underline">Open in Telegram</a>
      </div>
    </div>);
  return (
    <div className="pt-tg-safe mx-auto flex min-h-screen max-w-[430px] flex-col gap-4 px-4 pb-32">
      <Wordmark />
      {profile && <ProfileHeader user={user} not={me?.not ?? 0} />}
      {children}
    </div>
  );
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-end justify-between">
        <h2 className="inline-block -rotate-1 bg-black px-3 py-1 font-display text-xl font-extrabold italic text-white shadow-[4px_4px_0_#FF2E88]">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
