#!/usr/bin/env node
/**
 * Seeds Studio with real data: GoTrue accounts, real video files uploaded to
 * Supabase Storage, real rows in Postgres, and a small social graph.
 *
 * Run inside the app container:
 *   docker compose -f docker-compose.base44.yml exec -T app node scripts/seed.mjs
 *
 * Safe to re-run: it skips accounts and videos that already exist.
 */
import { execFile } from "node:child_process";
import { mkdtemp, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

const URL_BASE = process.env.SUPABASE_URL ?? "http://gateway:8000";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@studio.app";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "Studio!Admin2026";
const USER_PASSWORD = process.env.SEED_USER_PASSWORD ?? "Demo!Pass2026";

const authHeaders = {
  apikey: SERVICE,
  authorization: `Bearer ${SERVICE}`,
};

const FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";

async function api(pathname, init = {}) {
  const response = await fetch(`${URL_BASE}${pathname}`, {
    ...init,
    headers: { ...authHeaders, ...(init.headers ?? {}) },
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { ok: response.ok, status: response.status, body: json };
}

async function ensureUser({ email, password, username, displayName, locale }) {
  const created = await api("/auth/v1/admin/users", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        username,
        display_name: displayName,
        locale,
      },
    }),
  });

  if (!created.ok && created.status !== 422 && created.status !== 400) {
    throw new Error(
      `could not create ${email}: ${created.status} ${JSON.stringify(created.body)}`,
    );
  }

  const found = await api(
    `/rest/v1/profiles?username=eq.${encodeURIComponent(username)}&select=id,username`,
  );

  const profile = Array.isArray(found.body) ? found.body[0] : null;
  if (!profile) {
    throw new Error(`profile for ${username} was not created by the trigger`);
  }

  return profile.id;
}

const CREATORS = [
  {
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    username: "studio",
    displayName: "Studio Team",
    locale: "en",
    role: "admin",
    bio: "Curating the quiet corner of short video.",
  },
  {
    email: "luka@studio.app",
    password: USER_PASSWORD,
    username: "luka",
    displayName: "Luka Beridze",
    locale: "ka",
    role: "user",
    bio: "Tbilisi. Morning light, slow cuts, 35mm.",
  },
  {
    email: "nino@studio.app",
    password: USER_PASSWORD,
    username: "nino",
    displayName: "Nino Kvaratskhelia",
    locale: "ka",
    role: "user",
    bio: "Rooftops and long exposures.",
  },
  {
    email: "mira@studio.app",
    password: USER_PASSWORD,
    username: "mira",
    displayName: "Mira Volkova",
    locale: "ru",
    role: "user",
    bio: "Ночные поездки, тихий монтаж.",
  },
];

const CLIPS = [
  {
    author: "luka",
    caption: "Morning light over Tbilisi — no filter, just 6am.",
    text: "06H00 TBILISI",
    colors: ["0x1a1a24", "0x4a2f22"],
  },
  {
    author: "nino",
    caption: "Rooftop session, golden hour.",
    text: "ROOFTOP 1940",
    colors: ["0x241a2b", "0x5a3a2a"],
  },
  {
    author: "mira",
    caption: "Ночная поездка без пункта назначения.",
    text: "NIGHT DRIVE",
    colors: ["0x101a2a", "0x2a1a3a"],
  },
  {
    author: "luka",
    caption: "Slow cut · 35mm · first snow of the year.",
    text: "FIRST SNOW",
    colors: ["0x1c2228", "0x3d4a52"],
  },
  {
    author: "nino",
    caption: "Studio test #04 — light leak study.",
    text: "TEST 04",
    colors: ["0x2a1a1a", "0x6a3a1a"],
  },
  {
    author: "mira",
    caption: "Тихий вечер, один кадр.",
    text: "QUIET EVENING",
    colors: ["0x14181c", "0x2a3038"],
  },
];

async function makeClip(dir, index, clip) {
  const file = path.join(dir, `clip-${index}.mp4`);
  const [c0, c1] = clip.colors;

  await run("ffmpeg", [
    "-y",
    "-f",
    "lavfi",
    "-i",
    `gradients=s=720x1280:c0=${c0}:c1=${c1}:x0=120:y0=100:x1=640:y1=1180:d=7:speed=0.015`,
    "-vf",
    `drawtext=fontfile=${FONT}:text='${clip.text}':fontcolor=white@0.92:fontsize=44:x=(w-text_w)/2:y=(h-text_h)/2,` +
      `drawtext=fontfile=${FONT}:text='STUDIO':fontcolor=white@0.35:fontsize=20:x=(w-text_w)/2:y=h-120`,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-pix_fmt",
    "yuv420p",
    "-r",
    "30",
    "-t",
    "7",
    file,
  ]);

  const poster = path.join(dir, `clip-${index}.jpg`);
  await run("ffmpeg", [
    "-y",
    "-ss",
    "0.4",
    "-i",
    file,
    "-frames:v",
    "1",
    "-vf",
    "scale=720:-2",
    "-q:v",
    "4",
    poster,
  ]);

  return { file, poster };
}

