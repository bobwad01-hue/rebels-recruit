create table public.athlete_offer_document_shares(
 athlete_user_id uuid not null references auth.users(id) on delete cascade,
 offer_id uuid not null references public.athlete_school_offers(id) on delete cascade,
 object_name text not null,
 parent_user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(object_name,parent_user_id)
);
alter table public.athlete_offer_document_shares enable row level security;
revoke all on public.athlete_offer_document_shares from anon,authenticated;
grant select,insert,delete on public.athlete_offer_document_shares to authenticated;
create policy "owner sees document shares" on public.athlete_offer_document_shares for select to authenticated using(athlete_user_id=(select auth.uid()));
create policy "parent sees active explicit document shares" on public.athlete_offer_document_shares for select to authenticated using(parent_user_id=(select auth.uid()) and exists(select 1 from public.parent_guardian_access a where a.parent_user_id=(select auth.uid()) and a.athlete_user_id=athlete_offer_document_shares.athlete_user_id and a.status='active'));
create policy "owner grants active parent document access" on public.athlete_offer_document_shares for insert to authenticated with check(
 athlete_user_id=(select auth.uid())
 and split_part(object_name,'/',1)=athlete_user_id::text and split_part(object_name,'/',2)=offer_id::text
 and exists(select 1 from public.athlete_school_offers o where o.id=offer_id and o.athlete_user_id=(select auth.uid()))
 and exists(select 1 from public.parent_guardian_access a where a.parent_user_id=athlete_offer_document_shares.parent_user_id and a.athlete_user_id=(select auth.uid()) and a.status='active')
);
create policy "owner revokes document share" on public.athlete_offer_document_shares for delete to authenticated using(athlete_user_id=(select auth.uid()));
create policy "parent reads explicitly shared offer documents" on storage.objects for select to authenticated using(
 bucket_id='offer-documents' and exists(select 1 from public.athlete_offer_document_shares s
 where s.object_name=objects.name and s.parent_user_id=(select auth.uid()) and exists(
 select 1 from public.parent_guardian_access a where a.parent_user_id=(select auth.uid()) and a.athlete_user_id=s.athlete_user_id and a.status='active'))
);
create index offer_document_shares_parent_idx on public.athlete_offer_document_shares(parent_user_id,athlete_user_id);
-- Legacy deadline dates already represent a fixed deadline.
update public.athlete_school_offers set deadline_kind='fixed' where decision_deadline is not null and deadline_kind='unknown';
