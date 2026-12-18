"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

import { setLocaleAction } from "@/lib/actions/auth";
import { useI18n } from "@/lib/i18n/client";
import { localeNames } from "@/lib/i18n/dictionaries";
import { LOCALES } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

export function LocaleSwitcher({
  variant = "inline",
}: {
  variant?: "inline" | "stacked";
}) {
  const { locale } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function choose(next: string) {
    if (next === locale) return;
    startTransition(async () => {
      await setLocaleAction(next);
      router.refresh();
    });
  }

  return (
    <div
      role="group"
      aria-label="Language"
      className={cn(
        "flex gap-1 rounded-full border border-line bg-white/[0.03] p-1",
        variant === "stacked" && "w-full flex-col rounded-2xl",
      )}
    >
      {LOCALES.map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => choose(code)}
          disabled={pending}
          aria-pressed={locale === code}
          className={cn(
            "rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors disabled:opacity-60",
            locale === code
              ? "bg-ink text-canvas"
              : "text-muted hover:text-ink",
          )}
        >
          {localeNames[code]}
        </button>
      ))}
    </div>
  );
}
