import { NextResponse, type NextRequest } from "next/server";

import { apiContext, isActive, jsonError } from "@/lib/api";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ username: string }> },
) {
  const { username } = await params;
  const { supabase, userId, profile } = await apiContext();

  if (!userId) return jsonError("unauthorized", 401);
  if (!isActive(profile)) return jsonError("forbidden", 403);

  const { data: target } = await supabase
    .from("profiles")
    .select("id,username")
    .ilike("username", username)
    .maybeSingle();

  if (!target) return jsonError("notFound", 404);
  if (target.id === userId) return jsonError("forbidden", 400);

  const { data: existing } = await supabase
    .from("follows")
    .select("following_id")
    .eq("follower_id", userId)
    .eq("following_id", target.id)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("follows")
      .delete()
      .eq("follower_id", userId)
      .eq("following_id", target.id);
    if (error) return jsonError(error.message, 400);
  } else {
    const { error } = await supabase
      .from("follows")
      .insert({ follower_id: userId, following_id: target.id });
    if (error) return jsonError(error.message, 400);
  }

  const { data: updated } = await supabase
    .from("profiles")
    .select("follower_count")
    .eq("id", target.id)
    .maybeSingle();

  return NextResponse.json({
    following: !existing,
    followers: updated?.follower_count ?? 0,
  });
}
