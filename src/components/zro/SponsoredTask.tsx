import { createElement, useEffect, useRef, useState } from "react";
import { toast } from "@/lib/notify";
import { ADSGRAM_BLOCKS, cleanSponsoredTitle, ensureAdsgramSdk } from "@/lib/ads";
import { TASK_REWARD_NOT } from "@/lib/nrg-economy";
import { ICONS } from "@/lib/zro-assets";
import { NOT_ICON } from "@/lib/zro-assets";
import { act, initData, showAd, useZro } from "@/hooks/use-zro";
import { zroAd } from "@/lib/zro.functions";

/** How many sponsored-ad task rows sit in the tasks list at once. */
const QUEUE_ROWS = 10;

/** AdsGram Task format is a web component (<adsgram-task>), never init/show.
    Completing the sponsor task inherently requires tapping it, so the reward
    event counts as click-verified and credits TASK_REWARD_NOT like a normal
    task (server anti-farm limits still apply). The row is identical to a
    normal task row in rewards.tsx — title, +0.001 pill, ابدأ/تحقق button —
    and there is no refresh button: a completed row disappears and a fresh
    one appears below it. */
export default function SponsoredTask() {
  const nextId = useRef(QUEUE_ROWS);
  const [rows, setRows] = useState<number[]>(() => Array.from({ length: QUEUE_ROWS }, (_, i) => i));
  const complete = (id: number) =>
    setRows((rs) => [...rs.filter((r) => r !== id), nextId.current++]);
  return (
    <>
      {rows.map((id, i) => (
        // AdsGram allows ONE task component per block: mounting 10 copies of
        // task-65381 caused garbage titles / no-fill on every row (Hamza
        // 2026-12-17). Only the first row is the real AdsGram task; the rest
        // are clean click-verified rewarded-ad rows via the fallback chain.
        <SponsoredTaskRow key={id} adsgram={i === 0} onDone={() => complete(id)} />
      ))}
    </>
  );
}

