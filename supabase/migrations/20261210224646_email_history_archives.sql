-- Archive is a view preference; never mutate recruiting activity or Gmail.
create table if not exists public.email_history_archives (
 interaction_id uuid primary key references public.interactions(id) on delete cascade,
 athlete_user_id uuid not null references auth.users(id) on delete cascade,
 archived_at timestamptz not null default now()
);
create index if not exists email_history_archives_athlete_idx on public.email_history_archives(athlete_user_id,interaction_id);
alter table public.email_history_archives enable row level security;
revoke all on public.email_history_archives from public, anon, authenticated;
grant select, insert, update, delete on public.email_history_archives to service_role;
