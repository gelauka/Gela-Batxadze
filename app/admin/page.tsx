import Link from "next/link";

import { ActionForm } from "@/components/admin/action-form";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  moderateVideoAction,
  resolveReportAction,
  setUserRoleAction,
  setUserStatusAction,
} from "@/lib/actions/admin";
import { requireStaff } from "@/lib/auth";
import {
  getAdminStats,
  getAdminUsers,
  getAdminVideos,
  getReports,
} from "@/lib/data";
import { getDictionary } from "@/lib/i18n/server";
import { createSupabaseServer } from "@/lib/supabase/server";
import { cn, formatCount, formatDate, timeAgo } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Tab = "overview" | "reports" | "videos" | "users";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string }>;
}) {
  const user = await requireStaff();
  const params = await searchParams;
  const tab: Tab = (["overview", "reports", "videos", "users"] as const).includes(
    params.tab as Tab,
  )
    ? (params.tab as Tab)
    : "overview";

  const supabase = await createSupabaseServer();
  const { t, locale } = await getDictionary();
  const isAdmin = user.profile.role === "admin";

  const stats = await getAdminStats(supabase);

  const tabs: { key: Tab; label: string }[] = [
    { key: "overview", label: t("overview") },
    { key: "reports", label: t("reports") },
    { key: "videos", label: t("moderation") },
    { key: "users", label: t("users") },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 md:px-10 md:py-10">
      <header className="mb-6 space-y-1">
        <h1 className="text-[26px] font-semibold tracking-tightest">
          {t("dashboard")}
        </h1>
        <p className="text-[13px] text-muted">
          {user.profile.role === "admin" ? t("administrator") : t("moderator")} ·{" "}
          {user.profile.display_name}
        </p>
      </header>

      <nav className="mb-7 flex flex-wrap items-center gap-1 border-b border-line pb-3">
        {tabs.map((item) => (
          <Link
            key={item.key}
            href={`/admin?tab=${item.key}`}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-[12.5px] transition-colors",
              tab === item.key
                ? "bg-white/[0.08] text-ink"
                : "text-muted hover:text-ink",
            )}
          >
            {item.label}
            {item.key === "reports" && stats.openReports > 0 ? (
              <span className="ml-1.5 rounded-full bg-accent px-1.5 text-[10px] text-white">
                {stats.openReports}
              </span>
            ) : null}
          </Link>
        ))}
      </nav>

      {tab === "overview" ? (
        <OverviewTab
          stats={stats}
          supabase={supabase}
          locale={locale}
          t={t}
        />
      ) : null}

      {tab === "reports" ? (
        <ReportsTab supabase={supabase} t={t} locale={locale} />
      ) : null}

      {tab === "videos" ? (
        <VideosTab supabase={supabase} t={t} locale={locale} />
      ) : null}

      {tab === "users" ? (
        <UsersTab
          supabase={supabase}
          t={t}
          locale={locale}
          query={params.q}
          isAdmin={isAdmin}
          selfId={user.id}
        />
      ) : null}
    </div>
  );
}

type Dict = Awaited<ReturnType<typeof getDictionary>>["t"];

