-- Preserve invitation-only registration and separate organization removal from global deletion.
-- Apply the original restrictive registration gate to tables created since rollout.
DO $$
DECLARE rec record;
BEGIN
  FOR rec IN SELECT n.nspname AS schema_name,c.relname AS table_name
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p') AND c.relrowsecurity
      AND NOT EXISTS(SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid AND p.polname='registration_required')
  LOOP
    EXECUTE format('CREATE POLICY registration_required ON %I.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.registration_is_active())) WITH CHECK ((SELECT public.registration_is_active()))',rec.schema_name,rec.table_name);
  END LOOP;
END $$;
DROP POLICY IF EXISTS registration_required ON storage.objects;
CREATE POLICY registration_required ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT public.registration_is_active())) WITH CHECK ((SELECT public.registration_is_active()));

-- Keep the legacy RPC signature for deployed clients, but never delete auth.users
-- from an organization-admin action. Only the explicit platform action may do that.
CREATE OR REPLACE FUNCTION public.delete_organization_account(target_organization uuid,target_user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); target_role public.org_role;
BEGIN
  IF actor IS NULL OR NOT public.registration_is_active() OR actor=target_user OR NOT EXISTS (
    SELECT 1 FROM public.organization_members m WHERE m.organization_id=target_organization AND m.user_id=actor AND m.status='active' AND m.role IN ('owner','admin')
  ) THEN RAISE EXCEPTION 'Active organization Admin access required; use your own leave workflow'; END IF;
  -- Serialize membership changes within this organization.
  PERFORM 1 FROM public.organizations WHERE id=target_organization FOR UPDATE;
  SELECT role INTO target_role FROM public.organization_members
    WHERE organization_id=target_organization AND user_id=target_user AND status IN ('active','suspended','pending');
  IF target_role IS NULL THEN RAISE EXCEPTION 'Active organization membership not found'; END IF;
  IF target_role='owner' THEN RAISE EXCEPTION 'The organization owner is protected'; END IF;
  IF target_role='admin' AND NOT EXISTS (
    SELECT 1 FROM public.organization_members m JOIN public.profiles p ON p.id=m.user_id
    WHERE m.organization_id=target_organization AND m.user_id<>target_user AND m.status='active'
      AND m.role IN ('owner','admin') AND p.account_status='active' AND p.registration_status='active'
  ) THEN RAISE EXCEPTION 'Assign another active Admin before removing this account'; END IF;
  UPDATE public.organization_members SET status='revoked',organization_view_access=false,suspended_at=now(),suspended_by=actor
    WHERE organization_id=target_organization AND user_id=target_user;
  UPDATE public.organization_user_roles SET status='revoked',revoked_at=now()
    WHERE organization_id=target_organization AND user_id=target_user AND status<>'revoked';
  UPDATE public.team_user_roles SET status='revoked',revoked_at=now()
    WHERE user_id=target_user AND team_id IN (SELECT id FROM public.teams WHERE organization_id=target_organization) AND status<>'revoked';
  DELETE FROM public.team_members WHERE user_id=target_user AND team_id IN (SELECT id FROM public.teams WHERE organization_id=target_organization);
  UPDATE public.athlete_advisor_assignments SET status='revoked',responded_at=now()
    WHERE organization_id=target_organization AND (athlete_user_id=target_user OR advisor_user_id=target_user) AND status IN ('active','pending');
  UPDATE public.access_requests SET status='cancelled',reviewed_by=actor,reviewed_at=now()
    WHERE organization_id=target_organization AND user_id=target_user AND status='pending';
  UPDATE public.organization_join_requests SET status='declined',reviewed_by=actor,reviewed_at=now()
    WHERE organization_id=target_organization AND user_id=target_user AND status='pending';
  UPDATE public.athlete_profiles SET primary_organization_id=NULL,primary_team_id=NULL,primary_advisor_user_id=NULL
    WHERE user_id=target_user AND primary_organization_id=target_organization;
