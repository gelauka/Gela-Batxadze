import Link from "next/link";

import { getDictionary } from "@/lib/i18n/server";

export default async function NotFound() {
  const { t } = await getDictionary();

  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-[11px] uppercase tracking-[0.28em] text-muted">
        404
      </p>
      <h1 className="text-[24px] font-semibold tracking-tightest">
        {t("notFound")}
      </h1>
      <Link
        href="/"
        className="rounded-full bg-ink px-5 py-2.5 text-[13px] font-medium text-canvas"
      >
        {t("home")}
      </Link>
    </div>
  );
}
