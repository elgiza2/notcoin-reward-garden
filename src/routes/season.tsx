import { createFileRoute, redirect } from "@tanstack/react-router";

// Removed: GRAM mining only. Old links land on the mining screen.
export const Route = createFileRoute("/season")({
  beforeLoad: () => { throw redirect({ to: "/" }); },
});
