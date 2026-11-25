import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMining } from "./use-mining";
import { initialMiningState, SESSION_MS } from "@/lib/mining";

const time = Date.UTC(2026, 10, 25, 12);
const key = "gemston-game-v1";
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(time);
  localStorage.clear();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("automatic mining balance", () => {
  it("shares reward credits immediately between page and ad hook instances", () => {
    const page = renderHook(() => useMining());
    const ad = renderHook(() => useMining());
    act(() => ad.result.current.watchAd(12));
    expect(page.result.current.state.coins).toBe(12);
    expect(page.result.current.state.adsWatched).toBe(1);
    act(() => vi.advanceTimersByTime(1000));
    expect(page.result.current.state.coins).toBe(12);
    expect(ad.result.current.state.coins).toBe(12);
  });
  it("adds 500 NOT automatically at session completion, only once", () => {
    const { result } = renderHook(() => useMining());
    act(() => result.current.start());
    act(() => vi.advanceTimersByTime(SESSION_MS - 1000));
    expect(result.current.state.coins).toBe(0);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.state.coins).toBe(500);
    expect(result.current.state.sessionStartedAt).toBeNull();
    act(() => vi.advanceTimersByTime(SESSION_MS));
    expect(result.current.state.coins).toBe(500);
    expect(JSON.parse(localStorage.getItem(key) ?? "{}").coins).toBe(500);
  });
  it("settles a completed saved session when the app opens", () => {
    localStorage.setItem(key, JSON.stringify({ ...initialMiningState(time), coins: 30, sessionStartedAt: time - SESSION_MS }));
    const { result } = renderHook(() => useMining());
    expect(result.current.state.coins).toBe(530);
    expect(result.current.state.sessionStartedAt).toBeNull();
  });
  it("settles on return from a suspended app and respects the daily cap", () => {
    localStorage.setItem(key, JSON.stringify({ ...initialMiningState(time), minedToday: 2400, sessionStartedAt: time }));
    const { result } = renderHook(() => useMining());
    vi.setSystemTime(time + SESSION_MS);
    act(() => window.dispatchEvent(new Event("focus")));
    expect(result.current.state.coins).toBe(100);
    expect(result.current.state.minedToday).toBe(2500);
  });
});