"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  Bookmark,
  Heart,
  MoreHorizontal,
  Send,
  Share2,
  Trash2,
} from "lucide-react";

import { ReportDialog } from "@/components/feed/report-dialog";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import {
  deleteVideoAction,
  updateCaptionAction,
  type ActionState,
} from "@/lib/actions/social";
import { useI18n } from "@/lib/i18n/client";
import type { Comment, SessionUser, Video } from "@/lib/types";
import {
  cn,
  formatCount,
  posterUrl,
  timeAgo,
  videoUrl,
} from "@/lib/utils";

export function VideoDetail({
  video,
  initialComments,
  viewer,
}: {
  video: Video;
  initialComments: Comment[];
  viewer: SessionUser | null;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();

  const [liked, setLiked] = useState(video.liked ?? false);
  const [likeCount, setLikeCount] = useState(video.like_count);
  const [bookmarked, setBookmarked] = useState(video.bookmarked ?? false);
  const [following, setFollowing] = useState(video.following ?? false);
  const [comments, setComments] = useState(initialComments);
  const [value, setValue] = useState("");
  const [sending, setSending] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const viewSent = useRef(false);

  const [captionState, captionAction, captionPending] = useActionState<
    ActionState,
    FormData
  >(updateCaptionAction, null);

  const author = video.author;
  const isOwn = viewer?.id === author?.id;
  const staff =
    viewer?.profile.role === "admin" || viewer?.profile.role === "moderator";

  useEffect(() => {
    if (!viewer || viewSent.current) return;
    viewSent.current = true;
    fetch(`/api/videos/${video.id}/view`, { method: "POST" }).catch(
      () => undefined,
    );
  }, [viewer, video.id]);

  useEffect(() => {
    if (captionState?.ok) {
      setEditing(false);
      router.refresh();
    }
  }, [captionState, router]);

  async function toggleLike() {
    if (!viewer) return router.push("/login");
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
    if (!viewer) return router.push("/login");
    const next = !bookmarked;
    setBookmarked(next);
    const response = await fetch(`/api/videos/${video.id}/bookmark`, {
      method: "POST",
    });
    if (!response.ok) setBookmarked(!next);
  }

  async function toggleFollow() {
    if (!viewer) return router.push("/login");
    if (!author) return;
    const next = !following;
    setFollowing(next);
    const response = await fetch(`/api/users/${author.username}/follow`, {
      method: "POST",
    });
    if (!response.ok) setFollowing(!next);
  }

  async function share() {
    const url = `${window.location.origin}/v/${video.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Studio", url });
        return;
      } catch {
        // fall through
      }
    }
    await navigator.clipboard.writeText(url).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function submitComment(event: React.FormEvent) {
    event.preventDefault();
    const body = value.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const response = await fetch(`/api/videos/${video.id}/comments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (response.ok) {
        const data = (await response.json()) as { comment: Comment };
        setComments((current) => [...current, data.comment]);
        setValue("");
      }
    } finally {
      setSending(false);
    }
  }

  async function removeComment(id: string) {
    const response = await fetch(`/api/comments/${id}`, { method: "DELETE" });
    if (response.ok) {
      setComments((current) => current.filter((item) => item.id !== id));
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:px-8">
      <div className="min-w-0 space-y-4">
        <div className="overflow-hidden rounded-2xl border border-line bg-black">
          <video
            src={videoUrl(video.video_path)}
            poster={posterUrl(video.poster_path) ?? undefined}
            controls
            playsInline
            loop
            className="mx-auto max-h-[78dvh] w-full object-contain"
          />
        </div>

        <div className="space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <Link href={author ? `/u/${author.username}` : "#"}>
                <Avatar profile={author} size="md" />
              </Link>
              <div className="min-w-0">
                <Link
                  href={author ? `/u/${author.username}` : "#"}
                  className="flex items-center gap-1.5 text-[15px] font-medium leading-tight hover:underline"
                >
                  <span className="truncate">{author?.display_name}</span>
                  {author?.is_verified ? (
                    <BadgeCheck className="h-4 w-4 text-accent" />
                  ) : null}
                </Link>
                <p className="truncate text-[12px] text-muted">
                  @{author?.username} · {timeAgo(video.created_at, locale)}
                </p>
              </div>
            </div>

            {!isOwn && author ? (
              <Button
                variant={following ? "secondary" : "primary"}
                size="sm"
                onClick={toggleFollow}
              >
                {following ? t("following") : t("follow")}
              </Button>
            ) : null}
          </div>

          {editing ? (
            <form action={captionAction} className="space-y-2">
              <input type="hidden" name="video_id" value={video.id} />
              <Textarea
                name="caption"
                defaultValue={video.caption}
                maxLength={2200}
                className="min-h-20"
              />
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={captionPending}>
                  {t("save")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditing(false)}
                >
                  {t("cancel")}
                </Button>
              </div>
            </form>
          ) : video.caption ? (
            <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-ink/85">
              {video.caption}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <ActionPill
              active={liked}
              activeClass="text-accent border-accent/40 bg-accent/10"
              onClick={toggleLike}
              icon={
                <Heart
                  className={cn("h-4 w-4", liked && "fill-accent text-accent")}
                />
              }
              label={formatCount(likeCount, locale)}
            />
            <ActionPill
              active={bookmarked}
              onClick={toggleBookmark}
              icon={
                <Bookmark className={cn("h-4 w-4", bookmarked && "fill-ink")} />
              }
              label={t("bookmarks")}
            />
            <ActionPill
              onClick={() => void share()}
              icon={<Share2 className="h-4 w-4" />}
              label={copied ? t("linkCopied") : t("share")}
            />
            {!isOwn ? (
              <ActionPill
                onClick={() =>
                  viewer ? setReportOpen(true) : router.push("/login")
                }
                icon={<MoreHorizontal className="h-4 w-4" />}
                label={t("reportVideo")}
              />
            ) : null}
            {isOwn || staff ? (
              <form
                action={deleteVideoAction}
                onSubmit={(event) => {
                  if (!window.confirm(t("confirmDeleteVideo"))) {
                    event.preventDefault();
                  }
                }}
              >
                <input type="hidden" name="video_id" value={video.id} />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-2 text-[12.5px] text-red-300 transition-colors hover:border-red-500/40 hover:bg-red-500/10"
                >
                  <Trash2 className="h-4 w-4" /> {t("deleteVideo")}
                </button>
              </form>
            ) : null}
            {isOwn ? (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-2 text-[12.5px] text-muted transition-colors hover:bg-white/[0.05] hover:text-ink"
              >
                {t("editCaption")}
              </button>
            ) : null}
          </div>

          <p className="text-[12px] text-muted">
            {formatCount(video.view_count, locale)} {t("views")} ·{" "}
            {formatCount(video.comment_count, locale)} {t("comments")}
          </p>
        </div>
      </div>

      <aside className="flex min-h-[420px] flex-col overflow-hidden rounded-2xl border border-line bg-surface lg:sticky lg:top-4 lg:h-[calc(100dvh-32px)]">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-[14px] font-medium">{t("comments")}</h2>
        </div>

        <div className="min-h-0 flex-1 divide-y divide-line/60 overflow-y-auto">
          {comments.length === 0 ? (
            <p className="px-5 py-10 text-center text-[13px] text-muted">
              {t("noComments")}
            </p>
          ) : (
            comments.map((comment) => (
              <div key={comment.id} className="flex gap-3 px-5 py-3.5">
                <Avatar profile={comment.author} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="truncate text-[13px] font-medium">
                      {comment.author?.display_name}
                    </span>
                    <span className="text-[11px] text-muted">
                      {timeAgo(comment.created_at, locale)}
                    </span>
                  </div>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-ink/85">
                    {comment.body}
                  </p>
                </div>
                {viewer && (comment.author_id === viewer.id || staff) ? (
                  <button
                    type="button"
                    onClick={() => void removeComment(comment.id)}
                    aria-label={t("deleteComment")}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted/60 transition-colors hover:bg-white/[0.06] hover:text-ink"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            ))
          )}
        </div>

        <div className="border-t border-line p-4">
          {viewer ? (
            <form onSubmit={submitComment} className="flex items-end gap-2">
              <Avatar profile={viewer.profile} size="sm" />
              <input
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder={t("commentPlaceholder")}
                maxLength={1000}
                className="h-10 flex-1 rounded-full border border-line bg-white/[0.04] px-4 text-[13.5px] text-ink placeholder:text-muted/70 focus:border-white/20 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!value.trim() || sending}
                aria-label={t("send")}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-ink text-canvas disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <Link
              href="/login"
              className="flex h-10 items-center justify-center rounded-full border border-line text-[13px] text-ink transition-colors hover:bg-white/[0.05]"
            >
              {t("signInToComment")}
            </Link>
          )}
        </div>
      </aside>

      {author ? (
        <ReportDialog
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          targetType="video"
          targetId={video.id}
          targetLabel={`@${author.username}`}
        />
      ) : null}
    </div>
  );
}

function ActionPill({
  icon,
  label,
  onClick,
  active,
  activeClass,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
  activeClass?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-2 text-[12.5px] text-muted transition-colors hover:bg-white/[0.05] hover:text-ink",
        active && (activeClass ?? "text-ink"),
      )}
    >
      {icon}
      {label}
    </button>
  );
}
