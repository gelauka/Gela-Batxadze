import { VideoGrid } from "@/components/profile/video-grid";
import { requireUser } from "@/lib/auth";
import { getBookmarkedVideos } from "@/lib/data";
import { getDictionary } from "@/lib/i18n/server";
import { createSupabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function BookmarksPage() {
  const user = await requireUser();
  const supabase = await createSupabaseServer();
  const { t } = await getDictionary();

  const videos = await getBookmarkedVideos(supabase, user.id);

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 md:px-10 md:py-10">
      <header className="mb-8 space-y-1">
        <h1 className="text-[26px] font-semibold tracking-tightest">
          {t("bookmarks")}
        </h1>
        <p className="text-[13px] text-muted">
          {videos.length} {t("videos")}
        </p>
      </header>
      <VideoGrid videos={videos} />
    </div>
  );
}
