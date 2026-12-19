-- FIGGO Mine emergency security hardening (2026-12-19).
-- DO NOT auto-apply: run once, deliberately, in the Supabase Apps 1 SQL
-- editor (Lovable owns schema changes; this file is the reviewed script).
-- The server code shipped with it works WITHOUT this file; applying it
-- makes the caps/credits atomic and exact instead of best-effort.
-- Idempotent where practical. Review the NOT VALID constraints after run:
-- validate them once any legacy violating rows are cleaned.

-- ---------------------------------------------------------------- indexes
create index if not exists nrg_withdrawals_tg_created
  on public.nrg_withdrawals (tg_id, created_at desc);
create index if not exists nrg_withdrawals_address_created
  on public.nrg_withdrawals (address, created_at desc);
create index if not exists nrg_withdrawals_status_created
  on public.nrg_withdrawals (status, created_at);
create index if not exists nrg_payments_tg_kind_created
  on public.nrg_payments (tg_id, kind, created_at desc);
create index if not exists nrg_ad_views_tg_created
  on public.nrg_ad_views (tg_id, created_at desc);
create index if not exists nrg_profit_ledger_source_created
  on public.nrg_profit_ledger (source, created_at desc);
create index if not exists nrg_users_ref_by
  on public.nrg_users (ref_by) where ref_by is not null;
create index if not exists nrg_users_wallet
  on public.nrg_users (wallet_address) where wallet_address is not null;

-- One active seeded (non-user) task per URL: the seeding race created
-- duplicate rows, each claimable for a separate reward.
create unique index if not exists nrg_tasks_seeded_url_unique
  on public.nrg_tasks (url) where owner_tg is null and active;
-- One active user-listed task per URL.
create unique index if not exists nrg_tasks_active_url_unique
  on public.nrg_tasks (url) where active;
-- A contest can never pay the same user two ranks.
create unique index if not exists nrg_contest_winners_contest_user_unique
  on public.nrg_contest_winners (contest_id, tg_id);

-- ------------------------------------------------------------ constraints
-- NOT VALID: enforced for new/updated rows immediately, without failing
-- the whole script on legacy rows. Validate after cleaning (see bottom).
alter table public.nrg_withdrawals
  add constraint nrg_withdrawals_amount_positive check (amount > 0) not valid;
alter table public.nrg_withdrawals
  add constraint nrg_withdrawals_status_known
  check (status in ('pending', 'processing', 'paid', 'rejected')) not valid;
alter table public.nrg_withdrawals
  add constraint nrg_withdrawals_coin_not check (coin = 'not') not valid;
alter table public.nrg_users
  add constraint nrg_users_balance_nonnegative check (gram >= 0) not valid;
alter table public.nrg_users
  add constraint nrg_users_ads_nonnegative check (ads_watched >= 0) not valid;

-- ------------------------------------------------------------- paid_at
-- Cap accounting must use when money actually left, not request time:
-- old pending rows paid today previously escaped the rolling-24h caps.
alter table public.nrg_withdrawals add column if not exists paid_at timestamptz;
update public.nrg_withdrawals set paid_at = created_at
 where status = 'paid' and paid_at is null;

create or replace function public.nrg_stamp_paid_at()
returns trigger language plpgsql as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' and new.paid_at is null then
    new.paid_at := now();
  end if;
  return new;
end $$;
drop trigger if exists nrg_withdrawals_paid_at on public.nrg_withdrawals;
create trigger nrg_withdrawals_paid_at before update on public.nrg_withdrawals
  for each row execute function public.nrg_stamp_paid_at();
create index if not exists nrg_withdrawals_paid_at_idx
  on public.nrg_withdrawals (paid_at desc) where status = 'paid';

-- ------------------------------------------------------- atomic credit
-- Replaces read-modify-write balance credits (lost updates / NaN retries).
create or replace function public.nrg_credit_not(_tg bigint, _amount numeric)
returns numeric language plpgsql security definer set search_path = public as $$
declare bal numeric;
begin
  if _amount is null or _amount <> _amount then
    raise exception 'invalid amount';
  end if;
  update public.nrg_users
     set gram = gram + _amount, updated_at = now()
   where tg_id = _tg
  returning gram into bal;
  if bal is null then raise exception 'user not found'; end if;
  if bal < 0 then raise exception 'insufficient balance'; end if;
  return bal;
end $$;

-- ------------------------------------------- atomic auto-payout reserve
-- Serializes cap checks across server instances with an advisory lock.
-- Returns true and records the reservation (unique per withdrawal) only
-- if global/account/wallet rolling-24h caps all still hold. Caps mirror
-- src/lib/nrg-economy.ts: global 100, account 20, wallet 20 NOT/24h.
create or replace function public.nrg_reserve_auto_payout(
  _withdrawal uuid, _tg bigint, _address text, _amount numeric,
  _global_cap numeric default 100,
  _account_cap numeric default 20,
  _wallet_cap numeric default 20
) returns boolean language plpgsql security definer set search_path = public as $$
declare
  since timestamptz := now() - interval '24 hours';
  g numeric; a numeric; w numeric;
