import { NextResponse, type NextRequest } from "next/server";

import { apiContext } from "@/lib/api";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { supabase, userId } = await apiContext();

  if (!userId) return NextResponse.json({ counted: false });

  const { error } = await supabase.from("video_views").upsert(
    { video_id: id, viewer_id: userId },
    { onConflict: "video_id,viewer_id", ignoreDuplicates: true },
  );

  return NextResponse.json({ counted: !error });
}
