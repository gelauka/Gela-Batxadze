-- ============================================================================
-- Studio · storage buckets and object policies
--
-- avatars : public read, each user writes only inside their own folder
-- videos  : private bucket. Uploads go through the user's session (RLS enforced
--           here), playback is authorised by the app and streamed by the media
--           route, so a leaked object path is not a public URL.
-- ============================================================================

insert into storage.buckets (id, name, owner)
values ('avatars', 'avatars', null)
on conflict (id) do nothing;

insert into storage.buckets (id, name, owner)
values ('videos', 'videos', null)
on conflict (id) do nothing;

alter table storage.objects enable row level security;

drop policy if exists "studio avatars read" on storage.objects;
create policy "studio avatars read" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "studio avatars insert" on storage.objects;
create policy "studio avatars insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "studio avatars update" on storage.objects;
create policy "studio avatars update" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "studio avatars delete" on storage.objects;
create policy "studio avatars delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "studio videos insert" on storage.objects;
create policy "studio videos insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'videos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "studio videos read own" on storage.objects;
create policy "studio videos read own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'videos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "studio videos delete own" on storage.objects;
create policy "studio videos delete own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'videos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
