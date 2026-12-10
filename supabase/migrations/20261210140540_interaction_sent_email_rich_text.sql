alter table public.interactions add column if not exists email_content_html text;
comment on column public.interactions.email_content_html is 'Locally generated outgoing email HTML; render only with an allowlisted reader. Null for legacy and manually recorded messages. Existing interaction RLS applies.';
