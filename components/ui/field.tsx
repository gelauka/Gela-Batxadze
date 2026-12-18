import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

const control =
  "w-full rounded-xl border border-line bg-white/[0.03] px-4 text-[15px] text-ink placeholder:text-muted/70 transition-colors focus:border-white/20 focus:bg-white/[0.05] focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:opacity-50";

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  optional,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  htmlFor?: string;
  optional?: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <label
          htmlFor={htmlFor}
          className="text-[13px] font-medium tracking-wide text-ink/90"
        >
          {label}
        </label>
        {optional ? (
          <span className="text-[11px] uppercase tracking-[0.14em] text-muted/70">
            {optional}
          </span>
        ) : null}
      </div>
      {children}
      {error ? (
        <p className="text-[12px] text-red-400">{error}</p>
      ) : hint ? (
        <p className="text-[12px] leading-relaxed text-muted/80">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(control, "h-12", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(control, "min-h-24 resize-y py-3 leading-relaxed", className)}
      {...props}
    />
  );
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(control, "h-12 appearance-none pr-10", className)}
      {...props}
    />
  );
}

export function Notice({
  tone = "error",
  children,
}: {
  tone?: "error" | "success" | "info";
  children: ReactNode;
}) {
  const tones = {
    error: "border-red-500/25 bg-red-500/10 text-red-200",
    success: "border-emerald-500/25 bg-emerald-500/10 text-emerald-200",
    info: "border-white/10 bg-white/[0.04] text-muted",
  } as const;

  return (
    <div
      role="status"
      className={cn(
        "rounded-xl border px-4 py-3 text-[13px] leading-relaxed",
        tones[tone],
      )}
    >
      {children}
    </div>
  );
}
