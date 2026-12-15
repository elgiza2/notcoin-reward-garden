import { useEffect, useRef, useState } from "react";
import type { ZroMe } from "@/lib/zro.functions";
/** Live-ticking unclaimed GRAM from the whole collection (24h cap). */
export function usePendingMined(me: ZroMe | null): number {
  const base = useRef<{ mined: number; at: number; rate: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  if (!me) { base.current = null; return 0; }
  if (!base.current || base.current.mined !== me.mined || base.current.rate !== me.ratePerHour)
    base.current = { mined: me.mined, at: Date.now(), rate: me.ratePerHour };
  const cap = me.ratePerHour * 24;
  return Math.min(cap, base.current.mined + me.ratePerHour * Math.max(0, now - base.current.at) / 3_600_000);
}
