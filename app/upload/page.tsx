import { UploadForm } from "@/components/upload/upload-form";
import { requireUser } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n/server";

export default async function UploadPage() {
  await requireUser();
  const { t } = await getDictionary();

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-8 md:px-10 md:py-12">
      <header className="mb-8 space-y-2">
        <h1 className="text-[26px] font-semibold tracking-tightest">
          {t("uploadTitle")}
        </h1>
        <p className="text-[13.5px] text-muted">{t("uploadSubtitle")}</p>
      </header>
      <UploadForm />
    </div>
  );
}
