import { NOT_ICON } from "@/lib/zro-assets";
import { formatNot } from "@/lib/zro-format";
import type { TelegramUserInfo } from "@/lib/telegram-user";

type Props = { user: TelegramUserInfo | null; not: number };

export default function ProfileHeader({ user, not }: Props) {
  const name = user ? [user.first_name, user.last_name].filter(Boolean).join(" ") : "";
  const initial = (name || "?").trim().charAt(0).toUpperCase();

  return (
    <div dir="ltr" className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <div className="relative shrink-0">
          <div className="h-10 w-10 rounded-full p-[2px]" style={{ background: "var(--ring-avatar)" }}>
            {user?.photo_url ? (
              <img src={user.photo_url} alt={name} className="h-full w-full rounded-full object-cover" />
            ) : (
              <div className="grid h-full w-full place-items-center rounded-full bg-secondary font-display text-base font-bold">
                {initial}
              </div>
            )}
          </div>
        </div>
        <div className="min-w-0">
          <p className="truncate font-display text-sm font-bold leading-tight">{name || "…"}</p>
          {user?.username && <p className="truncate text-[11px] text-muted-foreground">@{user.username}</p>}
        </div>
      </div>

      <div className="surface-strong flex h-8 shrink-0 items-center gap-1 rounded-full pl-1 pr-2.5">
        <img src={NOT_ICON} alt="NOT" className="h-6 w-6 rounded-full object-cover" />
        <span className="font-display text-sm font-bold tabular-nums">{formatNot(not)}</span>
      </div>
    </div>
  );
}
