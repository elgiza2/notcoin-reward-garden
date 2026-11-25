import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Check, ArrowUpRight, Repeat2, Rocket } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { AppScreen } from "@/components/gram/AppScreen";
import { UserHeader } from "@/components/gram/UserHeader";
import { useMining } from "@/hooks/use-mining";
import { pricesQuery } from "@/lib/gram-price";
import { AD_MISSIONS, adMissionReady, COIN_SYMBOL, TASK_USD, usdToCoins } from "@/lib/mining";
import { type GramTask } from "@/lib/tasks";
import { tasksQuery } from "@/lib/admin.functions";
import { haptic, openTelegramLink } from "@/lib/telegram";

export const Route = createFileRoute("/tasks")({
  head: () => ({
    meta: [
      { title: "Tasks — nors" },
      { name: "description", content: "Play, follow and invite tasks with NOT rewards at live prices." },
      { property: "og:title", content: "Tasks — nors" },
      { property: "og:description", content: "Play, follow and invite tasks with NOT rewards at live prices." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(pricesQuery), context.queryClient.ensureQueryData(tasksQuery)]),
  component: TasksPage,
});

function TasksPage() {
  const { data: prices } = useSuspenseQuery(pricesQuery);
  const { data: TASKS } = useSuspenseQuery(tasksQuery);
  const reward = usdToCoins(TASK_USD, prices.coin);
  const { state, completeTaskReward } = useMining();
  const [filter, setFilter] = useState<"all" | "available" | "done">("all");
  const left = TASKS.filter((t) => !state.completedTasks.includes(t.id)).length;

  return (
    <AppScreen>
      <UserHeader balance={state.coins} />

      <header className="page-heading" data-enter><div><h1>Something rewarding.</h1><p>Play a little. Collect a little.</p></div></header>
      <div className="mission-total" data-enter><div><strong className="num">${left * TASK_USD}</strong><span>Available rewards</span></div><div><strong className="num">{TASKS.length - left}/{TASKS.length}</strong><span>Missions completed</span></div></div>
      <div className="segment-bar" role="group" aria-label="Mission filter">{([['all','All'],['available','Available'],['done','Completed']] as const).map(([value,label]) => <Button key={value} variant={filter === value ? "default" : "secondary"} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</Button>)}</div>
      <ul className="task-list" data-enter>
        {TASKS.filter(task => filter === "all" || (filter === "done" ? state.completedTasks.includes(task.id) : !state.completedTasks.includes(task.id))).map((task, index) => (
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
      <h2 className="page-heading" data-enter style={{ marginTop: 24 }}>Watch ads</h2>
      <ul className="task-list" data-enter>
        {AD_MISSIONS.map((n) => { const id = `ads-${n}`; const done = state.completedTasks.includes(id); const ready = adMissionReady(state.adsWatched, n); return (
          <li key={id} className="reward-entry">
            <div><strong>Watch {n} ads</strong><span>{Math.min(state.adsWatched, n)}/{n} · +{reward.toFixed(1)} {COIN_SYMBOL} · ${TASK_USD}</span></div>
            <Button variant={done ? "secondary" : "default"} disabled={done || !ready} onClick={() => { haptic("medium"); completeTaskReward(id, reward); }}>{done ? <><Check />Done</> : ready ? "Claim" : "In progress"}</Button>
          </li>); })}
      </ul>
      {filter === "done" && left === TASKS.length && <p className="empty-view">No mission rewards collected yet.</p>}
      {filter === "available" && left === 0 && <p className="empty-view">All mission rewards collected 🎉</p>}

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

  return <li className="mission-bubble"><div className="task-meta"><span>{task.kind === "x" ? "SOCIAL" : "PLAY & EARN"} · {String(index+1).padStart(2,"0")}</span>{task.kind === "x" ? <Repeat2 className="h-5 w-5" /> : <Rocket className="h-5 w-5" />}</div><h2>{task.kind === "x" ? "Follow Ceyo and repost the latest post" : task.title}</h2><div className="task-footer"><div><p>{task.handle}</p><p className="coin-line">+{reward.toFixed(1)} {COIN_SYMBOL} · ${TASK_USD}</p></div><Button disabled={done || phase === "checking" || reward <= 0} onClick={onClick}>{done ? <><Check />Done</> : phase === "checking" ? "Wait…" : phase === "ready" ? "Collect" : <>Start<ArrowUpRight /></>}</Button></div></li>;
}
