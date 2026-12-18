import Link from "next/link";

import { LocaleSwitcher } from "@/components/settings/locale-switcher";
import {
  AvatarUpload,
  PasswordForm,
  PreferencesForm,
  ProfileForm,
  SignOutForm,
} from "@/components/settings/settings-forms";
import { requireUser } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n/server";

export default async function SettingsPage() {
  const user = await requireUser();
  const { t } = await getDictionary();

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8 md:px-10 md:py-12">
      <header className="mb-8 flex items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[26px] font-semibold tracking-tightest">
            {t("settings")}
          </h1>
          <p className="text-[13px] text-muted">
            @{user.profile.username} · {user.email}
          </p>
        </div>
        <Link
          href={`/u/${user.profile.username}`}
          className="text-[12.5px] text-muted underline-offset-4 hover:text-ink hover:underline"
        >
          {t("profile")} →
        </Link>
      </header>

      <div className="space-y-6">
        <section className="rounded-2xl border border-line bg-surface p-6">
          <h2 className="mb-5 text-[14px] font-medium">{t("account")}</h2>
          <div className="space-y-6">
            <AvatarUpload profile={user.profile} />
            <div className="h-px bg-line" />
            <ProfileForm profile={user.profile} />
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-6">
          <h2 className="mb-1 text-[14px] font-medium">{t("language")}</h2>
          <p className="mb-4 text-[12.5px] text-muted">
            {t("language")} · English · ქართული · Русский
          </p>
          <LocaleSwitcher />
        </section>

        <section className="rounded-2xl border border-line bg-surface p-6">
          <h2 className="mb-3 text-[14px] font-medium">
            {t("notificationSettings")}
          </h2>
          <PreferencesForm profile={user.profile} />
        </section>

        <section className="rounded-2xl border border-line bg-surface p-6">
          <h2 className="mb-4 text-[14px] font-medium">{t("passwordSection")}</h2>
          <PasswordForm />
        </section>

        <section className="flex items-center justify-between rounded-2xl border border-line bg-surface p-6">
          <p className="text-[13px] text-muted">{t("account")}</p>
          <SignOutForm />
        </section>
      </div>
    </div>
  );
}
