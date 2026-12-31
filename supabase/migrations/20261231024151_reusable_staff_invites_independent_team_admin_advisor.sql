-- New preapproved staff links are permanent and reusable until revoked.
-- Previously issued single-use links keep their original behavior.
alter table public.organization_join_links drop constraint organization_join_links_role_check,
 drop constraint personalized_staff_link_shape;
alter table public.organization_join_links
 add constraint organization_join_links_role_check check(role in ('admin','advisor','advisor_admin','advisor_admin_team_admin','athlete','parent','family')),
 add constraint personalized_staff_link_shape check (
   (not preauthorized and role <> 'advisor_admin_team_admin') or
   (preauthorized and team_id is null and role in ('advisor','admin','advisor_admin','advisor_admin_team_admin')
    and requires_approval=false and (expires_at is not null or (redeemed_at is null and redeemed_by is null))
    and (role<>'advisor_admin_team_admin' or expires_at is null))
 );
alter table public.organization_join_requests add column team_admin_team_ids uuid[] not null default '{}'::uuid[];
alter table public.organization_join_requests add constraint organization_join_requests_team_admin_teams_valid check (
 cardinality(team_admin_team_ids)<=100 and array_position(team_admin_team_ids,null::uuid) is null
 and (cardinality(team_admin_team_ids)=0 or (team_id is null and role='advisor_admin_team_admin'))
);
alter table public.organization_join_requests drop constraint organization_join_requests_role_check,
 drop constraint organization_join_requests_advisor_teams_valid;
alter table public.organization_join_requests
 add constraint organization_join_requests_role_check check(role in ('admin','advisor','advisor_admin','advisor_admin_team_admin','athlete','parent')),
 add constraint organization_join_requests_advisor_teams_valid check (
   cardinality(advisor_team_ids)<=100 and array_position(advisor_team_ids,null::uuid) is null
   and (cardinality(advisor_team_ids)=0 or (team_id is null and role in ('advisor','advisor_admin')))
   and (approved_advisor_team_ids is null or (array_position(approved_advisor_team_ids,null::uuid) is null and approved_advisor_team_ids<@advisor_team_ids))
 );
create unique index organization_join_links_one_active_preapproved_reusable
 on public.organization_join_links(organization_id,role)
 where active and preauthorized and expires_at is null;

