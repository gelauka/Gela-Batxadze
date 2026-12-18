import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth/auth-form";
import { AuthLayout } from "@/components/auth/auth-layout";
import { getCurrentUser } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n/server";

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) redirect("/");

  const { t } = await getDictionary();

  return (
    <AuthLayout title={t("createAccount")} subtitle={t("createAccountSubtitle")}>
      <AuthForm mode="register" />
    </AuthLayout>
  );
}
