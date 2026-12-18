import { VideoFeed } from "@/components/feed/video-feed";
import { getCurrentUser } from "@/lib/auth";
import { getFeedPage } from "@/lib/data";
import { createSupabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  const supabase = await createSupabaseServer();

  const videos = await getFeedPage(
    supabase,
    { scope: "foryou", offset: 0, limit: 5 },
    user?.id ?? null,
  );

  return <VideoFeed initialVideos={videos} viewer={user} />;
}
