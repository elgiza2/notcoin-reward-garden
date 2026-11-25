import compact from "@/assets/servers/compact-lime.png";
import tower from "@/assets/servers/tower-lime.png";

/** Presentation-only image slots; the economy catalogue keeps its existing indices. */
export const serverImages = [compact, tower, compact, tower, tower].map(url => ({ url }));
