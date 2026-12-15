import { useEffect, useRef, useState } from "react";
import { serverTier } from "@/lib/nrg-economy";
import type { ZroMe } from "@/lib/zro.functions";

/**
 * Live-ticking approximation of the unclaimed mined GRAM: starts from the
 * server snapshot (me.mined) and adds rate × elapsed time, capped at the
 * server's storage. The server recomputes the real amount on claim.
 */
export function usePendingMined(me: ZroMe | null): number {
  const base = useRef<{ mined: number; at: number; server: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  if (!me?.verified) { base.current = null; return 0; }
  if (!base.current || base.current.mined !== me.mined || base.current.server !== me.server) {
    base.current = { mined: me.mined, at: Date.now(), server: me.server };
  }
  const tier = serverTier(me.server);
  const cap = tier.ratePerHour * tier.storageHours;
  const extra = tier.ratePerHour * Math.max(0, now - base.current.at) / 3_600_000;
  return Math.min(cap, base.current.mined + extra);
}
