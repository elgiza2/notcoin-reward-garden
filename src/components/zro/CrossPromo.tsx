/** Rectangular cross-promo ad space for our other app, Bo. */
export default function CrossPromo() {
  const open = () => {
    const url = "https://t.me/Ceyominibot?startapp=home";
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.openTelegramLink) tg.openTelegramLink(url);
    else window.open(url, "_blank");
  };
  return (
    <button type="button" onClick={open} className="pressable relative block w-full overflow-hidden rounded-[24px] border-2 border-black text-start shadow-[4px_4px_0_rgba(0,0,0,0.9)]" aria-label="Bo — Mine GRAM">
      <img src="/bo-promo.jpg" alt="Bo — Mine GRAM" className="h-32 w-full object-cover" />
      <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
      <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
        <span>
          <span dir="ltr" className="block font-display text-xl font-extrabold text-white">Bo — Mine GRAM</span>
          <span className="block text-xs font-bold text-white/85">Mine GRAM, watch ads, withdraw automatically</span>
        </span>
        <span className="shrink-0 rounded-full bg-[#FFD60A] px-3 py-1.5 font-display text-xs font-extrabold text-black">Play now</span>
      </span>
      <span className="absolute end-3 top-3 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white">Ad</span>
    </button>
  );
}
