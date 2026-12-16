import { ICONS } from "@/lib/zro-assets";
import { toast } from "@/lib/notify";
import { usePay } from "@/hooks/use-pay";
import { NOT_ICON } from "@/lib/zro-assets";
import { VERIFY_FEE_NOT } from "@/lib/nrg-economy";

/** One-time no-fee activation; mining and earning start after it. */
export default function ActivationCard() {
  const payer = usePay();
  const activate = () => payer.pay("V", VERIFY_FEE_NOT).then((ok) => ok && toast("اتفعّل حسابك، التعدين بدأ"));
  return (
    <div className="bg-hero flex flex-col gap-3 rounded-[26px] p-5">
      <div className="flex items-center gap-3">
        <img src={ICONS.check} alt="" className="h-12 w-12 shrink-0 object-contain" />
        <div>
          <p className="font-display text-lg font-extrabold">فعّل حسابك عشان تعدّن</p>
          <p className="text-xs">مرة واحدة بس، وبعدها شخصيتك تبدأ تعدّن NOT.</p>
        </div>
      </div>
      <button type="button" disabled={payer.busy} onClick={activate} className="btn-glossy btn-accent pressable flex h-12 items-center justify-center gap-2 rounded-full font-display text-lg font-extrabold">
        ادفع <span dir="ltr">{VERIFY_FEE_NOT}</span> <img src={NOT_ICON} alt="NOT" className="h-6 w-6 rounded-full object-cover" /> NOT
      </button>
    </div>
  );
}
