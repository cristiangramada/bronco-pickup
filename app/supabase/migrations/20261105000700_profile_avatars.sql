-- Bronco Pickup — Stage 4, migration 7: profile avatars (FR-02, D06, A03).
--
-- The app validates every uploaded image on the server, then re-encodes it to a metadata-free WebP
-- before storing it (src/data/avatar-image.ts). This migration narrows what Storage and the profile
-- row accept to exactly that published form, so a student who skips the app and calls the APIs
-- directly still cannot:
--   * store anything but a WebP declared object named "<own id>/<uuid>.webp" (D06 "safe object paths"),
--   * overwrite an existing object (objects are immutable; replacing = new object + delete old),
--   * pile up objects in their folder (at most 3: current, the new upload, one leftover),
--   * point their profile at a path that is not an object in their own folder.
-- Reading stays limited to confirmed students (A03); visitors never see avatars.

-- ---------------------------------------------------------------------------------------------
-- Bucket: only the re-encoded WebP form is stored. Uploads of JPEG/PNG/WebP up to 2 MiB are accepted
-- by the app's upload action (the trusted boundary), which converts them before they reach Storage.
-- ---------------------------------------------------------------------------------------------
update storage.buckets
   set allowed_mime_types = array['image/webp'],
       file_size_limit = 2097152,
       public = false
 where id = 'avatars';

-- ---------------------------------------------------------------------------------------------
-- Object naming and count helpers (security definer so the policy check can count the caller's
-- objects without depending on the caller's own select rights).
-- ---------------------------------------------------------------------------------------------
create function app_private.is_avatar_object_name(p_user_id uuid, p_name text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select p_user_id is not null
     and p_name is not null
     and p_name ~ ('^' || p_user_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$')
$$;
comment on function app_private.is_avatar_object_name(uuid, text) is
  'D06 safe avatar path: "<owner id>/<lower-case uuid>.webp", nothing else.';

create function app_private.avatar_object_count(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from storage.objects o
  where o.bucket_id = 'avatars'
    and (storage.foldername(o.name))[1] = p_user_id::text
$$;

create function app_private.avatar_object_exists(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from storage.objects o where o.bucket_id = 'avatars' and o.name = p_name)
$$;

grant execute on function app_private.is_avatar_object_name(uuid, text) to authenticated;
grant execute on function app_private.avatar_object_count(uuid) to authenticated;
grant execute on function app_private.avatar_object_exists(text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Storage policies: replace the Stage 2 insert policy, drop the update policy (no overwrites).
-- Read (confirmed students) and delete (own folder) policies are unchanged.
-- ---------------------------------------------------------------------------------------------
drop policy avatars_insert_own_folder on storage.objects;
drop policy avatars_update_own_folder on storage.objects;

create policy avatars_insert_own_folder on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (select app_private.is_eligible_student())
    and app_private.is_avatar_object_name((select auth.uid()), name)
    and app_private.avatar_object_count((select auth.uid())) < 3
  );

-- ---------------------------------------------------------------------------------------------
-- profiles.avatar_path: the same strict name, and it must name an object that exists.
-- ---------------------------------------------------------------------------------------------
alter table public.profiles drop constraint profiles_avatar_path_owned;
alter table public.profiles add constraint profiles_avatar_path_owned check (
  avatar_path is null or app_private.is_avatar_object_name(id, avatar_path)
);

create function app_private.profiles_avatar_exists()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.avatar_path is not null
     and (tg_op = 'INSERT' or new.avatar_path is distinct from old.avatar_path)
     and not app_private.avatar_object_exists(new.avatar_path) then
    raise exception using errcode = '23514', message = 'profiles_avatar_missing',
      detail = 'The avatar image was not found.';
  end if;
  return new;
end;
$$;

create trigger profiles_avatar_exists
  before insert or update of avatar_path on public.profiles
  for each row execute function app_private.profiles_avatar_exists();
