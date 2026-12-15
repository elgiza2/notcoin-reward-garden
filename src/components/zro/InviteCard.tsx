import { Check, Copy, Send } from "lucide-react";
import { toast } from "@/lib/notify";
import { t } from "@/lib/i18n";
import { GIFT, GRAM_ICON } from "@/lib/zro-assets";
import { INVITE_REWARD_GRAM } from "@/lib/nrg-economy";

const FRIENDS = [1, 2, 3, 4, 5];

/** Invite friends block: link, share, and a 0.001 GRAM reward per friend. No daily limit. */
export default function InviteCard({ link, count }: { link: string; count: number }) {
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); toast("اتنسخ الرابط"); } catch { toast("مقدرناش ننسخ الرابط"); }
  };
  const share = () => {
    const url = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(t("عدّن GRAM معايا في Gram Garden"))}`;
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.openTelegramLink) tg.openTelegramLink(url); else window.open(url, "_blank");
  };
  return (
    <div className="surface flex flex-col gap-3 rounded-[26px] p-4">
      <div className="flex items-center gap-2">
        <img src={GIFT} alt="" className="h-8 w-8" />
        <p className="font-display text-base font-bold">ادعُ أصدقاءك. احصل على مكافآت.</p>
      </div>
      <button type="button" onClick={copy} className="pressable flex items-center gap-2 rounded-2xl bg-background/60 px-3 py-2 text-start">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] text-primary-glow">رابط الإحالة الخاص بك</p>
          <p dir="ltr" className="truncate text-right text-[13px] font-semibold">{link}</p>
        </div>
        <Copy className="h-5 w-5 shrink-0 text-primary-glow" />
      </button>
      <button type="button" onClick={share} className="btn-glossy btn-invite pressable flex h-11 items-center justify-center gap-2 rounded-full font-display text-base font-bold">
        <Send className="h-4 w-4" /> ارسل هدية دعوة
      </button>
      <ul className="flex flex-col divide-y divide-border">
        {FRIENDS.map((n) => (
          <li key={n} className="flex items-center justify-between py-2.5">
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              {count >= n && <Check className="h-4 w-4 text-success" />} ادعُ الصديق {n}
            </span>
            <span className="flex items-center gap-0.5 text-xs text-muted-foreground">
              <img src={GRAM_ICON} alt="" className="h-3.5 w-3.5 rounded-full" /><span dir="ltr">+{INVITE_REWARD_GRAM} GRAM</span>
            </span>
          </li>
        ))}
        <li className="flex items-center justify-between py-2.5">
          <span className="text-sm font-semibold">ادعُ المزيد من الأصدقاء</span>
          <span className="surface-strong flex items-center gap-1 rounded-full px-2.5 py-1 font-display text-sm font-bold">
            <span dir="ltr">+{INVITE_REWARD_GRAM}</span> <img src={GRAM_ICON} alt="" className="h-4 w-4 rounded-full" />
          </span>
        </li>
      </ul>
      <p className="flex items-center justify-center gap-1 text-xs text-muted-foreground">
        دعوت <b className="text-foreground">{count}</b> صديق · كل صديق = <b dir="ltr" className="text-foreground">{INVITE_REWARD_GRAM}</b> GRAM
      </p>
    </div>
  );
}
