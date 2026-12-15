import { useEffect, useState, type ReactNode } from "react";
import ProfileHeader from "./ProfileHeader";
import { useZro } from "@/hooks/use-zro";
import { getTelegramUserSync, type TelegramUserInfo } from "@/lib/telegram-user";
import { APP_NAME } from "@/lib/zro-brand";

/** FIGGO poster wordmark: giant white italic word on a black strip. */
export function Wordmark() {
  return (
    <h1 dir="ltr" className="figgo-card -rotate-1 bg-black px-4 py-2.5 text-center">
      <span className="figgo-word text-[34px]">{APP_NAME}</span>
    </h1>
  );
}

/** Shell for every page: wordmark on top, profile row, scrolling content. */
export default function ZroPage({ children, profile = true, embedded = false }: { children: ReactNode; profile?: boolean; embedded?: boolean }) {
  const [user, setUser] = useState<TelegramUserInfo | null>(null);
  useEffect(() => setUser(getTelegramUserSync()), []);
  const { me } = useZro();
  if (embedded) return <div className="flex flex-col gap-4">{children}</div>;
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
