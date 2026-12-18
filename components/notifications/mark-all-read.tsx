"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/client";

export function MarkAllRead({ unread }: { unread: number }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  if (unread === 0) return null;

  async function mark() {
    setPending(true);
    await fetch("/api/notifications", { method: "POST" });
    setPending(false);
    router.refresh();
  }

  return (
    <Button variant="secondary" size="sm" onClick={mark} disabled={pending}>
      <CheckCheck className="h-4 w-4" />
      {t("markAllRead")}
    </Button>
  );
}
