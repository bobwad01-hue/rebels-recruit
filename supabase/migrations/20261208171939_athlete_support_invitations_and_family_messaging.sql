-- Athlete-initiated support invitations are private and grant no access until
-- the verified recipient explicitly accepts. Only the server may manage rows.
create table public.support_invitations (
 id uuid primary key default gen_random_uuid(),
 athlete_user_id uuid not null references public.profiles(id) on delete cascade,
 email text not null check (email=lower(btrim(email)) and length(email) between 3 and 254),
 relationship_type text not null check (relationship_type in ('parent','guardian','advisor')),
 message text not null default '' check (length(message)<=1000),
 status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled','expired')),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '30 days'),
 last_sent_at timestamptz not null default now(),
 responded_at timestamptz,
 recipient_user_id uuid references public.profiles(id) on delete set null
);
create unique index support_invitations_pending_unique on public.support_invitations(athlete_user_id,email,relationship_type) where status='pending';
create index support_invitations_email_status_idx on public.support_invitations(email,status);
alter table public.support_invitations enable row level security;
revoke all on public.support_invitations from anon,authenticated,public;
grant select,insert,update on public.support_invitations to service_role;

-- Notifications do not disclose the recipient's account existence to the sender.
-- Definer is required for the narrowly scoped auth.users verified-email lookup;
-- execution is explicitly limited to the backend service role.
create function public.notify_support_invitation(invite_id uuid) returns void
language sql security definer set search_path='' as $$
 insert into public.notifications(user_id,title,body,kind,url,scheduled_for)
 select u.id,'Support Team invitation','An athlete invited you to join their recruiting support team. Review the invitation before accepting.','access_request','/support-invitations',now()
 from public.support_invitations i
 join auth.users u on lower(btrim(u.email))=i.email and u.email_confirmed_at is not null
 join public.profiles p on p.id=u.id and p.account_status='active' and p.registration_status='active'
 where i.id=invite_id and i.status='pending' and i.expires_at>now() and u.id<>i.athlete_user_id
 and exists(select 1 from public.user_roles ur where ur.user_id=u.id and ur.role=case when i.relationship_type='advisor' then 'advisor' else 'parent' end);
$$;
revoke execute on function public.notify_support_invitation(uuid) from public,anon,authenticated;
grant execute on function public.notify_support_invitation(uuid) to service_role;

-- The service-only acceptance function locks the invitation and commits the
-- relationship + status together. It never grants a new account role.
create function public.respond_support_invitation(invite_id uuid, actor uuid, decision text) returns text
language plpgsql security definer set search_path='' as $$
declare i public.support_invitations%rowtype; existing_status text; actor_email text;
begin
 if decision not in ('accepted','declined') then raise exception 'Invalid decision'; end if;
 select lower(btrim(u.email)) into actor_email from auth.users u
 join public.profiles p on p.id=u.id and p.account_status='active' and p.registration_status='active'
 where u.id=actor and u.email_confirmed_at is not null;
 if actor_email is null then raise exception 'Verified active account required'; end if;
 select * into i from public.support_invitations where id=invite_id for update;
 if not found or i.email<>actor_email or i.athlete_user_id=actor or i.status<>'pending' or i.expires_at<=now() then raise exception 'Invitation unavailable'; end if;
 if not exists(select 1 from public.profiles p where p.id=i.athlete_user_id and p.app_role='athlete' and p.account_status='active' and p.registration_status='active') then raise exception 'Athlete unavailable'; end if;
 if decision='accepted' then
  if not exists(select 1 from public.user_roles ur where ur.user_id=actor and ur.role=case when i.relationship_type='advisor' then 'advisor' else 'parent' end) then raise exception 'Matching account role required'; end if;
  if i.relationship_type='advisor' then
   insert into public.athlete_advisor_assignments(athlete_user_id,advisor_user_id,status,relationship_type,responded_at)
   values(i.athlete_user_id,actor,'active','Recruiting Advisor',now())
   on conflict(athlete_user_id,advisor_user_id) do nothing;
   select status into existing_status from public.athlete_advisor_assignments where athlete_user_id=i.athlete_user_id and advisor_user_id=actor for update;
  else
   insert into public.parent_guardian_access(athlete_user_id,parent_user_id,status,relationship_type)
   values(i.athlete_user_id,actor,'active',i.relationship_type)
   on conflict(athlete_user_id,parent_user_id) do nothing;
   select status into existing_status from public.parent_guardian_access where athlete_user_id=i.athlete_user_id and parent_user_id=actor for update;
  end if;
  if existing_status is distinct from 'active' then raise exception 'An existing connection needs athlete review'; end if;
 end if;
 update public.support_invitations set status=decision,responded_at=now(),recipient_user_id=actor where id=i.id;
 insert into public.notifications(user_id,title,body,kind,url,scheduled_for)
 values(i.athlete_user_id,'Support Team invitation '||decision,'Your invitation was '||decision||'. Review your Support Team.','access_request','/manage-access#requests',now());
 return decision;
end;
$$;
revoke execute on function public.respond_support_invitation(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.respond_support_invitation(uuid,uuid,text) to service_role;

-- Keep all existing advisor and organization checks; add approved family
-- relationships in both directions so the existing conversation RPC can serve
-- an athlete's approved parent/guardian.
create or replace function private.can_message_user(target_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select target_user=(select auth.uid())
 or exists (
  select 1 from public.parent_guardian_access pg
  where pg.status='active'
   and ((pg.athlete_user_id=(select auth.uid()) and pg.parent_user_id=target_user)
    or (pg.parent_user_id=(select auth.uid()) and pg.athlete_user_id=target_user))
 )
 or exists (
  select 1 from public.athlete_advisor_assignments aa
  where aa.status='active'
   and ((aa.athlete_user_id=(select auth.uid()) and aa.advisor_user_id=target_user)
    or (aa.advisor_user_id=(select auth.uid()) and aa.athlete_user_id=target_user))
 )
 or exists (
  select 1 from public.organization_members me
  join public.organization_members target on target.organization_id=me.organization_id
  where me.user_id=(select auth.uid()) and me.status='active'
   and target.user_id=target_user and target.status='active' and target.role='athlete'
   and (me.role in ('owner','admin') or (me.role='advisor' and me.organization_view_access))
 )
 or public.team_admin_can_access_athlete(target_user);
$$;
