import { createFileRoute } from "@tanstack/react-router";
import MinePage from "@/components/zro/MinePage";

export const Route = createFileRoute("/")({
  component: MinePage,
  head: () => ({
    meta: [
      { title: "FIGGO Mine — Mine NOT" },
      { name: "description", content: "Collect vinyl figures, open NOT boxes and mine NOT. Start earning free — no verification or withdrawal fees." },
      { property: "og:title", content: "FIGGO Mine — Mine NOT" },
      { property: "og:description", content: "Collect vinyl figures, open NOT boxes and mine NOT. Start earning free — no verification or withdrawal fees." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});
