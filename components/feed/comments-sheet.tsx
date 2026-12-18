"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Send, Trash2 } from "lucide-react";

import { Avatar } from "@/components/ui/avatar";
import { Sheet } from "@/components/ui/sheet";
import { useI18n } from "@/lib/i18n/client";
import type { Comment, SessionUser } from "@/lib/types";
import { cn, timeAgo } from "@/lib/utils";

export function CommentsSheet({
  open,
  onClose,
  videoId,
  viewer,
  onCountChange,
}: {
  open: boolean;
  onClose: () => void;
  videoId: string;
  viewer: SessionUser | null;
  onCountChange?: (count: number) => void;
}) {
  const { t, locale } = useI18n();
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(false);
  const [value, setValue] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/videos/${videoId}/comments`)
      .then((response) => response.json())
      .then((data: { comments?: Comment[] }) => {
        if (cancelled) return;
        setComments(data.comments ?? []);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, videoId]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const body = value.trim();
    if (!body || sending) return;

    setSending(true);
    setError(null);
    try {
      const response = await fetch(`/api/videos/${videoId}/comments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (!response.ok) {
        setError(t("genericError"));
        return;
      }
      const data = (await response.json()) as { comment: Comment };
      setComments((current) => [...current, data.comment]);
      setValue("");
      onCountChange?.(comments.length + 1);
    } catch {
      setError(t("genericError"));
    } finally {
      setSending(false);
    }
  }

  async function remove(id: string) {
    const response = await fetch(`/api/comments/${id}`, { method: "DELETE" });
    if (!response.ok) return;
    setComments((current) => current.filter((item) => item.id !== id));
    onCountChange?.(Math.max(0, comments.length - 1));
  }

  const staff =
    viewer?.profile.role === "admin" || viewer?.profile.role === "moderator";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`${t("comments")}${comments.length ? ` · ${comments.length}` : ""}`}
      labelledBy="comments-title"
      footer={
        viewer ? (
          <form onSubmit={submit} className="flex items-end gap-2">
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
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-canvas transition-opacity disabled:opacity-40"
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
        )
      }
    >
      <div className="divide-y divide-line/60">
        {loading ? (
          <p className="px-5 py-8 text-center text-[13px] text-muted">
            {t("loading")}
          </p>
        ) : comments.length === 0 ? (
          <p className="px-5 py-10 text-center text-[13px] text-muted">
            {t("noComments")}
          </p>
        ) : (
          comments.map((comment) => (
            <div key={comment.id} className="flex gap-3 px-5 py-3.5">
              <Link
                href={
                  comment.author ? `/u/${comment.author.username}` : "/explore"
                }
                className="shrink-0"
              >
                <Avatar profile={comment.author} size="sm" />
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="truncate text-[13px] font-medium">
                    {comment.author?.display_name ?? "—"}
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
                  onClick={() => void remove(comment.id)}
                  aria-label={t("deleteComment")}
                  className={cn(
                    "h-7 w-7 shrink-0 rounded-full text-muted/60 transition-colors hover:bg-white/[0.06] hover:text-ink",
                    "flex items-center justify-center",
                  )}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          ))
        )}
      </div>
      {error ? (
        <p className="px-5 py-3 text-[12px] text-red-400">{error}</p>
      ) : null}
    </Sheet>
  );
}
