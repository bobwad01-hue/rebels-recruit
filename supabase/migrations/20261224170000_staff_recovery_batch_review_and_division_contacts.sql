alter table public.college_staff_source_verifications add column if not exists batch_review_snapshot jsonb;
create or replace function public.approve_college_staff_recovery_draft(p_college_id uuid,p_user_id uuid,p_checked_at timestamptz,p_source_url text)
returns text language plpgsql security definer set search_path = public as $$
declare v_result jsonb; v_candidate jsonb; v_head text; v_status text; v_error text; v_next text;
begin
 if not exists(select 1 from public.platform_roles where user_id=p_user_id and role='super_owner') then raise exception 'Super Owner access required'; end if;
 perform 1 from public.colleges where id=p_college_id for update;
 if not found then raise exception 'School not found'; end if;
 select status,last_error into v_status,v_error from public.college_staff_bootstrap_queue where college_id=p_college_id for update;
 if v_status is distinct from 'review' or coalesce(v_error,'') ~* 'inactive|discontinued|relaunch|403|forbidden|robots|access denied|program status|staff conflict|source access' or exists(select 1 from public.college_recruiting_exclusions where college_id=p_college_id) then raise exception 'School needs individual review'; end if;
 if exists(select 1 from public.college_staff_source_verifications where college_id=p_college_id) or exists(select 1 from public.college_coaches where college_id=p_college_id and lifecycle_status='active') then raise exception 'Existing staff or source verification requires individual review'; end if;
 select result into v_result from public.college_staff_recovery_previews where college_id=p_college_id and checked_at=p_checked_at for share;
 if v_result is null or v_result->>'status' is distinct from 'candidate' then raise exception 'Saved draft changed; refresh and review again'; end if;
 select value into v_candidate from jsonb_array_elements(v_result->'candidates') where value->>'source_url'=p_source_url limit 1;
 if v_candidate is null or p_source_url !~ '^https://' or coalesce((v_candidate->>'partial_directory')::boolean,true) or jsonb_array_length(v_candidate->'coaches') not between 1 and 8 or coalesce(jsonb_array_length(v_candidate->'missing_existing'),1)<>0 then raise exception 'Incomplete staff draft requires individual review'; end if;
 if (select count(*) from jsonb_array_elements(v_candidate->'coaches') where value->>'role'='head_coach')<>1 then raise exception 'Head coach requires individual review'; end if;
 select value->>'name' into v_head from jsonb_array_elements(v_candidate->'coaches') where value->>'role'='head_coach';
 if coalesce(v_head,'')='' then raise exception 'Head coach missing'; end if;
 v_next:=public.save_college_staff_source_verification(p_college_id,p_user_id,'verified',p_source_url,v_head,'Batch reviewed saved official coaching staff',true);
 update public.college_staff_source_verifications set batch_review_snapshot=jsonb_build_object('verified_at',verified_at,'source_url',p_source_url,'coaches',v_candidate->'coaches','checked_at',p_checked_at) where college_id=p_college_id;
 return v_next;
end $$;
revoke all on function public.approve_college_staff_recovery_draft(uuid,uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.approve_college_staff_recovery_draft(uuid,uuid,timestamptz,text) to service_role;

create or replace function public.claim_division_college_coach_profile_batch(p_division text,p_limit integer)
returns table(coach_id uuid,attempts integer) language plpgsql security definer set search_path=public as $$
begin
 update public.college_coach_profile_enrichment_queue q set status=case when q.attempts>=3 then 'error' else 'pending' end,last_error='Interrupted contact check',updated_at=now()
 from public.college_coaches c join public.colleges s on s.id=c.college_id
 where q.coach_id=c.id and s.division=p_division and q.backfill_run_id is null and q.status='processing' and q.updated_at<now()-interval '10 minutes';
 return query with claimed as (
 select q.coach_id from public.college_coach_profile_enrichment_queue q join public.college_coaches c on c.id=q.coach_id join public.colleges s on s.id=c.college_id
 where q.status='pending' and q.backfill_run_id is null and s.division=p_division and c.lifecycle_status='active' and c.official_bio_url is not null and c.official_source_url is not null and (nullif(c.email,'') is null or nullif(c.phone,'') is null or nullif(c.x_url,'') is null)
 and not exists(select 1 from public.college_recruiting_exclusions e where e.college_id=c.college_id)
 and not exists(select 1 from public.college_staff_bootstrap_queue b where b.college_id=c.college_id and b.status='blocked')
 order by q.priority,q.updated_at,q.coach_id limit least(greatest(coalesce(p_limit,3),1),3) for update of q skip locked
 ) update public.college_coach_profile_enrichment_queue q set status='processing',attempts=q.attempts+1,updated_at=now() from claimed x where q.coach_id=x.coach_id returning q.coach_id,q.attempts;
end $$;
revoke all on function public.claim_division_college_coach_profile_batch(text,integer) from public,anon,authenticated;
grant execute on function public.claim_division_college_coach_profile_batch(text,integer) to service_role;
