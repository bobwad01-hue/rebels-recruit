begin;
alter table public.college_coaches add column if not exists manual_entry_verified boolean not null default false;

create or replace function public.platform_manual_add_college_coach(p_college_id uuid,p_fields jsonb,p_verified boolean,p_notes text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 f text:=nullif(btrim(p_fields->>'first_name'),'');
 l text:=nullif(btrim(p_fields->>'last_name'),'');
 r text:=p_fields->>'role_category';
 t text:=nullif(btrim(p_fields->>'title'),'');
 e text:=nullif(lower(btrim(p_fields->>'email')),'');
 ph text:=nullif(btrim(p_fields->>'phone'),'');
 xu text:=nullif(btrim(p_fields->>'x_url'),'');
 bio text:=nullif(btrim(p_fields->>'official_bio_url'),'');
 src text:=nullif(btrim(p_fields->>'official_source_url'),'');
 row_added public.college_coaches%rowtype;
begin
 if actor is null or not exists(select 1 from public.platform_roles where user_id=actor and role='super_owner') then
   raise exception 'Super Owner access required' using errcode='42501';
 end if;
 if f is null or l is null or p_college_id is null or r is null or r not in ('head_coach','associate_head_coach','assistant_coach','pitching_coach','hitting_coach','recruiting_coordinator','graduate_assistant','volunteer_assistant','other_coaching_staff') then
   raise exception 'School, first name, last name and coaching role are required';
 end if;
 if length(f)>100 or length(l)>100 or length(t)>200 or length(ph)>80 or length(e)>254 or length(p_notes)>2000 then raise exception 'One or more fields are too long'; end if;
 if e is not null and e !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Enter a valid email address'; end if;
 if (src is not null and (length(src)>2000 or src !~* '^https://[a-z0-9.-]+(/[^[:space:]]*)?$')) or
 (bio is not null and (length(bio)>2000 or bio !~* '^https://[a-z0-9.-]+(/[^[:space:]]*)?$')) or
 (xu is not null and xu !~* '^https://(www\.)?(x|twitter)\.com/[a-z0-9_]{1,15}/?$') then raise exception 'Use valid HTTPS source, biography and individual X profile URLs'; end if;
 if p_verified is true and src is null then raise exception 'An official source URL is required to mark information verified'; end if;
 if not exists(select 1 from public.colleges where id=p_college_id) then raise exception 'School not found'; end if;
 if exists(select 1 from public.college_recruiting_exclusions where college_id=p_college_id) or
 exists(select 1 from public.college_staff_bootstrap_queue where college_id=p_college_id and (last_error ilike any(array['%program launch pending%','%institution closed%','%program discontinued%','%softball program reported inactive%']))) then
 raise exception 'School is on a program hold. Review the hold before adding coaching staff';
 end if;
 lock table public.college_coaches in share row exclusive mode;
 if exists(select 1 from public.college_coaches c where
 (c.college_id=p_college_id and regexp_replace(lower(coalesce(c.first_name,'')||coalesce(c.last_name,'')),'[^[:alnum:]]','','g')=regexp_replace(lower(f||l),'[^[:alnum:]]','','g'))
 or (e is not null and lower(btrim(c.email))=e)) then
 raise exception 'Possible duplicate coach (name at this school or email). Find and edit the existing record in Coach Directory.' using errcode='23505';
 end if;
 if r='head_coach' and exists(select 1 from public.college_coaches where college_id=p_college_id and lifecycle_status='active' and role_category='head_coach') then raise exception 'An active head coach already exists. Review that record before adding another head coach.' using errcode='23505'; end if;
 insert into public.college_coaches(college_id,first_name,last_name,role_category,title,email,phone,x_url,x_handle,official_bio_url,official_source_url,source_urls,source_note,verification_status,verification_confidence,last_verified_at,official_source_checked_at,official_source_status,contact_verification_needed,updated_by_user_id,manual_entry_verified,is_recruiting_coordinator)
 values(p_college_id,f,l,r,coalesce(t,initcap(replace(r,'_',' '))),e,ph,xu,case when xu is not null then regexp_replace(xu,'^https://(www\.)?(x|twitter)\.com/|/$','','gi') end,bio,src,array_remove(array[src,bio],null),concat('Manual Super Owner entry',case when nullif(btrim(p_notes),'') is not null then ': '||btrim(p_notes) else '' end),case when p_verified is true then 'verified' else 'unverified' end,case when p_verified is true then 1 else null end,case when p_verified is true then now() end,case when p_verified is true then now() end,case when p_verified is true then 'verified' end,p_verified is not true,actor,p_verified is true,r='recruiting_coordinator') returning * into row_added;
 insert into public.college_coach_manual_edit_audit(coach_id,edited_by_user_id,changed_fields,before_record,after_record,reason,evidence_url)
 values(row_added.id,actor,array(select key from jsonb_each(to_jsonb(row_added)) where value<>'null'::jsonb),'{}'::jsonb,to_jsonb(row_added),concat('Manual coach addition; ',case when p_verified is true then 'official source confirmed by Super Owner' else 'unverified' end,case when nullif(btrim(p_notes),'') is not null then ': '||btrim(p_notes) else '' end),src);
 return jsonb_build_object('id',row_added.id,'verification_status',row_added.verification_status);
end; $$;
revoke all on function public.platform_manual_add_college_coach(uuid,jsonb,boolean,text) from public,anon;
grant execute on function public.platform_manual_add_college_coach(uuid,jsonb,boolean,text) to authenticated;

create or replace function public.protect_manually_verified_coach()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.manual_entry_verified and not exists(select 1 from public.platform_roles where user_id=auth.uid() and role='super_owner') then
  new.manual_entry_verified:=true;
  new.first_name:=old.first_name; new.last_name:=old.last_name; new.college_id:=old.college_id;
  new.role_category:=old.role_category; new.title:=old.title;
  new.email:=coalesce(old.email,new.email); new.phone:=coalesce(old.phone,new.phone);
  new.x_url:=coalesce(old.x_url,new.x_url); new.x_handle:=coalesce(old.x_handle,new.x_handle);
  new.official_bio_url:=coalesce(old.official_bio_url,new.official_bio_url);
  new.official_source_url:=old.official_source_url; new.source_note:=old.source_note;
  new.source_urls:=array(select distinct v from unnest(old.source_urls||new.source_urls) v);
  new.official_source_status:=old.official_source_status; new.official_source_checked_at:=old.official_source_checked_at;
  new.official_source_hash:=old.official_source_hash;
  new.verification_status:=old.verification_status; new.verification_confidence:=old.verification_confidence;
  new.last_verified_at:=old.last_verified_at;
 end if;
 return new;
end; $$;
drop trigger if exists aa_protect_manually_verified_coach on public.college_coaches;
create trigger aa_protect_manually_verified_coach before update on public.college_coaches for each row execute function public.protect_manually_verified_coach();
commit;
