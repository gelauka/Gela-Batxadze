import { NextResponse, type NextRequest } from "next/server";

import { apiContext, jsonError } from "@/lib/api";
import { ALLOWED_IMAGE_TYPES, AVATAR_MAX_BYTES } from "@/lib/env";

export const runtime = "nodejs";

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export async function POST(request: NextRequest) {
  const { supabase, userId } = await apiContext();
  if (!userId) return jsonError("unauthorized", 401);

  const contentType = (request.headers.get("content-type") ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const declared = Number(request.headers.get("content-length") ?? 0);

  if (!ALLOWED_IMAGE_TYPES.includes(contentType)) {
    return jsonError("unsupportedFormat", 415);
  }
  if (!declared || declared > AVATAR_MAX_BYTES) {
    return jsonError("fileTooLarge", 413);
  }

  const body = Buffer.from(await request.arrayBuffer());
  const objectPath = `${userId}/${crypto.randomUUID()}.${
    EXTENSIONS[contentType] ?? "jpg"
  }`;

  const { error: uploadError } = await supabase.storage
    .from("avatars")
    .upload(objectPath, body, { contentType, upsert: false });

  if (uploadError) return jsonError(uploadError.message, 500);

  const { data: previous } = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("id", userId)
    .maybeSingle();

  const { error: updateError } = await supabase
    .from("profiles")
    .update({ avatar_path: objectPath })
    .eq("id", userId);

  if (updateError) {
    await supabase.storage.from("avatars").remove([objectPath]);
    return jsonError(updateError.message, 500);
  }

  if (previous?.avatar_path) {
    await supabase.storage.from("avatars").remove([previous.avatar_path]);
  }

  return NextResponse.json({ path: objectPath });
}
