"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Field, Input, Notice, Textarea } from "@/components/ui/field";
import { signOutAction } from "@/lib/actions/auth";
import {
  changePasswordAction,
  updatePreferencesAction,
  updateProfileAction,
  type FormState,
} from "@/lib/actions/profile";
import { useI18n } from "@/lib/i18n/client";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { Profile } from "@/lib/types";
import { ALLOWED_IMAGE_TYPES, AVATAR_MAX_BYTES } from "@/lib/env";
import { cn } from "@/lib/utils";

function useMessage() {
  const { dict, t } = useI18n();
  return (state: FormState) => {
    if (!state) return null;
    if (state.error) return dict[state.error as keyof Dict] ?? t("genericError");
    if (state.ok) return null;
    return null;
  };
}

export function AvatarUpload({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File | null) {
    if (!file) return;
    setError(null);
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError(t("unsupportedFormat"));
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      setError(t("fileTooLarge"));
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/profile/avatar", {
        method: "POST",
        headers: { "content-type": file.type },
        body: file,
      });
      if (!response.ok) {
        setError(t("genericError"));
        return;
      }
      router.refresh();
    } catch {
      setError(t("genericError"));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        className="group relative rounded-full outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        aria-label={t("changeAvatar")}
      >
        <Avatar profile={profile} size="xl" ring />
        <span
          className={cn(
            "absolute inset-0 flex items-center justify-center rounded-full bg-black/55 text-white transition-opacity",
            busy ? "opacity-100" : "opacity-0 group-hover:opacity-100",
          )}
        >
          {busy ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          ) : (
            <Camera className="h-5 w-5" />
          )}
        </span>
      </button>
      <div className="space-y-1">
        <p className="text-[13px] font-medium">{t("avatar")}</p>
        <p className="text-[12px] text-muted">JPG · PNG · WebP · ≤ 5 MB</p>
        {error ? <p className="text-[12px] text-red-400">{error}</p> : null}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={ALLOWED_IMAGE_TYPES.join(",")}
        className="hidden"
        onChange={(event) => void upload(event.target.files?.[0] ?? null)}
      />
    </div>
  );
}

export function ProfileForm({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const message = useMessage();
  const [state, action, pending] = useActionState<FormState, FormData>(
    updateProfileAction,
    null,
  );

  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("displayName")} htmlFor="display_name">
          <Input
            id="display_name"
            name="display_name"
            defaultValue={profile.display_name}
            maxLength={60}
            required
          />
        </Field>
        <Field label={t("username")} htmlFor="username" hint={t("usernameHint")}>
          <Input
            id="username"
            name="username"
            defaultValue={profile.username}
            pattern="[A-Za-z0-9_]{3,20}"
            maxLength={20}
            required
          />
        </Field>
      </div>

      <Field label={t("bio")} htmlFor="bio" optional={t("optional")}>
        <Textarea
          id="bio"
          name="bio"
          defaultValue={profile.bio}
          maxLength={300}
          placeholder={t("bioPlaceholder")}
          className="min-h-20"
        />
      </Field>

      <Field label={t("website")} htmlFor="website" optional={t("optional")}>
        <Input
          id="website"
          name="website"
          type="text"
          defaultValue={profile.website ?? ""}
          placeholder="https://"
          maxLength={120}
        />
      </Field>

      {state?.error ? <Notice>{message(state)}</Notice> : null}
      {state?.ok ? <Notice tone="success">{t("profileUpdated")}</Notice> : null}

      <Button type="submit" disabled={pending}>
        {pending ? t("saving") : t("saveChanges")}
      </Button>
    </form>
  );
}

function Toggle({
  name,
  label,
  hint,
  defaultChecked,
}: {
  name: string;
  label: string;
  hint?: string;
  defaultChecked: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-3">
      <span className="space-y-0.5">
        <span className="block text-[13.5px] text-ink">{label}</span>
        {hint ? (
          <span className="block text-[12px] text-muted">{hint}</span>
        ) : null}
      </span>
      <span className="relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center">
        <input
          type="checkbox"
          name={name}
          defaultChecked={defaultChecked}
          className="peer sr-only"
        />
        <span className="absolute inset-0 rounded-full bg-white/10 transition-colors peer-checked:bg-accent" />
        <span className="absolute left-0.5 h-5 w-5 rounded-full bg-white transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

export function PreferencesForm({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const message = useMessage();
  const [state, action, pending] = useActionState<FormState, FormData>(
    updatePreferencesAction,
    null,
  );

  return (
    <form action={action} className="space-y-2">
      <div className="divide-y divide-line/60">
        <Toggle
          name="autoplay"
          label={t("autoplay")}
          hint={t("autoplayHint")}
          defaultChecked={profile.autoplay}
        />
        <Toggle
          name="notify_likes"
          label={t("notifyLikes")}
          defaultChecked={profile.notify_likes}
        />
        <Toggle
          name="notify_comments"
          label={t("notifyComments")}
          defaultChecked={profile.notify_comments}
        />
        <Toggle
          name="notify_follows"
          label={t("notifyFollows")}
          defaultChecked={profile.notify_follows}
        />
      </div>

      {state?.error ? <Notice>{message(state)}</Notice> : null}
      {state?.ok ? <Notice tone="success">{t("saved")}</Notice> : null}

      <div className="pt-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? t("saving") : t("save")}
        </Button>
      </div>
    </form>
  );
}

export function PasswordForm() {
  const { t } = useI18n();
  const message = useMessage();
  const [state, action, pending] = useActionState<FormState, FormData>(
    changePasswordAction,
    null,
  );

  return (
    <form action={action} className="space-y-4">
      <Field label={t("currentPassword")} htmlFor="current_password">
        <Input
          id="current_password"
          name="current_password"
          type="password"
          autoComplete="current-password"
          required
        />
      </Field>
      <Field
        label={t("newPassword")}
        htmlFor="new_password"
        hint={t("passwordHint")}
      >
        <Input
          id="new_password"
          name="new_password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
        />
      </Field>

      {state?.error ? <Notice>{message(state)}</Notice> : null}
      {state?.ok ? <Notice tone="success">{t("passwordUpdated")}</Notice> : null}

      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? t("saving") : t("updatePassword")}
      </Button>
    </form>
  );
}

export function SignOutForm() {
  const { t } = useI18n();
  return (
    <form action={signOutAction}>
      <Button type="submit" variant="ghost">
        {t("signOutAll")}
      </Button>
    </form>
  );
}
