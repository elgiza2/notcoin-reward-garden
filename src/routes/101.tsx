import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminAddTask, adminDeleteTask, adminStats, listTasks } from "@/lib/admin.functions";

export const Route = createFileRoute("/101")({
  head: () => ({ meta: [{ title: "nors admin" }, { name: "robots", content: "noindex" }, { name: "description", content: "nors admin panel" }, { property: "og:title", content: "nors admin" }, { property: "og:description", content: "nors admin panel" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Admin,
});

function Admin() {
  const [password, setPassword] = useState("");
  const [ok, setOk] = useState(false);
  const [error, setError] = useState("");
  const statsFn = useServerFn(adminStats);
  const stats = useQuery({ queryKey: ["admin-stats", password], queryFn: () => statsFn({ data: { password } }), enabled: ok });
  const unlock = async () => { setError(""); try { await statsFn({ data: { password } }); setOk(true); } catch { setError("Wrong password"); } };
  if (!ok) return <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-3 p-6">
    <h1 className="text-2xl font-bold">Admin</h1>
    <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" onKeyDown={(e) => e.key === "Enter" && unlock()} />
    {error && <p className="text-sm text-destructive">{error}</p>}
    <Button onClick={unlock}>Enter</Button>
  </div>;
  const s = stats.data;
  return <div className="mx-auto max-w-2xl space-y-6 p-6">
    <h1 className="text-2xl font-bold">nors admin</h1>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {([["Players", s?.players], ["Ad views", s?.adViews], ["Referral rewards", s?.referrals], ["Verified withdrawals", s?.withdrawals], ["Tasks", s?.tasks]] as const).map(([l, v]) =>
        <div key={l} className="rounded-xl border border-border p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="text-2xl font-bold">{v ?? "…"}</p></div>)}
    </div>
    <Tasks password={password} onChange={() => stats.refetch()} />
  </div>;
}

function Tasks({ password, onChange }: { password: string; onChange: () => void }) {
  const qc = useQueryClient();
  const tasks = useQuery({ queryKey: ["nors-tasks"], queryFn: () => listTasks() });
  const add = useServerFn(adminAddTask), del = useServerFn(adminDeleteTask);
  const [form, setForm] = useState({ title: "", handle: "", url: "", kind: "channel" as "channel" | "app" | "x" });
  const [err, setErr] = useState("");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["nors-tasks"] }); onChange(); };
  const submit = async () => { setErr(""); try { await add({ data: { password, ...form } }); setForm({ title: "", handle: "", url: "", kind: "channel" }); refresh(); } catch (e) { setErr(String((e as Error).message)); } };
  return <section className="space-y-3">
    <h2 className="text-lg font-semibold">Tasks</h2>
    <div className="grid gap-2 rounded-xl border border-border p-4">
      <Input placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      <Input placeholder="Handle (e.g. @channel)" value={form.handle} onChange={(e) => setForm({ ...form, handle: e.target.value })} />
      <Input placeholder="https://t.me/..." value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
      <select className="h-10 rounded-md border border-input bg-background px-3" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as typeof form.kind })}>
        <option value="channel">Channel</option><option value="app">App</option><option value="x">X</option>
      </select>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <Button onClick={submit}>Add task</Button>
    </div>
    {tasks.data?.map((t) => <div key={t.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
      <div className="min-w-0"><p className="truncate font-medium">{t.title}</p><p className="truncate text-xs text-muted-foreground">{t.url}</p></div>
      <Button variant="destructive" size="sm" onClick={async () => { await del({ data: { password, id: t.id } }); refresh(); }}>Delete</Button>
    </div>)}
  </section>;
}
