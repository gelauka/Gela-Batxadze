"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/client";

export function FollowButton({
  username,
  initialFollowing,
  size = "sm",
}: {
  username: string;
  initialFollowing: boolean;
  size?: "sm" | "md";
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [following, setFollowing] = useState(initialFollowing);
  const [pending, setPending] = useState(false);

  async function toggle() {
    if (pending) return;
    setPending(true);
    const next = !following;
    setFollowing(next);
    const response = await fetch(`/api/users/${username}/follow`, {
      method: "POST",
    });
    if (!response.ok) {
      setFollowing(!next);
      if (response.status === 401) router.push("/login");
    }
    setPending(false);
  }

  return (
    <Button
      size={size}
      variant={following ? "secondary" : "primary"}
      onClick={toggle}
      disabled={pending}
    >
      {following ? t("following") : t("follow")}
    </Button>
  );
}