END $$;
REVOKE ALL ON FUNCTION public.delete_organization_account(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.delete_organization_account(uuid,uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.delete_organization_account(target_user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN RAISE EXCEPTION 'Specify an organization for membership removal'; END $$;
REVOKE ALL ON FUNCTION public.delete_organization_account(uuid) FROM PUBLIC,anon,authenticated;

-- Permanent deletion discards imported copies tied to this identity and stale
-- email-bound authorizations in the same transaction as the Auth hard delete.
CREATE OR REPLACE FUNCTION private.clean_deleted_account_imports()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  DELETE FROM public.organization_player_records WHERE claimed_user_id=OLD.id;
  DELETE FROM public.signup_authorizations WHERE email=lower(btrim(OLD.email));
  UPDATE public.organization_staff_invites SET status='cancelled'
    WHERE status='pending' AND lower(btrim(email))=lower(btrim(OLD.email));
  UPDATE public.support_invitations SET status='cancelled',responded_at=now()
    WHERE status='pending' AND (recipient_user_id=OLD.id OR lower(btrim(email))=lower(btrim(OLD.email)));
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION private.clean_deleted_account_imports() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS clean_deleted_account_imports ON auth.users;
CREATE TRIGGER clean_deleted_account_imports BEFORE DELETE ON auth.users
FOR EACH ROW EXECUTE FUNCTION private.clean_deleted_account_imports();

create or replace function public.materialize_player_record(target_record uuid, target_user uuid)
returns integer
language plpgsql
security definer
set search_path='public'
as $$
declare
  rec record;
  item record;
  rel_status public.pipeline_stage;
  interaction_id uuid;
  n int := 0;
  target_role text;
begin
  select * into rec from public.organization_player_records where id=target_record for update;
  if rec.id is null then raise exception 'Player record not found'; end if;
  if target_user is null then raise exception 'Player account required'; end if;
  select app_role::text into target_role from public.profiles where id=target_user;
  if target_role is distinct from 'athlete' then raise exception 'Imported player history can only be claimed by an athlete account'; end if;
  if auth.uid() is not null and auth.uid() is distinct from target_user and not public.is_org_owner_admin(rec.organization_id) then raise exception 'Not allowed'; end if;
  -- A pending identity, a different previous claimant, or an email match alone cannot claim history.
  if rec.status='archived' or (rec.claimed_user_id is not null and rec.claimed_user_id<>target_user)
     or (rec.claimed_user_id is null and rec.claimed_at is not null) then return 0; end if;
  if not exists (
    select 1 from auth.users u join public.profiles p on p.id=u.id
    where u.id=target_user and u.email_confirmed_at is not null
      and lower(btrim(u.email))=lower(btrim(rec.email))
      and p.registration_status='active' and p.account_status='active'
      and (exists(select 1 from public.organization_members m where m.organization_id=rec.organization_id and m.user_id=u.id and m.role='athlete' and m.status='active')
        or exists(select 1 from public.team_user_roles tr join public.teams t on t.id=tr.team_id where t.organization_id=rec.organization_id and t.archived_at is null and tr.user_id=u.id and tr.role='athlete' and tr.status='active'))
  ) then return 0; end if;
  update public.organization_player_records set claimed_user_id=target_user,status='claimed',claimed_at=coalesce(claimed_at,now()),updated_at=now() where id=target_record;
  insert into public.organization_members(organization_id,user_id,role,status,joined_at)
    values(rec.organization_id,target_user,'athlete','pending',now())
    on conflict (organization_id,user_id) do nothing;
  for item in select * from public.organization_player_import_items where player_record_id=target_record and materialized_at is null order by created_at loop
    if item.college_id is null then continue; end if;
    rel_status := public.import_pipeline_stage(item.stage);
    insert into public.athlete_colleges(athlete_user_id,college_id,status) values(target_user,item.college_id,rel_status) on conflict (athlete_user_id,college_id) do nothing;
    if item.coach_id is not null then insert into public.athlete_coaches(athlete_user_id,college_id,coach_id) values(target_user,item.college_id,item.coach_id) on conflict (athlete_user_id,coach_id) do nothing; end if;
    if coalesce(item.note,'')<>'' or item.activity_date is not null or coalesce(item.activity_type,'')<>'' then
      if not exists(select 1 from public.interactions i where i.athlete_user_id=target_user and i.college_id=item.college_id and coalesce(i.coach_id,'00000000-0000-0000-0000-000000000000'::uuid)=coalesce(item.coach_id,'00000000-0000-0000-0000-000000000000'::uuid) and i.type=coalesce(nullif(item.activity_type,''),'Imported Recruiting Activity') and coalesce(i.date,'0001-01-01'::date)=coalesce(item.activity_date,'0001-01-01'::date) and coalesce(i.note,'')=coalesce(item.note,'')) then
        insert into public.interactions(athlete_user_id,actor_user_id,college_id,coach_id,type,initiated_by,date,date_precision,date_year,date_month,note,source_organization_id,import_batch_id)
        values(target_user,target_user,item.college_id,item.coach_id,coalesce(nullif(item.activity_type,''),'Imported Recruiting Activity'),'Athlete',item.activity_date,item.date_precision,item.date_year,item.date_month,nullif(item.note,''),rec.organization_id,item.batch_id) returning id into interaction_id;
        if item.coach_id is not null then insert into public.interaction_recipients(interaction_id,coach_id,recipient_type) values(interaction_id,item.coach_id,'to') on conflict do nothing; end if;
      end if;
    end if;
    update public.organization_player_import_items set materialized_at=now() where id=item.id;
    n := n+1;
  end loop;
  return n;
end $$;

REVOKE ALL ON FUNCTION public.materialize_player_record(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.materialize_player_record(uuid,uuid) TO authenticated,service_role;
create or replace function public.claim_pending_player_records_for_current_user()
returns jsonb
language plpgsql
security definer
set search_path='public'
as $$
declare
  uid uuid := auth.uid();
  user_email text;
  user_role text;
  rec record;
  claimed_count int := 0;
  materialized_count int := 0;
  m int;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  select lower(btrim(u.email)),p.app_role::text into user_email,user_role from public.profiles p join auth.users u on u.id=p.id where p.id=uid and p.registration_status='active' and p.account_status='active' and u.email_confirmed_at is not null;
  if user_role is distinct from 'athlete' then return jsonb_build_object('claimed',0,'materialized',0); end if;
  if user_email is null or user_email='' then return jsonb_build_object('claimed',0,'materialized',0); end if;
  for rec in select r.id from public.organization_player_records r where ((r.claimed_user_id is null and r.claimed_at is null) or r.claimed_user_id=uid) and r.email is not null and lower(btrim(r.email))=user_email and r.status<>'archived' and (exists(select 1 from public.organization_members m where m.organization_id=r.organization_id and m.user_id=uid and m.role='athlete' and m.status='active') or exists(select 1 from public.team_user_roles tr join public.teams t on t.id=tr.team_id where t.organization_id=r.organization_id and t.archived_at is null and tr.user_id=uid and tr.role='athlete' and tr.status='active')) loop
    m := public.materialize_player_record(rec.id,uid);
    claimed_count := claimed_count + 1;
    materialized_count := materialized_count + m;
  end loop;
  return jsonb_build_object('claimed',claimed_count,'materialized',materialized_count);
end $$;


REVOKE ALL ON FUNCTION public.claim_pending_player_records_for_current_user() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.claim_pending_player_records_for_current_user() TO authenticated;

-- No history is claimed merely by inserting or changing an email on a profile.
DROP TRIGGER IF EXISTS profiles_auto_claim_imported_history ON public.profiles;
CREATE OR REPLACE FUNCTION public.match_existing_profile_to_player_record()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE matched uuid;
BEGIN
  IF NEW.claimed_user_id IS NULL AND NEW.claimed_at IS NULL AND NEW.status='unclaimed' AND NEW.email IS NOT NULL AND btrim(NEW.email)<>'' THEN
    SELECT p.id INTO matched FROM public.profiles p JOIN auth.users u ON u.id=p.id
    JOIN public.organization_members m ON m.user_id=p.id AND m.organization_id=NEW.organization_id AND m.role='athlete' AND m.status='active'
    WHERE lower(btrim(u.email))=lower(btrim(NEW.email)) AND u.email_confirmed_at IS NOT NULL
      AND p.app_role='athlete' AND p.account_status='active' AND p.registration_status='active'
    ORDER BY p.created_at LIMIT 1;
    IF matched IS NOT NULL THEN NEW.claimed_user_id:=matched; NEW.status:='claimed'; NEW.claimed_at:=now(); END IF;
  END IF;
  RETURN NEW;
END $$;

-- Do not allow a removed membership to be restored by the old suspension UI.
CREATE OR REPLACE FUNCTION public.set_organization_member_suspended(target_organization uuid,target_user uuid,suspend boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); target_role public.org_role; target_status text;
BEGIN
  IF actor IS NULL OR NOT public.registration_is_active() OR actor=target_user OR NOT EXISTS (
    SELECT 1 FROM public.organization_members WHERE organization_id=target_organization AND user_id=actor AND status='active' AND role IN ('owner','admin')
  ) THEN RAISE EXCEPTION 'Active organization Admin access required'; END IF;
  SELECT role,status INTO target_role,target_status FROM public.organization_members
    WHERE organization_id=target_organization AND user_id=target_user;
  IF target_role IS NULL OR target_role='owner' OR (suspend AND target_status<>'active') OR (NOT suspend AND target_status<>'suspended') THEN
    RAISE EXCEPTION 'Only active or suspended memberships can be changed here'; END IF;
  IF suspend AND target_role='admin' AND NOT EXISTS (
    SELECT 1 FROM public.organization_members m JOIN public.profiles p ON p.id=m.user_id
    WHERE m.organization_id=target_organization AND m.user_id<>target_user AND m.status='active' AND m.role IN ('owner','admin') AND p.account_status='active'
  ) THEN RAISE EXCEPTION 'Assign another active Admin before suspending this account'; END IF;
  UPDATE public.organization_members SET status=CASE WHEN suspend THEN 'suspended' ELSE 'active' END,
    suspended_at=CASE WHEN suspend THEN now() ELSE NULL END,
    suspended_by=CASE WHEN suspend THEN actor ELSE NULL END,
    organization_view_access=CASE WHEN suspend THEN false ELSE organization_view_access END
    WHERE organization_id=target_organization AND user_id=target_user;
END $$;