async function uploadObject(bucket, objectPath, file, contentType) {
  const body = await readFile(file);
  const response = await fetch(
    `${URL_BASE}/storage/v1/object/${bucket}/${objectPath}`,
    {
      method: "POST",
      headers: {
        ...authHeaders,
        "content-type": contentType,
        "x-upsert": "true",
        "cache-control": "3600",
      },
      body,
    },
  );

  if (!response.ok) {
    throw new Error(
      `upload ${objectPath} failed: ${response.status} ${await response.text()}`,
    );
  }
}

async function main() {
  if (!SERVICE) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");

  console.log("→ accounts");
  const ids = {};
  for (const creator of CREATORS) {
    ids[creator.username] = await ensureUser(creator);
    await api(`/rest/v1/profiles?id=eq.${ids[creator.username]}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        bio: creator.bio,
        role: creator.role,
        locale: creator.locale,
        is_verified: creator.role === "admin",
      }),
    });
    console.log(`  · @${creator.username}`);
  }

  console.log("→ videos");
  const dir = await mkdtemp(path.join(tmpdir(), "studio-seed-"));
  const videoIds = [];

  for (const [index, clip] of CLIPS.entries()) {
    const authorId = ids[clip.author];

    const existing = await api(
      `/rest/v1/videos?author_id=eq.${authorId}&caption=eq.${encodeURIComponent(
        clip.caption,
      )}&select=id`,
    );
    if (Array.isArray(existing.body) && existing.body.length > 0) {
      videoIds.push({ id: existing.body[0].id, author: clip.author });
      console.log(`  · skip “${clip.caption}”`);
      continue;
    }

    const { file, poster } = await makeClip(dir, index, clip);
    const size = (await stat(file)).size;
    const base = `${authorId}/seed-${index}`;

    await uploadObject("videos", `${base}.mp4`, file, "video/mp4");
    await uploadObject("videos", `${base}.jpg`, poster, "image/jpeg");

    const inserted = await api("/rest/v1/videos", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        prefer: "return=representation",
      },
      body: JSON.stringify({
        author_id: authorId,
        caption: clip.caption,
        video_path: `${base}.mp4`,
        poster_path: `${base}.jpg`,
        duration_seconds: 7,
        width: 720,
        height: 1280,
        size_bytes: size,
        visibility: "public",
        status: "published",
      }),
    });

    if (!inserted.ok) {
      throw new Error(
        `insert video failed: ${inserted.status} ${JSON.stringify(inserted.body)}`,
      );
    }

    const id = inserted.body[0].id;
    videoIds.push({ id, author: clip.author });
    console.log(`  · ${clip.caption}`);
  }

  console.log("→ social graph");
  const handles = Object.keys(ids);

  for (const follower of handles) {
    for (const following of handles) {
      if (follower === following) continue;
      await api("/rest/v1/follows", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          prefer: "resolution=ignore-duplicates,return=minimal",
        },
        body: JSON.stringify({
          follower_id: ids[follower],
          following_id: ids[following],
        }),
      });
    }
  }

  const comments = [
    "This is beautiful.",
    "რა ლამაზია 🔥",
    "Очень атмосферно",
    "The grade on this is perfect.",
    "Need the full cut.",
  ];

  let commentIndex = 0;
  for (const video of videoIds) {
    for (const handle of handles) {
      if (handle === video.author) continue;

      await api("/rest/v1/likes", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          prefer: "resolution=ignore-duplicates,return=minimal",
        },
        body: JSON.stringify({ user_id: ids[handle], video_id: video.id }),
      });

      if (commentIndex % 2 === 0) {
        await api("/rest/v1/comments", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            prefer: "return=minimal",
          },
          body: JSON.stringify({
            video_id: video.id,
            author_id: ids[handle],
            body: comments[commentIndex % comments.length],
          }),
        });
      }

      if (commentIndex % 3 === 0) {
        await api("/rest/v1/bookmarks", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            prefer: "resolution=ignore-duplicates,return=minimal",
          },
          body: JSON.stringify({ user_id: ids[handle], video_id: video.id }),
        });
      }

      commentIndex += 1;
    }
  }

  console.log("→ views");
  for (const video of videoIds) {
    for (const handle of handles) {
      await api("/rest/v1/video_views", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          prefer: "resolution=ignore-duplicates,return=minimal",
        },
        body: JSON.stringify({ video_id: video.id, viewer_id: ids[handle] }),
      });
    }
  }

  console.log("\nDone.");
  console.log(`  admin    ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
  console.log(`  creators ${USER_PASSWORD}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
