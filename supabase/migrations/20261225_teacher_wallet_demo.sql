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
