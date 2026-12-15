import { createFileRoute, redirect } from "@tanstack/react-router";
// Legacy Bo-like surface removed: FIGGO Mine is a blind-box collection game.
export const Route = createFileRoute("/rewards")({ beforeLoad: () => { throw redirect({ to: "/boxes" }); } });