async function OverviewTab({
  stats,
  supabase,
  locale,
  t,
}: {
  stats: Awaited<ReturnType<typeof getAdminStats>>;
  supabase: Awaited<ReturnType<typeof createSupabaseServer>>;
  locale: "en" | "ka" | "ru";
  t: Dict;
}) {
  const [videos, users] = await Promise.all([
    getAdminVideos(supabase, 6),
    getAdminUsers(supabase, undefined, 6),
  ]);

  const cards = [
    { label: t("totalUsers"), value: stats.users },
    { label: t("totalVideos"), value: stats.videos },
    { label: t("totalLikes"), value: stats.likes },
    { label: t("totalComments"), value: stats.comments },
    { label: t("openReports"), value: stats.openReports },
  ];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-line bg-surface px-4 py-4"
          >
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted">
              {card.label}
            </p>
            <p className="mt-2 text-[22px] font-semibold tabular-nums tracking-tight">
              {formatCount(card.value, locale)}
            </p>
          </div>
        ))}
      </div>

      <section>
        <h2 className="mb-3 text-[13px] font-medium uppercase tracking-[0.16em] text-muted">
          {t("recentVideos")}
        </h2>
        <ul className="divide-y divide-line/60 overflow-hidden rounded-2xl border border-line bg-surface">
          {videos.map((video) => (
            <li key={video.id} className="flex items-center gap-3 px-4 py-3">
              <div className="h-12 w-9 shrink-0 overflow-hidden rounded-md bg-raised">
                {video.poster_path ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/media/videos/${video.poster_path}`}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <Link
                  href={`/v/${video.id}`}
                  className="truncate text-[13px] hover:underline"
                >
                  {video.caption || t("video")}
                </Link>
                <p className="text-[11.5px] text-muted">
                  @{video.author?.username} ·{" "}
                  {timeAgo(video.created_at, locale)} · {video.status}
                </p>
              </div>
              <span className="text-[11.5px] tabular-nums text-muted">
                ♥ {formatCount(video.like_count, locale)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-3 text-[13px] font-medium uppercase tracking-[0.16em] text-muted">
          {t("recentUsers")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {users.map((person) => (
            <li
              key={person.id}
              className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3"
            >
              <Avatar profile={person} size="sm" />
              <div className="min-w-0">
                <Link
                  href={`/u/${person.username}`}
                  className="truncate text-[13px] hover:underline"
                >
                  {person.display_name}
                </Link>
                <p className="text-[11.5px] text-muted">
                  @{person.username} · {person.role}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

async function ReportsTab({
  supabase,
  t,
  locale,
}: {
  supabase: Awaited<ReturnType<typeof createSupabaseServer>>;
  t: Dict;
  locale: "en" | "ka" | "ru";
}) {
  const reports = await getReports(supabase, "open");

  if (reports.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line px-6 py-16 text-center">
        <p className="text-[15px] font-medium">{t("noReports")}</p>
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {reports.map((report) => (
        <li
          key={report.id}
          className="rounded-2xl border border-line bg-surface p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="text-[13px] font-medium">
                {t("reason")}: {report.reason}
              </p>
              <p className="text-[12px] text-muted">
                {t("reporter")}:{" "}
                {report.reporter ? `@${report.reporter.username}` : "—"} ·{" "}
                {timeAgo(report.created_at, locale)}
              </p>
              {report.details ? (
                <p className="max-w-xl text-[12.5px] leading-relaxed text-ink/80">
                  “{report.details}”
                </p>
              ) : null}
            </div>
            <span className="rounded-full border border-line px-2.5 py-0.5 text-[10.5px] uppercase tracking-[0.12em] text-muted">
              {report.target_type}
            </span>
          </div>

          {report.video ? (
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-line bg-canvas/60 p-2.5">
              <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-raised">
                {report.video.poster_path ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/media/videos/${report.video.poster_path}`}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <Link
                  href={`/v/${report.video.id}`}
                  className="line-clamp-2 text-[12.5px] hover:underline"
                >
                  {report.video.caption || t("video")}
                </Link>
                <p className="text-[11px] text-muted">{report.video.status}</p>
              </div>
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-end gap-2">
            <ActionForm
              action={resolveReportAction}
              className="flex flex-wrap items-end gap-2"
            >
              <input type="hidden" name="report_id" value={report.id} />
              <input type="hidden" name="status" value="resolved" />
              <input
                name="note"
                placeholder={t("resolutionNote")}
                className="h-9 w-56 rounded-lg border border-line bg-white/[0.04] px-3 text-[12.5px] focus:border-white/20 focus:outline-none"
              />
              {report.target_type === "video" ? (
                <label className="flex items-center gap-1.5 text-[12px] text-muted">
                  <input type="checkbox" name="remove_video" /> {t("removeVideo")}
                </label>
              ) : null}
              <Button type="submit" size="sm">
                {t("resolve")}
              </Button>
            </ActionForm>

            <ActionForm action={resolveReportAction}>
              <input type="hidden" name="report_id" value={report.id} />
              <input type="hidden" name="status" value="dismissed" />
              <Button type="submit" size="sm" variant="secondary">
                {t("dismiss")}
              </Button>
            </ActionForm>
          </div>
        </li>
      ))}
    </ul>
  );
}

