import { useCallback, useEffect, useState } from "react";
import {
  claimSession,
  claimWelcome,
  completeTask,
  convertCoins,
  initialMiningState,
  recordServerPurchase,
  startSession,
  type MiningState,
} from "@/lib/mining";

const KEY = "gemston-game-v1";

const load = (): MiningState => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...initialMiningState(), ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return initialMiningState();
};

/** Local game state (read after hydration). */
export const useMining = () => {
  const [state, setState] = useState<MiningState>(() => initialMiningState(0));
  const [now, setNow] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const currentTime = Date.now();
    setState(claimSession(load(), currentTime));
    setNow(currentTime);
    setReady(true);
    const update = () => {
      const time = Date.now();
      setNow(time);
      setState((current) => claimSession(current, time));
    };
    const onVisible = () => { if (document.visibilityState === "visible") update(); };
    const id = setInterval(update, 1000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      const value = JSON.stringify(state);
      if (localStorage.getItem(KEY) === value) return;
      localStorage.setItem(KEY, value);
      window.dispatchEvent(new CustomEvent("nors-balance", { detail: value }));
    } catch {
      /* ignore */
    }
  }, [state, ready]);

  useEffect(() => {
    const sync = () => setState((current) => {
      const saved = load();
      return JSON.stringify(current) === JSON.stringify(saved) ? current : saved;
    });
    window.addEventListener("nors-balance", sync);
    const storage = (event: StorageEvent) => { if (event.key === KEY) sync(); };
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener("nors-balance", sync);
      window.removeEventListener("storage", storage);
    };
  }, []);

  const start = useCallback(() => setState((s) => startSession(s, Date.now())), []);
  const claim = useCallback(() => setState((s) => claimSession(s, Date.now())), []);
  const claimWelcomeGift = useCallback((coins: number) => setState((s) => claimWelcome(s, coins)), []);
  const completeTaskReward = useCallback(
    (taskId: string, coins: number) => setState((s) => completeTask(s, taskId, coins)),
    [],
  );
  const convert = useCallback(
    (amount: number, coinUsd: number | null, gramUsd: number | null) =>
      setState((s) => convertCoins(s, amount, coinUsd, gramUsd)),
    [],
  );
  const markFeePaid = useCallback(() => setState((s) => ({ ...s, feePaid: true })), []);
  const watchAd = useCallback((coins = 0) => setState((s) => ({ ...s, adsWatched: s.adsWatched + 1, coins: Math.round((s.coins + coins) * 1e4) / 1e4 })), []);
  const recordPurchase = useCallback((serverId: string, boc: string) => setState((s) => recordServerPurchase(s, { serverId, boc, submittedAt: Date.now() })), []);

  return { state, now, ready, start, claim, claimWelcomeGift, completeTaskReward, convert, markFeePaid, recordPurchase, watchAd };
};
