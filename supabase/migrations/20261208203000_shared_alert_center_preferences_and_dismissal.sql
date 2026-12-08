alter table public.notification_preferences add column if not exists in_app_preferences jsonb not null default '{}'::jsonb, add column if not exists phone_preferences jsonb not null default '{}'::jsonb;
alter table public.notifications add column if not exists dismissed_at timestamptz;
create index if not exists notifications_recipient_history_idx on public.notifications(user_id,created_at desc,id desc) where dismissed_at is null;
