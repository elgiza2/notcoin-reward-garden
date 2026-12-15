import { createFileRoute } from "@tanstack/react-router";
import ZroPage from "@/components/zro/ZroPage";
import { TasksSection } from "./tasks";
import { LuckSection } from "./spin";

/** Earn = Tasks + Luck (spin/lucky/streak) merged into one page. */
export const Route = createFileRoute("/earn")({
  component: EarnPage,
  head: () => ({ meta: [{ title: "Earn NOT — FIGGO Mine" }, { name: "description", content: "Tasks, spin wheel, lucky boxes and daily streak — earn NOT, withdraw automatically, no fees." }] }),
});

function EarnPage() {
  return (
    <ZroPage>
      <TasksSection embedded />
      <LuckSection embedded />
    </ZroPage>
  );
}
