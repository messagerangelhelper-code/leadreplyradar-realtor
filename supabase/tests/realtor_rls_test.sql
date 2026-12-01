-- Security and database round-trip test for the realtor schema.
-- Run it in the Supabase SQL editor (or through the Supabase connector).
-- It makes two throwaway users, runs every check as each user, then rolls
-- everything back, so nothing is left behind.
--
-- Result: the run always ends with an error message on purpose (that is what
-- undoes the test data).
--   "REALTOR TESTS PASSED ..."  every check passed
--   "REALTOR TEST FAILED: ..."  says which check failed
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  n integer;
  r record;
begin
  insert into auth.users (id, email, aud, role)
  values (a, 'realtor-test-a-' || a || '@example.com', 'authenticated', 'authenticated'),
         (b, 'realtor-test-b-' || b || '@example.com', 'authenticated', 'authenticated');

  -- ===== as user A =====
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- seeding gives A the default portal + transaction domains, and only once
  select realtor.seed_vendor_domains() into n;
  if n <> 12 then raise exception 'REALTOR TEST FAILED: seed added % rows, expected 12', n; end if;
  select realtor.seed_vendor_domains() into n;
  if n <> 0 then raise exception 'REALTOR TEST FAILED: second seed added % rows, expected 0', n; end if;

  -- round trip: write both scores, read them back
  insert into realtor.messages (user_id, message_key, from_addr, subject, received_at, intent, threat, category, tags, scored_at)
  values (a, 'test:1', 'maria@example.com', 'Showing request', now(), 95, 5, 'direct_lead', array['intent:preapproved', 'intent:scheduling'], now());
  select intent, threat, category, tags into r from realtor.messages where message_key = 'test:1';
  if r.intent <> 95 or r.threat <> 5 or r.category <> 'direct_lead' or not (r.tags @> array['intent:preapproved']) then
    raise exception 'REALTOR TEST FAILED: round trip read back intent=% threat=% category=%', r.intent, r.threat, r.category;
  end if;

  -- A cannot write a row that belongs to B
  begin
    insert into realtor.vendor_domains (user_id, kind, domain) values (b, 'title', 'sneaky.com');
    raise exception 'REALTOR TEST FAILED: user A inserted a row for user B';
  exception when insufficient_privilege then null;
  end;

  -- scores outside 0-100 are refused
  begin
    insert into realtor.messages (user_id, message_key, intent) values (a, 'test:bad', 150);
    raise exception 'REALTOR TEST FAILED: intent 150 was accepted';
  exception when check_violation then null;
  end;

  -- ===== as user B =====
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  select count(*) into n from realtor.messages;
  if n <> 0 then raise exception 'REALTOR TEST FAILED: user B can see % of user A''s messages', n; end if;
  select count(*) into n from realtor.vendor_domains;
  if n <> 0 then raise exception 'REALTOR TEST FAILED: user B can see % of user A''s vendor domains', n; end if;

  update realtor.messages set intent = 0 where message_key = 'test:1';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'REALTOR TEST FAILED: user B changed user A''s message'; end if;
  delete from realtor.vendor_domains;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'REALTOR TEST FAILED: user B deleted % of user A''s vendor domains', n; end if;

  -- ===== anonymous visitors see nothing =====
  execute 'reset role';
  execute 'set local role anon';
  begin
    perform 1 from realtor.messages limit 1;
    raise exception 'REALTOR TEST FAILED: anonymous visitor could read messages';
  exception when insufficient_privilege then null;
  end;

  execute 'reset role';
  raise exception 'REALTOR TESTS PASSED: seed, round trip, cross-user read/write/update/delete blocked, score range, anonymous blocked';
end
$$;
