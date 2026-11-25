import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Repeat2, Rocket, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { AppScreen } from "@/components/gram/AppScreen";
import { GramMark } from "@/components/gram/GramMark";
import { UserHeader } from "@/components/gram/UserHeader";
import { useMining } from "@/hooks/use-mining";
import { pricesQuery } from "@/lib/gram-price";
import { COIN_SYMBOL, TASK_USD, usdToCoins } from "@/lib/mining";
import { TASKS, type GramTask } from "@/lib/tasks";
import { haptic, openTelegramLink } from "@/lib/telegram";

export const Route = createFileRoute("/tasks")({
  head: () => ({
    meta: [
      { title: "Tasks — NOT Miner" },
      { name: "description", content: "Play, follow and invite tasks with NOT rewards at live prices." },
      { property: "og:title", content: "Tasks — NOT Miner" },
      { property: "og:description", content: "Play, follow and invite tasks with NOT rewards at live prices." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(pricesQuery),
  component: TasksPage,
});

function TasksPage() {
  const { data: prices } = useSuspenseQuery(pricesQuery);
  const reward = usdToCoins(TASK_USD, prices.coin);
  const { state, completeTaskReward } = useMining();
  const left = TASKS.filter((t) => !state.completedTasks.includes(t.id)).length;

  return (
    <AppScreen>
      <UserHeader balance={state.coins} />

      <section className="page-heading" data-enter>
        <span className="page-kicker">EARN {COIN_SYMBOL}</span>
        <h1>Tasks</h1>
        <p className="mt-3 text-muted-foreground">
          {left === 0 ? "All completed" : `${left} available · $${TASK_USD} each`}
        </p>
      </section>

      <ul className="task-list" data-enter>
        {TASKS.map((task, index) => (
          <TaskCard
            key={task.id}
            task={task}
            index={index}
            reward={reward}
            done={state.completedTasks.includes(task.id)}
            onComplete={() => completeTaskReward(task.id, reward)}
          />
        ))}
      </ul>

    </AppScreen>
  );
}

type Phase = "idle" | "checking" | "ready";

function TaskCard({
  task,
  index,
  reward,
  done,
  onComplete,
}: {
  task: GramTask;
  index: number;
  reward: number;
  done: boolean;
  onComplete: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");

  useEffect(() => {
    if (phase !== "checking") return;
    const id = setTimeout(() => setPhase("ready"), 6000);
    return () => clearTimeout(id);
  }, [phase]);

  const onClick = () => {
    haptic("light");
    if (done) return;
    if (phase === "ready") {
      onComplete();
      haptic("heavy");
      return;
    }
    openTelegramLink(task.url);
    setPhase("checking");
  };

  return (
    <li className="task-card">
      <span className="task-index shrink-0">{String(index + 1).padStart(2, "0")}</span>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent ring-1 ring-accent/25">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          {task.kind === "channel" ? <Send className="h-4 w-4 -translate-x-px" /> : task.kind === "x" ? <Repeat2 className="h-4 w-4" /> : <Rocket className="h-4 w-4" />}
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{task.title}</p>
        <p className="truncate text-sm text-muted-foreground">{task.handle}</p>
        <div className="task-reward mt-2 flex items-center gap-2 text-sm">
          <GramMark className="h-4 w-4 text-accent" />
          <span className="chip num whitespace-nowrap">+{reward.toFixed(1)} {COIN_SYMBOL}</span>
          <span className="whitespace-nowrap text-muted-foreground">≈ ${TASK_USD}</span>
        </div>
      </div>
      <Button
        type="button"
        onClick={onClick}
        disabled={done || phase === "checking" || reward <= 0}
        className="h-10 shrink-0 rounded-full px-4 font-medium disabled:bg-muted disabled:text-muted-foreground"
        data-ready={phase === "ready" && !done}
      >
        {done ? <Check className="h-5 w-5" /> : phase === "checking" ? "Checking…" : phase === "ready" ? "Claim" : "Start"}
      </Button>
    </li>
  );
}
