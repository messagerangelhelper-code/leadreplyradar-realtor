-- LeadReplyRadar realtor version: its own `realtor` schema inside the CashCow
-- Supabase project. Nothing outside the `realtor` schema is created or changed.

create schema if not exists realtor;

-- ---------- messages: one row per scored email ----------
create table if not exists realtor.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  message_key text not null,              -- the mailbox's id for the email (account + uid)
  from_addr text,
  subject text,
  received_at timestamptz,
  intent smallint check (intent between 0 and 100),
  threat smallint check (threat between 0 and 100),
  category text check (category in ('threat', 'portal_lead', 'vendor', 'direct_lead', 'other')),
  tags text[] not null default '{}',
  scored_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, message_key)
);
create index if not exists messages_user_received_idx on realtor.messages (user_id, received_at desc);

-- ---------- vendor_domains: each realtor's portal / transaction / title / lender domains ----------
create table if not exists realtor.vendor_domains (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('portal', 'transaction', 'title', 'lender')),
  domain text not null check (domain = lower(domain) and domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  created_at timestamptz not null default now(),
  unique (user_id, kind, domain)
);

-- ---------- row-level security: each user reads and writes only their own rows ----------
alter table realtor.messages enable row level security;
alter table realtor.vendor_domains enable row level security;

create policy "own messages select" on realtor.messages for select to authenticated using ((select auth.uid()) = user_id);
create policy "own messages insert" on realtor.messages for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own messages update" on realtor.messages for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own messages delete" on realtor.messages for delete to authenticated using ((select auth.uid()) = user_id);

create policy "own vendor_domains select" on realtor.vendor_domains for select to authenticated using ((select auth.uid()) = user_id);
create policy "own vendor_domains insert" on realtor.vendor_domains for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own vendor_domains update" on realtor.vendor_domains for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own vendor_domains delete" on realtor.vendor_domains for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on schema realtor from anon;
revoke all on all tables in schema realtor from anon;
grant usage on schema realtor to authenticated;
grant select, insert, update, delete on realtor.messages, realtor.vendor_domains to authenticated;

-- ---------- default vendor domains for a new realtor account ----------
-- Runs as the signed-in user (security invoker), so row-level security still applies.
-- The app calls it once after sign-up; calling it again adds nothing new.
-- Keep this list in step with DEFAULT_VENDOR_DOMAINS in lib/realtor-score.mjs.
create or replace function realtor.seed_vendor_domains()
returns integer
language sql
security invoker
set search_path = ''
as $$
  with defaults(kind, domain) as (
    values
      ('portal', 'zillow.com'), ('portal', 'realtor.com'), ('portal', 'redfin.com'),
      ('portal', 'homes.com'), ('portal', 'trulia.com'), ('portal', 'opcity.com'), ('portal', 'homelight.com'),
      ('transaction', 'docusign.net'), ('transaction', 'docusign.com'), ('transaction', 'dotloop.com'),
      ('transaction', 'skyslope.com'), ('transaction', 'authentisign.com')
  ), ins as (
    insert into realtor.vendor_domains (user_id, kind, domain)
    select (select auth.uid()), d.kind, d.domain from defaults d
    where (select auth.uid()) is not null
    on conflict (user_id, kind, domain) do nothing
    returning 1
  )
  select count(*)::integer from ins;
$$;

revoke all on function realtor.seed_vendor_domains() from public, anon;
grant execute on function realtor.seed_vendor_domains() to authenticated;
