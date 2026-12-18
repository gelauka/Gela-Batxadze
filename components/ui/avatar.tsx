import { cn, initials, tintFor } from "@/lib/utils";
import type { Profile } from "@/lib/types";

const sizes = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-8 w-8 text-[11px]",
  md: "h-10 w-10 text-xs",
  lg: "h-12 w-12 text-sm",
  xl: "h-24 w-24 text-2xl",
} as const;

export function Avatar({
  profile,
  size = "md",
  className,
  ring = false,
}: {
  profile: Pick<Profile, "username" | "display_name" | "avatar_path"> | null;
  size?: keyof typeof sizes;
  className?: string;
  ring?: boolean;
}) {
  const label = profile?.display_name || profile?.username || "?";

  if (profile?.avatar_path) {
    return (
      // Media is served through the app's authenticated media route.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/api/media/avatars/${profile.avatar_path}`}
        alt={label}
        className={cn(
          "shrink-0 rounded-full object-cover",
          sizes[size],
          ring && "ring-2 ring-white/15",
          className,
        )}
      />
    );
  }

  return (
    <div
      aria-label={label}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-medium tracking-wide text-white/90",
        sizes[size],
        ring && "ring-2 ring-white/10",
        className,
      )}
      style={{ backgroundColor: tintFor(profile?.username ?? label) }}
    >
      {initials(label)}
    </div>
  );
}
