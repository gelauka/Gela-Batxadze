import { SearchClient } from "@/components/search/search-client";
import { getCurrentUser } from "@/lib/auth";
import { getTrendingVideos } from "@/lib/data";
import { createSupabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const viewer = await getCurrentUser();
  const supabase = await createSupabaseServer();

  const [trending, follows] = await Promise.all([
    getTrendingVideos(supabase, viewer?.id ?? null, 12),
    viewer
      ? supabase
          .from("follows")
          .select("following_id")
          .eq("follower_id", viewer.id)
      : Promise.resolve({ data: [] as { following_id: string }[] }),
  ]);

  return (
    <SearchClient
      initialQuery={q ?? ""}
      viewer={viewer}
      trending={trending}
      followingIds={((follows.data ?? []) as { following_id: string }[]).map(
        (row) => row.following_id,
      )}
    />
  );
}
