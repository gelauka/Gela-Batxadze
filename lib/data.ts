import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  AppNotification,
  Comment,
  Profile,
  Report,
  Video,
} from "@/lib/types";

const AUTHOR_EMBED =
  "author:profiles!author_id(id,username,display_name,avatar_path,is_verified,follower_count,role)";

type VideoRow = Omit<Video, "author" | "liked" | "bookmarked" | "following"> & {
  author: Profile | Profile[] | null;
};

function one<T>(value: T | T[] | null): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

/**
 * Adds the viewer-specific flags (liked / bookmarked / following) to a page of
 * videos. Only the viewer's own rows are readable under RLS, so these queries
 * never leak other people's activity.
 */
export async function decorateVideos(
  supabase: SupabaseClient,
  rows: VideoRow[],
  viewerId: string | null,
): Promise<Video[]> {
  const videos = rows.map((row) => ({
    ...row,
    author: one(row.author) as Profile | null,
    liked: false,
    bookmarked: false,
    following: false,
  }));

  if (!viewerId || videos.length === 0) return videos;

  const ids = videos.map((v) => v.id);
  const authorIds = Array.from(
    new Set(videos.map((v) => v.author_id).filter(Boolean)),
  );

  const [likes, bookmarks, follows] = await Promise.all([
    supabase.from("likes").select("video_id").in("video_id", ids),
    supabase.from("bookmarks").select("video_id").in("video_id", ids),
    authorIds.length
      ? supabase
          .from("follows")
          .select("following_id")
          .in("following_id", authorIds)
      : Promise.resolve({ data: [] as { following_id: string }[] }),
  ]);

  const likedSet = new Set(
    ((likes.data ?? []) as { video_id: string }[]).map((r) => r.video_id),
  );
  const bookmarkedSet = new Set(
    ((bookmarks.data ?? []) as { video_id: string }[]).map((r) => r.video_id),
  );
  const followingSet = new Set(
    ((follows.data ?? []) as { following_id: string }[]).map(
      (r) => r.following_id,
    ),
  );

  return videos.map((video) => ({
    ...video,
    liked: likedSet.has(video.id),
    bookmarked: bookmarkedSet.has(video.id),
    following: followingSet.has(video.author_id),
  }));
}

