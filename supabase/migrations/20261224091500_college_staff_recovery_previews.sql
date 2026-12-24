create table if not exists public.college_staff_recovery_previews (
 college_id uuid primary key references public.colleges(id) on delete cascade,
 result jsonb not null check(jsonb_typeof(result)='object'),
 checked_at timestamptz not null default now()
);
alter table public.college_staff_recovery_previews enable row level security;
revoke all on public.college_staff_recovery_previews from public, anon, authenticated;
grant select,insert,update,delete on public.college_staff_recovery_previews to service_role;
comment on table public.college_staff_recovery_previews is 'Super Owner source-recovery drafts; never verified coach records. Server-only, expiring review evidence.';
