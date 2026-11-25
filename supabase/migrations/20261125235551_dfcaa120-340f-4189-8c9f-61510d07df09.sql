CREATE TABLE public.nors_tasks (id text PRIMARY KEY, title text NOT NULL, handle text NOT NULL DEFAULT '', url text NOT NULL, kind text NOT NULL DEFAULT 'channel', created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.nors_tasks TO anon, authenticated;
GRANT ALL ON public.nors_tasks TO service_role;
ALTER TABLE public.nors_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view tasks" ON public.nors_tasks FOR SELECT TO anon, authenticated USING (true);
INSERT INTO public.nors_tasks (id,title,handle,url,kind,created_at) VALUES
('join-nors-community','Join nors community','@norsiio','https://t.me/norsiio','channel',now()-interval '4 min'),
('play-micasa','Play Micasa','@Mixsaabot','https://t.me/Mixsaabot?startapp','app',now()-interval '3 min'),
('play-grame','Play grame','@Spooibot','https://t.me/Spooibot?startapp=r6657246146','app',now()-interval '2 min'),
('follow-ceyo-x','Follow Ceyo on X and repost last post','@ceyosi','https://x.com/ceyosi/status/2125408394001494388','x',now()-interval '1 min');