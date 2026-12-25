create table if not exists public.teacher_wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete restrict,
  amount_kobo bigint not null check (amount_kobo > 0),
  entry_type text not null check (entry_type in ('credit','debit')),
  description text not null default '',
  reference text not null unique,
  source text not null default 'admin_demo' check (source in ('admin_demo','adjustment')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists teacher_wallet_transactions_teacher_created_idx
  on public.teacher_wallet_transactions (teacher_id, created_at desc);
alter table public.teacher_wallet_transactions enable row level security;
revoke all on table public.teacher_wallet_transactions from anon, authenticated;
grant all on table public.teacher_wallet_transactions to service_role;

create table if not exists public.teacher_wallets (
  teacher_id uuid primary key references public.profiles(id) on delete restrict,
  balance_kobo bigint not null default 0 check (balance_kobo >= 0),
  total_earned_kobo bigint not null default 0 check (total_earned_kobo >= 0),
  total_paid_kobo bigint not null default 0 check (total_paid_kobo >= 0),
  updated_at timestamptz not null default now()
);
alter table public.teacher_wallets enable row level security;
revoke all on table public.teacher_wallets from anon, authenticated;
grant all on table public.teacher_wallets to service_role;

create or replace function public.record_teacher_wallet_entry(
  p_teacher_id uuid,
  p_amount_kobo bigint,
  p_entry_type text,
  p_description text,
  p_reference text,
  p_source text,
  p_created_by uuid
)
returns public.teacher_wallet_transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved public.teacher_wallet_transactions;
  signed_amount bigint;
begin
  if p_amount_kobo is null or p_amount_kobo <= 0 then
    raise exception 'Amount must be greater than zero';
  end if;
  if p_entry_type not in ('credit','debit') then
    raise exception 'Invalid wallet entry type';
  end if;
  signed_amount := case when p_entry_type = 'credit' then p_amount_kobo else -p_amount_kobo end;
  insert into public.teacher_wallet_transactions
    (teacher_id, amount_kobo, entry_type, description, reference, source, created_by)
  values
    (p_teacher_id, p_amount_kobo, p_entry_type, coalesce(p_description,''), p_reference, p_source, p_created_by)
  returning * into saved;
  insert into public.teacher_wallets
    (teacher_id, balance_kobo, total_earned_kobo, total_paid_kobo, updated_at)
  values
    (p_teacher_id, signed_amount,
     case when p_entry_type='credit' then p_amount_kobo else 0 end,
     case when p_entry_type='debit' then p_amount_kobo else 0 end,
     now())
  on conflict (teacher_id) do update set
    balance_kobo = public.teacher_wallets.balance_kobo + signed_amount,
    total_earned_kobo = public.teacher_wallets.total_earned_kobo + case when p_entry_type='credit' then p_amount_kobo else 0 end,
    total_paid_kobo = public.teacher_wallets.total_paid_kobo + case when p_entry_type='debit' then p_amount_kobo else 0 end,
    updated_at = now();
  return saved;
end;
$$;
revoke all on function public.record_teacher_wallet_entry(uuid,bigint,text,text,text,text,uuid) from public, anon, authenticated;
grant execute on function public.record_teacher_wallet_entry(uuid,bigint,text,text,text,text,uuid) to service_role;

create table if not exists public.teacher_wallets (
  teacher_id uuid primary key references public.profiles(id) on delete restrict,
  balance_kobo bigint not null default 0 check (balance_kobo >= 0),
  total_earned_kobo bigint not null default 0 check (total_earned_kobo >= 0),
  total_paid_kobo bigint not null default 0 check (total_paid_kobo >= 0),
  updated_at timestamptz not null default now()
);
alter table public.teacher_wallets enable row level security;
revoke all on table public.teacher_wallets from anon, authenticated;
grant all on table public.teacher_wallets to service_role;

create or replace function public.record_teacher_wallet_entry(
  p_teacher_id uuid,p_amount_kobo bigint,p_entry_type text,p_description text,
  p_reference text,p_source text,p_created_by uuid
)
returns public.teacher_wallet_transactions
language plpgsql security definer set search_path = ''
as $$
declare saved public.teacher_wallet_transactions; signed_amount bigint;
begin
  if p_amount_kobo is null or p_amount_kobo <= 0 then raise exception 'Amount must be greater than zero'; end if;
  if p_entry_type not in ('credit','debit') then raise exception 'Invalid wallet entry type'; end if;
  signed_amount := case when p_entry_type='credit' then p_amount_kobo else -p_amount_kobo end;
  insert into public.teacher_wallet_transactions
    (teacher_id,amount_kobo,entry_type,description,reference,source,created_by)
  values (p_teacher_id,p_amount_kobo,p_entry_type,coalesce(p_description,''),p_reference,p_source,p_created_by)
  returning * into saved;
  insert into public.teacher_wallets
    (teacher_id,balance_kobo,total_earned_kobo,total_paid_kobo,updated_at)
  values (p_teacher_id,signed_amount,
    case when p_entry_type='credit' then p_amount_kobo else 0 end,
    case when p_entry_type='debit' then p_amount_kobo else 0 end,now())
  on conflict (teacher_id) do update set
    balance_kobo=public.teacher_wallets.balance_kobo+signed_amount,
    total_earned_kobo=public.teacher_wallets.total_earned_kobo+case when p_entry_type='credit' then p_amount_kobo else 0 end,
    total_paid_kobo=public.teacher_wallets.total_paid_kobo+case when p_entry_type='debit' then p_amount_kobo else 0 end,
    updated_at=now();
  return saved;
end;
$$;
revoke all on function public.record_teacher_wallet_entry(uuid,bigint,text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.record_teacher_wallet_entry(uuid,bigint,text,text,text,text,uuid) to service_role;
