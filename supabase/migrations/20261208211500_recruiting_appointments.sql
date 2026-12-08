-- Participant-owned appointments and structured check-in requests.
create table public.recruiting_appointments (
 id uuid primary key default gen_random_uuid(),
 requester_id uuid not null references auth.users(id) on delete cascade,
 recipient_id uuid references auth.users(id) on delete cascade,
 conversation_id uuid references public.advisor_conversations(id) on delete cascade,
 message_id uuid unique references public.advisor_messages(id) on delete cascade,
 proposer_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(length(title) between 1 and 160),
 starts_at timestamptz,
 duration_minutes integer not null default 30 check(duration_minutes between 5 and 480),
 status text not null check(status in ('pending','confirmed','declined','cancelled')),
 updated_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 check(recipient_id is null or recipient_id<>requester_id),
 check(proposer_id=requester_id or proposer_id=recipient_id),
 check((recipient_id is null and conversation_id is null and message_id is null and status in ('confirmed','cancelled') and starts_at is not null) or (recipient_id is not null and conversation_id is not null and message_id is not null)),
 check(status<>'confirmed' or starts_at is not null)
);
create index recruiting_appointments_requester on public.recruiting_appointments(requester_id,starts_at);
create index recruiting_appointments_recipient on public.recruiting_appointments(recipient_id,starts_at);
alter table public.recruiting_appointments enable row level security;
revoke all on public.recruiting_appointments from public,anon,authenticated;
grant select,insert on public.recruiting_appointments to authenticated;
grant update (starts_at,status,proposer_id,updated_at) on public.recruiting_appointments to authenticated;
create policy "appointment participant select" on public.recruiting_appointments for select to authenticated using (
 (select public.registration_is_active()) and ((select auth.uid())=requester_id or (select auth.uid())=recipient_id)
);
create policy "appointment requester insert" on public.recruiting_appointments for insert to authenticated with check (
 (select public.registration_is_active()) and requester_id=(select auth.uid()) and proposer_id=requester_id
 and (starts_at is null or starts_at>now())
 and ((recipient_id is null and status='confirmed') or (
 status='pending' and exists(select 1 from public.advisor_messages m where m.id=message_id and m.conversation_id=recruiting_appointments.conversation_id and m.sender_user_id=requester_id)
 and exists(select 1 from public.advisor_conversation_members cm where cm.conversation_id=recruiting_appointments.conversation_id and cm.user_id=recipient_id)
 and (exists(select 1 from public.parent_guardian_access a where a.athlete_user_id=requester_id and a.parent_user_id=recipient_id and a.status='active')
 or exists(select 1 from public.athlete_advisor_assignments a where a.athlete_user_id=requester_id and a.advisor_user_id=recipient_id and a.status='active'))
 ))
);
create policy "appointment participant update" on public.recruiting_appointments for update to authenticated using (
 (select public.registration_is_active()) and ((select auth.uid())=requester_id or (select auth.uid())=recipient_id)
) with check ((select public.registration_is_active()) and ((select auth.uid())=requester_id or (select auth.uid())=recipient_id));
create or replace function public.guard_recruiting_appointment_change() returns trigger language plpgsql security invoker set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not public.registration_is_active() or (uid<>old.requester_id and uid is distinct from old.recipient_id) then raise exception 'Appointment unavailable' using errcode='42501'; end if;
 if old.status in ('declined','cancelled') then raise exception 'Request already closed'; end if;
 if new.status='cancelled' and new.starts_at is not distinct from old.starts_at and new.proposer_id=old.proposer_id then new.updated_at=now();return new; end if;
 if old.recipient_id is null then
  if new.status<>'confirmed' or new.proposer_id<>old.requester_id or new.starts_at is null or new.starts_at<=now() then raise exception 'Invalid appointment time'; end if;
 else
  if not (exists(select 1 from public.parent_guardian_access a where a.athlete_user_id=old.requester_id and a.parent_user_id=old.recipient_id and a.status='active') or exists(select 1 from public.athlete_advisor_assignments a where a.athlete_user_id=old.requester_id and a.advisor_user_id=old.recipient_id and a.status='active')) then raise exception 'Support relationship is no longer active';end if;
  if new.status in ('confirmed','declined') then
   if old.status<>'pending' or uid=old.proposer_id or new.proposer_id<>old.proposer_id or new.starts_at is distinct from old.starts_at or (new.status='confirmed' and (new.starts_at is null or new.starts_at<=now())) then raise exception 'Invalid response';end if;
  elsif new.status='pending' then
   if new.proposer_id<>uid or new.starts_at is null or new.starts_at<=now() then raise exception 'Choose a future time';end if;
  else raise exception 'Invalid response';end if;
 end if;
 new.updated_at=now();return new;