begin
  perform pg_advisory_xact_lock(hashtext('nrg_auto_payout_caps'));
  if exists (select 1 from public.nrg_profit_ledger
              where memo like 'auto-payout:' || _withdrawal::text || ':%') then
    return true; -- already reserved for this withdrawal
  end if;
  select coalesce(sum(amount), 0) into g from public.nrg_withdrawals
   where coin = 'not' and id <> _withdrawal
     and ((status = 'paid' and coalesce(paid_at, created_at) >= since)
       or (status = 'processing' and created_at >= since));
  select coalesce(sum(amount), 0) into a from public.nrg_withdrawals
   where coin = 'not' and id <> _withdrawal and tg_id = _tg
     and ((status = 'paid' and coalesce(paid_at, created_at) >= since)
       or (status = 'processing' and created_at >= since));
  select coalesce(sum(amount), 0) into w from public.nrg_withdrawals
   where coin = 'not' and id <> _withdrawal and address = _address
     and ((status = 'paid' and coalesce(paid_at, created_at) >= since)
       or (status = 'processing' and created_at >= since));
  if g + _amount > _global_cap or a + _amount > _account_cap or w + _amount > _wallet_cap then
    return false;
  end if;
  insert into public.nrg_profit_ledger (source, amount_gram, tg_id, memo)
  values ('auto-payout', _amount, _tg, 'auto-payout:' || _withdrawal::text || ':' || _address);
  return true;
end $$;

-- ------------------------------------------------------------- RLS lock
-- Server-only tables: RLS on, no anon/authenticated access at all.
alter table public.nrg_users enable row level security;
alter table public.nrg_admins enable row level security;
alter table public.nrg_payments enable row level security;
alter table public.nrg_withdrawals enable row level security;
alter table public.nrg_tasks enable row level security;
alter table public.nrg_task_claims enable row level security;
alter table public.nrg_profit_ledger enable row level security;
alter table public.nrg_ad_views enable row level security;
alter table public.nrg_contests enable row level security;
alter table public.nrg_contest_winners enable row level security;
revoke all on public.nrg_users, public.nrg_admins, public.nrg_payments,
  public.nrg_withdrawals, public.nrg_tasks, public.nrg_task_claims,
  public.nrg_profit_ledger, public.nrg_ad_views, public.nrg_contests,
  public.nrg_contest_winners from anon, authenticated;
revoke all on function public.nrg_credit_not(bigint, numeric) from public, anon, authenticated;
revoke all on function public.nrg_reserve_auto_payout(uuid, bigint, text, numeric, numeric, numeric, numeric)
  from public, anon, authenticated;
grant execute on function public.nrg_credit_not(bigint, numeric) to service_role;
grant execute on function public.nrg_reserve_auto_payout(uuid, bigint, text, numeric, numeric, numeric, numeric)
  to service_role;

notify pgrst, 'reload schema';

-- After cleaning any legacy rows that violate the NOT VALID checks:
--   alter table public.nrg_withdrawals validate constraint nrg_withdrawals_amount_positive;
--   alter table public.nrg_withdrawals validate constraint nrg_withdrawals_status_known;
--   alter table public.nrg_withdrawals validate constraint nrg_withdrawals_coin_not;
--   alter table public.nrg_users validate constraint nrg_users_balance_nonnegative;
--   alter table public.nrg_users validate constraint nrg_users_ads_nonnegative;
-- Duplicate active seeded tasks (if the unique index above failed):
--   update public.nrg_tasks t set active = false
--    where t.active and t.owner_tg is null and exists (
--      select 1 from public.nrg_tasks o
--       where o.url = t.url and o.owner_tg is null and o.active
--         and (o.created_at, o.id) < (t.created_at, t.id));
-- then re-run this file.

-- ------------------------------------------- max 2 withdrawals / 24h
-- Hamza rule (2026-12-19): at most 2 withdrawals per user per rolling
-- 24h, counting sent (paid) + queued (pending) + processing. Rejected
-- rows do not count. The trigger serializes inserts per user with an
-- advisory lock so parallel requests cannot race past the limit; the
-- server blocks the third before debiting and holds pre-existing
-- third-or-later rows for owner/admin review.
create or replace function public.nrg_enforce_withdrawal_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if new.coin <> 'not' or new.status not in ('pending', 'processing', 'paid') then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('nrg_withdrawal_limit:' || new.tg_id::text));
  select count(*) into n
    from public.nrg_withdrawals
   where tg_id = new.tg_id and coin = 'not'
     and status in ('paid', 'pending', 'processing')
     and created_at > now() - interval '24 hours';
  if n >= 2 then
    raise exception 'max 2 withdrawals per user per 24h (sent+queued+processing)'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists nrg_withdrawals_max_2_per_24h on public.nrg_withdrawals;
create trigger nrg_withdrawals_max_2_per_24h
  before insert on public.nrg_withdrawals
  for each row execute function public.nrg_enforce_withdrawal_limit();
revoke all on function public.nrg_enforce_withdrawal_limit() from public, anon, authenticated;
