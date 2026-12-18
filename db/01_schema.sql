-- ============================================================================
-- Studio · schema
-- Social video app. Every object is created idempotently so the setup service
-- can re-run safely on every boot.
-- ============================================================================

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- profiles --
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  display_name text not null default '',
  bio text not null default '',
  avatar_path text,
  website text,
  locale text not null default 'en' check (locale in ('en', 'ka', 'ru')),
  role text not null default 'user' check (role in ('user', 'moderator', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  is_verified boolean not null default false,
  autoplay boolean not null default true,
  notify_likes boolean not null default true,
  notify_comments boolean not null default true,
  notify_follows boolean not null default true,
  follower_count integer not null default 0,
  following_count integer not null default 0,
  video_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,20}$'),
  constraint profiles_bio_length check (char_length(bio) <= 300),
  constraint profiles_display_name_length check (char_length(display_name) <= 60)
);

create unique index if not exists profiles_username_key on public.profiles (lower(username));
create index if not exists profiles_username_trgm on public.profiles using gin (username extensions.gin_trgm_ops);
create index if not exists profiles_display_name_trgm on public.profiles using gin (display_name extensions.gin_trgm_ops);

-- ------------------------------------------------------------------ videos --
create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  caption text not null default '',
  video_path text not null,
  poster_path text,
  duration_seconds numeric(7, 2) not null default 0,
  width integer,
  height integer,
  size_bytes bigint,
  status text not null default 'processing'
    check (status in ('processing', 'published', 'rejected', 'removed')),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  view_count integer not null default 0,
  like_count integer not null default 0,
  comment_count integer not null default 0,
  bookmark_count integer not null default 0,
  share_count integer not null default 0,
  moderation_reason text,
  moderated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  search_vector tsvector generated always as (
    to_tsvector('simple', coalesce(caption, ''))
  ) stored,
  constraint videos_caption_length check (char_length(caption) <= 2200)
);

create index if not exists videos_feed_idx
  on public.videos (status, visibility, published_at desc nulls last);
create index if not exists videos_author_idx on public.videos (author_id, created_at desc);
create index if not exists videos_search_idx on public.videos using gin (search_vector);

-- ------------------------------------------------------------------- likes --
create table if not exists public.likes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  video_id uuid not null references public.videos (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, video_id)
);

create index if not exists likes_video_idx on public.likes (video_id);

-- ---------------------------------------------------------------- comments --
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  parent_id uuid references public.comments (id) on delete cascade,
  body text not null,
  status text not null default 'visible' check (status in ('visible', 'hidden', 'removed')),
  created_at timestamptz not null default now(),
  constraint comments_body_length check (char_length(body) between 1 and 1000)
);

create index if not exists comments_video_idx on public.comments (video_id, created_at desc);
create index if not exists comments_author_idx on public.comments (author_id);

-- ----------------------------------------------------------------- follows --
create table if not exists public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint follows_no_self check (follower_id <> following_id)
);

create index if not exists follows_following_idx on public.follows (following_id);

-- --------------------------------------------------------------- bookmarks --
create table if not exists public.bookmarks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  video_id uuid not null references public.videos (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, video_id)
);

create index if not exists bookmarks_video_idx on public.bookmarks (video_id);

-- ------------------------------------------------------------- video views --
create table if not exists public.video_views (
  video_id uuid not null references public.videos (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (video_id, viewer_id)
);

-- ------------------------------------------------------------ notifications --
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete cascade,
  type text not null check (type in ('like', 'comment', 'follow', 'moderation')),
  video_id uuid references public.videos (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  body text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_recipient_idx
  on public.notifications (recipient_id, created_at desc);
create unique index if not exists notifications_like_uniq
  on public.notifications (actor_id, video_id) where type = 'like';
create unique index if not exists notifications_follow_uniq
  on public.notifications (actor_id, recipient_id) where type = 'follow';

-- ----------------------------------------------------------------- reports --
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('video', 'comment', 'user')),
  target_id uuid not null,
  reason text not null
    check (reason in ('spam', 'harassment', 'nudity', 'violence', 'misinformation', 'other')),
  details text,
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolved_by uuid references public.profiles (id) on delete set null,
  resolution_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint reports_details_length check (char_length(coalesce(details, '')) <= 1000)
);

create unique index if not exists reports_one_per_user
  on public.reports (reporter_id, target_type, target_id);
create index if not exists reports_status_idx on public.reports (status, created_at desc);
