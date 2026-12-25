-- Extends the pre-provisioned Sean Online School core schema with the class,
-- lesson, assessment and teacher-capacity records used by the application.
alter table public.enrolments add column if not exists idempotency_key text unique;
alter table public.assignments alter column teacher_id drop not null;
alter table public.assignments add column if not exists assignment_status text not null default 'pending_assignment' check (assignment_status in ('pending_assignment','assigned','reassigned','completed'));
alter table public.assignments add column if not exists assignment_reason text;
alter table public.teacher_profiles add column if not exists availability_status text not null default 'available' check (availability_status in ('available','unavailable'));
alter table public.student_profiles add column if not exists bio text;
alter table public.student_profiles add column if not exists interests text;

create table if not exists public.student_subjects (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.profiles(id) on delete cascade,
 subject_id uuid not null references public.subjects(id),
 created_at timestamptz not null default now(),
 unique(student_id,subject_id)
);
create table if not exists public.teacher_subject_capacity (
 id uuid primary key default gen_random_uuid(),
 teacher_id uuid not null references public.profiles(id) on delete cascade,
 subject_id uuid not null references public.subjects(id),
 student_capacity integer not null default 30 check(student_capacity between 1 and 500),
 availability text not null default 'available' check(availability in ('available','unavailable')),
 unique(teacher_id,subject_id)
);
create table if not exists public.classes (
 id uuid primary key default gen_random_uuid(),
 teacher_id uuid not null references public.profiles(id) on delete cascade,
 subject_id uuid not null references public.subjects(id),
 title text not null,
 age_tier text not null check(age_tier in ('Junior','Intermediate','Senior')),
 delivery_format text not null default 'online' check(delivery_format in ('online','offline','hybrid')),
 schedule_at timestamptz not null,
 description text not null default '',
 status text not null default 'draft' check(status in ('draft','published','archived')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.lessons add column if not exists class_id uuid references public.classes(id) on delete cascade;
alter table public.lessons add column if not exists topic text not null default '';
alter table public.lessons add column if not exists takeaways text[] not null default '{}';
alter table public.lessons add column if not exists quiz jsonb not null default '{"question":"","options":[],"answer":0,"explanation":""}'::jsonb;
alter table public.lessons add column if not exists status text not null default 'draft' check(status in ('draft','published'));

create table if not exists public.class_enrollments (
 id uuid primary key default gen_random_uuid(),
 class_id uuid not null references public.classes(id) on delete cascade,
 student_id uuid not null references public.profiles(id) on delete cascade,
 assignment_id uuid references public.assignments(id) on delete set null,
 created_at timestamptz not null default now(),
 unique(class_id,student_id)
);
create table if not exists public.lesson_progress (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.profiles(id) on delete cascade,
 lesson_id uuid not null references public.lessons(id) on delete cascade,
 status text not null default 'in_progress' check(status in ('in_progress','completed')),
 completed_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(student_id,lesson_id)
);
create table if not exists public.class_assignments (
 id uuid primary key default gen_random_uuid(),
 class_id uuid not null references public.classes(id) on delete cascade,
 teacher_id uuid not null references public.profiles(id) on delete cascade,
 subject_id uuid not null references public.subjects(id),
 title text not null,
 instructions text not null default '',
 due_at timestamptz not null,
 maximum_score numeric(10,2) not null default 100 check(maximum_score>0),
 status text not null default 'draft' check(status in ('draft','published','archived')),
 created_at timestamptz not null default now()
);
create table if not exists public.assignment_submissions (
 id uuid primary key default gen_random_uuid(),
 assignment_id uuid not null references public.class_assignments(id) on delete cascade,
 student_id uuid not null references public.profiles(id) on delete cascade,
 submission_content text not null,
 attachment_url text,
 status text not null default 'submitted' check(status in ('submitted','graded')),
 submitted_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(assignment_id,student_id)
);
create table if not exists public.grades (
 id uuid primary key default gen_random_uuid(),
 submission_id uuid not null unique references public.assignment_submissions(id) on delete cascade,
 student_id uuid not null references public.profiles(id) on delete cascade,
 teacher_id uuid not null references public.profiles(id) on delete cascade,
 score numeric(10,2) not null check(score>=0),
 maximum_score numeric(10,2) not null check(maximum_score>0),
 feedback text not null default '',
 published_at timestamptz not null default now()
);
create table if not exists public.teacher_replies (
 id uuid primary key default gen_random_uuid(),
 question_id uuid not null references public.questions(id) on delete cascade,
 teacher_id uuid not null references public.profiles(id) on delete cascade,
 reply text not null,
 created_at timestamptz not null default now()
);
alter table public.questions add column if not exists status text not null default 'open' check(status in ('open','resolved'));
alter table public.questions add column if not exists resolved_at timestamptz;
alter table public.attendance add column if not exists class_id uuid references public.classes(id) on delete cascade;
alter table public.attendance add column if not exists client_operation_id uuid;
create unique index if not exists attendance_client_operation_id_uidx on public.attendance(client_operation_id) where client_operation_id is not null;
create table if not exists public.lesson_notes (
 id uuid primary key default gen_random_uuid(),
 class_id uuid not null references public.classes(id) on delete cascade,
 teacher_id uuid not null references public.profiles(id) on delete cascade,
 notes text not null,
 client_operation_id uuid unique,
 created_at timestamptz not null default now()
);
create unique index if not exists assignments_student_subject_active_uidx on public.assignments(student_id,subject_id) where status='active';
create index if not exists assignments_student_subject_idx on public.assignments(student_id,subject_id);
create index if not exists assignments_teacher_subject_idx on public.assignments(teacher_id,subject_id);
create index if not exists classes_teacher_schedule_idx on public.classes(teacher_id,schedule_at);
create index if not exists class_enrollments_student_idx on public.class_enrollments(student_id);
create index if not exists class_assignments_class_idx on public.class_assignments(class_id);
create index if not exists assignment_submissions_student_idx on public.assignment_submissions(student_id);
create index if not exists teacher_replies_question_idx on public.teacher_replies(question_id);

alter table public.student_subjects enable row level security;
alter table public.teacher_subject_capacity enable row level security;
alter table public.classes enable row level security;
alter table public.class_enrollments enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.class_assignments enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.grades enable row level security;
alter table public.teacher_replies enable row level security;
alter table public.lesson_notes enable row level security;
