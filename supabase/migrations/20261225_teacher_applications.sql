create table if not exists public.teacher_applications (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null check (char_length(email) <= 254),
  phone text not null check (char_length(phone) between 7 and 40),
  location text not null check (char_length(location) between 2 and 160),
  qualifications text not null check (char_length(qualifications) between 2 and 3000),
  experience_years numeric(4,1) not null check (experience_years >= 0 and experience_years <= 60),
  subjects text[] not null check (cardinality(subjects) between 1 and 8),
  age_groups text[] not null check (cardinality(age_groups) between 1 and 3),
  teaching_formats text[] not null check (cardinality(teaching_formats) between 1 and 4),
  teaching_approach text not null check (char_length(teaching_approach) between 20 and 3000),
  availability text not null check (char_length(availability) between 2 and 500),
  portfolio_url text,
  monthly_salary_expectation integer not null check (monthly_salary_expectation between 10000 and 120000),
  pay_frequency text not null check (pay_frequency in ('weekly','monthly')),
  status text not null default 'pending' check (status in ('pending','reviewing','approved','declined')),
  created_at timestamptz not null default now()
);
create index if not exists teacher_applications_created_at_idx on public.teacher_applications (created_at desc);
create index if not exists teacher_applications_status_idx on public.teacher_applications (status);
alter table public.teacher_applications enable row level security;
revoke all on public.teacher_applications from anon, authenticated;
