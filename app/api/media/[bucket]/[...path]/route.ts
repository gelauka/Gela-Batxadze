import { NextResponse, type NextRequest } from "next/server";

import { apiContext } from "@/lib/api";
import { SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL } from "@/lib/env";
import { isStaff } from "@/lib/auth";

/**
 * Authorised media streaming.
 *
 * Objects live in a private Supabase Storage bucket. This route decides whether
 * the visitor may see the object (owner, staff, or a published public video) and
 * then streams it with Range support so the player can seek.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ bucket: string; path: string[] }> },
) {
  const { bucket, path: segments } = await params;

  if (bucket !== "avatars" && bucket !== "videos") {
    return new NextResponse("Not found", { status: 404 });
  }

  const objectPath = segments.map(decodeURIComponent).join("/");
  const { supabase, userId, profile } = await apiContext();

  if (bucket === "videos") {
    const { data: video } = await supabase
      .from("videos")
      .select("id")
      .or(`video_path.eq.${objectPath},poster_path.eq.${objectPath}`)
      .maybeSingle();

    const ownsPath = userId ? objectPath.startsWith(`${userId}/`) : false;

    if (!video && !ownsPath && !isStaff(profile)) {
      return new NextResponse("Not found", { status: 404 });
    }
  }

  const upstreamUrl = `${SUPABASE_URL}/storage/v1/object/${bucket}/${objectPath
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;

  const headers: Record<string, string> = {
    authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    apikey: SUPABASE_SERVICE_ROLE_KEY,
  };

  const range = request.headers.get("range");
  if (range) headers.range = range;

  const upstream = await fetch(upstreamUrl, {
    headers,
    cache: "no-store",
  });

  if (!upstream.ok && upstream.status !== 206) {
    return new NextResponse("Not found", { status: upstream.status });
  }

  const passthrough = [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
    "etag",
    "last-modified",
  ];

  const responseHeaders = new Headers();
  passthrough.forEach((name) => {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  });
  if (!responseHeaders.has("accept-ranges")) {
    responseHeaders.set("accept-ranges", "bytes");
  }
  responseHeaders.set(
    "cache-control",
    bucket === "avatars" ? "private, max-age=3600" : "private, max-age=86400",
  );

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}
