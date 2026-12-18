export const SUPABASE_URL =
  process.env.SUPABASE_URL ?? "http://gateway:8000";

export const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY ?? "";

export const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

export const IS_PROD = process.env.NODE_ENV === "production";

export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
export const ALLOWED_VIDEO_TYPES = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-m4v",
];

export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
];
