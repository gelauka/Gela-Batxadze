import Link from "next/link";

import { VideoGrid } from "@/components/profile/video-grid";
import { Avatar } from "@/components/ui/avatar";
import { getCurrentUser } from "@/lib/auth";
import { getSuggestedProfiles, getTrendingVideos } from "@/lib/data";
import { getDictionary } from "@/lib/i18n/server";
import { createSupabaseServer } from "@/lib/supabase/server";
import { formatCount } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ExplorePage() {
  const viewer = await getCurrentUser();
  const supabase = await createSupabaseServer();
  const { t, locale } = await getDictionary();

  const [videos, people] = await Promise.all([
    getTrendingVideos(supabase, viewer?.id ?? null, 24),
    getSuggestedProfiles(supabase, viewer?.id ?? null, 8),
  ]);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 md:px-10 md:py-10">
      <header className="mb-8 space-y-1">
        <h1 className="text-[26px] font-semibold tracking-tightest">
          {t("explore")}
        </h1>
        <p className="text-[13px] text-muted">{t("trending")}</p>
      </header>

      <section className="mb-10">
        <VideoGrid videos={videos} />
      </section>

      {people.length > 0 ? (
        <section>
          <h2 className="mb-4 text-[13px] font-medium uppercase tracking-[0.16em] text-muted">
            {t("people")}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {people.map((person) => (
              <Link
                key={person.id}
                href={`/u/${person.username}`}
                className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 transition-colors hover:bg-white/[0.03]"
              >
                <Avatar profile={person} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-medium">
                    {person.display_name}
                  </p>
                  <p className="truncate text-[12px] text-muted">
                    {formatCount(person.follower_count, locale)}{" "}
                    {t("followers")}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
