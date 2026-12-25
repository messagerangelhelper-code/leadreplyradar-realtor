-- LeadReplyRadar for any profession: each account's professions and languages,
-- and the language of each scored email. Stays inside the `realtor` schema.

create table if not exists realtor.settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  professions text[] not null default '{realtor}',
  languages text[] not null default '{en}',
  updated_at timestamptz not null default now()
);

alter table realtor.settings enable row level security;
create policy "own settings select" on realtor.settings for select to authenticated using ((select auth.uid()) = user_id);
create policy "own settings insert" on realtor.settings for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own settings update" on realtor.settings for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on realtor.settings from anon;
grant select, insert, update on realtor.settings to authenticated;

alter table realtor.messages add column if not exists language text;
