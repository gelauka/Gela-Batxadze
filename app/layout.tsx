import type { Metadata, Viewport } from "next";

import { AppShell } from "@/components/layout/app-shell";
import { getCurrentUser } from "@/lib/auth";
import { getUnreadNotificationCount } from "@/lib/data";
import { I18nProvider } from "@/lib/i18n/client";
import { getDictionary } from "@/lib/i18n/server";
import { createSupabaseServer } from "@/lib/supabase/server";

import "./globals.css";

export const metadata: Metadata = {
  title: "Studio",
  description: "Short video, quietly made.",
  applicationName: "Studio",
};

export const viewport: Viewport = {
  themeColor: "#07070A",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [{ locale }, user] = await Promise.all([
    getDictionary(),
    getCurrentUser(),
  ]);

  let unread = 0;
  if (user) {
    const supabase = await createSupabaseServer();
    unread = await getUnreadNotificationCount(supabase, user.id);
  }

  return (
    <html lang={locale} suppressHydrationWarning>
      <body>
        <I18nProvider locale={locale}>
          <AppShell user={user} unread={unread}>
            {children}
          </AppShell>
        </I18nProvider>
      </body>
    </html>
  );
}
