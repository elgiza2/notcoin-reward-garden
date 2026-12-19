-- FIGGO 100 GRAM referral contest — run once in Supabase project Apps 1
-- (SQL editor). Idempotent: safe to re-run. NOT applied by the code change
-- that added it; apply before publishing / before the activation trigger.
--
-- Prize: 100 GRAM (native, not NOT), top referrer by verified + active
-- referrals in a 48-hour window that starts at activation (keyed trigger
-- POST /api/public/offer/referral-contest). Ties split equally.
-- This is an OWNER-FUNDED liability: never the NOT payout pool, never
-- auto-paid. Winners freeze as pending_owner_approval, the owner approves
-- in /101, then pays each winner explicitly from the owner/shared payout
-- wallet (the pay step refuses while that wallet is underfunded). The
-- result announcement only sends after payout (or an approved no-winner).

create table if not exists public.nrg_referral_contests (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  prize_gram numeric not null default 100 check (prize_gram = 100),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at = starts_at + interval '48 hours'),
  status text not null default 'active'
    check (status in ('active', 'pending_owner_approval', 'approved', 'paid', 'no_winner', 'cancelled')),
  liability_source text not null default 'owner' check (liability_source = 'owner'),
  activated_by text,
  final_board jsonb,
  owner_approved_at timestamptz,
  owner_approved_by bigint,
  result_announced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Idempotent evolution if an earlier draft of this table exists.
alter table public.nrg_referral_contests add column if not exists final_board jsonb;
alter table public.nrg_referral_contests add column if not exists liability_source text not null default 'owner';
alter table public.nrg_referral_contests add column if not exists activated_by text;
alter table public.nrg_referral_contests add column if not exists owner_approved_at timestamptz;
alter table public.nrg_referral_contests add column if not exists owner_approved_by bigint;
alter table public.nrg_referral_contests add column if not exists result_announced_at timestamptz;
alter table public.nrg_referral_contests add column if not exists updated_at timestamptz not null default now();

create table if not exists public.nrg_referral_contest_winners (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.nrg_referral_contests(id),
  tg_id bigint not null references public.nrg_users(tg_id),
  rank int not null default 1,
  score int not null check (score > 0),
  amount_gram numeric not null check (amount_gram > 0 and amount_gram <= 100),
  wallet_address text,
  status text not null default 'pending_owner_approval'
    check (status in ('pending_owner_approval', 'approved', 'processing', 'paid')),
  tx_hash text,
  payout_error text,
  approved_at timestamptz,
  approved_by bigint,
  paid_at timestamptz,
  paid_by bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (contest_id, tg_id)
);
alter table public.nrg_referral_contest_winners add column if not exists wallet_address text;
alter table public.nrg_referral_contest_winners add column if not exists tx_hash text;
alter table public.nrg_referral_contest_winners add column if not exists payout_error text;
alter table public.nrg_referral_contest_winners add column if not exists approved_at timestamptz;
alter table public.nrg_referral_contest_winners add column if not exists approved_by bigint;
alter table public.nrg_referral_contest_winners add column if not exists paid_at timestamptz;
alter table public.nrg_referral_contest_winners add column if not exists paid_by bigint;
alter table public.nrg_referral_contest_winners add column if not exists updated_at timestamptz not null default now();
create index if not exists nrg_referral_contest_winners_contest_idx
  on public.nrg_referral_contest_winners (contest_id, status);

-- Announcement dedupe (same table as figgo-figure-skin.sql; created here
-- too so this file is self-contained): one claim row per announcement key.
-- The server claims BEFORE sending and only the claimer sends, so repeated
-- triggers can never post twice. Broadcast dedupe reuses nrg_payments
-- kind-N claim markers.
create table if not exists public.nrg_announcements (
  key text primary key,
  channel text not null,
  message_id bigint,
  error text,
  claimed_at timestamptz not null default now(),
  sent_at timestamptz
);

alter table public.nrg_referral_contests enable row level security;
alter table public.nrg_referral_contest_winners enable row level security;
alter table public.nrg_announcements enable row level security;
-- RLS on, no policies: service_role only (server), like every nrg_* table.
grant all on public.nrg_referral_contests, public.nrg_referral_contest_winners,
  public.nrg_announcements to service_role;
notify pgrst, 'reload schema';
