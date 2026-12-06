alter table public.platform_message_threads add column if not exists recipient_deleted_at timestamptz;
comment on column public.platform_message_threads.recipient_deleted_at is 'Recipient inbox dismissal; preserves support history and does not affect support staff.';
create or replace function public.reopen_platform_message_for_recipient() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
 update public.platform_message_threads
 set recipient_deleted_at = null
 where id = new.thread_id and recipient_user_id <> new.sender_user_id
 and recipient_deleted_at is not null and new.created_at >= recipient_deleted_at;
 return new;
end;
$$;
revoke execute on function public.reopen_platform_message_for_recipient() from public, anon, authenticated;
create trigger reopen_platform_message_for_recipient after insert on public.platform_message_entries
for each row execute function public.reopen_platform_message_for_recipient();
create index if not exists platform_message_threads_recipient_inbox_idx on public.platform_message_threads(recipient_user_id,updated_at desc) where recipient_deleted_at is null;
