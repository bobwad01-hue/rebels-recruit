-- Per-recipient read receipts for direct and group conversations.
create table public.advisor_message_receipts (
 message_id uuid not null references public.advisor_messages(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 read_at timestamptz not null default now(),
 primary key(message_id,user_id)
);
create index advisor_message_receipts_user_idx on public.advisor_message_receipts(user_id,message_id);
alter table public.advisor_message_receipts enable row level security;
revoke all on public.advisor_message_receipts from public,anon,authenticated;
grant select,insert on public.advisor_message_receipts to authenticated;
create policy "own message receipts select" on public.advisor_message_receipts for select to authenticated
using (user_id=(select auth.uid()) and (select public.registration_is_active()));
create policy "own message receipts insert" on public.advisor_message_receipts for insert to authenticated
with check (user_id=(select auth.uid()) and (select public.registration_is_active()) and exists (
 select 1 from public.advisor_messages m join public.advisor_conversation_members cm on cm.conversation_id=m.conversation_id
 where m.id=message_id and cm.user_id=(select auth.uid()) and m.sender_user_id<>cm.user_id
));
-- Only infer legacy receipts for two-member direct conversations.
insert into public.advisor_message_receipts(message_id,user_id,read_at)
select m.id,cm.user_id,m.read_at from public.advisor_messages m
join public.advisor_conversations c on c.id=m.conversation_id
join public.advisor_conversation_members cm on cm.conversation_id=m.conversation_id and cm.user_id<>m.sender_user_id
where c.conversation_type='direct' and m.read_at is not null
and (select count(*) from public.advisor_conversation_members x where x.conversation_id=c.id)=2
on conflict do nothing;
update public.notifications n set read_at=r.read_at
from public.advisor_message_receipts r
where n.kind='message' and n.user_id=r.user_id and n.read_at is null
and n.dedupe_key='message:'||r.message_id::text||':'||r.user_id::text;
create or replace function public.read_recruiting_messages(p_conversation_id uuid,p_message_ids uuid[])
returns integer language plpgsql security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); matched uuid[]; stamp timestamptz:=now();
begin
 if uid is null or not public.registration_is_active() or not exists (
 select 1 from public.advisor_conversation_members cm where cm.conversation_id=p_conversation_id and cm.user_id=uid
 ) then raise exception 'Conversation unavailable' using errcode='42501'; end if;
 if coalesce(cardinality(p_message_ids),0)>200 then raise exception 'Too many messages'; end if;
 select coalesce(array_agg(m.id),'{}'::uuid[]) into matched from public.advisor_messages m
 where m.conversation_id=p_conversation_id and m.sender_user_id<>uid and m.id=any(p_message_ids);
 insert into public.advisor_message_receipts(message_id,user_id,read_at)
 select x,uid,stamp from unnest(matched) as x on conflict do nothing;
 update public.notifications n set read_at=stamp
 where n.user_id=uid and n.kind='message' and n.read_at is null and n.dedupe_key in (
 select 'message:'||x::text||':'||uid::text from unnest(matched) as x
 );
 return cardinality(matched);
end $$;
revoke all on function public.read_recruiting_messages(uuid,uuid[]) from public,anon;
grant execute on function public.read_recruiting_messages(uuid,uuid[]) to authenticated;
