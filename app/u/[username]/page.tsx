import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ProfileHeader } from "@/components/profile/profile-header";
import { VideoGrid } from "@/components/profile/video-grid";
import { getCurrentUser } from "@/lib/auth";
import { getProfileByUsername, getVideosByAuthor } from "@/lib/data";
import { createSupabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const supabase = await createSupabaseServer();
  const profile = await getProfileByUsername(supabase, username);
  if (!profile) return { title: "Studio" };
  return {
    title: `${profile.display_name} (@${profile.username}) · Studio`,
    description: profile.bio || undefined,
  };
}

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const viewer = await getCurrentUser();
  const supabase = await createSupabaseServer();

  const profile = await getProfileByUsername(supabase, username);
  if (!profile) notFound();

  const isOwn = viewer?.id === profile.id;

  const [videos, follow] = await Promise.all([
    getVideosByAuthor(supabase, profile.id, viewer?.id ?? null, !isOwn),
    viewer
      ? supabase
          .from("follows")
          .select("following_id")
          .eq("follower_id", viewer.id)
          .eq("following_id", profile.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 md:px-10 md:py-10">
      <ProfileHeader
        profile={profile}
        viewer={viewer}
        initialFollowing={Boolean(follow.data)}
      />
      <div className="mt-8">
        <VideoGrid videos={videos} showStatus={isOwn} />
      </div>
    </div>
  );
}
