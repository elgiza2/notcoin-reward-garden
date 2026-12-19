-- FIGGO Figure Skin Drop — run once in Supabase project Apps 1 (SQL editor).
-- Idempotent: safe to re-run. NOT applied by the code change that added it;
-- apply before publishing / before the announcement trigger.
--
-- Weekly exclusive COSMETIC figure skin, 1.75 GRAM wallet payment (pay
-- kind G in nrg_payments). Entitlement is granted only after the existing
-- on-chain payment verification; one row per user per ISO week, so repeat
-- confirms / double taps can never grant twice. The skin adds no mining
-- rate and no withdrawable currency.

create table if not exists public.nrg_figure_skins (
  tg_id bigint not null references public.nrg_users(tg_id),
  week_key text not null check (week_key ~ '^[0-9]{4}-W[0-9]{2}$'),
  skin_id text not null,
  pay_memo text not null unique,
  price_gram numeric not null default 1.75 check (price_gram > 0),
  granted_at timestamptz not null default now(),
  primary key (tg_id, week_key)
);
create index if not exists nrg_figure_skins_week_idx
  on public.nrg_figure_skins (week_key);

-- Announcement dedupe: one claim row per announcement key (community post
-- per drop week). The server claims BEFORE sending and only the claimer
-- sends, so repeated triggers can never post twice. Broadcast-to-users
-- dedupe reuses nrg_payments kind-N claim markers (existing Frost pattern).
create table if not exists public.nrg_announcements (
  key text primary key,
  channel text not null,
  message_id bigint,
  error text,
  claimed_at timestamptz not null default now(),
  sent_at timestamptz
);

alter table public.nrg_figure_skins enable row level security;
alter table public.nrg_announcements enable row level security;
-- RLS on, no policies: service_role only (server), like every nrg_* table.
grant all on public.nrg_figure_skins, public.nrg_announcements to service_role;
notify pgrst, 'reload schema';
