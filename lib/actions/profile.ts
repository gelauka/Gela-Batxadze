"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { createSupabaseServer } from "@/lib/supabase/server";

export type FormState = { ok?: boolean; error?: string } | null;

const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,20}$/);

export async function updateProfileAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: "unauthorized" };

  const displayName = z
    .string()
    .trim()
    .min(1)
    .max(60)
    .safeParse(formData.get("display_name"));
  const username = usernameSchema.safeParse(formData.get("username"));
  const bio = z.string().trim().max(300).safeParse(formData.get("bio") ?? "");
  const websiteRaw = z
    .string()
    .trim()
    .max(120)
    .safeParse(formData.get("website") ?? "");

  if (!displayName.success) return { error: "required" };
  if (!username.success) return { error: "invalidUsername" };
  if (!bio.success) return { error: "genericError" };
  if (!websiteRaw.success) return { error: "genericError" };

  let website: string | null = null;
  if (websiteRaw.data) {
    const candidate = /^https?:\/\//i.test(websiteRaw.data)
      ? websiteRaw.data
      : `https://${websiteRaw.data}`;
    try {
      new URL(candidate);
      website = candidate;
    } catch {
      return { error: "genericError" };
    }
  }

  const supabase = await createSupabaseServer();

  const { data: taken } = await supabase
    .from("profiles")
    .select("id")
    .ilike("username", username.data)
    .neq("id", user.id)
    .maybeSingle();

  if (taken) return { error: "usernameTaken" };

  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: displayName.data,
      username: username.data,
      bio: bio.data,
      website,
    })
    .eq("id", user.id);

  if (error) {
    if (error.code === "23505") return { error: "usernameTaken" };
    return { error: "genericError" };
  }

  revalidatePath("/", "layout");
  revalidatePath(`/u/${username.data}`);
  revalidatePath(`/u/${user.profile.username}`);
  return { ok: true };
}

export async function updatePreferencesAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: "unauthorized" };

  const supabase = await createSupabaseServer();
  const { error } = await supabase
    .from("profiles")
    .update({
      autoplay: formData.get("autoplay") === "on",
      notify_likes: formData.get("notify_likes") === "on",
      notify_comments: formData.get("notify_comments") === "on",
      notify_follows: formData.get("notify_follows") === "on",
    })
    .eq("id", user.id);

  if (error) return { error: "genericError" };

  revalidatePath("/settings");
  return { ok: true };
}

export async function changePasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: "unauthorized" };

  const current = z.string().min(1).max(72).safeParse(formData.get("current_password"));
  const next = z.string().min(8).max(72).safeParse(formData.get("new_password"));

  if (!current.success) return { error: "wrongPassword" };
  if (!next.success) return { error: "weakPassword" };

  const supabase = await createSupabaseServer();

  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: current.data,
  });

  if (verifyError) return { error: "wrongPassword" };

  const { error } = await supabase.auth.updateUser({ password: next.data });
  if (error) return { error: "weakPassword" };

  return { ok: true };
}
