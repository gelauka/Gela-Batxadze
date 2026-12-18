"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, Notice, Select, Textarea } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { useI18n } from "@/lib/i18n/client";
import { reportContentAction, type ActionState } from "@/lib/actions/social";

const REASONS = [
  "spam",
  "harassment",
  "nudity",
  "violence",
  "misinformation",
  "other",
] as const;

export function ReportDialog({
  open,
  onClose,
  targetType,
  targetId,
  targetLabel,
}: {
  open: boolean;
  onClose: () => void;
  targetType: "video" | "comment" | "user";
  targetId: string;
  targetLabel?: string;
}) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<ActionState, FormData>(
    reportContentAction,
    null,
  );

  const reasonLabel: Record<(typeof REASONS)[number], string> = {
    spam: t("reasonSpam"),
    harassment: t("reasonHarassment"),
    nudity: t("reasonNudity"),
    violence: t("reasonViolence"),
    misinformation: t("reasonMisinformation"),
    other: t("reasonOther"),
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("reportVideo")}
      labelledBy="report-title"
    >
      <div className="space-y-5 px-5 py-5">
        {targetLabel ? (
          <p className="text-[12px] uppercase tracking-[0.14em] text-muted">
            {targetLabel}
          </p>
        ) : null}

        {state?.ok ? (
          <Notice tone="success">{t("reportSubmitted")}</Notice>
        ) : (
          <form action={action} className="space-y-4">
            <input type="hidden" name="target_type" value={targetType} />
            <input type="hidden" name="target_id" value={targetId} />

            <Field label={t("reportReason")} htmlFor="reason">
              <Select id="reason" name="reason" defaultValue="spam">
                {REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reasonLabel[reason]}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label={t("reportDetails")} htmlFor="details" optional={t("optional")}>
              <Textarea
                id="details"
                name="details"
                maxLength={1000}
                placeholder={t("reportDetailsPlaceholder")}
              />
            </Field>

            {state?.error ? <Notice>{t(state.error as never)}</Notice> : null}

            <Button type="submit" disabled={pending} className="w-full">
              {pending ? t("saving") : t("submitReport")}
            </Button>
          </form>
        )}
      </div>
    </Sheet>
  );
}
