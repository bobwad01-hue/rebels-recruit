-- Append-only Super Owner email research history; does not modify coach records.
create table public.college_coach_email_research_events (
 id bigint generated always as identity primary key,
 coach_id uuid not null,
 college_id uuid not null,
 actor_user_id uuid not null,
 status text not null check (status in ('needs_research','no_email_found','recheck_later')),
 notes text not null default '' check (char_length(notes)<=1000),
 researched_at timestamptz not null default now()
);
create index college_coach_email_research_latest_idx on public.college_coach_email_research_events(coach_id,id desc);
alter table public.college_coach_email_research_events enable row level security;
revoke all on public.college_coach_email_research_events from public,anon,authenticated,service_role;
grant select,insert on public.college_coach_email_research_events to service_role;
grant usage,select on sequence public.college_coach_email_research_events_id_seq to service_role;

create view public.college_coach_missing_email_worklist with (security_invoker=true) as
select c.id,c.college_id,c.first_name,c.last_name,c.title,c.role_category,c.updated_at,c.official_bio_url,c.official_source_url,
 s.name as school_name,s.division,
 coalesce(r.status,'needs_research') as research_status,r.researched_at as research_date,r.notes as research_notes
from public.college_coaches c
join public.colleges s on s.id=c.college_id
left join lateral (
 select e.status,e.researched_at,e.notes from public.college_coach_email_research_events e
 where e.coach_id=c.id and e.college_id=c.college_id order by e.id desc limit 1
) r on true
where c.lifecycle_status='active' and (c.email is null or btrim(c.email)='');
revoke all on public.college_coach_missing_email_worklist from public,anon,authenticated,service_role;
grant select on public.college_coach_missing_email_worklist to service_role;

create function public.platform_mark_coach_email_research(p_actor uuid,p_ids uuid[],p_status text,p_notes text)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer; locked_count integer; school_count integer;
begin
 if not exists(select 1 from public.platform_roles where user_id=p_actor and role='super_owner') then
  raise exception 'Super Owner access required' using errcode='42501';
 end if;
 if p_status is null or p_status not in ('needs_research','no_email_found','recheck_later') or coalesce(char_length(p_notes),0)>1000
    or coalesce(cardinality(p_ids),0) not between 1 and 100 then
  raise exception 'Invalid research status or selection' using errcode='22023';
 end if;
 select count(distinct id) into n from unnest(p_ids) as t(id);
 if n<>cardinality(p_ids) then raise exception 'Invalid coach selection' using errcode='22023'; end if;
 -- Stable lock order prevents a concurrently saved email being marked missing.
 perform c.id from public.college_coaches c where c.id=any(p_ids) and c.lifecycle_status='active'
   and (c.email is null or btrim(c.email)='') order by c.id for update;
 get diagnostics locked_count=row_count;
 if locked_count<>n then raise exception 'A coach changed or already has an email; refresh and try again' using errcode='40001'; end if;
 select count(distinct college_id) into school_count from public.college_coaches where id=any(p_ids);
 if school_count<>1 then raise exception 'Select coaches from one school at a time' using errcode='22023'; end if;
 insert into public.college_coach_email_research_events(coach_id,college_id,actor_user_id,status,notes)
 select id,college_id,p_actor,p_status,coalesce(btrim(p_notes),'') from public.college_coaches where id=any(p_ids);
 return n;
end;
$$;
revoke all on function public.platform_mark_coach_email_research(uuid,uuid[],text,text) from public,anon,authenticated,service_role;
grant execute on function public.platform_mark_coach_email_research(uuid,uuid[],text,text) to service_role;
