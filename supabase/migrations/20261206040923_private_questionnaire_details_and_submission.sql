create table public.athlete_questionnaire_details (
 user_id uuid primary key references auth.users(id) on delete cascade,
 first_name text check(char_length(first_name)<=100),
 middle_name text check(char_length(middle_name)<=100),
 last_name text check(char_length(last_name)<=100),
 weighted_gpa numeric check(weighted_gpa between 0 and 10),
 unweighted_gpa numeric check(unweighted_gpa between 0 and 4),
 act_score integer check(act_score between 1 and 36),
 sat_score integer check(sat_score between 400 and 1600),
 height_feet integer check(height_feet between 3 and 8),
 height_inches integer check(height_inches between 0 and 11),
 weight_lb integer check(weight_lb between 40 and 600),
 naia_id text check(char_length(naia_id)<=100),
 highlight_url text check(char_length(highlight_url)<=2048 and highlight_url ~ '^https://'),
 additional_profile_url text check(char_length(additional_profile_url)<=2048 and additional_profile_url ~ '^https://'),
 updated_at timestamptz not null default now()
);
alter table public.athlete_questionnaire_details enable row level security;
revoke all on public.athlete_questionnaire_details from public, anon, authenticated;
grant select,insert,update,delete on public.athlete_questionnaire_details to authenticated;
create policy questionnaire_details_read on public.athlete_questionnaire_details for select to authenticated using (user_id=(select auth.uid()));
create policy questionnaire_details_insert on public.athlete_questionnaire_details for insert to authenticated with check (user_id=(select auth.uid()));
create policy questionnaire_details_update on public.athlete_questionnaire_details for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy questionnaire_details_delete on public.athlete_questionnaire_details for delete to authenticated using (user_id=(select auth.uid()));
comment on table public.athlete_questionnaire_details is 'Optional private questionnaire-specific answers; not shared with recruiting staff or parents by default.';
create or replace function public.record_questionnaire_submission(target_college_id uuid, submitted_on date)
returns uuid language plpgsql security invoker set search_path='' as $$
declare actor uuid := auth.uid(); existing uuid;
begin
 if actor is null or submitted_on is null or submitted_on > current_date+1 or submitted_on < current_date-1 then raise exception 'Invalid submission date or session'; end if;
 if not exists(select 1 from public.user_roles where user_id=actor and role='athlete') then raise exception 'Athlete access required'; end if;
 if not exists(select 1 from public.athlete_colleges where athlete_user_id=actor and college_id=target_college_id and archived_at is null) then raise exception 'Choose an active school connection'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text||':'||target_college_id::text,0));
 select id into existing from public.interactions where athlete_user_id=actor and college_id=target_college_id and type in ('Recruit Me Form Submitted','Questionnaire','Imported Recruit Me Form Submitted','Imported Questionnaire') order by date desc nulls last,created_at desc limit 1;
 if existing is not null then return existing; end if;
 insert into public.interactions(athlete_user_id,actor_user_id,college_id,type,initiated_by,date,date_precision,date_year,date_month,note,source)
 values(actor,actor,target_college_id,'Recruit Me Form Submitted','Athlete',submitted_on,'exact',extract(year from submitted_on)::int,extract(month from submitted_on)::int,'Athlete confirmed submitting the college recruiting questionnaire.','manual') returning id into existing;
 return existing;
end;
$$;
revoke all on function public.record_questionnaire_submission(uuid,date) from public,anon;
grant execute on function public.record_questionnaire_submission(uuid,date) to authenticated;
