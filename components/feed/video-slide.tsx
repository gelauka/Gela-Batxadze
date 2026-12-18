"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  BadgeCheck,
  Bookmark,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Pause,
  Play,
  Share2,
  Volume2,
  VolumeX,
} from "lucide-react";

import { CommentsSheet } from "@/components/feed/comments-sheet";
import { ReportDialog } from "@/components/feed/report-dialog";
import { Avatar } from "@/components/ui/avatar";
import { useI18n } from "@/lib/i18n/client";
import type { SessionUser, Video } from "@/lib/types";
import { cn, formatCount, posterUrl, videoUrl } from "@/lib/utils";

export function VideoSlide({
  video,
  active,
  viewer,
}: {
  video: Video;
  active: boolean;
  viewer: SessionUser | null;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const viewSent = useRef(false);

  const [liked, setLiked] = useState(video.liked ?? false);
  const [likeCount, setLikeCount] = useState(video.like_count);
  const [bookmarked, setBookmarked] = useState(video.bookmarked ?? false);
  const [following, setFollowing] = useState(video.following ?? false);
  const [commentCount, setCommentCount] = useState(video.comment_count);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const author = video.author;
  const isOwn = viewer?.id === author?.id;

  // Play only the slide in view.
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (active) {
      el.play().catch(() => undefined);
    } else {
      el.pause();
      el.currentTime = 0;
    }
  }, [active]);

  // Count one view per session, once the slide is actually on screen.
  useEffect(() => {
    if (!active || !viewer || viewSent.current) return;
    viewSent.current = true;
    fetch(`/api/videos/${video.id}/view`, { method: "POST" }).catch(
      () => undefined,
    );
  }, [active, viewer, video.id]);

  const togglePlay = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => undefined);
    } else {
      el.pause();
    }
  }, []);

  const requireLogin = () => {
    router.push("/login");
  };

  async function toggleLike() {
    if (!viewer) return requireLogin();
    const next = !liked;
    setLiked(next);
    setLikeCount((count) => Math.max(0, count + (next ? 1 : -1)));
    const response = await fetch(`/api/videos/${video.id}/like`, {
      method: "POST",
    });
    if (!response.ok) {
      setLiked(!next);
      setLikeCount((count) => Math.max(0, count + (next ? -1 : 1)));
      return;
    }
    const data = (await response.json()) as { liked: boolean; count: number };
    setLiked(data.liked);
    setLikeCount(data.count);
  }

  async function toggleBookmark() {
    if (!viewer) return requireLogin();
    const next = !bookmarked;
    setBookmarked(next);
    const response = await fetch(`/api/videos/${video.id}/bookmark`, {
      method: "POST",
    });
    if (!response.ok) {
      setBookmarked(!next);
      return;
    }
    const data = (await response.json()) as { bookmarked: boolean };
    setBookmarked(data.bookmarked);
  }

  async function toggleFollow() {
    if (!viewer) return requireLogin();
    if (!author) return;
    const next = !following;
    setFollowing(next);
    const response = await fetch(`/api/users/${author.username}/follow`, {
      method: "POST",
    });
    if (!response.ok) {
      setFollowing(!next);
    }
  }

  async function share() {
    const url = `${window.location.origin}/v/${video.id}`;
    const payload = {
      title: "Studio",
      text: video.caption.slice(0, 120),
      url,
    };
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share(payload);
        return;
      } catch {
        // fall through to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setMenuOpen(false);
    } catch {
      // ignore
    }
  }

  return (
    <section
      className="snap-item relative flex h-full w-full items-center justify-center bg-black"
      aria-label={video.caption || "Video"}
    >
      <div className="relative h-full w-full max-w-[480px] md:py-3">
        <div className="relative h-full w-full overflow-hidden bg-black md:rounded-2xl md:hairline">
          <video
            ref={videoRef}
            className="h-full w-full object-cover"
            src={videoUrl(video.video_path)}
            poster={posterUrl(video.poster_path) ?? undefined}
            loop
            playsInline
            muted={muted}
            preload="metadata"
            onClick={togglePlay}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(event) => {
              const el = event.currentTarget;
              if (el.duration > 0) setProgress(el.currentTime / el.duration);
            }}
          />

          <div className="feed-gradient pointer-events-none absolute inset-x-0 bottom-0 h-2/3" />
          <div className="feed-gradient-top pointer-events-none absolute inset-x-0 top-0 h-28" />

          {!playing && active ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/40 backdrop-blur-sm">
                <Play className="h-7 w-7 translate-x-[2px] fill-white/90 text-white/90" />
              </span>
            </div>
          ) : null}

          <div className="absolute right-3 top-3 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMuted((value) => !value)}
              aria-label={t("tapForSound")}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white/90 backdrop-blur-sm transition-colors hover:bg-black/55"
            >
              {muted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((value) => !value)}
              aria-label={t("more")}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white/90 backdrop-blur-sm transition-colors hover:bg-black/55"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </div>

          {menuOpen ? (
            <div className="absolute right-3 top-14 z-20 w-44 overflow-hidden rounded-xl border border-line bg-surface/95 py-1 text-[13px] shadow-xl backdrop-blur">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void share();
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-ink hover:bg-white/[0.06]"
              >
                <Share2 className="h-4 w-4" /> {t("share")}
              </button>
              {!isOwn ? (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    if (!viewer) return requireLogin();
                    setReportOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-ink hover:bg-white/[0.06]"
                >
                  <MoreHorizontal className="h-4 w-4" /> {t("reportVideo")}
                </button>
              ) : null}
              {isOwn ? (
                <Link
                  href={`/v/${video.id}`}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-ink hover:bg-white/[0.06]"
                >
                  {t("editCaption")}
                </Link>
              ) : null}
            </div>
          ) : null}

          {/* author + caption */}
          <div className="absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-3 p-4">
            <div className="min-w-0 flex-1 space-y-2 pb-1">
              <div className="flex items-center gap-2">
                <Link
                  href={author ? `/u/${author.username}` : "#"}
                  className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-white drop-shadow"
                >
                  <Avatar profile={author} size="sm" ring />
                  <span className="truncate">
                    @{author?.username ?? "unknown"}
                  </span>
                  {author?.is_verified ? (
                    <BadgeCheck className="h-4 w-4 text-white/90" />
                  ) : null}
                </Link>
                {!isOwn && author ? (
                  <button
                    type="button"
                    onClick={toggleFollow}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                      following
                        ? "border-white/25 text-white/70 hover:border-white/40"
                        : "border-white/70 text-white hover:bg-white/10",
                    )}
                  >
                    {following ? t("following") : t("follow")}
                  </button>
                ) : null}
              </div>

              {video.caption ? (
                <button
                  type="button"
                  onClick={() => setExpanded((value) => !value)}
                  className={cn(
                    "block max-w-full text-left text-[13.5px] leading-snug text-white/90 drop-shadow",
                    !expanded && "line-clamp-2",
                  )}
                >
                  {video.caption}
                </button>
              ) : null}

              <p className="text-[11px] text-white/55">
                {formatCount(video.view_count, locale)} {t("views")}
              </p>
            </div>

            {/* action rail */}
            <div className="flex flex-col items-center gap-4 pb-1">
              <RailButton
                label={t("like")}
                count={likeCount}
                active={liked}
                onClick={toggleLike}
                activeClass="text-accent"
              >
                <Heart
                  className={cn("h-[22px] w-[22px]", liked && "fill-accent")}
                  strokeWidth={1.9}
                />
              </RailButton>

              <RailButton
                label={t("comments")}
                count={commentCount}
                onClick={() => setCommentsOpen(true)}
              >
                <MessageCircle className="h-[22px] w-[22px]" strokeWidth={1.9} />
              </RailButton>

              <RailButton
                label={t("bookmarks")}
                active={bookmarked}
                onClick={toggleBookmark}
                activeClass="text-white"
              >
                <Bookmark
                  className={cn("h-[22px] w-[22px]", bookmarked && "fill-white")}
                  strokeWidth={1.9}
                />
              </RailButton>

              <RailButton label={t("share")} onClick={() => void share()}>
                <Share2 className="h-[21px] w-[21px]" strokeWidth={1.9} />
              </RailButton>
            </div>
          </div>

          {/* progress */}
          <div className="absolute inset-x-0 bottom-0 h-[2px] bg-white/10">
            <div
              className="h-full bg-white/70 transition-[width] duration-150 ease-linear"
              style={{ width: `${Math.min(progress * 100, 100)}%` }}
            />
          </div>

          {!playing && !active ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Pause className="h-8 w-8 text-white/40" />
            </div>
          ) : null}
        </div>
      </div>

      <CommentsSheet
        open={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        videoId={video.id}
        viewer={viewer}
        onCountChange={setCommentCount}
      />

      {author ? (
        <ReportDialog
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          targetType="video"
          targetId={video.id}
          targetLabel={`@${author.username}`}
        />
      ) : null}
    </section>
  );
}

function RailButton({
  label,
  count,
  active,
  activeClass,
  onClick,
  children,
}: {
  label: string;
  count?: number;
  active?: boolean;
  activeClass?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      className="group flex flex-col items-center gap-1 text-white/90 transition-transform active:scale-90"
    >
      <span
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-full bg-black/30 backdrop-blur-sm transition-colors group-hover:bg-black/50",
          active && activeClass,
        )}
      >
        {children}
      </span>
      {typeof count === "number" ? (
        <span className="text-[11px] font-medium tabular-nums text-white/85">
          {count > 0 ? formatCount(count) : ""}
        </span>
      ) : null}
    </button>
  );
}
