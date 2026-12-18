export type Locale = "en" | "ka" | "ru";

export type Profile = {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_path: string | null;
  website: string | null;
  locale: Locale;
  role: "user" | "moderator" | "admin";
  status: "active" | "suspended";
  is_verified: boolean;
  autoplay: boolean;
  notify_likes: boolean;
  notify_comments: boolean;
  notify_follows: boolean;
  follower_count: number;
  following_count: number;
  video_count: number;
  created_at: string;
  updated_at: string;
};

export type Video = {
  id: string;
  author_id: string;
  caption: string;
  video_path: string;
  poster_path: string | null;
  duration_seconds: number;
  width: number | null;
  height: number | null;
  size_bytes: number | null;
  status: "processing" | "published" | "rejected" | "removed";
  visibility: "public" | "private";
  view_count: number;
  like_count: number;
  comment_count: number;
  bookmark_count: number;
  share_count: number;
  moderation_reason: string | null;
  created_at: string;
  published_at: string | null;
  author: Profile | null;
  liked?: boolean;
  bookmarked?: boolean;
  following?: boolean;
};

export type Comment = {
  id: string;
  video_id: string;
  author_id: string;
  parent_id: string | null;
  body: string;
  status: "visible" | "hidden" | "removed";
  created_at: string;
  author: Profile | null;
};

export type AppNotification = {
  id: string;
  recipient_id: string;
  actor_id: string | null;
  type: "like" | "comment" | "follow" | "moderation";
  video_id: string | null;
  comment_id: string | null;
  body: string | null;
  read_at: string | null;
  created_at: string;
  actor: Profile | null;
};

export type Report = {
  id: string;
  reporter_id: string;
  target_type: "video" | "comment" | "user";
  target_id: string;
  reason: string;
  details: string | null;
  status: "open" | "resolved" | "dismissed";
  resolved_by: string | null;
  resolution_note: string | null;
  created_at: string;
  resolved_at: string | null;
  reporter: Profile | null;
  video: Pick<Video, "id" | "caption" | "poster_path" | "status"> | null;
};

export type SessionUser = {
  id: string;
  email: string;
  profile: Profile;
};
