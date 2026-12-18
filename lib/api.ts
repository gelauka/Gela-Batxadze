import { NextResponse } from "next/server";

import { createSupabaseServer } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export type ApiContext = {
  supabase: Awaited<ReturnType<typeof createSupabaseServer>>;
  userId: string | null;
  profile: Profile | null;
};

/** Resolves the session for a route handler. RLS still applies to every query. */
export async function apiContext(): Promise<ApiContext> {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { supabase, userId: null, profile: null };

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return {
    supabase,
    userId: user.id,
    profile: (profile as Profile) ?? null,
  };
}

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function isActive(profile: Profile | null) {
  return profile?.status === "active";
}
