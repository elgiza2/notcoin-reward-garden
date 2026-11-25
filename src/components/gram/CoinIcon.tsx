import notAsset from "@/assets/not-coin.svg.asset.json";
import gramAsset from "@/assets/gram-coin.svg.asset.json";

const SOURCES = { NOT: notAsset.url, GRAM: gramAsset.url } as const;

/** The real coin artwork for NOT and GRAM, sized by the caller. */
export function CoinIcon({ coin, className = "h-6 w-6" }: { coin: keyof typeof SOURCES; className?: string }) {
  return <img src={SOURCES[coin]} alt={`${coin} coin`} draggable={false} className={`shrink-0 ${className}`} />;
}