export async function getFeedPage(
  supabase: SupabaseClient,
  options: { scope?: "foryou" | "following"; offset?: number; limit?: number },
  viewerId: string | null,
): Promise<Video[]> {
  const { scope = "foryou", offset = 0, limit = 6 } = options;

  const { data, error } = await supabase.rpc("feed_page", {
    p_scope: scope,
    p_offset: offset,
    p_limit: limit,
  });

  if (error || !data) return [];

  const ids = (data as VideoRow[]).map((v) => v.id);
  if (ids.length === 0) return [];

  const { data: withAuthors } = await supabase
    .from("videos")
    .select(`*, ${AUTHOR_EMBED}`)
    .in("id", ids);

  const order = new Map(ids.map((id, index) => [id, index]));
  const sorted = ((withAuthors ?? []) as VideoRow[]).sort(
    (a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
  );

  return decorateVideos(supabase, sorted, viewerId);
}

export async function getVideoById(
  supabase: SupabaseClient,
  id: string,
  viewerId: string | null,
): Promise<Video | null> {
  const { data } = await supabase
    .from("videos")
    .select(`*, ${AUTHOR_EMBED}`)
    .eq("id", id)
    .maybeSingle();

  if (!data) return null;
  const [video] = await decorateVideos(
    supabase,
    [data as VideoRow],
    viewerId,
  );
  return video ?? null;
}

export async function getVideosByAuthor(
  supabase: SupabaseClient,
  authorId: string,
  viewerId: string | null,
  onlyPublished = true,
): Promise<Video[]> {
  let query = supabase
    .from("videos")
    .select(`*, ${AUTHOR_EMBED}`)
    .eq("author_id", authorId)
    .order("created_at", { ascending: false })
    .limit(60);

  if (onlyPublished) query = query.eq("status", "published");

  const { data } = await query;
  return decorateVideos(supabase, (data ?? []) as VideoRow[], viewerId);
}

export async function getBookmarkedVideos(
  supabase: SupabaseClient,
  viewerId: string,
): Promise<Video[]> {
  const { data: marks } = await supabase
    .from("bookmarks")
    .select("video_id, created_at")
    .eq("user_id", viewerId)
    .order("created_at", { ascending: false })
    .limit(60);

  const ids = (marks ?? []).map((m) => m.video_id);
  if (ids.length === 0) return [];

  const { data } = await supabase
    .from("videos")
    .select(`*, ${AUTHOR_EMBED}`)
    .in("id", ids);

  const order = new Map(ids.map((id, index) => [id, index]));
  const sorted = ((data ?? []) as VideoRow[]).sort(
    (a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
  );

  return decorateVideos(supabase, sorted, viewerId);
}

export async function getProfileByUsername(
  supabase: SupabaseClient,
  username: string,
): Promise<Profile | null> {
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .ilike("username", username)
    .maybeSingle();

  return (data as Profile) ?? null;
}

export async function getComments(
  supabase: SupabaseClient,
  videoId: string,
): Promise<Comment[]> {
  const { data } = await supabase
    .from("comments")
    .select(
      "id,video_id,author_id,parent_id,body,status,created_at,author:profiles!author_id(id,username,display_name,avatar_path,is_verified,role)",
    )
    .eq("video_id", videoId)
    .order("created_at", { ascending: true })
    .limit(200);

  return ((data ?? []) as unknown as Comment[]).map((row) => ({
    ...row,
    author: one(row.author) as Profile | null,
  }));
}

export async function getNotifications(
  supabase: SupabaseClient,
  viewerId: string,
  limit = 50,
): Promise<AppNotification[]> {
  const { data } = await supabase
    .from("notifications")
    .select(
      "id,recipient_id,actor_id,type,video_id,comment_id,body,read_at,created_at,actor:profiles!actor_id(id,username,display_name,avatar_path,is_verified)",
    )
    .eq("recipient_id", viewerId)
    .order("created_at", { ascending: false })
    .limit(limit);

  return ((data ?? []) as unknown as AppNotification[]).map((row) => ({
    ...row,
    actor: one(row.actor) as Profile | null,
  }));
}

export async function getUnreadNotificationCount(
  supabase: SupabaseClient,
  viewerId: string,
): Promise<number> {
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", viewerId)
    .is("read_at", null);

  return count ?? 0;
}

function sanitizeSearch(query: string) {
  return query.replace(/[,()%*\\]/g, " ").trim().slice(0, 60);
}

export async function searchPeople(
  supabase: SupabaseClient,
  query: string,
  limit = 12,
): Promise<Profile[]> {
  const term = sanitizeSearch(query);
  if (!term) return [];

  const { data } = await supabase
    .from("profiles")
    .select("*")
    .or(`username.ilike.%${term}%,display_name.ilike.%${term}%`)
    .eq("status", "active")
    .limit(limit);

  return (data ?? []) as Profile[];
}

export async function searchVideos(
  supabase: SupabaseClient,
  query: string,
  viewerId: string | null,
  limit = 18,
): Promise<Video[]> {
  const term = sanitizeSearch(query);
  if (!term) return [];

  const { data } = await supabase
    .from("videos")
    .select(`*, ${AUTHOR_EMBED}`)
    .eq("status", "published")
    .eq("visibility", "public")
    .ilike("caption", `%${term}%`)
    .order("published_at", { ascending: false })
    .limit(limit);

  return decorateVideos(supabase, (data ?? []) as VideoRow[], viewerId);
}

export async function getTrendingVideos(
  supabase: SupabaseClient,
  viewerId: string | null,
  limit = 12,
): Promise<Video[]> {
  const { data } = await supabase
    .from("videos")
    .select(`*, ${AUTHOR_EMBED}`)
    .eq("status", "published")
    .eq("visibility", "public")
    .order("like_count", { ascending: false })
    .order("published_at", { ascending: false })
    .limit(limit);

  return decorateVideos(supabase, (data ?? []) as VideoRow[], viewerId);
}

export async function getSuggestedProfiles(
  supabase: SupabaseClient,
  viewerId: string | null,
  limit = 6,
): Promise<Profile[]> {
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("status", "active")
    .neq("id", viewerId ?? "00000000-0000-0000-0000-000000000000")
    .order("follower_count", { ascending: false })
    .limit(limit);

  return (data ?? []) as Profile[];
}

export type AdminStats = {
  users: number;
  videos: number;
  likes: number;
  comments: number;
  openReports: number;
};

export async function getAdminStats(
  supabase: SupabaseClient,
): Promise<AdminStats> {
  const count = (table: string) =>
    supabase
      .from(table)
      .select("id", { count: "exact", head: true })
      .then((res) => res.count ?? 0);

  const [users, videos, likes, comments, openReports] = await Promise.all([
    count("profiles"),
    count("videos"),
    count("likes"),
    count("comments"),
    supabase
      .from("reports")
      .select("id", { count: "exact", head: true })
      .eq("status", "open")
      .then((res) => res.count ?? 0),
  ]);

  return { users, videos, likes, comments, openReports };
}

export async function getReports(
  supabase: SupabaseClient,
  status: "open" | "resolved" | "dismissed" = "open",
): Promise<Report[]> {
  const { data } = await supabase
    .from("reports")
    .select(
      "*,reporter:profiles!reporter_id(id,username,display_name,avatar_path,is_verified,role)",
    )
    .eq("status", status)
    .order("created_at", { ascending: false })
    .limit(60);

  const reports = ((data ?? []) as unknown as Report[]).map((row) => ({
    ...row,
    reporter: one(row.reporter) as Profile | null,
    video: null,
  }));

  const videoIds = reports
    .filter((r) => r.target_type === "video")
    .map((r) => r.target_id);

  if (videoIds.length > 0) {
    const { data: videos } = await supabase
      .from("videos")
      .select("id,caption,poster_path,status")
      .in("id", videoIds);

    const byId = new Map(
      (videos ?? []).map((v) => [
        v.id,
        v as Pick<Video, "id" | "caption" | "poster_path" | "status">,
      ]),
    );
    reports.forEach((report) => {
      if (report.target_type === "video") {
        report.video = byId.get(report.target_id) ?? null;
      }
    });
  }

  return reports;
}

export async function getAdminVideos(
  supabase: SupabaseClient,
  limit = 30,
): Promise<Video[]> {
  const { data } = await supabase
    .from("videos")
    .select(`*, ${AUTHOR_EMBED}`)
    .order("created_at", { ascending: false })
    .limit(limit);

  return decorateVideos(supabase, (data ?? []) as VideoRow[], null);
}

export async function getAdminUsers(
  supabase: SupabaseClient,
  query?: string,
  limit = 40,
): Promise<Profile[]> {
  let request = supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  const term = query ? sanitizeSearch(query) : "";
  if (term) {
    request = request.or(
      `username.ilike.%${term}%,display_name.ilike.%${term}%`,
    );
  }

  const { data } = await request;
  return (data ?? []) as Profile[];
}