function SponsoredTaskRow({ adsgram, onDone }: { adsgram: boolean; onDone: () => void }) {
  const { set } = useZro();
  const hostRef = useRef<HTMLElement | null>(null);
  const creditedRef = useRef(false);
  const [mounted, setMounted] = useState(false);
  const [unavailable, setUnavailable] = useState(!adsgram);
  const [cycle, setCycle] = useState(0);
  const [opened, setOpened] = useState(false);
  const [adTitle, setAdTitle] = useState("");

  // Mount the AdsGram component only after its SDK is actually loaded
  // (undefined custom element = dead row); SDK failure -> fallback row.
  // No clean sponsor title within 7s = no-fill -> fallback row, never junk.
  useEffect(() => {
    if (!adsgram) return;
    let alive = true;
    ensureAdsgramSdk().then((ok) => { if (!alive) return; if (ok) setMounted(true); else setUnavailable(true); });
    const t = window.setTimeout(() => { if (alive) setUnavailable((u) => u || !cleanSponsoredTitle(hostRef.current?.shadowRoot?.textContent ?? "")); }, 7000);
    return () => { alive = false; window.clearTimeout(t); };
  }, [adsgram]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const onReward = () => {
      if (creditedRef.current) return;
      creditedRef.current = true;
      act(() => zroAd({ data: { initData: initData(), purpose: "task", clicked: true } }))
        .then((m) => { if (m) { set(m); toast(`+${TASK_REWARD_NOT} NOT`); } })
        .finally(() => window.setTimeout(onDone, 800));
    };
    const onUnavailable = () => setUnavailable(true);
    el.addEventListener("reward", onReward);
    el.addEventListener("onBannerNotFound", onUnavailable);
    el.addEventListener("onError", onUnavailable);
    return () => {
      el.removeEventListener("reward", onReward);
      el.removeEventListener("onBannerNotFound", onUnavailable);
      el.removeEventListener("onError", onUnavailable);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cycle, mounted]);

  // Read the sponsor title out of the component so our own row can show it
  // truncated, exactly like a normal task title. A task left in Done state
  // fires no reward event — treat it as completed so the row is replaced.
  useEffect(() => {
    if (!mounted || unavailable) return;
    const iv = window.setInterval(() => {
      const text = (hostRef.current as (HTMLElement & { shadowRoot?: ShadowRoot }) | null)?.shadowRoot?.textContent ?? "";
      const clean = cleanSponsoredTitle(text);
      if (clean) setAdTitle(clean);
      // Garbage shadow text (go._task...) = no real fill: switch row to
      // the working rewarded-ad fallback instead of showing junk titles.
      else if (/go\.|_task/i.test(text)) setUnavailable(true);
      if (/\bDone\b/.test(text) && !creditedRef.current) {
        creditedRef.current = true;
        window.clearInterval(iv);
        window.setTimeout(onDone, 800);
      }
    }, 1000);
    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, unavailable, cycle]);

  // Task block unavailable (wrong-account block / no fill): the row stays
  // a WORKING sponsored task via the rewarded-ad chain instead of sitting
  // dead for 60s. Click condition + server gate unchanged.
  const [fallbackBusy, setFallbackBusy] = useState(false);
  const runFallback = async () => {
    if (fallbackBusy || creditedRef.current) return;
    setFallbackBusy(true);
    try {
      const ad = await showAd();
      if (ad?.clicked) {
        creditedRef.current = true;
        const m = await act(() => zroAd({ data: { initData: initData(), purpose: "task", clicked: true } }));
        if (m) { set(m); toast(`+${TASK_REWARD_NOT} NOT`); window.setTimeout(onDone, 800); }
        else creditedRef.current = false;
      }
    } finally { setFallbackBusy(false); }
  };


  // EXACTLY a normal task row (rewards.tsx) rendered underneath, with the
  // <adsgram-task> component itself as the real clickable layer on top
  // (absolute inset-0, opacity 0.01, slots fill the row). Synthetic
  // slot.click() forwarding did NOT open tasks (2026-12-15) — AdsGram
  // needs the user's real tap on its own button/claim slot (docs:
  // button = start, claim = shown after completion, done = after reward).
  const slotFill = { display: "block", width: "100%", height: "100%" } as const;
  return (
    <div className="surface relative flex items-center gap-3 overflow-hidden rounded-[20px] p-3">
      <img src={ICONS.tv} alt="" className="pointer-events-none h-11 w-11 object-contain" />
      <p className="pointer-events-none min-w-0 flex-1 truncate font-display text-sm font-bold">{adTitle || "Watch a sponsored ad"}</p>
      <span className="figgo-chip pointer-events-none flex shrink-0 items-center gap-1 text-xs">
        <span dir="ltr">+{TASK_REWARD_NOT}</span>
        <img src={NOT_ICON} alt="NOT" className="h-4 w-4 rounded-full object-cover" />
      </span>
      <span className={`btn-glossy pressable pointer-events-none shrink-0 rounded-full px-4 py-2 font-display text-sm font-extrabold ${opened ? "btn-success" : "btn-accent"} ${adsgram && !mounted && !unavailable ? "opacity-50" : ""}`}>
        {fallbackBusy ? "…" : opened ? "Verify" : "Start"}
      </span>
      {unavailable && (
        <button type="button" aria-label="Watch sponsored ad" disabled={fallbackBusy}
          onClick={runFallback} className="absolute inset-0 z-10 cursor-pointer opacity-0" />
      )}
      {mounted && !unavailable && (
        <div className="absolute inset-0 z-10 opacity-[0.01]" onClick={() => setOpened(true)}>
          {createElement("adsgram-task", {
            key: cycle, ref: hostRef, "data-block-id": ADSGRAM_BLOCKS.task, "data-debug": "false",
            className: "block h-full w-full", style: slotFill,
          },
            createElement("span", { slot: "reward", style: slotFill }),
            createElement("span", { slot: "button", style: slotFill }, "Start"),
            createElement("span", { slot: "claim", style: slotFill }, "Verify"),
            createElement("span", { slot: "done", style: slotFill }, "Done"),
          )}
        </div>
      )}
    </div>
  );
}