end $$;
revoke all on function public.guard_recruiting_appointment_change() from public,anon;
create trigger guard_recruiting_appointment_change before update on public.recruiting_appointments for each row execute function public.guard_recruiting_appointment_change();
create or replace function public.request_recruiting_checkin(p_recipient uuid,p_body text,p_start timestamptz)
returns uuid language plpgsql security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); cid uuid; mid uuid;
begin
 if uid is null or not public.registration_is_active() or uid=p_recipient or length(trim(coalesce(p_body,''))) not between 1 and 3000 then raise exception 'Invalid request';end if;
 if not (exists(select 1 from public.parent_guardian_access a where a.athlete_user_id=uid and a.parent_user_id=p_recipient and a.status='active') or exists(select 1 from public.athlete_advisor_assignments a where a.athlete_user_id=uid and a.advisor_user_id=p_recipient and a.status='active')) then raise exception 'Support relationship unavailable' using errcode='42501';end if;
 cid:=public.start_advisor_conversation(array[p_recipient],'direct',null);
 insert into public.advisor_messages(conversation_id,sender_user_id,body) values(cid,uid,p_body) returning id into mid;
 insert into public.recruiting_appointments(requester_id,recipient_id,conversation_id,message_id,proposer_id,title,starts_at,status)
 values(uid,p_recipient,cid,mid,uid,'Recruiting Check-In',p_start,'pending');
 return cid;
end $$;
revoke all on function public.request_recruiting_checkin(uuid,text,timestamptz) from public,anon;
grant execute on function public.request_recruiting_checkin(uuid,text,timestamptz) to authenticated;
create or replace function public.respond_recruiting_checkin(p_id uuid,p_expected timestamptz,p_action text,p_start timestamptz default null)
returns void language plpgsql security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); row public.recruiting_appointments%rowtype; message text;
begin
 select * into row from public.recruiting_appointments where id=p_id and updated_at=p_expected and recipient_id is not null for update;
 if not found then raise exception 'Request changed or unavailable';end if;
 if p_action='accept' then update public.recruiting_appointments set status='confirmed' where id=p_id;message:='Accepted the recruiting check-in.';
 elsif p_action='decline' then update public.recruiting_appointments set status='declined' where id=p_id;message:='Declined the recruiting check-in.';
 elsif p_action='cancel' then update public.recruiting_appointments set status='cancelled' where id=p_id;message:='Cancelled the recruiting check-in.';
 elsif p_action='reschedule' then update public.recruiting_appointments set status='pending',starts_at=p_start,proposer_id=uid where id=p_id;message:='Suggested a new time for the recruiting check-in. Review the updated request.';
 else raise exception 'Invalid action';end if;
 insert into public.advisor_messages(conversation_id,sender_user_id,body) values(row.conversation_id,uid,message);
end $$;
revoke all on function public.respond_recruiting_checkin(uuid,timestamptz,text,timestamptz) from public,anon;
grant execute on function public.respond_recruiting_checkin(uuid,timestamptz,text,timestamptz) to authenticated;
