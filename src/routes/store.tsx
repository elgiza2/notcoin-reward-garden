import { createFileRoute, redirect } from "@tanstack/react-router";

// The store is now just the mining servers page.
export const Route = createFileRoute("/store")({
  beforeLoad: () => { throw redirect({ to: "/servers" }); },
});
