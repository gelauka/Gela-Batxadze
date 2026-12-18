import { NextResponse, type NextRequest } from "next/server";

import { apiContext } from "@/lib/api";
import { getFeedPage } from "@/lib/data";

export async function GET(request: NextRequest) {
  const { supabase, userId } = await apiContext();
  const url = new URL(request.url);

  const scope =
    url.searchParams.get("scope") === "following" ? "following" : "foryou";
  const offset = Math.max(Number(url.searchParams.get("offset") ?? 0) || 0, 0);

  if (scope === "following" && !userId) {
    return NextResponse.json({ videos: [] });
  }

  const videos = await getFeedPage(
    supabase,
    { scope, offset, limit: 5 },
    userId,
  );

  return NextResponse.json({ videos });
}
