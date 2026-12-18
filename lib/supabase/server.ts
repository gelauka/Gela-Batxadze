import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

import {
  IS_PROD,
  SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY,
  SUPABASE_URL,
} from "@/lib/env";

/**
 * Request-scoped Supabase client bound to the visitor's session cookie.
 * Every query runs through PostgREST with the visitor's JWT, so Row Level
 * Security is what authorises reads and writes.
 */
export async function createSupabaseServer(): Promise<SupabaseClient> {
  const cookieStore = await cookies();

  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: "lax",
              secure: IS_PROD,
              path: "/",
            }),
          );
        } catch {
          // Server Components cannot write cookies; the middleware refresh
          // handles rotation for those renders.
        }
      },
    },
  });
}

/**
 * Service-role client. Server only: it bypasses RLS, so it is used for
 * upload finalisation, moderation and admin operations that have already been
 * authorised in application code.
 */
export function createSupabaseAdmin(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
