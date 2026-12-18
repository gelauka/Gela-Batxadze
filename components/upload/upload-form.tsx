"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Film, UploadCloud, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, Notice, Select, Textarea } from "@/components/ui/field";
import { useI18n } from "@/lib/i18n/client";
import { ALLOWED_VIDEO_TYPES, MAX_VIDEO_BYTES } from "@/lib/env";
import { cn } from "@/lib/utils";

type Status = "idle" | "uploading" | "processing";

export function UploadForm() {
  const { t } = useI18n();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [visibility, setVisibility] = useState("public");
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  function accept(next: File | null) {
    setError(null);
    if (!next) return;
    if (!ALLOWED_VIDEO_TYPES.includes(next.type)) {
      setError(t("unsupportedFormat"));
      return;
    }
    if (next.size > MAX_VIDEO_BYTES) {
      setError(t("fileTooLarge"));
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setFile(next);
    setPreview(URL.createObjectURL(next));
  }

  function clear() {
    if (preview) URL.revokeObjectURL(preview);
    setFile(null);
    setPreview(null);
    setProgress(0);
    setStatus("idle");
    if (inputRef.current) inputRef.current.value = "";
  }

  function publish() {
    if (!file || status !== "idle") return;
    setError(null);
    setStatus("uploading");

    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `/api/videos?caption=${encodeURIComponent(caption)}&visibility=${visibility}`,
    );
    xhr.setRequestHeader("content-type", file.type);

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      setProgress(Math.round((event.loaded / event.total) * 100));
      if (event.loaded === event.total) setStatus("processing");
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as { id?: string };
          if (data.id) {
            router.push(`/v/${data.id}`);
            router.refresh();
            return;
          }
        } catch {
          // fall through
        }
      }
      setStatus("idle");
      setError(t("uploadFailed"));
    };

    xhr.onerror = () => {
      setStatus("idle");
      setError(t("uploadFailed"));
    };

    xhr.send(file);
  }

  const busy = status !== "idle";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <div>
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            accept(event.dataTransfer.files?.[0] ?? null);
          }}
          className={cn(
            "relative flex aspect-[9/14] w-full items-center justify-center overflow-hidden rounded-2xl border border-dashed transition-colors",
            dragging
              ? "border-accent/60 bg-accent/[0.06]"
              : "border-line bg-white/[0.02]",
          )}
        >
          {preview ? (
            <>
              <video
                src={preview}
                className="h-full w-full object-cover"
                playsInline
                muted
                loop
                autoPlay
              />
              {!busy ? (
                <button
                  type="button"
                  onClick={clear}
                  aria-label={t("cancel")}
                  className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </>
          ) : (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.06]">
                <UploadCloud className="h-5 w-5 text-muted" />
              </span>
              <span className="text-[14px] font-medium text-ink">
                {t("selectVideo")}
              </span>
              <span className="text-[12px] leading-relaxed text-muted">
                {t("dragHere")}
              </span>
            </button>
          )}

          {busy ? (
            <div className="absolute inset-x-0 bottom-0 space-y-2 bg-black/60 p-4 backdrop-blur">
              <div className="h-1 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-200"
                  style={{ width: `${status === "processing" ? 100 : progress}%` }}
                />
              </div>
              <p className="text-[11.5px] text-white/80">
                {status === "processing"
                  ? t("processingVideo")
                  : `${t("publishing")} ${progress}%`}
              </p>
            </div>
          ) : null}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={ALLOWED_VIDEO_TYPES.join(",")}
          className="hidden"
          onChange={(event) => accept(event.target.files?.[0] ?? null)}
        />
      </div>

      <div className="space-y-5">
        <div className="rounded-2xl border border-line bg-surface p-5">
          <div className="space-y-5">
            <Field label={t("caption")} htmlFor="caption" optional={t("optional")}>
              <Textarea
                id="caption"
                value={caption}
                onChange={(event) => setCaption(event.target.value)}
                maxLength={2200}
                placeholder={t("captionPlaceholder")}
                disabled={busy}
              />
            </Field>

            <Field label={t("visibility")} htmlFor="visibility">
              <Select
                id="visibility"
                value={visibility}
                onChange={(event) => setVisibility(event.target.value)}
                disabled={busy}
              >
                <option value="public">{t("public")}</option>
                <option value="private">{t("private")}</option>
              </Select>
            </Field>

            {error ? <Notice>{error}</Notice> : null}

            <div className="flex items-center justify-between gap-3 pt-1">
              <p className="flex items-center gap-1.5 text-[11.5px] text-muted">
                <Film className="h-3.5 w-3.5" /> MP4 · MOV · WebM · ≤ 200 MB
              </p>
              <Button
                type="button"
                onClick={publish}
                disabled={!file || busy}
                size="lg"
              >
                {busy ? t("publishing") : t("publish")}
              </Button>
            </div>
          </div>
        </div>

        <ul className="space-y-1.5 px-1 text-[12px] leading-relaxed text-muted">
          <li>· {t("uploadSubtitle")}</li>
          <li>· {t("caption")} — {t("optional")}</li>
        </ul>
      </div>
    </div>
  );
}
