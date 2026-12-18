import { NextResponse, type NextRequest } from "next/server";

import { apiContext, isActive, jsonError } from "@/lib/api";
import { getComments } from "@/lib/data";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { supabase } = await apiContext();
  const comments = await getComments(supabase, id);
  return NextResponse.json({ comments });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { supabase, userId, profile } = await apiContext();

  if (!userId) return jsonError("unauthorized", 401);
  if (!isActive(profile)) return jsonError("forbidden", 403);

  const payload = (await request.json().catch(() => null)) as {
    body?: string;
    parent_id?: string | null;
  } | null;

  const body = (payload?.body ?? "").trim();
  if (!body) return jsonError("required", 400);
  if (body.length > 1000) return jsonError("tooLong", 400);

  const { data, error } = await supabase
    .from("comments")
    .insert({
      video_id: id,
      author_id: userId,
      parent_id: payload?.parent_id ?? null,
      body,
    })
    .select(
      "id,video_id,author_id,parent_id,body,status,created_at,author:profiles!author_id(id,username,display_name,avatar_path,is_verified,role)",
    )
    .single();

  if (error) return jsonError(error.message, 400);

  return NextResponse.json({ comment: data });
}
