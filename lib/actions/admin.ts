"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { createSupabaseServer } from "@/lib/supabase/server";

async function staff() {
  const user = await getCurrentUser();
  if (!user) return null;
  if (user.profile.role !== "admin" && user.profile.role !== "moderator") {
    return null;
  }
  return user;
}

async function notifyAuthor(
  authorId: string,
  staffId: string,
  videoId: string | null,
  body: string,
) {
  const admin = createSupabaseAdmin();
  await admin.from("notifications").insert({
    recipient_id: authorId,
    actor_id: staffId,
    type: "moderation",
    video_id: videoId,
    body,
  });
}

export async function moderateVideoAction(formData: FormData): Promise<void> {
  const user = await staff();
  if (!user) return;

  const videoId = z.string().uuid().safeParse(formData.get("video_id"));
  const action = z
    .enum(["remove", "restore", "approve", "reject"])
    .safeParse(formData.get("action"));
  const reason = z
    .string()
    .trim()
    .max(280)
    .safeParse(formData.get("reason") ?? "");

  if (!videoId.success || !action.success) return;

  const admin = createSupabaseAdmin();
  const { data: video } = await admin
    .from("videos")
    .select("id,author_id")
    .eq("id", videoId.data)
    .maybeSingle();

  if (!video) return;

  const statusMap = {
    remove: "removed",
    restore: "published",
    approve: "published",
    reject: "rejected",
  } as const;

  const nextStatus = statusMap[action.data];

  await admin
    .from("videos")
    .update({
      status: nextStatus,
      moderation_reason: reason.success && reason.data ? reason.data : null,
      moderated_by: user.id,
    })
    .eq("id", videoId.data);

  if (action.data === "remove" || action.data === "reject") {
    await notifyAuthor(
      video.author_id,
      user.id,
      video.id,
      reason.success && reason.data
        ? reason.data
        : action.data === "remove"
          ? "Video removed by moderation"
          : "Video rejected by moderation",
    );
  }

  revalidatePath("/admin");
  revalidatePath("/");
}

export async function resolveReportAction(formData: FormData): Promise<void> {
  const user = await staff();
  if (!user) return;

  const reportId = z.string().uuid().safeParse(formData.get("report_id"));
  const status = z
    .enum(["resolved", "dismissed"])
    .safeParse(formData.get("status"));
  const note = z
    .string()
    .trim()
    .max(500)
    .safeParse(formData.get("note") ?? "");

  if (!reportId.success || !status.success) return;

  const supabase = await createSupabaseServer();

  const { data: report } = await supabase
    .from("reports")
    .select("*")
    .eq("id", reportId.data)
    .maybeSingle();

  if (!report) return;

  await supabase
    .from("reports")
    .update({
      status: status.data,
      resolution_note: note.success && note.data ? note.data : null,
      resolved_by: user.id,
      resolved_at: new Date().toISOString(),
    })
    .eq("id", reportId.data);

  // Resolving a video report with "remove" also takes the video down.
  if (
    status.data === "resolved" &&
    report.target_type === "video" &&
    formData.get("remove_video") === "on"
  ) {
    const admin = createSupabaseAdmin();
    const { data: video } = await admin
      .from("videos")
      .select("id,author_id")
      .eq("id", report.target_id)
      .maybeSingle();

    if (video) {
      await admin
        .from("videos")
        .update({
          status: "removed",
          moderation_reason: note.success && note.data ? note.data : "Reported",
          moderated_by: user.id,
        })
        .eq("id", video.id);

      await notifyAuthor(
        video.author_id,
        user.id,
        video.id,
        note.success && note.data
          ? note.data
          : "Video removed after a report",
      );
    }
  }

  revalidatePath("/admin");
  revalidatePath("/");
}

export async function setUserRoleAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user || user.profile.role !== "admin") return;

  const userId = z.string().uuid().safeParse(formData.get("user_id"));
  const role = z
    .enum(["user", "moderator", "admin"])
    .safeParse(formData.get("role"));

  if (!userId.success || !role.success) return;
  if (userId.data === user.id) return;

  const admin = createSupabaseAdmin();
  await admin.from("profiles").update({ role: role.data }).eq("id", userId.data);

  revalidatePath("/admin");
}

export async function setUserStatusAction(formData: FormData): Promise<void> {
  const user = await staff();
  if (!user) return;

  const userId = z.string().uuid().safeParse(formData.get("user_id"));
  const status = z.enum(["active", "suspended"]).safeParse(formData.get("status"));

  if (!userId.success || !status.success) return;
  if (userId.data === user.id) return;

  const admin = createSupabaseAdmin();
  await admin
    .from("profiles")
    .update({ status: status.data })
    .eq("id", userId.data);

  revalidatePath("/admin");
}
