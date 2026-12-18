"use client";

import type { ReactNode } from "react";

export function ActionForm({
  action,
  confirm,
  children,
  className,
}: {
  action: (formData: FormData) => void | Promise<void>;
  confirm?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <form
      action={action}
      className={className}
      onSubmit={(event) => {
        if (confirm && !window.confirm(confirm)) {
          event.preventDefault();
        }
      }}
    >
      {children}
    </form>
  );
}
