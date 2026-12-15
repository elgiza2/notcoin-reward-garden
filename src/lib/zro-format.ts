/** Compact GRAM amount: 0.27 · 12.5 · 1.2k · 507k */
export function formatGram(n: number): string {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}m`;
  if (n >= 1000) return `${+(n / 1000).toFixed(n >= 100_000 ? 0 : 1)}k`;
  if (n >= 100) return n.toFixed(0);
  return `${+n.toFixed(6)}`;
}
