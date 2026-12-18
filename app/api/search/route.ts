import { NextResponse, type NextRequest } from "next/server";

import { apiContext } from "@/lib/api";
import { searchPeople, searchVideos } from "@/lib/data";

export async function GET(request: NextRequest) {
  const { supabase, userId } = await apiContext();
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";

  if (query.length < 1) {
    return NextResponse.json({ people: [], videos: [] });
  }

  const [people, videos] = await Promise.all([
    searchPeople(supabase, query, 8),
    searchVideos(supabase, query, userId, 12),
  ]);

  return NextResponse.json({ people, videos });
}
