import Link from "next/link";
import type { ReactNode } from "react";

import { LocaleSwitcher } from "@/components/settings/locale-switcher";
import { Logo } from "@/components/layout/app-shell";

/**
 * Two-pane authentication surface: a quiet brand statement on the left and the
 * form card on the right. Collapses to a single centred column on phones.
 */
export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh grid-cols-1 lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-surface p-10 lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-32 top-1/3 h-[420px] w-[420px] rounded-full bg-accent/15 blur-[120px]"
        />
        <Logo />
        <div className="relative max-w-sm space-y-4">
          <h1 className="text-balance text-[34px] font-semibold leading-[1.1] tracking-tightest">
            Short video, quietly made.
          </h1>
          <p className="text-[14px] leading-relaxed text-muted">
            A calm home for vertical film — publish in seconds, follow the
            people you love, and keep the noise out.
          </p>
        </div>
        <p className="relative text-[11px] uppercase tracking-[0.2em] text-muted/60">
          Studio · 2026
        </p>
      </div>

      <div className="flex flex-col px-6 py-8 sm:px-10">
        <div className="flex items-center justify-between">
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="ml-auto">
            <LocaleSwitcher />
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-10">
          <div className="mb-8 space-y-2">
            <h2 className="text-[26px] font-semibold leading-tight tracking-tightest">
              {title}
            </h2>
            <p className="text-[13.5px] text-muted">{subtitle}</p>
          </div>
          {children}
        </div>

        <p className="text-center text-[11px] text-muted/60">
          <Link href="/" className="hover:text-muted">
            ← Studio
          </Link>
        </p>
      </div>
    </div>
  );
}
