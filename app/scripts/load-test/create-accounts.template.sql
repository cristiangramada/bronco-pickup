-- Bronco Pickup — NFR-02 load-test accounts (Stage 13).
--
-- Do not paste this template: generate the filled copy with
--   node scripts/load-test/make-accounts-sql.mjs <output.sql>
-- which replaces __BCRYPT_HASH__ with a bcrypt hash of BP_LOAD_PASSWORD (from app/.env.local) and
-- __COUNT__ with the number of accounts. The password itself never appears in the SQL.
--
-- Run the filled copy once in the hosted project's SQL editor (Supabase dashboard → SQL Editor).
-- It creates confirmed accounts bp-loadtest-01@cpp.edu … bp-loadtest-NN@cpp.edu directly, so no
-- confirmation email is sent and Auth's email limits aren't touched. The profile row is created by
-- the existing bronco_bootstrap_profile trigger, and the @cpp.edu trigger still applies.
-- Running it again skips accounts that already exist. Remove everything with cleanup.sql.

begin;

with wanted as (
  select format('bp-loadtest-%s@cpp.edu', lpad(n::text, 2, '0')) as email,
         format('Load Test %s', lpad(n::text, 2, '0')) as display_name
  from generate_series(1, __COUNT__) as n
),
new_users as (
  select gen_random_uuid() as id, w.email, w.display_name
  from wanted w
  where not exists (select 1 from auth.users u where u.email = w.email)
),
inserted as (
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  )
  select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email,
         '__BCRYPT_HASH__', now(),
         '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('display_name', display_name), now(), now(),
         '', '', '', '', '', '', '', ''
  from new_users
  returning id, email
)
insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select id::text, id,
       jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true, 'phone_verified', false),
       'email', now(), now(), now()
from inserted;

commit;

-- Expect __COUNT__ in each column.
select count(*) as accounts,
       count(p.id) as profiles,
       count(*) filter (where u.email_confirmed_at is not null) as confirmed
from auth.users u
left join public.profiles p on p.id = u.id
where u.email ~ '^bp-loadtest-[0-9]{2}@cpp\.edu$';
