-- Bronco Pickup — Stage 2, migration 6: avatar storage protection (D06, A03).
-- Private bucket: only confirmed students can read avatars (visitors never see them, A03); a student
-- can write only inside their own "<user id>/" folder. Size and type limits are enforced by Storage;
-- actual image-content validation, metadata stripping and re-encoding arrive with profiles (Stage 4).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy avatars_read_confirmed_students on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (select app_private.is_eligible_student()));

create policy avatars_insert_own_folder on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select app_private.is_eligible_student())
  );

create policy avatars_update_own_folder on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select app_private.is_eligible_student())
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select app_private.is_eligible_student())
  );

create policy avatars_delete_own_folder on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select app_private.is_eligible_student())
  );