create or replace function public.get_or_create_reusable_staff_invite(p_organization uuid,p_role text,p_actor uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare l public.organization_join_links%rowtype;
begin
 if p_role not in ('advisor','admin','advisor_admin','advisor_admin_team_admin') or p_role is null then
   raise exception 'Choose a valid staff role.';
 end if;
 if not exists(select 1 from auth.users where id=p_actor and email_confirmed_at is not null) or
    not exists(select 1 from public.profiles where id=p_actor and account_status='active' and registration_status='active') or not (
       exists(select 1 from public.platform_roles where user_id=p_actor and role='super_owner') or
       exists(select 1 from public.organization_members where organization_id=p_organization and user_id=p_actor and status='active' and role in ('admin','owner'))
    ) then raise exception 'Verified Organization Admin access is required.'; end if;
 perform 1 from public.organizations where id=p_organization for update;
 if not found then raise exception 'Organization not found.'; end if;
 select * into l from public.organization_join_links where organization_id=p_organization and role=p_role
   and active and preauthorized and expires_at is null for update;
 if l.id is not null then
   if exists(select 1 from public.profiles where id=l.created_by and account_status='active' and registration_status='active') and (
      exists(select 1 from public.platform_roles where user_id=l.created_by and role='super_owner') or
      exists(select 1 from public.organization_members where organization_id=p_organization and user_id=l.created_by and status='active' and role in ('admin','owner'))
   ) then return jsonb_build_object('token',l.token); end if;
   update public.organization_join_links set active=false where id=l.id;
 end if;
 insert into public.organization_join_links(organization_id,team_id,role,created_by,requires_approval,preauthorized,expires_at)
 values(p_organization,null,p_role,p_actor,false,true,null) returning * into l;
 return jsonb_build_object('token',l.token);
end $$;
revoke all on function public.get_or_create_reusable_staff_invite(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.get_or_create_reusable_staff_invite(uuid,text,uuid) to service_role;

create or replace function public.redeem_staff_invitation(p_token uuid,p_user uuid,p_teams uuid[],p_admin_teams uuid[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 l public.organization_join_links%rowtype;
 m public.organization_members%rowtype;
 p public.profiles%rowtype;

 selected uuid[] := coalesce(p_teams,'{}'::uuid[]);
 admin_selected uuid[] := coalesce(p_admin_teams,'{}'::uuid[]);
 all_selected uuid[];
 staff_role text;
 legacy_role public.org_role;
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
 if cardinality(selected)>100 or (l.role in ('admin','advisor_admin_team_admin') and cardinality(selected)>0)
   or (l.role='advisor_admin_team_admin' and cardinality(admin_selected)=0)
   or (l.role<>'advisor_admin_team_admin' and cardinality(admin_selected)>0)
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
 -- An indefinitely reusable link must never undo an administrator's removal.
 if l.expires_at is null and (
   m.status='revoked' or exists(
     select 1 from public.organization_user_roles r where r.organization_id=l.organization_id and r.user_id=p_user
      and r.status in ('revoked','suspended') and (
        (r.role='advisor' and l.role in ('advisor','advisor_admin','advisor_admin_team_admin')) or
        (r.role='admin' and l.role in ('admin','advisor_admin','advisor_admin_team_admin')))
   ) or exists(
     select 1 from public.team_user_roles r where r.user_id=p_user
      and r.status in ('revoked','suspended') and ((r.role='advisor' and r.team_id=any(selected)) or (r.role='admin' and r.team_id=any(admin_selected)))
   )
 ) then raise exception 'Your staff access was previously removed. Ask your organization administrator to restore it.'; end if;
 legacy_role := case when l.role in ('admin','advisor_admin','advisor_admin_team_admin') then 'admin'::public.org_role else 'advisor'::public.org_role end;
 -- Preserve historical active roles when a single legacy role is promoted.
 if m.status='active' and m.role in ('advisor','athlete') and legacy_role='admin' then
   insert into public.organization_user_roles(organization_id,user_id,role,status,granted_by,granted_at,revoked_at)
     values(l.organization_id,p_user,m.role::text,'active',l.created_by,now(),null)
     on conflict(organization_id,user_id,role) do nothing;
 end if;
 for staff_role in select unnest(case when l.role in ('advisor_admin','advisor_admin_team_admin') then array['advisor','admin'] else array[l.role] end) loop
   insert into public.organization_user_roles(organization_id,user_id,role,status,granted_by,granted_at,revoked_at)
     values(l.organization_id,p_user,staff_role,'active',l.created_by,now(),null)
     on conflict(organization_id,user_id,role) do update set status='active',granted_by=excluded.granted_by,granted_at=excluded.granted_at,revoked_at=null;
   insert into public.user_roles(user_id,role) values(p_user,staff_role) on conflict(user_id,role) do nothing;
 end loop;
 insert into public.team_user_roles(team_id,user_id,role,status,granted_by,granted_at,revoked_at)
 select t,p_user,'advisor','active',l.created_by,now(),null from unnest(selected) t
 on conflict(team_id,user_id,role) do update set status='active',granted_by=excluded.granted_by,granted_at=excluded.granted_at,revoked_at=null;
 if l.role='advisor_admin_team_admin' then
   insert into public.team_user_roles(team_id,user_id,role,status,granted_by,granted_at,revoked_at)
   select t,p_user,'admin','active',l.created_by,now(),null from unnest(admin_selected) t
   on conflict(team_id,user_id,role) do update set status='active',granted_by=excluded.granted_by,granted_at=excluded.granted_at,revoked_at=null;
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
 if l.expires_at is not null then
   update public.organization_join_links set redeemed_at=now(),redeemed_by=p_user where id=l.id;
 end if;
 return jsonb_build_object('alreadyAccepted',false);
end $$;
revoke all on function public.redeem_staff_invitation(uuid,uuid,uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.redeem_staff_invitation(uuid,uuid,uuid[],uuid[]) to service_role;
-- Keep older clients compatible without letting them supply team-admin rights.
create or replace function public.redeem_personalized_staff_invitation(p_token uuid,p_user uuid,p_teams uuid[])
returns jsonb language sql security invoker set search_path='' as $$
 select public.redeem_staff_invitation(p_token,p_user,p_teams,'{}'::uuid[]);
$$;
revoke all on function public.redeem_personalized_staff_invitation(uuid,uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.redeem_personalized_staff_invitation(uuid,uuid,uuid[]) to service_role;

CREATE OR REPLACE FUNCTION public.enforce_invitation_only_auth_signup()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  normalized_email text := lower(btrim(coalesce(NEW.email, '')));
  requested_role text := coalesce(NEW.raw_user_meta_data->>'app_role', 'athlete');
  join_token text := coalesce(NEW.raw_user_meta_data->>'join_token', '');
  authorized_id uuid;
BEGIN
  IF normalized_email = '' THEN
    RAISE EXCEPTION 'An organization or team invitation is required to create an account.'
      USING ERRCODE = 'P0001';
  END IF;

  -- Organization staff invitations are email-bound. Verification by Auth or
  -- Google is still required before staff access is materialized.
  IF EXISTS (
    SELECT 1 FROM public.organization_staff_invites si
    WHERE lower(btrim(si.email)) = normalized_email
      AND si.status = 'pending'
  ) THEN
    RETURN NEW;
  END IF;

  -- Email/password signup passes the actual team invitation token in Auth
  -- metadata. Only live links with a valid role and non-archived team qualify.
  IF join_token ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
    IF EXISTS (
      SELECT 1 FROM public.organization_join_links l
      LEFT JOIN public.teams t ON t.id = l.team_id
      WHERE l.token = join_token::uuid AND l.active = true
        AND (not l.preauthorized OR (l.expires_at is null AND l.redeemed_at is null) OR (l.expires_at>now() AND l.redeemed_at is null))
        AND (l.team_id IS NULL OR (t.id IS NOT NULL AND t.archived_at IS NULL))
        AND (
          (l.role = 'family' AND l.team_id IS NOT NULL AND requested_role IN ('athlete','parent'))
          OR (l.role IN ('athlete','parent') AND l.role = requested_role)
          OR (l.role IN ('advisor','admin','advisor_admin','advisor_admin_team_admin') AND requested_role = 'advisor')
        )
    ) THEN
      RETURN NEW;
    END IF;
  END IF;
  -- Google signup requires a recent server-validated intent for the exact
  -- Google account email. A revoked invitation cannot be reused.
  SELECT sa.id INTO authorized_id
  FROM public.signup_authorizations sa
  JOIN public.organization_join_links l ON l.id = sa.join_link_id
  LEFT JOIN public.teams t ON t.id = l.team_id
  WHERE sa.email = normalized_email
    AND sa.expires_at > now() AND l.active = true
    AND (not l.preauthorized OR (l.expires_at is null AND l.redeemed_at is null) OR (l.expires_at>now() AND l.redeemed_at is null))
    AND (l.team_id IS NULL OR (t.id IS NOT NULL AND t.archived_at IS NULL))
    AND (
      (l.role = 'family' AND l.team_id IS NOT NULL AND sa.requested_role IN ('athlete','parent'))
      OR (l.role IN ('athlete','parent') AND l.role = sa.requested_role)
      OR (l.role IN ('advisor','admin','advisor_admin','advisor_admin_team_admin') AND sa.requested_role = 'advisor')
    )
  ORDER BY sa.created_at DESC
  LIMIT 1;

  IF authorized_id IS NOT NULL THEN
    DELETE FROM public.signup_authorizations WHERE id = authorized_id;
    RETURN NEW;
  END IF;

  -- Google OAuth cannot know the selected account email until Auth creates it.
  -- Permit identity creation only for Google; new profiles remain pending_invite.
  -- Middleware, restrictive RLS and the OAuth callback block app access until
  -- an active invitation is redeemed and the account is activated server-side.
  IF NEW.raw_app_meta_data->>'provider' = 'google' THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'RLTNL Recruiting is invitation-only. A valid team or organization invitation is required.'
    USING ERRCODE = 'P0001';
END; $function$
;
