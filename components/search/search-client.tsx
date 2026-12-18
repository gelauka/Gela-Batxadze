"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Search as SearchIcon } from "lucide-react";

import { FollowButton } from "@/components/social/follow-button";
import { Avatar } from "@/components/ui/avatar";
import { VideoGrid } from "@/components/profile/video-grid";
import { useI18n } from "@/lib/i18n/client";
import type { Profile, SessionUser, Video } from "@/lib/types";
import { cn, formatCount, posterUrl } from "@/lib/utils";

type Results = { people: Profile[]; videos: Video[] };

export function SearchClient({
  initialQuery,
  viewer,
  trending,
  followingIds,
}: {
  initialQuery: string;
  viewer: SessionUser | null;
  trending: Video[];
  followingIds: string[];
}) {
  const { t, locale } = useI18n();
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<Results>({ people: [], videos: [] });
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<"all" | "people" | "videos">("all");
  const following = new Set(followingIds);

  useEffect(() => {
    const term = query.trim();
    if (!term) {
      setResults({ people: [], videos: [] });
      setLoading(false);
      return;
    }
    setLoading(true);
    const handle = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(term)}`,
        );
        const data = (await response.json()) as Results;
        setResults({ people: data.people ?? [], videos: data.videos ?? [] });
      } catch {
        setResults({ people: [], videos: [] });
      } finally {
        setLoading(false);
      }
    }, 280);
    return () => clearTimeout(handle);
  }, [query]);

  const active = query.trim().length > 0;
  const total = results.people.length + results.videos.length;

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 md:px-10 md:py-10">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("searchPlaceholder")}
          autoFocus
          className="h-12 w-full rounded-full border border-line bg-white/[0.04] pl-11 pr-4 text-[14.5px] text-ink placeholder:text-muted/70 focus:border-white/20 focus:outline-none focus:ring-2 focus:ring-accent/20"
        />
        {active ? (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full px-2.5 py-1 text-[11.5px] text-muted hover:text-ink"
          >
            {t("clearSearch")}
          </button>
        ) : null}
      </div>

      {active ? (
        <div className="mt-5 flex items-center gap-1">
          {(
            [
              { key: "all", label: t("seeAll") },
              { key: "people", label: t("people") },
              { key: "videos", label: t("videosTab") },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-[12.5px] transition-colors",
                tab === item.key
                  ? "bg-white/[0.08] text-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              {item.label}
            </button>
          ))}
          <span className="ml-auto text-[12px] text-muted">
            {loading ? t("loading") : `${total} ${t("results")}`}
          </span>
        </div>
      ) : null}

      {!active ? (
        <section className="mt-8">
          <h2 className="mb-4 text-[13px] font-medium uppercase tracking-[0.16em] text-muted">
            {t("trending")}
          </h2>
          <VideoGrid videos={trending} />
        </section>
      ) : (
        <div className="mt-6 space-y-8">
          {(tab === "all" || tab === "people") && results.people.length > 0 ? (
            <section>
              <h2 className="mb-3 text-[13px] font-medium uppercase tracking-[0.16em] text-muted">
                {t("people")}
              </h2>
              <ul className="divide-y divide-line/60 overflow-hidden rounded-2xl border border-line bg-surface">
                {results.people.map((person) => (
                  <li
                    key={person.id}
                    className="flex items-center gap-3 px-4 py-3.5"
                  >
                    <Link
                      href={`/u/${person.username}`}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <Avatar profile={person} size="md" />
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-medium">
                          {person.display_name}
                        </p>
                        <p className="truncate text-[12px] text-muted">
                          @{person.username} ·{" "}
                          {formatCount(person.follower_count, locale)}{" "}
                          {t("followers")}
                        </p>
                      </div>
                    </Link>
                    {viewer && viewer.id !== person.id ? (
                      <FollowButton
                        username={person.username}
                        initialFollowing={following.has(person.id)}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {(tab === "all" || tab === "videos") && results.videos.length > 0 ? (
            <section>
              <h2 className="mb-3 text-[13px] font-medium uppercase tracking-[0.16em] text-muted">
                {t("videosTab")}
              </h2>
              <VideoGrid videos={results.videos} />
            </section>
          ) : null}

          {!loading && total === 0 ? (
            <p className="py-16 text-center text-[13.5px] text-muted">
              {t("noResults")} “{query.trim()}”
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

export function SearchThumb({ video }: { video: Video }) {
  const poster = posterUrl(video.poster_path);
  return poster ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={poster} alt="" className="h-full w-full object-cover" />
  ) : null;
}
