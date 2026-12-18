import { cache } from "react";
import { redirect } from "next/navigation";

import { createSupabaseServer } from "@/lib/supabase/server";
import type { Profile, SessionUser } from "@/lib/types";

/**
 * The signed-in visitor, resolved from the session cookie and joined with
 * their profile row. Memoised per request.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) return null;

  return {
    id: user.id,
    email: user.email ?? "",
    profile: profile as Profile,
  };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireStaff(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.profile.role !== "admin" && user.profile.role !== "moderator") {
    redirect("/");
  }
  return user;
}

export function isStaff(profile: Profile | null | undefined) {
  return profile?.role === "admin" || profile?.role === "moderator";
}
