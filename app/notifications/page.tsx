import Link from "next/link";

import { MarkAllRead } from "@/components/notifications/mark-all-read";
import { Avatar } from "@/components/ui/avatar";
import { requireUser } from "@/lib/auth";
import { getNotifications, getUnreadNotificationCount } from "@/lib/data";
import { getDictionary } from "@/lib/i18n/server";
import { createSupabaseServer } from "@/lib/supabase/server";
import { cn, timeAgo } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const user = await requireUser();
  const supabase = await createSupabaseServer();
  const { t, locale } = await getDictionary();

  const [notifications, unread] = await Promise.all([
    getNotifications(supabase, user.id),
    getUnreadNotificationCount(supabase, user.id),
  ]);

  const label = (type: string) => {
    switch (type) {
      case "like":
        return t("likedYourVideo");
      case "comment":
        return t("commentedOn");
      case "follow":
        return t("startedFollowing");
      default:
        return t("moderationNotice");
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8 md:px-10 md:py-10">
      <header className="mb-6 flex items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[26px] font-semibold tracking-tightest">
            {t("notifications")}
          </h1>
          <p className="text-[13px] text-muted">
            {unread > 0 ? `${unread} · ${t("notifications")}` : t("saved")}
          </p>
        </div>
        <MarkAllRead unread={unread} />
      </header>

      {notifications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line px-6 py-16 text-center">
          <p className="text-[15px] font-medium">{t("notificationsEmpty")}</p>
          <p className="mt-1 text-[13px] text-muted">
            {t("notificationsEmptyHint")}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line/60 overflow-hidden rounded-2xl border border-line bg-surface">
          {notifications.map((item) => {
            const href =
              item.type === "follow"
                ? item.actor
                  ? `/u/${item.actor.username}`
                  : "/explore"
                : item.video_id
                  ? `/v/${item.video_id}`
                  : "/explore";

            return (
              <li key={item.id}>
                <Link
                  href={href}
                  className={cn(
                    "flex items-start gap-3 px-4 py-4 transition-colors hover:bg-white/[0.03]",
                    !item.read_at && "bg-accent/[0.04]",
                  )}
                >
                  <Avatar profile={item.actor} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] leading-relaxed text-ink/90">
                      <span className="font-medium text-ink">
                        {item.actor?.display_name ?? "Studio"}
                      </span>{" "}
                      {item.type === "moderation" && item.body
                        ? item.body
                        : label(item.type)}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      {timeAgo(item.created_at, locale)}
                    </p>
                  </div>
                  {!item.read_at ? (
                    <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-accent" />
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