async function VideosTab({
  supabase,
  t,
  locale,
}: {
  supabase: Awaited<ReturnType<typeof createSupabaseServer>>;
  t: Dict;
  locale: "en" | "ka" | "ru";
}) {
  const videos = await getAdminVideos(supabase, 30);

  return (
    <ul className="divide-y divide-line/60 overflow-hidden rounded-2xl border border-line bg-surface">
      {videos.map((video) => (
        <li key={video.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-raised">
            {video.poster_path ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/media/videos/${video.poster_path}`}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : null}
          </div>
          <div className="min-w-0 flex-1">
            <Link
              href={`/v/${video.id}`}
              className="line-clamp-1 text-[13px] hover:underline"
            >
              {video.caption || t("video")}
            </Link>
            <p className="text-[11.5px] text-muted">
              @{video.author?.username} · {formatDate(video.created_at, locale)} ·{" "}
              {formatCount(video.view_count, locale)} {t("views")}
            </p>
          </div>
          <span
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-[10.5px] uppercase tracking-[0.12em]",
              video.status === "published"
                ? "border-emerald-500/30 text-emerald-300"
                : "border-red-500/30 text-red-300",
            )}
          >
            {video.status}
          </span>
          <div className="flex items-center gap-2">
            {video.status === "published" ? (
              <ActionForm
                action={moderateVideoAction}
                confirm={`${t("removeVideo")}?`}
              >
                <input type="hidden" name="video_id" value={video.id} />
                <input type="hidden" name="action" value="remove" />
                <input type="hidden" name="reason" value="Removed by moderation" />
                <Button type="submit" size="sm" variant="secondary">
                  {t("removeVideo")}
                </Button>
              </ActionForm>
            ) : (
              <ActionForm action={moderateVideoAction}>
                <input type="hidden" name="video_id" value={video.id} />
                <input type="hidden" name="action" value="restore" />
                <Button type="submit" size="sm" variant="secondary">
                  {t("restoreVideo")}
                </Button>
              </ActionForm>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

async function UsersTab({
  supabase,
  t,
  locale,
  query,
  isAdmin,
  selfId,
}: {
  supabase: Awaited<ReturnType<typeof createSupabaseServer>>;
  t: Dict;
  locale: "en" | "ka" | "ru";
  query?: string;
  isAdmin: boolean;
  selfId: string;
}) {
  const users = await getAdminUsers(supabase, query, 40);

  return (
    <div className="space-y-4">
      <form method="get" className="flex gap-2">
        <input type="hidden" name="tab" value="users" />
        <input
          name="q"
          defaultValue={query ?? ""}
          placeholder={t("searchPlaceholder")}
          className="h-10 w-full max-w-sm rounded-full border border-line bg-white/[0.04] px-4 text-[13px] focus:border-white/20 focus:outline-none"
        />
        <Button type="submit" size="sm" variant="secondary">
          {t("search")}
        </Button>
      </form>

      <ul className="divide-y divide-line/60 overflow-hidden rounded-2xl border border-line bg-surface">
        {users.map((person) => (
          <li key={person.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <Avatar profile={person} size="sm" />
            <div className="min-w-0 flex-1">
              <Link
                href={`/u/${person.username}`}
                className="truncate text-[13px] hover:underline"
              >
                {person.display_name}
              </Link>
              <p className="text-[11.5px] text-muted">
                @{person.username} · {person.role} · {person.status} ·{" "}
                {formatDate(person.created_at, locale)}
              </p>
            </div>

            {isAdmin && person.id !== selfId ? (
              <ActionForm action={setUserRoleAction} className="flex gap-1.5">
                <input type="hidden" name="user_id" value={person.id} />
                <select
                  name="role"
                  defaultValue={person.role}
                  className="h-8 rounded-lg border border-line bg-white/[0.04] px-2 text-[12px] text-ink focus:outline-none"
                >
                  <option value="user">{t("user")}</option>
                  <option value="moderator">{t("moderator")}</option>
                  <option value="admin">{t("administrator")}</option>
                </select>
                <Button type="submit" size="sm" variant="secondary">
                  {t("save")}
                </Button>
              </ActionForm>
            ) : null}

            {person.id !== selfId ? (
              <ActionForm
                action={setUserStatusAction}
                confirm={
                  person.status === "active"
                    ? `${t("suspendUser")} @${person.username}?`
                    : undefined
                }
              >
                <input type="hidden" name="user_id" value={person.id} />
                <input
                  type="hidden"
                  name="status"
                  value={person.status === "active" ? "suspended" : "active"}
                />
                <Button type="submit" size="sm" variant="ghost">
                  {person.status === "active"
                    ? t("suspendUser")
                    : t("activateUser")}
                </Button>
              </ActionForm>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
