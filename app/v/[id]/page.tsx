import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { VideoDetail } from "@/components/video/video-detail";
import { getCurrentUser } from "@/lib/auth";
import { getComments, getVideoById } from "@/lib/data";
import { createSupabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createSupabaseServer();
  const video = await getVideoById(supabase, id, null);

  if (!video) return { title: "Studio" };

  return {
    title: video.caption
      ? `${video.caption.slice(0, 60)} · Studio`
      : "Studio",
    description: video.author
      ? `@${video.author.username} on Studio`
      : undefined,
  };
}

export default async function VideoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();
  const supabase = await createSupabaseServer();

  const video = await getVideoById(supabase, id, user?.id ?? null);
  if (!video) notFound();

  const comments = await getComments(supabase, id);

  return (
    <VideoDetail
      video={video}
      initialComments={comments}
      viewer={user}
    />
  );
}
