-- ============================================================================
-- Studio · grants, row level security
--
-- Access model
--   anon          read-only: published public videos, profiles, visible comments
--   authenticated read + own writes, enforced by RLS *and* column grants
--   service_role  server-only (upload finalisation, moderation, admin actions)
--
-- Supabase grants ALL on new public tables to anon/authenticated by default,
-- so every table is revoked first and then granted the exact surface it needs.
-- ============================================================================

-- ---------------------------------------------------------------- grants ----
revoke all on public.profiles, public.videos, public.likes, public.comments,
  public.follows, public.bookmarks, public.video_views, public.notifications,
  public.reports
from anon, authenticated;

grant select on public.profiles to anon, authenticated;
grant update (username, display_name, bio, avatar_path, website, locale,
  autoplay, notify_likes, notify_comments, notify_follows)
  on public.profiles to authenticated;

grant select on public.videos to anon, authenticated;
grant insert (author_id, caption, video_path, poster_path, duration_seconds,
  width, height, size_bytes, visibility)
  on public.videos to authenticated;
grant update (caption, visibility) on public.videos to authenticated;
grant delete on public.videos to authenticated;

grant select on public.likes to authenticated;
grant insert (user_id, video_id) on public.likes to authenticated;
grant delete on public.likes to authenticated;

grant select on public.comments to anon, authenticated;
grant insert (video_id, author_id, parent_id, body) on public.comments to authenticated;
grant delete on public.comments to authenticated;

grant select on public.follows to anon, authenticated;
grant insert (follower_id, following_id) on public.follows to authenticated;
grant delete on public.follows to authenticated;

grant select on public.bookmarks to authenticated;
grant insert (user_id, video_id) on public.bookmarks to authenticated;
grant delete on public.bookmarks to authenticated;

grant select on public.video_views to authenticated;
grant insert (video_id, viewer_id) on public.video_views to authenticated;

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant delete on public.notifications to authenticated;

grant select on public.reports to authenticated;
grant insert (reporter_id, target_type, target_id, reason, details)
  on public.reports to authenticated;
grant update (status, resolution_note, resolved_by, resolved_at)
  on public.reports to authenticated;

-- ------------------------------------------------------------------- RLS ----
alter table public.profiles enable row level security;
alter table public.videos enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.follows enable row level security;
alter table public.bookmarks enable row level security;
alter table public.video_views enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;

-- profiles ------------------------------------------------------------------
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select using (true);

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- videos --------------------------------------------------------------------
drop policy if exists videos_select on public.videos;
create policy videos_select on public.videos
  for select using (
    (status = 'published' and visibility = 'public')
    or auth.uid() = author_id
    or public.is_staff()
  );

drop policy if exists videos_insert_own on public.videos;
create policy videos_insert_own on public.videos
  for insert to authenticated
  with check (auth.uid() = author_id);

drop policy if exists videos_update_own on public.videos;
create policy videos_update_own on public.videos
  for update to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

drop policy if exists videos_delete_own on public.videos;
create policy videos_delete_own on public.videos
  for delete to authenticated
  using (auth.uid() = author_id or public.is_staff());

-- likes ---------------------------------------------------------------------
drop policy if exists likes_select_own on public.likes;
create policy likes_select_own on public.likes
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists likes_insert_own on public.likes;
create policy likes_insert_own on public.likes
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists likes_delete_own on public.likes;
create policy likes_delete_own on public.likes
  for delete to authenticated using (auth.uid() = user_id);

-- Staff need aggregate visibility for the moderation dashboard.
drop policy if exists likes_select_staff on public.likes;
create policy likes_select_staff on public.likes
  for select to authenticated using (public.is_staff());

-- comments ------------------------------------------------------------------
drop policy if exists comments_select on public.comments;
create policy comments_select on public.comments
  for select using (
    (status = 'visible' and exists (
      select 1 from public.videos v
      where v.id = comments.video_id
        and v.status = 'published'
        and v.visibility = 'public'
    ))
    or auth.uid() = author_id
    or public.is_staff()
  );

drop policy if exists comments_insert_own on public.comments;
create policy comments_insert_own on public.comments
  for insert to authenticated
  with check (
    auth.uid() = author_id
    and exists (
      select 1 from public.videos v
      where v.id = comments.video_id and v.status = 'published'
    )
  );

drop policy if exists comments_delete_own on public.comments;
create policy comments_delete_own on public.comments
  for delete to authenticated
  using (auth.uid() = author_id or public.is_staff());

-- follows -------------------------------------------------------------------
drop policy if exists follows_select on public.follows;
create policy follows_select on public.follows
  for select using (true);

drop policy if exists follows_insert_own on public.follows;
create policy follows_insert_own on public.follows
  for insert to authenticated with check (auth.uid() = follower_id);

drop policy if exists follows_delete_own on public.follows;
create policy follows_delete_own on public.follows
  for delete to authenticated using (auth.uid() = follower_id);

-- bookmarks -----------------------------------------------------------------
drop policy if exists bookmarks_select_own on public.bookmarks;
create policy bookmarks_select_own on public.bookmarks
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists bookmarks_insert_own on public.bookmarks;
create policy bookmarks_insert_own on public.bookmarks
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists bookmarks_delete_own on public.bookmarks;
create policy bookmarks_delete_own on public.bookmarks
  for delete to authenticated using (auth.uid() = user_id);

-- video views ---------------------------------------------------------------
drop policy if exists views_select_own on public.video_views;
create policy views_select_own on public.video_views
  for select to authenticated using (auth.uid() = viewer_id);

drop policy if exists views_insert_own on public.video_views;
create policy views_insert_own on public.video_views
  for insert to authenticated with check (auth.uid() = viewer_id);

-- notifications -------------------------------------------------------------
drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications
  for select to authenticated using (auth.uid() = recipient_id);

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id);

drop policy if exists notifications_delete_own on public.notifications;
create policy notifications_delete_own on public.notifications
  for delete to authenticated using (auth.uid() = recipient_id);

-- reports -------------------------------------------------------------------
drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports
  for select to authenticated
  using (auth.uid() = reporter_id or public.is_staff());

drop policy if exists reports_insert_own on public.reports;
create policy reports_insert_own on public.reports
  for insert to authenticated with check (auth.uid() = reporter_id);

drop policy if exists reports_update_staff on public.reports;
create policy reports_update_staff on public.reports
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());
