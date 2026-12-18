-- ============================================================================
-- Studio · functions and triggers
-- Counters are denormalised and maintained by triggers so the feed can be
-- sorted without aggregate joins; notifications are produced by the same
-- triggers, which keeps every interaction consistent.
-- ============================================================================

-- ------------------------------------------------------------ role helpers --
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  );
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role in ('admin', 'moderator')
  );
$$;

-- ------------------------------------------------------- profile bootstrap --
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base text;
  candidate text;
  n integer := 0;
  meta_username text;
  meta_display text;
  meta_locale text;
begin
  meta_username := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));
  if meta_username !~ '^[a-z0-9_]{3,20}$' then
    meta_username := regexp_replace(
      lower(split_part(coalesce(new.email, 'creator'), '@', 1)), '[^a-z0-9_]', '', 'g'
    );
    meta_username := left(meta_username, 16);
    if length(meta_username) < 3 then
      meta_username := 'creator';
    end if;
  end if;

  candidate := meta_username;
  while exists (select 1 from public.profiles where lower(username) = candidate) loop
    n := n + 1;
    candidate := left(meta_username, 20 - length(n::text) - 1) || '_' || n::text;
  end loop;

  meta_display := nullif(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), '');
  meta_locale := coalesce(nullif(new.raw_user_meta_data ->> 'locale', ''), 'en');
  if meta_locale not in ('en', 'ka', 'ru') then
    meta_locale := 'en';
  end if;

  insert into public.profiles (id, username, display_name, locale)
  values (
    new.id,
    candidate,
    coalesce(meta_display, initcap(replace(candidate, '_', ' '))),
    meta_locale
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for accounts created before the trigger existed.
insert into public.profiles (id, username, display_name)
select u.id,
       left(regexp_replace(lower(split_part(coalesce(u.email, 'creator'), '@', 1)), '[^a-z0-9_]', '', 'g'), 16)
         || '_' || left(replace(u.id::text, '-', ''), 4),
       initcap(split_part(coalesce(u.email, 'creator'), '@', 1))
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
  and u.email is not null
on conflict (id) do nothing;

-- ------------------------------------------------------------ normalisation --
create or replace function public.normalize_profile()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.username := lower(trim(new.username));
  new.display_name := trim(new.display_name);
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_normalize on public.profiles;
create trigger profiles_normalize
  before insert or update on public.profiles
  for each row execute function public.normalize_profile();

-- Privileged columns (roles, counters, moderation state) are protected with
-- column-level grants in 03_policies.sql rather than row triggers, so the
-- counter triggers below can update those columns freely.
--
-- ---------------------------------------------------------------- counters --
create or replace function public.on_like_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.videos;
begin
  if tg_op = 'INSERT' then
    update public.videos set like_count = like_count + 1
      where id = new.video_id returning * into v;
    if v.id is not null and v.author_id <> new.user_id then
      insert into public.notifications (recipient_id, actor_id, type, video_id)
      values (v.author_id, new.user_id, 'like', v.id)
      on conflict do nothing;
    end if;
    return new;
  else
    update public.videos set like_count = greatest(like_count - 1, 0)
      where id = old.video_id;
    delete from public.notifications
      where type = 'like' and actor_id = old.user_id and video_id = old.video_id;
    return old;
  end if;
end;
$$;

drop trigger if exists likes_counters on public.likes;
create trigger likes_counters
  after insert or delete on public.likes
  for each row execute function public.on_like_change();

create or replace function public.on_comment_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.videos;
begin
  if tg_op = 'INSERT' then
    update public.videos set comment_count = comment_count + 1
      where id = new.video_id returning * into v;
    if v.id is not null and v.author_id <> new.author_id then
      insert into public.notifications (recipient_id, actor_id, type, video_id, comment_id)
      values (v.author_id, new.author_id, 'comment', v.id, new.id);
    end if;
    return new;
  else
    update public.videos set comment_count = greatest(comment_count - 1, 0)
      where id = old.video_id;
    return old;
  end if;
end;
$$;

drop trigger if exists comments_counters on public.comments;
create trigger comments_counters
  after insert or delete on public.comments
  for each row execute function public.on_comment_change();

create or replace function public.on_follow_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set follower_count = follower_count + 1
      where id = new.following_id;
    update public.profiles set following_count = following_count + 1
      where id = new.follower_id;
    insert into public.notifications (recipient_id, actor_id, type)
    values (new.following_id, new.follower_id, 'follow')
    on conflict do nothing;
    return new;
  else
    update public.profiles set follower_count = greatest(follower_count - 1, 0)
      where id = old.following_id;
    update public.profiles set following_count = greatest(following_count - 1, 0)
      where id = old.follower_id;
    delete from public.notifications
      where type = 'follow' and actor_id = old.follower_id and recipient_id = old.following_id;
    return old;
  end if;
end;
$$;

drop trigger if exists follows_counters on public.follows;
create trigger follows_counters
  after insert or delete on public.follows
  for each row execute function public.on_follow_change();

create or replace function public.on_bookmark_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.videos set bookmark_count = bookmark_count + 1 where id = new.video_id;
    return new;
  else
    update public.videos set bookmark_count = greatest(bookmark_count - 1, 0)
      where id = old.video_id;
    return old;
  end if;
end;
$$;

drop trigger if exists bookmarks_counters on public.bookmarks;
create trigger bookmarks_counters
  after insert or delete on public.bookmarks
  for each row execute function public.on_bookmark_change();

create or replace function public.on_view_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.videos set view_count = view_count + 1 where id = new.video_id;
  return new;
end;
$$;

drop trigger if exists views_counters on public.video_views;
create trigger views_counters
  after insert on public.video_views
  for each row execute function public.on_view_insert();

-- Publish bookkeeping: keep the author's video count in sync.
create or replace function public.on_video_publish()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.status = 'published' and old.status <> 'published' then
    new.published_at := coalesce(new.published_at, now());
    update public.profiles set video_count = video_count + 1 where id = new.author_id;
  elsif tg_op = 'UPDATE' and old.status = 'published' and new.status <> 'published' then
    update public.profiles set video_count = greatest(video_count - 1, 0) where id = new.author_id;
  elsif tg_op = 'INSERT' and new.status = 'published' then
    new.published_at := coalesce(new.published_at, now());
    update public.profiles set video_count = video_count + 1 where id = new.author_id;
  end if;
  return new;
end;
$$;

drop trigger if exists videos_publish on public.videos;
create trigger videos_publish
  before insert or update on public.videos
  for each row execute function public.on_video_publish();

-- ------------------------------------------------------------------- feed --
-- Ranked "For You" page: engagement decayed by age (Hacker-News style), plus a
-- chronological "Following" scope. SECURITY INVOKER so RLS still applies.
create or replace function public.feed_page(
  p_scope text default 'foryou',
  p_offset integer default 0,
  p_limit integer default 6
)
returns setof public.videos
language sql
stable
security invoker
set search_path = public
as $$
  select v.*
  from public.videos v
  where v.status = 'published'
    and v.visibility = 'public'
    and (
      p_scope <> 'following'
      or exists (
        select 1 from public.follows f
        where f.follower_id = auth.uid() and f.following_id = v.author_id
      )
    )
  order by
    case when p_scope = 'following' then 0 else
      (v.like_count * 4 + v.comment_count * 3 + v.bookmark_count * 5 + v.view_count * 0.25 + 1)
      / power(
          (extract(epoch from (now() - coalesce(v.published_at, v.created_at))) / 3600) + 2,
          1.2
        )
    end desc,
    v.published_at desc nulls last,
    v.id desc
  offset greatest(p_offset, 0)
  limit least(greatest(p_limit, 1), 24);
$$;
