-- Keep verified athlete invitations and the organization roster consistent.
-- Do not reactivate any revoked or suspended organization or athlete grant.
create or replace function public.ensure_athlete_organization_membership(p_team uuid,p_user uuid)
returns void language plpgsql security definer set search_path='' as $$
declare org_id uuid; added_id uuid;
begin
  select t.organization_id into org_id
  from public.teams t
  join public.team_members tm on tm.team_id=t.id and tm.user_id=p_user
  join public.team_user_roles tr on tr.team_id=t.id and tr.user_id=p_user and tr.role='athlete' and tr.status='active'
  join public.profiles p on p.id=p_user and p.account_status='active' and p.registration_status in ('active','pending_invite')
  join auth.users u on u.id=p_user and u.email_confirmed_at is not null
  where t.id=p_team and t.archived_at is null;
  if org_id is null then return; end if;
  -- An existing row (including revoked/suspended) takes precedence. An explicit
  -- historical deletion or inactive canonical athlete grant is not a gap to repair.
  if exists(select 1 from public.organization_members where organization_id=org_id and user_id=p_user)
     or exists(select 1 from public.organization_user_roles where organization_id=org_id and user_id=p_user and role='athlete' and status<>'active')
     or exists(select 1 from public.audit_log where organization_id=org_id and action='organization_membership_deleted' and metadata->>'user_id'=p_user::text)
  then return; end if;
  insert into public.organization_members(organization_id,user_id,role,status,organization_view_access)
  values(org_id,p_user,'athlete','active',false)
  on conflict(organization_id,user_id) do nothing returning id into added_id;
  if added_id is not null then
    insert into public.organization_user_roles(organization_id,user_id,role,status,granted_at)
    values(org_id,p_user,'athlete','active',now())
    on conflict(organization_id,user_id,role) do nothing;
  end if;
end $$;
revoke all on function public.ensure_athlete_organization_membership(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ensure_athlete_organization_membership(uuid,uuid) to service_role;

create or replace function public.ensure_athlete_org_membership_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform public.ensure_athlete_organization_membership(new.team_id,new.user_id);
 return new;
end $$;
revoke all on function public.ensure_athlete_org_membership_trigger() from public,anon,authenticated;
create trigger ensure_athlete_org_from_roster
after insert or update on public.team_members
for each row execute function public.ensure_athlete_org_membership_trigger();
create trigger ensure_athlete_org_from_team_role
after insert or update of status on public.team_user_roles
for each row when (new.role='athlete' and new.status='active') execute function public.ensure_athlete_org_membership_trigger();

-- Backfill valid, active roster athletes without an organization member row.
do $$
declare r record;
begin
 for r in select tr.team_id,tr.user_id from public.team_user_roles tr
 join public.teams t on t.id=tr.team_id and t.archived_at is null
 join public.profiles p on p.id=tr.user_id and p.account_status='active' and p.registration_status='active'
 join public.team_members tm on tm.team_id=tr.team_id and tm.user_id=tr.user_id
 left join public.organization_members m on m.organization_id=t.organization_id and m.user_id=tr.user_id
 where tr.role='athlete' and tr.status='active' and m.id is null
 loop perform public.ensure_athlete_organization_membership(r.team_id,r.user_id); end loop;
end $$;

-- Remove staff access atomically, by immutable account ID and organization.
-- Athlete/parent access and independent player-advisor consent remain separate.
create or replace function public.remove_organization_staff_access(p_org uuid,p_target uuid,p_actor uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.organization_members%rowtype; revoked_org int; revoked_team int;
begin
 perform 1 from public.organizations where id=p_org for update;
 if not found then raise exception 'Organization not found.'; end if;
 if not exists(select 1 from auth.users where id=p_actor and email_confirmed_at is not null)
 or not exists(select 1 from public.profiles where id=p_actor and account_status='active' and registration_status='active')
 or not (exists(select 1 from public.platform_roles where user_id=p_actor and role='super_owner')
 or exists(select 1 from public.organization_members where organization_id=p_org and user_id=p_actor and role in ('admin','owner') and status='active'))
 then raise exception 'Verified Organization Admin access is required.'; end if;
 select * into m from public.organization_members where organization_id=p_org and user_id=p_target for update;
 if not ((m.id is not null and m.role in ('admin','advisor')) or
 exists(select 1 from public.organization_user_roles where organization_id=p_org and user_id=p_target and role in ('admin','advisor') and status='active') or
 exists(select 1 from public.team_user_roles r join public.teams t on t.id=r.team_id where t.organization_id=p_org and r.user_id=p_target and r.role in ('admin','advisor') and r.status='active'))
 then raise exception 'Staff access was not found.'; end if;
 if m.role='admin' and m.status='active' and not exists(
   select 1 from public.organization_members where organization_id=p_org and user_id<>p_target and role in ('admin','owner') and status='active'
 ) then raise exception 'You cannot remove the organization''s last Admin.'; end if;
 update public.organization_user_roles set status='revoked',revoked_at=now()
 where organization_id=p_org and user_id=p_target and role in ('admin','advisor') and status='active';
 get diagnostics revoked_org=row_count;
 update public.team_user_roles r set status='revoked',revoked_at=now()
 from public.teams t where r.team_id=t.id and t.organization_id=p_org and r.user_id=p_target and r.role in ('admin','advisor') and r.status='active';
 get diagnostics revoked_team=row_count;
 if m.id is not null and m.role in ('admin','advisor') then
   if m.status='active' and (exists(select 1 from public.organization_user_roles where organization_id=p_org and user_id=p_target and role='athlete' and status='active')
      or exists(select 1 from public.team_user_roles r join public.teams t on t.id=r.team_id and t.archived_at is null where r.user_id=p_target and t.organization_id=p_org and r.role='athlete' and r.status='active'))
   then
     update public.organization_members set role='athlete',organization_view_access=false where id=m.id;
   else
     update public.organization_members set status='revoked',organization_view_access=false,suspended_at=coalesce(suspended_at,now()),suspended_by=coalesce(suspended_by,p_actor)
     where id=m.id and status in ('active','revoked');
   end if;
 end if;
 if not exists(select 1 from public.platform_roles where user_id=p_target and role='super_owner')
 and not exists(select 1 from public.organization_members where user_id=p_target and role='admin' and status='active')
 and not exists(select 1 from public.organization_user_roles where user_id=p_target and role='admin' and status='active')
 and not exists(select 1 from public.team_user_roles where user_id=p_target and role='admin' and status='active')
 then delete from public.user_roles where user_id=p_target and role='admin'; end if;
 if not exists(select 1 from public.profiles where id=p_target and app_role='advisor')
 and not exists(select 1 from public.organization_members where user_id=p_target and role='advisor' and status='active')
 and not exists(select 1 from public.organization_user_roles where user_id=p_target and role='advisor' and status='active')
 and not exists(select 1 from public.team_user_roles where user_id=p_target and role='advisor' and status='active')
 and not exists(select 1 from public.athlete_advisor_assignments where advisor_user_id=p_target and status='active')
 then delete from public.user_roles where user_id=p_target and role='advisor'; end if;
 insert into public.audit_log(organization_id,actor_user_id,action,entity_type,entity_id,metadata)
 values(p_org,p_actor,'organization_staff_access_removed','profile',p_target,jsonb_build_object('organizationRolesRevoked',revoked_org,'teamRolesRevoked',revoked_team));
 return jsonb_build_object('organizationRolesRevoked',revoked_org,'teamRolesRevoked',revoked_team);
end $$;
revoke all on function public.remove_organization_staff_access(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.remove_organization_staff_access(uuid,uuid,uuid) to service_role;
