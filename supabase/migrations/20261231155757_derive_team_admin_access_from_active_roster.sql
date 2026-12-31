-- Derive Team Admin recruiting access from live, verified roster membership.
-- Profile completion is not an access approval step. Preserve explicitly revoked
-- access and never convert team administration into an individual Advisor grant.
create or replace function public.my_team_admin_athlete_ids_for_organization(p_organization uuid)
returns table(athlete_user_id uuid)
language sql stable security definer set search_path='' as $$
 select distinct tm.user_id
 from public.team_user_roles staff
 join public.teams t on t.id=staff.team_id and t.archived_at is null
 join public.organization_members sm on sm.organization_id=t.organization_id and sm.user_id=staff.user_id and sm.status='active'
 join public.profiles sp on sp.id=staff.user_id and sp.account_status='active' and sp.registration_status='active'
 join public.team_members tm on tm.team_id=t.id
 join public.team_user_roles athlete on athlete.team_id=t.id and athlete.user_id=tm.user_id and athlete.role='athlete' and athlete.status='active'
 join public.organization_members am on am.organization_id=t.organization_id and am.user_id=tm.user_id and am.status='active'
 join public.profiles ap on ap.id=tm.user_id and ap.account_status='active' and ap.registration_status='active'
 where staff.user_id=(select auth.uid()) and staff.role='admin' and staff.status='active'
   and (p_organization is null or t.organization_id=p_organization)
   and not exists(select 1 from public.athlete_team_admin_revocations blocked where blocked.athlete_user_id=tm.user_id and blocked.admin_user_id=staff.user_id);
$$;
revoke all on function public.my_team_admin_athlete_ids_for_organization(uuid) from public,anon;
grant execute on function public.my_team_admin_athlete_ids_for_organization(uuid) to authenticated,service_role;

create or replace function public.my_team_admin_athlete_ids()
returns table(athlete_user_id uuid)
language sql stable security definer set search_path='' as $$
 select x.athlete_user_id from public.my_team_admin_athlete_ids_for_organization(null::uuid) x;
$$;

create or replace function public.team_admin_can_access_athlete(a uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.my_team_admin_athlete_ids_for_organization(null::uuid) x where x.athlete_user_id=a);
$$;
