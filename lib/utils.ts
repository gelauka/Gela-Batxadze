import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

import { localeTags } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCount(value: number, locale: Locale = "en") {
  if (!Number.isFinite(value) || value <= 0) return "0";
  return new Intl.NumberFormat(localeTags[locale], {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function timeAgo(iso: string, locale: Locale = "en") {
  const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
  const abs = Math.abs(seconds);
  const rtf = new Intl.RelativeTimeFormat(localeTags[locale], {
    numeric: "auto",
  });

  if (abs < 60) return rtf.format(Math.trunc(seconds), "second");
  if (abs < 3600) return rtf.format(Math.trunc(seconds / 60), "minute");
  if (abs < 86_400) return rtf.format(Math.trunc(seconds / 3600), "hour");
  if (abs < 604_800) return rtf.format(Math.trunc(seconds / 86_400), "day");
  if (abs < 2_592_000) return rtf.format(Math.trunc(seconds / 604_800), "week");
  if (abs < 31_536_000)
    return rtf.format(Math.trunc(seconds / 2_592_000), "month");
  return rtf.format(Math.trunc(seconds / 31_536_000), "year");
}

export function formatDate(iso: string, locale: Locale = "en") {
  return new Intl.DateTimeFormat(localeTags[locale], {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function avatarUrl(path: string | null | undefined) {
  return path ? `/api/media/avatars/${path}` : null;
}

export function videoUrl(path: string) {
  return `/api/media/videos/${path}`;
}

export function posterUrl(path: string | null | undefined) {
  return path ? `/api/media/videos/${path}` : null;
}

/** Deterministic pastel tint used for avatar fallbacks. */
export function tintFor(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 360;
  }
  return `hsl(${hash} 42% 32%)`;
}

export function clampText(value: string, max: number) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}
