alter table public.athlete_school_offers
 add column if not exists entry_method text not null default 'itemized' check(entry_method in ('summary','itemized','quoted')),
 add column if not exists annual_cost numeric(12,2) check(annual_cost>=0),
 add column if not exists combined_aid numeric(12,2) check(combined_aid>=0),
 add column if not exists quoted_balance numeric(12,2) check(quoted_balance>=0),
 add column if not exists quote_basis text not null default 'unknown' check(quote_basis in ('net','financed','unknown')),
 add column if not exists student_loans numeric(12,2) check(student_loans>=0),
 add column if not exists work_study numeric(12,2) check(work_study>=0),
 add column if not exists cost_year text,
 add column if not exists offer_type text check(offer_type in ('verbal','written','estimate','final')),
 add column if not exists deadline_kind text not null default 'unknown' check(deadline_kind in ('fixed','none','unknown')),
 add column if not exists cost_scope text,
 add column if not exists aid_conditions text;
create table if not exists public.athlete_offer_revisions (
 id uuid primary key default gen_random_uuid(), offer_id uuid not null references public.athlete_school_offers(id) on delete cascade,
 athlete_user_id uuid not null references auth.users(id) on delete cascade,
 snapshot jsonb not null, recorded_at timestamptz not null default now());
alter table public.athlete_offer_revisions enable row level security;
revoke all on public.athlete_offer_revisions from anon,authenticated;
grant select on public.athlete_offer_revisions to authenticated;
create policy "athlete reads own offer revisions" on public.athlete_offer_revisions for select to authenticated using ((select auth.uid())=athlete_user_id);
create index if not exists offer_revision_owner_idx on public.athlete_offer_revisions(athlete_user_id,offer_id,recorded_at desc);
create or replace function public.capture_offer_revision() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (to_jsonb(old)-'updated_at') is distinct from (to_jsonb(new)-'updated_at') then
 insert into public.athlete_offer_revisions(offer_id,athlete_user_id,snapshot) values(old.id,old.athlete_user_id,to_jsonb(old));
 end if;
 return new;
end;$$;
revoke all on function public.capture_offer_revision() from public,anon,authenticated;
create trigger capture_offer_revision before update on public.athlete_school_offers for each row execute function public.capture_offer_revision();
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('offer-documents','offer-documents',false,3145728,array['application/pdf','image/png','image/jpeg','image/webp']) on conflict(id) do nothing;
create policy "offer documents owner read" on storage.objects for select to authenticated using(bucket_id='offer-documents' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "offer documents owner insert" on storage.objects for insert to authenticated with check(bucket_id='offer-documents' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.athlete_school_offers o where o.id::text=(storage.foldername(name))[2] and o.athlete_user_id=(select auth.uid())));
create policy "offer documents owner delete" on storage.objects for delete to authenticated using(bucket_id='offer-documents' and (storage.foldername(name))[1]=(select auth.uid())::text);
create table if not exists public.offer_import_usage(athlete_user_id uuid not null references auth.users(id) on delete cascade, day date not null, attempts integer not null default 0, primary key(athlete_user_id,day));
alter table public.offer_import_usage enable row level security;
revoke all on public.offer_import_usage from anon,authenticated;
grant select,insert,update on public.offer_import_usage to service_role;
create or replace function public.reserve_offer_import(p_athlete uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare allowed integer;
begin
 insert into public.offer_import_usage(athlete_user_id,day,attempts) values(p_athlete,current_date,1)
 on conflict(athlete_user_id,day) do update set attempts=public.offer_import_usage.attempts+1 where public.offer_import_usage.attempts<10 returning attempts into allowed;
 return allowed is not null;
end;$$;
revoke all on function public.reserve_offer_import(uuid) from public,anon,authenticated;
grant execute on function public.reserve_offer_import(uuid) to service_role;