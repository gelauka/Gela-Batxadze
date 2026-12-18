import Link from "next/link";
import { Eye, Lock } from "lucide-react";

import { getDictionary } from "@/lib/i18n/server";
import type { Video } from "@/lib/types";
import { formatCount, posterUrl } from "@/lib/utils";

export async function VideoGrid({
  videos,
  showStatus = false,
}: {
  videos: Video[];
  showStatus?: boolean;
}) {
  const { locale, t } = await getDictionary();

  if (videos.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line px-6 py-16 text-center">
        <p className="text-[15px] font-medium text-ink">{t("noVideosYet")}</p>
        <p className="mt-1 text-[13px] text-muted">{t("noVideosYetHint")}</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {videos.map((video) => {
        const poster = posterUrl(video.poster_path);
        return (
          <Link
            key={video.id}
            href={`/v/${video.id}`}
            className="group relative aspect-[9/14] overflow-hidden rounded-xl border border-line bg-raised"
          >
            {poster ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={poster}
                alt={video.caption || "Video"}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-raised to-canvas text-muted">
                <Eye className="h-5 w-5" />
              </div>
            )}

            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/80 to-transparent px-2.5 pb-2 pt-8 text-[11px] text-white/85">
              <span className="inline-flex items-center gap-1">
                <Eye className="h-3 w-3" />
                {formatCount(video.view_count, locale)}
              </span>
              {video.visibility === "private" ? (
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3 w-3" />
                </span>
              ) : null}
            </div>

            {showStatus && video.status !== "published" ? (
              <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] text-white/80 backdrop-blur">
                {video.status}
              </span>
            ) : null}
          </Link>
        );
      })}
    </div>
  );
}
