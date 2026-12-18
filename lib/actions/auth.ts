"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { createSupabaseServer } from "@/lib/supabase/server";
import { LOCALE_COOKIE, isLocale } from "@/lib/i18n/config";

export type AuthState = { error?: string } | null;

const emailSchema = z.string().trim().toLowerCase().email();
const passwordSchema = z.string().min(8).max(72);
const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,20}$/);

export async function signInAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = emailSchema.safeParse(formData.get("email"));
  const password = z
    .string()
    .min(1)
    .max(72)
    .safeParse(formData.get("password"));

  if (!email.success) return { error: "invalidEmail" };
  if (!password.success) return { error: "invalidCredentials" };

  const supabase = await createSupabaseServer();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.data,
    password: password.data,
  });

  if (error || !data.user) return { error: "invalidCredentials" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("status, locale")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profile?.status === "suspended") {
    await supabase.auth.signOut();
    return { error: "suspendedAccount" };
  }

  if (profile?.locale && isLocale(profile.locale)) {
    const store = await cookies();
    store.set(LOCALE_COOKIE, profile.locale, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
  }

  revalidatePath("/", "layout");
  redirect("/");
}

export async function signUpAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = emailSchema.safeParse(formData.get("email"));
  const password = passwordSchema.safeParse(formData.get("password"));
  const username = usernameSchema.safeParse(formData.get("username"));
  const displayName = z
    .string()
    .trim()
    .min(1)
    .max(60)
    .safeParse(formData.get("display_name"));

  if (!email.success) return { error: "invalidEmail" };
  if (!password.success) return { error: "weakPassword" };
  if (!username.success) return { error: "invalidUsername" };
  if (!displayName.success) return { error: "required" };

  const supabase = await createSupabaseServer();

  const { data: existing } = await supabase
    .from("profiles")
    .select("id")
    .ilike("username", username.data)
    .maybeSingle();

  if (existing) return { error: "usernameTaken" };

  const store = await cookies();
  const locale = store.get(LOCALE_COOKIE)?.value;
  const preferredLocale = isLocale(locale) ? locale : "en";

  const { error } = await supabase.auth.signUp({
    email: email.data,
    password: password.data,
    options: {
      data: {
        username: username.data,
        display_name: displayName.data,
        locale: preferredLocale,
      },
    },
  });

  if (error) {
    const message = error.message.toLowerCase();
    if (message.includes("already") || message.includes("exists")) {
      return { error: "emailTaken" };
    }
    return { error: "genericError" };
  }

  revalidatePath("/", "layout");
  redirect("/");
}

export async function signOutAction() {
  const supabase = await createSupabaseServer();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

export async function setLocaleAction(locale: string) {
  if (!isLocale(locale)) return;
  const store = await cookies();
  store.set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });

  // Persist on the profile too, so the choice follows the account.
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    await supabase.from("profiles").update({ locale }).eq("id", user.id);
  }

  revalidatePath("/", "layout");
}
