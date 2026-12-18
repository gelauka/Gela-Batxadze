"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { VideoSlide } from "@/components/feed/video-slide";
import { useI18n } from "@/lib/i18n/client";
import type { SessionUser, Video } from "@/lib/types";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 5;

export function VideoFeed({
  initialVideos,
  viewer,
}: {
  initialVideos: Video[];
  viewer: SessionUser | null;
}) {
  const { t } = useI18n();
  const [scope, setScope] = useState<"foryou" | "following">("foryou");
  const [videos, setVideos] = useState<Video[]>(initialVideos);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [exhausted, setExhausted] = useState(
    initialVideos.length < PAGE_SIZE,
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const inFlight = useRef(false);

  const loadMore = useCallback(async () => {
    if (inFlight.current || exhausted) return;
    inFlight.current = true;
    setLoading(true);
    try {
      const response = await fetch(
        `/api/feed?scope=${scope}&offset=${videos.length}`,
      );
      const data = (await response.json()) as { videos?: Video[] };
      const next = data.videos ?? [];
      setVideos((current) => {
        const seen = new Set(current.map((video) => video.id));
        return [...current, ...next.filter((video) => !seen.has(video.id))];
      });
      if (next.length < PAGE_SIZE) setExhausted(true);
    } catch {
      setExhausted(true);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [exhausted, scope, videos.length]);

  useEffect(() => {
    const node = sentinelRef.current;
    const root = containerRef.current;
    if (!node || !root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { root, rootMargin: "400px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [loadMore]);

  // Track which slide is in view so only that one plays.
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const height = root.clientHeight || 1;
        const index = Math.round(root.scrollTop / height);
        setActiveIndex((current) => (current === index ? current : index));
      });
    };
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      root.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  async function changeScope(next: "foryou" | "following") {
    if (next === scope) return;
    setScope(next);
    setVideos([]);
    setActiveIndex(0);
    setExhausted(false);
    setLoading(true);
    containerRef.current?.scrollTo({ top: 0 });
    try {
      const response = await fetch(`/api/feed?scope=${next}&offset=0`);
      const data = (await response.json()) as { videos?: Video[] };
      const nextVideos = data.videos ?? [];
      setVideos(nextVideos);
      setExhausted(nextVideos.length < PAGE_SIZE);
    } catch {
      setExhausted(true);
    } finally {
      setLoading(false);
    }
  }

  const empty = videos.length === 0 && !loading;

  return (
    <div className="relative h-[calc(100dvh-68px)] overflow-hidden bg-black md:h-[100dvh]">
      <div
        ref={containerRef}
        className="snap-feed no-scrollbar h-full overflow-y-scroll"
      >
        {videos.map((video, index) => (
          <div key={video.id} className="snap-item h-full w-full">
            <VideoSlide
              video={video}
              active={index === activeIndex}
              viewer={viewer}
            />
          </div>
        ))}

        {loading ? (
          <div className="snap-item flex h-full w-full items-center justify-center">
            <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-white/80" />
          </div>
        ) : null}

        {empty ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-4 px-8 text-center">
            <div className="space-y-2">
              <p className="text-[17px] font-medium tracking-tight text-ink">
                {scope === "following" ? t("emptyFollowing") : t("emptyFeed")}
              </p>
              <p className="text-[13.5px] leading-relaxed text-muted">
                {scope === "following"
                  ? t("emptyFollowingHint")
                  : t("emptyFeedHint")}
              </p>
            </div>
            <Link
              href={scope === "following" ? "/explore" : "/upload"}
              className="rounded-full bg-ink px-5 py-2.5 text-[13px] font-medium text-canvas"
            >
              {scope === "following" ? t("explore") : t("upload")}
            </Link>
          </div>
        ) : null}

        <div ref={sentinelRef} className="h-px w-full" />
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center pt-4">
        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/10 bg-black/35 p-1 backdrop-blur-md">
          {(
            [
              { key: "foryou", label: t("forYou") },
              { key: "following", label: t("followingTab") },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => void changeScope(tab.key)}
              className={cn(
                "rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-colors",
                scope === tab.key
                  ? "bg-white text-canvas"
                  : "text-white/70 hover:text-white",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
