import { createFileRoute } from "@tanstack/react-router";
import MinePage from "@/components/zro/MinePage";

export const Route = createFileRoute("/")({
  component: MinePage,
  head: () => ({
    meta: [
      { title: "FIGGO Mine — Mine NOT" },
      { name: "description", content: "Open blind boxes, collect vinyl figures, merge duplicates, complete sets and mine NOT. Withdraw to your wallet with no fees." },
      { property: "og:title", content: "FIGGO Mine — Mine NOT" },
      { property: "og:description", content: "Open blind boxes, collect vinyl figures and mine NOT. No activation or withdrawal fees." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});
