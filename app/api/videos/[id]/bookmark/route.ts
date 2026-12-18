import { NextResponse, type NextRequest } from "next/server";

import { apiContext, isActive, jsonError } from "@/lib/api";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { supabase, userId, profile } = await apiContext();

  if (!userId) return jsonError("unauthorized", 401);
  if (!isActive(profile)) return jsonError("forbidden", 403);

  const { data: existing } = await supabase
    .from("bookmarks")
    .select("video_id")
    .eq("user_id", userId)
    .eq("video_id", id)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("bookmarks")
      .delete()
      .eq("user_id", userId)
      .eq("video_id", id);
    if (error) return jsonError(error.message, 400);
  } else {
    const { error } = await supabase
      .from("bookmarks")
      .insert({ user_id: userId, video_id: id });
    if (error) return jsonError(error.message, 400);
  }

  const { data: video } = await supabase
    .from("videos")
    .select("bookmark_count")
    .eq("id", id)
    .maybeSingle();

  return NextResponse.json({
    bookmarked: !existing,
    count: video?.bookmark_count ?? 0,
  });
}
