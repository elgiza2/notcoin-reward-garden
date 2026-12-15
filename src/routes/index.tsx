import { createFileRoute } from "@tanstack/react-router";
import MinePage from "@/components/zro/MinePage";

export const Route = createFileRoute("/")({
  component: MinePage,
  head: () => ({
    meta: [
      { title: "FIGGO Mine — عدّن NOT" },
      { name: "description", content: "Mine NOT with mining servers, claim your earnings, and withdraw to your wallet." },
      { property: "og:title", content: "FIGGO Mine — عدّن NOT" },
      { property: "og:description", content: "Mine NOT with mining servers, claim your earnings, and withdraw to your wallet." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});
