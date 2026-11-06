-- Bronco Pickup — Stage 2, migration 3: Auth integration.
-- D01/A01: only addresses whose domain is exactly cpp.edu; confirmation required before protected use.
-- D07: idempotent profile bootstrap keyed to the auth user. D09: trusted administrator provisioning.

create function app_private.is_cpp_email(p_email text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  -- Exactly one "@", nonblank local part without whitespace, domain exactly cpp.edu (no subdomains,
  -- no suffix tricks such as cpp.edu.evil.com).
  select coalesce(lower(app_private.trim_text(p_email)) ~ '^[^@[:space:]]+@cpp\.edu$', false)
$$;

-- Supabase Auth "before user created" hook: rejects ineligible signups with a readable message
-- (covers the signup form and direct Auth API calls). Enabled in supabase/config.toml locally;
-- hosted projects enable it under Auth > Hooks.
create function app_private.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
begin
  if not app_private.is_cpp_email(event -> 'user' ->> 'email') then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403,
      'message', 'Use your @cpp.edu email address to register.'));
  end if;
  return '{}'::jsonb;
end;
$$;

grant usage on schema app_private to supabase_auth_admin;
revoke all on function app_private.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function app_private.hook_before_user_created(jsonb) to supabase_auth_admin;

-- Backstop if the hook is not configured (and for admin-created users or email changes):
-- the database itself refuses an auth user whose email is not exactly @cpp.edu.
create function app_private.enforce_auth_user_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app_private.is_cpp_email(new.email) then
    raise exception using errcode = '23514', message = 'auth_users_cpp_email_required',
      detail = 'Only @cpp.edu email addresses are eligible.';
  end if;
  return new;
end;
$$;
revoke all on function app_private.enforce_auth_user_email() from public, anon, authenticated;

create trigger bronco_enforce_cpp_email
  before insert or update of email on auth.users
  for each row execute function app_private.enforce_auth_user_email();

-- Initial display name: sanitized signup metadata display_name, else the email local part.
-- Never reads role or any other metadata field.
create function app_private.initial_display_name(p_email text, p_meta jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_name text;
begin
  v_name := app_private.trim_text(regexp_replace(coalesce(p_meta ->> 'display_name', ''), '[[:cntrl:]]', '', 'g'));
  if v_name = '' then
    v_name := app_private.trim_text(split_part(coalesce(p_email, ''), '@', 1));
  end if;
  v_name := app_private.trim_text(left(v_name, 80));
  if v_name = '' then
    v_name := 'Bronco student';
  end if;
  return v_name;
end;
$$;

create function app_private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, app_private.initial_display_name(new.email, new.raw_user_meta_data))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function app_private.handle_new_auth_user() from public, anon, authenticated;

create trigger bronco_bootstrap_profile
  after insert on auth.users
  for each row execute function app_private.handle_new_auth_user();

-- ---------------------------------------------------------------------------------------------
-- Identity helpers. SECURITY DEFINER so RLS policies can call them without recursive policy
-- evaluation; each only answers questions about the caller (auth.uid()).
-- ---------------------------------------------------------------------------------------------
create function app_private.is_eligible_student()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null
      and app_private.is_cpp_email(u.email)
      and coalesce(u.is_anonymous, false) = false
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= now())
  )
$$;

create function app_private.is_administrator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.is_eligible_student()
     and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'administrator')
$$;

-- Raises UNAUTHENTICATED / FORBIDDEN, otherwise returns the caller's id. Used by every write RPC.
create function app_private.require_eligible_student()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    perform app_private.raise_app_error('UNAUTHENTICATED', 'Sign in to continue.');
  end if;
  if not app_private.is_eligible_student() then
    perform app_private.raise_app_error('FORBIDDEN', 'Confirm your @cpp.edu email address to continue.');
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    perform app_private.raise_app_error('FORBIDDEN', 'Your profile is not set up yet. Retry, or sign out and back in.');
  end if;
  return v_uid;
end;
$$;

revoke all on all functions in schema app_private from public, anon, authenticated;
grant usage on schema app_private to authenticated;
-- Needed by RLS/Storage policies evaluated as the authenticated role.
grant execute on function app_private.is_eligible_student() to authenticated;
grant execute on function app_private.is_administrator() to authenticated;
-- Trigger/check helpers invoked as the writing role.
grant execute on function app_private.trim_text(text) to authenticated, supabase_auth_admin;
grant execute on function app_private.is_cpp_email(text) to supabase_auth_admin;
grant execute on function app_private.raise_app_error(text, text, jsonb) to authenticated;

-- D07: server-side bootstrap retry. Idempotent; creates the caller's profile if the trigger missed it.
create function public.ensure_profile()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_meta jsonb;
  v_profile public.profiles;
begin
  if v_uid is null then
    perform app_private.raise_app_error('UNAUTHENTICATED', 'Sign in to continue.');
  end if;
  if not app_private.is_eligible_student() then
    perform app_private.raise_app_error('FORBIDDEN', 'Confirm your @cpp.edu email address to continue.');
  end if;
  select email, raw_user_meta_data into v_email, v_meta from auth.users where id = v_uid;
  insert into public.profiles (id, display_name)
  values (v_uid, app_private.initial_display_name(v_email, v_meta))
  on conflict (id) do nothing;
  select * into v_profile from public.profiles where id = v_uid;
  return jsonb_build_object(
    'id', v_profile.id,
    'display_name', v_profile.display_name,
    'avatar_path', v_profile.avatar_path,
    'bio', v_profile.bio,
    'preferred_sports', to_jsonb(v_profile.preferred_sports),
    'skill_levels', v_profile.skill_levels,
    'role', v_profile.role,
    'created_at', v_profile.created_at,
    'updated_at', v_profile.updated_at);
end;
$$;
revoke all on function public.ensure_profile() from public, anon, authenticated;
grant execute on function public.ensure_profile() to authenticated;

-- D09: trusted administrator provisioning. NOT exposed through the API (app_private schema, no
-- grants): run only by the database owner, e.g. `select app_private.set_administrator('x@cpp.edu', true);`
-- in the SQL editor or psql. See app/supabase/README.md.
create function app_private.set_administrator(p_email text, p_is_admin boolean)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_rows integer;
begin
  if current_user not in ('postgres', 'supabase_admin') then
    raise exception using errcode = '42501', message = 'set_administrator_requires_owner';
  end if;
  select u.id into v_id from auth.users u where lower(u.email) = lower(app_private.trim_text(p_email));
  if v_id is null then
    raise exception using errcode = 'P0002', message = 'set_administrator_user_not_found';
  end if;
  perform set_config('app.allow_role_change', 'on', true);
  update public.profiles
     set role = case when p_is_admin then 'administrator' else 'student' end
   where id = v_id;
  get diagnostics v_rows = row_count;
  perform set_config('app.allow_role_change', 'off', true);
  if v_rows = 0 then
    raise exception using errcode = 'P0002', message = 'set_administrator_profile_not_found';
  end if;
  return v_id;
end;
$$;
revoke all on function app_private.set_administrator(text, boolean) from public, anon, authenticated, service_role;
