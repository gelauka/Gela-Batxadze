import { execFile } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { stat, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";

import { NextResponse, type NextRequest } from "next/server";

import { apiContext, isActive, jsonError } from "@/lib/api";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { ALLOWED_VIDEO_TYPES, MAX_VIDEO_BYTES } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const run = promisify(execFile);

const EXTENSIONS: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "video/x-m4v": "m4v",
};

type ProbeResult = {
  duration: number;
  width: number;
  height: number;
};

async function probe(file: string): Promise<ProbeResult | null> {
  try {
    const { stdout } = await run("ffprobe", [
      "-v",
      "error",
      "-print_format",
      "json",
      "-show_format",
      "-show_streams",
      file,
    ]);
    const parsed = JSON.parse(stdout) as {
      streams?: Array<{
        codec_type?: string;
        width?: number;
        height?: number;
        duration?: string;
      }>;
      format?: { duration?: string };
    };
    const video = parsed.streams?.find((s) => s.codec_type === "video");
    if (!video) return null;

    const duration = Number(
      parsed.format?.duration ?? video.duration ?? "0",
    );
    if (!Number.isFinite(duration) || duration <= 0) return null;

    return {
      duration: Math.round(duration * 100) / 100,
      width: video.width ?? 0,
      height: video.height ?? 0,
    };
  } catch {
    return null;
  }
}

async function makePoster(source: string, target: string) {
  for (const seek of ["0.2", "0"]) {
    try {
      await run("ffmpeg", [
        "-y",
        "-ss",
        seek,
        "-i",
        source,
        "-frames:v",
        "1",
        "-vf",
        "scale=720:-2",
        "-q:v",
        "4",
        target,
      ]);
      const info = await stat(target);
      if (info.size > 0) return true;
    } catch {
      // try the next seek offset
    }
  }
  return false;
}

export async function POST(request: NextRequest) {
  const { supabase, userId, profile } = await apiContext();

  if (!userId) return jsonError("unauthorized", 401);
  if (!isActive(profile)) return jsonError("forbidden", 403);

  const url = new URL(request.url);
  const caption = (url.searchParams.get("caption") ?? "").trim().slice(0, 2200);
  const visibility =
    url.searchParams.get("visibility") === "private" ? "private" : "public";

  const contentType = (request.headers.get("content-type") ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const declaredSize = Number(request.headers.get("content-length") ?? 0);

  if (!ALLOWED_VIDEO_TYPES.includes(contentType)) {
    return jsonError("unsupportedFormat", 415);
  }
  if (!declaredSize || declaredSize > MAX_VIDEO_BYTES) {
    return jsonError("fileTooLarge", 413);
  }
  if (!request.body) return jsonError("genericError", 400);

  const id = crypto.randomUUID();
  const ext = EXTENSIONS[contentType] ?? "mp4";
  const sourcePath = path.join(tmpdir(), `studio-${id}.${ext}`);
  const posterTmp = path.join(tmpdir(), `studio-${id}.jpg`);

  const videoObject = `${userId}/${id}.${ext}`;
  const posterObject = `${userId}/${id}.jpg`;

  try {
    await pipeline(
      Readable.fromWeb(request.body as import("stream/web").ReadableStream),
      createWriteStream(sourcePath),
    );

    const info = await probe(sourcePath);
    if (!info) return jsonError("unsupportedFormat", 415);

    const hasPoster = await makePoster(sourcePath, posterTmp);

    const { error: videoUploadError } = await supabase.storage
      .from("videos")
      .upload(videoObject, createReadStream(sourcePath), {
        contentType,
        upsert: false,
        duplex: "half",
      } as never);

    if (videoUploadError) {
      return jsonError(videoUploadError.message, 500);
    }

    if (hasPoster) {
      await supabase.storage
        .from("videos")
        .upload(posterObject, createReadStream(posterTmp), {
          contentType: "image/jpeg",
          upsert: false,
          duplex: "half",
        } as never);
    }

    const { data: inserted, error: insertError } = await supabase
      .from("videos")
      .insert({
        author_id: userId,
        caption,
        video_path: videoObject,
        poster_path: hasPoster ? posterObject : null,
        duration_seconds: info.duration,
        width: info.width,
        height: info.height,
        size_bytes: declaredSize,
        visibility,
      })
      .select("id")
      .single();

    if (insertError || !inserted) {
      await supabase.storage.from("videos").remove([videoObject, posterObject]);
      return jsonError(insertError?.message ?? "genericError", 500);
    }

    // Processing is complete: publishing is a privileged transition, so it is
    // performed with the service role after the file and metadata are in place.
    const admin = createSupabaseAdmin();
    const { error: publishError } = await admin
      .from("videos")
      .update({ status: "published", published_at: new Date().toISOString() })
      .eq("id", inserted.id)
      .eq("author_id", userId);

    if (publishError) {
      return jsonError(publishError.message, 500);
    }

    return NextResponse.json({ id: inserted.id });
  } finally {
    await Promise.all([
      unlink(sourcePath).catch(() => undefined),
      unlink(posterTmp).catch(() => undefined),
    ]);
  }
}
