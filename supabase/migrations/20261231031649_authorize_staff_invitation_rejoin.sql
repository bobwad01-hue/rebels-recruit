-- Explicit, one-time Super Owner authorization to restore a removed staff member
-- via an existing reusable link. Other removed or suspended users remain blocked.
-- Authorizations are server-managed, not accessible by invitation recipients.
create table public.staff_invitation_rejoin_authorizations (
 link_id uuid not null references public.organization_join_links(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 authorized_by uuid not null references auth.users(id) on delete cascade,
 authorized_at timestamptz not null default now(),
 consumed_at timestamptz,
 primary key(link_id,user_id)
);
alter table public.staff_invitation_rejoin_authorizations enable row level security;
revoke all on public.staff_invitation_rejoin_authorizations from public,anon,authenticated;
grant select,insert,update,delete on public.staff_invitation_rejoin_authorizations to service_role;

CREATE OR REPLACE FUNCTION public.redeem_staff_invitation(p_token uuid, p_user uuid, p_teams uuid[], p_admin_teams uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 l public.organization_join_links%rowtype;
 m public.organization_members%rowtype;
 p public.profiles%rowtype;

 selected uuid[] := coalesce(p_teams,'{}'::uuid[]);
 admin_selected uuid[] := coalesce(p_admin_teams,'{}'::uuid[]);
 all_selected uuid[];
 staff_role text;
 legacy_role public.org_role;
 rejoin_auth public.staff_invitation_rejoin_authorizations%rowtype;
begin
 select * into l from public.organization_join_links where token=p_token for update;
 if l.id is null or not l.active or not l.preauthorized then
   raise exception 'This invitation is no longer available.';
 end if;
 if not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null) then raise exception 'Verify your account before accepting this invitation.'; end if;
 -- For reusable links, only the individual acceptance is single-use.
 if l.expires_at is null then
   if exists(select 1 from public.organization_join_requests where link_id=l.id and user_id=p_user and status='approved') then
     return jsonb_build_object('alreadyAccepted',true);
   end if;
   if exists(select 1 from public.organization_join_requests where link_id=l.id and user_id=p_user) then
     raise exception 'Contact your organization administrator to review your access.';
   end if;
 elsif l.redeemed_at is not null then
   if l.redeemed_by=p_user then return jsonb_build_object('alreadyAccepted',true); end if;
   raise exception 'This invitation has already been used.';
 end if;
 if l.expires_at <= now() then raise exception 'This invitation has expired. Ask your administrator for a new one.'; end if;
 if not exists(select 1 from public.profiles where id=l.created_by and account_status='active' and registration_status='active') or not (
   exists(select 1 from public.platform_roles where user_id=l.created_by and role='super_owner') or
   exists(select 1 from public.organization_members where organization_id=l.organization_id and user_id=l.created_by and status='active' and role in ('admin','owner'))
 ) then raise exception 'This invitation is no longer authorized.'; end if;
 select * into p from public.profiles where id=p_user for update;
 if p.id is null or p.account_status is distinct from 'active' then raise exception 'Your account is not active.'; end if;
 if cardinality(selected)>100 or (l.role in ('admin','advisor_team_admin','advisor_admin_team_admin') and cardinality(selected)>0)
   or (l.role in ('advisor_team_admin','advisor_admin_team_admin') and cardinality(admin_selected)=0)
   or (l.role not in ('advisor_team_admin','advisor_admin_team_admin') and cardinality(admin_selected)>0)
   or cardinality(admin_selected)>100
   or cardinality(admin_selected) <> (select count(distinct x) from unnest(admin_selected) x)
   or cardinality(admin_selected) <> (select count(*) from public.teams where id=any(admin_selected) and organization_id=l.organization_id and archived_at is null)
   or cardinality(selected) <> (select count(distinct x) from unnest(selected) x)
   or cardinality(selected) <> (select count(*) from public.teams where id=any(selected) and organization_id=l.organization_id and archived_at is null)
 then raise exception 'Choose active teams within this organization.'; end if;
 -- Lock both sets of selected teams so an archive cannot race redemption.
 select coalesce(array_agg(distinct x),'{}'::uuid[]) into all_selected from unnest(selected||admin_selected) x;
 perform 1 from public.teams where id=any(all_selected) and organization_id=l.organization_id and archived_at is null for share;
 if cardinality(all_selected) <> (select count(*) from public.teams where id=any(all_selected) and organization_id=l.organization_id and archived_at is null) then
   raise exception 'One or more selected teams are no longer available.';
 end if;
 select * into m from public.organization_members where organization_id=l.organization_id and user_id=p_user for update;
 if m.status='suspended' then raise exception 'Your organization membership is suspended. Contact your administrator.'; end if;
 -- Suspensions are never bypassed by a rejoin authorization.
 if l.expires_at is null and (
   exists(
     select 1 from public.organization_user_roles r where r.organization_id=l.organization_id and r.user_id=p_user
      and r.status = 'suspended' and (
        (r.role='advisor' and l.role in ('advisor','advisor_admin','advisor_team_admin','advisor_admin_team_admin')) or
        (r.role='admin' and l.role in ('admin','advisor_admin','advisor_admin_team_admin')))
   ) or exists(
     select 1 from public.team_user_roles r where r.user_id=p_user
      and r.status = 'suspended' and ((r.role='advisor' and r.team_id=any(selected)) or (r.role='admin' and r.team_id=any(admin_selected)))
   )
 ) then raise exception 'Your staff access is suspended. Contact your administrator.'; end if;
 -- A reusable invitation cannot undo removal without an explicit one-time authorization.
 if l.expires_at is null and (
   m.status='revoked' or exists(
     select 1 from public.organization_user_roles r where r.organization_id=l.organization_id and r.user_id=p_user
      and r.status = 'revoked' and (
        (r.role='advisor' and l.role in ('advisor','advisor_admin','advisor_team_admin','advisor_admin_team_admin')) or
        (r.role='admin' and l.role in ('admin','advisor_admin','advisor_admin_team_admin')))
   ) or exists(
     select 1 from public.team_user_roles r where r.user_id=p_user
      and r.status = 'revoked' and ((r.role='advisor' and r.team_id=any(selected)) or (r.role='admin' and r.team_id=any(admin_selected)))
   )
 ) then
   select a.* into rejoin_auth from public.staff_invitation_rejoin_authorizations a
   where a.link_id=l.id and a.user_id=p_user and a.consumed_at is null
     and exists(select 1 from public.platform_roles where user_id=a.authorized_by and role='super_owner')
     and exists(select 1 from public.profiles where id=a.authorized_by and account_status='active' and registration_status='active')
     and exists(select 1 from auth.users where id=a.authorized_by and email_confirmed_at is not null)
   for update;
   if not found then raise exception 'Your staff access was previously removed. Ask your organization administrator to restore it.'; end if;
 end if;
 legacy_role := case when l.role in ('admin','advisor_admin','advisor_admin_team_admin') then 'admin'::public.org_role else 'advisor'::public.org_role end;
 -- Preserve historical active roles when a single legacy role is promoted.
 if m.status='active' and m.role in ('advisor','athlete') and legacy_role='admin' then
   insert into public.organization_user_roles(organization_id,user_id,role,status,granted_by,granted_at,revoked_at)
     values(l.organization_id,p_user,m.role::text,'active',l.created_by,now(),null)
     on conflict(organization_id,user_id,role) do nothing;
 end if;
 for staff_role in select unnest(case when l.role in ('advisor_admin','advisor_admin_team_admin') then array['advisor','admin'] when l.role='advisor_team_admin' then array['advisor'] else array[l.role] end) loop
   insert into public.organization_user_roles(organization_id,user_id,role,status,granted_by,granted_at,revoked_at)
     values(l.organization_id,p_user,staff_role,'active',l.created_by,now(),null)
     on conflict(organization_id,user_id,role) do update set status='active',granted_by=excluded.granted_by,granted_at=excluded.granted_at,revoked_at=null;
   insert into public.user_roles(user_id,role) values(p_user,staff_role) on conflict(user_id,role) do nothing;
 end loop;
 insert into public.team_user_roles(team_id,user_id,role,status,granted_by,granted_at,revoked_at)
 select t,p_user,'advisor','active',l.created_by,now(),null from unnest(selected) t
 on conflict(team_id,user_id,role) do update set status='active',granted_by=excluded.granted_by,granted_at=excluded.granted_at,revoked_at=null;
 if l.role in ('advisor_team_admin','advisor_admin_team_admin') then
   insert into public.team_user_roles(team_id,user_id,role,status,granted_by,granted_at,revoked_at)
   select t,p_user,'admin','active',l.created_by,now(),null from unnest(admin_selected) t
   on conflict(team_id,user_id,role) do update set status='active',granted_by=excluded.granted_by,granted_at=excluded.granted_at,revoked_at=null;
   -- The global admin view is composable; actual authority comes from scoped grants.
   insert into public.user_roles(user_id,role) values(p_user,'admin') on conflict(user_id,role) do nothing;
 end if;
 -- Keep active legacy membership unless Admin access needs to be added.
 insert into public.organization_members(organization_id,user_id,role,status,joined_at,organization_view_access)
 values(l.organization_id,p_user,legacy_role,'active',now(),legacy_role='admin')
 on conflict(organization_id,user_id) do update set
 role=excluded.role,status='active',organization_view_access=excluded.organization_view_access,suspended_at=null,suspended_by=null
 where public.organization_members.status<>'active' or
 (excluded.role='admin' and public.organization_members.role<>'owner');
 update public.profiles set registration_status='active' where id=p_user;
 update public.profiles set advisor_account_type='organization',commercial_status='not_required'
 where id=p_user and app_role='advisor' and profile_completed_at is null;
 insert into public.organization_join_requests(link_id,organization_id,team_id,user_id,role,status,requested_at,reviewed_by,reviewed_at,advisor_team_ids,approved_advisor_team_ids,team_admin_team_ids)
 values(l.id,l.organization_id,null,p_user,l.role,'approved',now(),l.created_by,now(),selected,selected,admin_selected)
 on conflict(link_id,user_id) do nothing;
 insert into public.audit_log(organization_id,actor_user_id,action,entity_type,entity_id,metadata)
 values(l.organization_id,l.created_by,'staff_invitation_accepted','profile',p_user,jsonb_build_object('linkId',l.id,'role',l.role,'advisorTeamIds',selected,'teamAdminTeamIds',admin_selected));
 if rejoin_auth.link_id is not null then
   update public.staff_invitation_rejoin_authorizations set consumed_at=now()
   where link_id=l.id and user_id=p_user;
   insert into public.audit_log(organization_id,actor_user_id,action,entity_type,entity_id,metadata)
   values(l.organization_id,rejoin_auth.authorized_by,'staff_invitation_rejoin_consumed','profile',p_user,jsonb_build_object('linkId',l.id,'role',l.role,'teamAdminTeamIds',admin_selected,'advisorTeamIds',selected));
 end if;
 if l.expires_at is not null then
   update public.organization_join_links set redeemed_at=now(),redeemed_by=p_user where id=l.id;
 end if;
 return jsonb_build_object('alreadyAccepted',false);
end $function$;
revoke all on function public.redeem_staff_invitation(uuid,uuid,uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.redeem_staff_invitation(uuid,uuid,uuid[],uuid[]) to service_role;
