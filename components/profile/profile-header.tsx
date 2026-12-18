"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BadgeCheck, Globe, Settings2 } from "lucide-react";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/client";
import type { Profile, SessionUser } from "@/lib/types";
import { formatCount, formatDate } from "@/lib/utils";

export function ProfileHeader({
  profile,
  viewer,
  initialFollowing,
}: {
  profile: Profile;
  viewer: SessionUser | null;
  initialFollowing: boolean;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [following, setFollowing] = useState(initialFollowing);
  const [followers, setFollowers] = useState(profile.follower_count);

  const isOwn = viewer?.id === profile.id;

  async function toggleFollow() {
    if (!viewer) return router.push("/login");
    const next = !following;
    setFollowing(next);
    setFollowers((count) => Math.max(0, count + (next ? 1 : -1)));
    const response = await fetch(`/api/users/${profile.username}/follow`, {
      method: "POST",
    });
    if (!response.ok) {
      setFollowing(!next);
      setFollowers((count) => Math.max(0, count + (next ? -1 : 1)));
      return;
    }
    const data = (await response.json()) as { following: boolean; followers: number };
    setFollowing(data.following);
    setFollowers(data.followers);
  }

  return (
    <header className="border-b border-line pb-8">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <Avatar profile={profile} size="xl" ring />
          <div className="min-w-0 space-y-1.5 pt-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[22px] font-semibold leading-tight tracking-tightest">
                {profile.display_name}
              </h1>
              {profile.is_verified ? (
                <BadgeCheck className="h-4.5 w-4.5 shrink-0 text-accent" />
              ) : null}
            </div>
            <p className="text-[13px] text-muted">@{profile.username}</p>
            {profile.role !== "user" ? (
              <span className="inline-flex items-center rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-accent">
                {profile.role === "admin" ? t("administrator") : t("moderator")}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isOwn ? (
            <Link
              href="/settings"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-[13px] text-ink transition-colors hover:bg-white/[0.05]"
            >
              <Settings2 className="h-4 w-4" /> {t("editProfile")}
            </Link>
          ) : (
            <Button
              variant={following ? "secondary" : "primary"}
              onClick={toggleFollow}
            >
              {following ? t("following") : t("follow")}
            </Button>
          )}
        </div>
      </div>

      {profile.bio ? (
        <p className="mt-5 max-w-xl whitespace-pre-wrap text-[14px] leading-relaxed text-ink/85">
          {profile.bio}
        </p>
      ) : null}

      {profile.website ? (
        <a
          href={profile.website}
          target="_blank"
          rel="noreferrer noopener"
          className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] text-accent hover:underline"
        >
          <Globe className="h-3.5 w-3.5" />
          {profile.website.replace(/^https?:\/\//, "")}
        </a>
      ) : null}

      <dl className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px]">
        <div className="flex items-baseline gap-1.5">
          <dt className="sr-only">{t("followers")}</dt>
          <dd className="font-semibold tabular-nums text-ink">
            {formatCount(followers, locale)}
          </dd>
          <span className="text-muted">{t("followers")}</span>
        </div>
        <div className="flex items-baseline gap-1.5">
          <dt className="sr-only">{t("following")}</dt>
          <dd className="font-semibold tabular-nums text-ink">
            {formatCount(profile.following_count, locale)}
          </dd>
          <span className="text-muted">{t("following")}</span>
        </div>
        <div className="flex items-baseline gap-1.5">
          <dt className="sr-only">{t("videos")}</dt>
          <dd className="font-semibold tabular-nums text-ink">
            {formatCount(profile.video_count, locale)}
          </dd>
          <span className="text-muted">{t("videos")}</span>
        </div>
        <div className="text-muted">
          {t("joined")} {formatDate(profile.created_at, locale)}
        </div>
      </dl>
    </header>
  );
}
