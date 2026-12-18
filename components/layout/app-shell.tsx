"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Bookmark,
  Compass,
  Home,
  Play,
  Plus,
  Search,
  Settings,
  Shield,
  User,
} from "lucide-react";
import type { ReactNode } from "react";

import { Avatar } from "@/components/ui/avatar";
import { signOutAction } from "@/lib/actions/auth";
import { useI18n } from "@/lib/i18n/client";
import type { SessionUser } from "@/lib/types";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  icon: typeof Home;
  badge?: number;
};

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/"
      aria-label="Studio"
      className="flex items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-ink text-canvas">
        <Play className="h-3.5 w-3.5 translate-x-[1px] fill-canvas" />
      </span>
      {!compact && (
        <span className="text-[17px] font-semibold tracking-tightest">
          Studio
        </span>
      )}
    </Link>
  );
}

function SidebarLink({
  item,
  active,
}: {
  item: NavItem;
  active: boolean;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] transition-colors",
        active
          ? "bg-white/[0.07] font-medium text-ink"
          : "text-muted hover:bg-white/[0.04] hover:text-ink",
      )}
    >
      <Icon
        className={cn(
          "h-[18px] w-[18px]",
          active ? "text-ink" : "text-muted group-hover:text-ink",
        )}
        strokeWidth={active ? 2.2 : 1.8}
      />
      <span className="flex-1">{item.label}</span>
      {item.badge ? (
        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[10px] font-semibold text-white">
          {item.badge > 99 ? "99+" : item.badge}
        </span>
      ) : null}
    </Link>
  );
}

export function AppShell({
  user,
  unread,
  children,
}: {
  user: SessionUser | null;
  unread: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { t } = useI18n();
  const staff = user?.profile.role === "admin" || user?.profile.role === "moderator";

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  // Authentication screens are full-bleed and own their layout.
  if (pathname === "/login" || pathname === "/register") {
    return <main>{children}</main>;
  }

  const primary: NavItem[] = [
    { href: "/", label: t("home"), icon: Home },
    { href: "/explore", label: t("explore"), icon: Compass },
    { href: "/search", label: t("search"), icon: Search },
    { href: "/upload", label: t("upload"), icon: Plus },
    { href: "/notifications", label: t("notifications"), icon: Bell, badge: unread },
    { href: "/bookmarks", label: t("bookmarks"), icon: Bookmark },
  ];

  if (user) {
    primary.push({
      href: `/u/${user.profile.username}`,
      label: t("profile"),
      icon: User,
    });
  }
  if (staff) {
    primary.push({ href: "/admin", label: t("admin"), icon: Shield });
  }

  return (
    <div className="min-h-dvh">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[236px] flex-col border-r border-line bg-canvas px-4 py-6 md:flex">
        <div className="px-2">
          <Logo />
        </div>

        <nav className="mt-8 flex-1 space-y-1" aria-label="Main">
          {primary.map((item) => (
            <SidebarLink
              key={item.href}
              item={item}
              active={isActive(item.href)}
            />
          ))}
        </nav>

        <div className="mt-4 space-y-1 border-t border-line pt-4">
          {user ? (
            <>
              <Link
                href="/settings"
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] text-muted transition-colors hover:bg-white/[0.04] hover:text-ink"
              >
                <Settings className="h-[18px] w-[18px]" strokeWidth={1.8} />
                {t("settings")}
              </Link>
              <div className="mt-2 flex items-center gap-2.5 rounded-xl px-2 py-2">
                <Avatar profile={user.profile} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium leading-tight">
                    {user.profile.display_name}
                  </p>
                  <p className="truncate text-[11px] leading-tight text-muted">
                    @{user.profile.username}
                  </p>
                </div>
                <form action={signOutAction}>
                  <button
                    type="submit"
                    className="rounded-lg px-2 py-1 text-[11px] text-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
                  >
                    {t("logout")}
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="space-y-2 px-1">
              <Link
                href="/login"
                className="flex h-10 items-center justify-center rounded-full border border-line text-[13px] text-ink transition-colors hover:bg-white/[0.05]"
              >
                {t("login")}
              </Link>
              <Link
                href="/register"
                className="flex h-10 items-center justify-center rounded-full bg-ink text-[13px] font-medium text-canvas transition-opacity hover:opacity-90"
              >
                {t("register")}
              </Link>
            </div>
          )}
        </div>
      </aside>

      <main className="pb-[68px] md:pb-0 md:pl-[236px]">{children}</main>

      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-30 flex h-[68px] items-stretch justify-around border-t border-line bg-canvas/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <BottomLink
          href="/"
          label={t("home")}
          icon={Home}
          active={pathname === "/"}
        />
        <BottomLink
          href="/explore"
          label={t("explore")}
          icon={Compass}
          active={isActive("/explore")}
        />
        <Link
          href="/upload"
          aria-label={t("upload")}
          className="flex w-14 items-center justify-center"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-ink text-canvas shadow-lg shadow-black/40 transition-transform active:scale-95">
            <Plus className="h-5 w-5" strokeWidth={2.4} />
          </span>
        </Link>
        <BottomLink
          href="/notifications"
          label={t("notifications")}
          icon={Bell}
          active={isActive("/notifications")}
          badge={unread}
        />
        <BottomLink
          href={user ? `/u/${user.profile.username}` : "/login"}
          label={t("profile")}
          icon={User}
          active={pathname.startsWith("/u/") || pathname === "/settings"}
        />
      </nav>
    </div>
  );
}

function BottomLink({
  href,
  label,
  icon: Icon,
  active,
  badge,
}: {
  href: string;
  label: string;
  icon: typeof Home;
  active: boolean;
  badge?: number;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className="relative flex w-14 flex-col items-center justify-center gap-1"
    >
      <Icon
        className={cn("h-[21px] w-[21px]", active ? "text-ink" : "text-muted")}
        strokeWidth={active ? 2.2 : 1.8}
      />
      <span
        className={cn(
          "text-[10px] leading-none",
          active ? "text-ink" : "text-muted",
        )}
      >
        {label}
      </span>
      {badge ? (
        <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-accent" />
      ) : null}
    </Link>
  );
}
