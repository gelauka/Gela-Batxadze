"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { createSupabaseServer } from "@/lib/supabase/server";

export type ActionState = { ok?: boolean; error?: string } | null;

const reasonSchema = z.enum([
  "spam",
  "harassment",
  "nudity",
  "violence",
  "misinformation",
  "other",
]);

export async function reportContentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: "unauthorized" };

  const targetType = z
    .enum(["video", "comment", "user"])
    .safeParse(formData.get("target_type"));
  const targetId = z.string().uuid().safeParse(formData.get("target_id"));
  const reason = reasonSchema.safeParse(formData.get("reason"));
  const details = z
    .string()
    .trim()
    .max(1000)
    .safeParse(formData.get("details") ?? "");

  if (!targetType.success || !targetId.success || !reason.success) {
    return { error: "genericError" };
  }

  const supabase = await createSupabaseServer();
  const { error } = await supabase.from("reports").insert({
    reporter_id: user.id,
    target_type: targetType.data,
    target_id: targetId.data,
    reason: reason.data,
    details: details.success && details.data ? details.data : null,
  });

  if (error) {
    if (error.code === "23505") return { error: "alreadyReported" };
    return { error: "genericError" };
  }

  return { ok: true };
}

export async function deleteVideoAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const videoId = z.string().uuid().safeParse(formData.get("video_id"));
  if (!videoId.success) redirect("/");

  const supabase = await createSupabaseServer();
  const { data: video } = await supabase
    .from("videos")
    .select("id,author_id,video_path,poster_path")
    .eq("id", videoId.data)
    .maybeSingle();

  if (!video) redirect("/");

  const staff =
    user.profile.role === "admin" || user.profile.role === "moderator";
  if (video.author_id !== user.id && !staff) redirect("/");

  await supabase.from("videos").delete().eq("id", videoId.data);
  await supabase.storage
    .from("videos")
    .remove([video.video_path, video.poster_path].filter(Boolean) as string[]);

  revalidatePath("/", "layout");
  redirect(`/u/${user.profile.username}`);
}

export async function updateCaptionAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: "unauthorized" };

  const videoId = z.string().uuid().safeParse(formData.get("video_id"));
  const caption = z
    .string()
    .trim()
    .max(2200)
    .safeParse(formData.get("caption") ?? "");

  if (!videoId.success || !caption.success) return { error: "genericError" };

  const supabase = await createSupabaseServer();
  const { error } = await supabase
    .from("videos")
    .update({ caption: caption.data })
    .eq("id", videoId.data)
    .eq("author_id", user.id);

  if (error) return { error: "genericError" };

  revalidatePath(`/v/${videoId.data}`);
  revalidatePath(`/u/${user.profile.username}`);
  return { ok: true };
}
