import { useEffect, useRef } from "react";

const SHEET = "https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261030_025250_100df7b8-31fd-4614-aa4a-c1b7d5b6b273.png&w=1600&q=85";
const SRC = { LA: [0, 0.06, 0.47, 0.4], RA: [0.53, 0.06, 0.47, 0.4], LB: [0, 0.55, 0.47, 0.4], RB: [0.53, 0.55, 0.47, 0.4] } as const;
const LOOP = 20;
const LEVELS = [0, 0.26, 0.52, 0.78, 1];
const fract = (x: number) => x - Math.floor(x);
const hash = (a: number, b: number) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mixAt = (t: number, on: number, off: number, d: number) => smooth(on, on + d, t) * (1 - smooth(off, off + d, t));

/** Live dot-matrix halftone of two reaching hands, redrawn on a canvas every frame. */
export function DotHands({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const ink = getComputedStyle(canvas).color || "#0d0d0d";
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let tiles: Record<keyof typeof SRC, HTMLCanvasElement> | null = null;
    let W = 0, H = 0, DPR = 1, step = 7, rowStep = 14, cols = 0, rows = 0, R = 3;
    let seeds = new Float32Array(0);
    const fA = document.createElement("canvas"), fB = document.createElement("canvas");
    const cA = fA.getContext("2d", { willReadFrequently: true })!, cB = fB.getContext("2d", { willReadFrequently: true })!;

    const resize = () => {
      W = canvas.clientWidth; H = canvas.clientHeight; DPR = Math.min(2, devicePixelRatio || 1);
      canvas.width = W * DPR; canvas.height = H * DPR;
      step = Math.max(5, W / 205); rowStep = step * 2.05;
      cols = Math.ceil(W / step); rows = Math.ceil(H / rowStep); R = step * 0.46;
      fA.width = fB.width = cols; fA.height = fB.height = rows;
      seeds = new Float32Array(cols * rows);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) seeds[j * cols + i] = 0.55 * hash(i, j) + 0.45 * hash(j * 3.1, 7.7);
    };

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const out = {} as Record<keyof typeof SRC, HTMLCanvasElement>;
      (Object.keys(SRC) as (keyof typeof SRC)[]).forEach((k) => {
        const [x, y, w, h] = SRC[k];
        const sw = w * img.width, sh = h * img.height;
        const c = document.createElement("canvas"); c.width = 420; c.height = Math.round(420 * sh / sw);
        const g = c.getContext("2d")!; g.imageSmoothingQuality = "high";
        g.drawImage(img, x * img.width, y * img.height, sw, sh, 0, 0, c.width, c.height);
        out[k] = c;
      });
      tiles = out;
    };
    img.src = SHEET;

    const drawHand = (g: CanvasRenderingContext2D, tile: HTMLCanvasElement, left: boolean, t: number) => {
      const portrait = H > W;
      const a = (2 * Math.PI * t) / LOOP, ph = left ? 0 : Math.PI;
      const hw = W * (portrait ? 0.66 : 0.53), hh = (hw * (0.4 * 1520)) / (0.47 * 2688);
      const cy = H * (portrait ? 0.66 : 0.54);
      const reach = (0.035 * Math.sin(a + ph) + 0.012 * Math.sin(2 * a + 1.3 + ph)) * W;
      const scale = 1 + 0.07 * Math.sin(a + 0.9 + ph);
      const rot = (left ? 1 : -1) * 0.045 * Math.sin(a + 2.1 + ph);
      const x = left ? reach - W * 0.045 : W - hw + W * 0.045 - reach;
      const px = left ? 0 : W;
      g.setTransform(cols / W, 0, 0, rows / H, 0, 0);
      g.translate(px, cy); g.rotate(rot); g.scale(scale, scale); g.translate(-px, -cy);
      g.drawImage(tile, x, cy - hh / 2, hw, hh);
    };

    const render = (time: number) => {
      const t = ((time % LOOP) + LOOP) % LOOP;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!tiles || !cols) return;
      for (const [g, l, r] of [[cA, tiles.LA, tiles.RA], [cB, tiles.LB, tiles.RB]] as const) {
        g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#fff"; g.fillRect(0, 0, cols, rows);
        drawHand(g, l, true, t); drawHand(g, r, false, t);
      }
      const dA = cA.getImageData(0, 0, cols, rows).data, dB = cB.getImageData(0, 0, cols, rows).data;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.fillStyle = ink; ctx.beginPath();
      const mL = mixAt(t, 6.2, 14.6, 1.6), mR = mixAt(t, 2.4, 10.4, 1.6);
      const tick = Math.floor(t * 7), portrait = H > W;
      for (let j = 0; j < rows; j++) {
        const shift = hash(j, tick) > 0.965 ? Math.round((hash(tick, j) - 0.5) * 8) : 0;
        const ey = ((j + 0.5) * rowStep / H - (portrait ? 0.33 : 0.385)) / 0.085;
        for (let i = 0; i < cols; i++) {
          const seed = seeds[j * cols + i] ?? 0;
          const m = i < cols / 2 ? mL : mR;
          const si = Math.min(cols - 1, Math.max(0, i - shift));
          const lum = ((seed < m ? dB : dA)[(j * cols + si) * 4] ?? 255) / 255;
          let v = Math.min(1, Math.max(0, (1 - lum - 0.16) / 0.42));
          if (v <= 0) continue;
          if (m > 0.001 && m < 0.999) { const d = Math.abs(seed - m); if (d < 0.12) { v *= d / 0.12; if (hash(i + tick, j) <= 0.4) v *= 0.3; } }
          v *= 0.86 + 0.14 * Math.sin(t * 3.2 + seed * 40);
          const cx = Math.abs((i + 0.5) / cols - 0.5);
          v *= smooth(0.035, 0.11, cx);
          v *= smooth(0.85, 1.25, Math.hypot(cx / (portrait ? 0.44 : 0.2), ey));
          let level = 0;
          for (const L of LEVELS) if (v >= L - 0.13) level = L;
          if (!level) continue;
          const rad = level === LEVELS[1] ? R * 0.38 : R * level;
          const x = (i + 0.5) * step, y = (j + 0.5) * rowStep;
          ctx.moveTo(x + rad, y); ctx.arc(x, y, rad, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    };

    resize();
    window.addEventListener("resize", resize);
    const t0 = performance.now();
    let raf = 0;
    const loop = (now: number) => { render(reduce ? 0 : (now - t0) / 1000); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);
  return <canvas ref={ref} className={className ?? "dot-hands"} aria-hidden="true" />;
}
