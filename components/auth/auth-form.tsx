"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, Input, Notice } from "@/components/ui/field";
import { signInAction, signUpAction, type AuthState } from "@/lib/actions/auth";
import { useI18n } from "@/lib/i18n/client";
import type { Dict } from "@/lib/i18n/dictionaries";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { t, dict } = useI18n();
  const action = mode === "login" ? signInAction : signUpAction;
  const [state, formAction, pending] = useActionState<AuthState, FormData>(
    action,
    null,
  );

  const message = state?.error
    ? dict[state.error as keyof Dict] ?? t("genericError")
    : null;

  return (
    <form action={formAction} className="space-y-4">
      {mode === "register" ? (
        <>
          <Field label={t("displayName")} htmlFor="display_name">
            <Input
              id="display_name"
              name="display_name"
              autoComplete="name"
              maxLength={60}
              required
            />
          </Field>
          <Field
            label={t("username")}
            htmlFor="username"
            hint={t("usernameHint")}
          >
            <Input
              id="username"
              name="username"
              autoComplete="username"
              pattern="[A-Za-z0-9_]{3,20}"
              maxLength={20}
              required
            />
          </Field>
        </>
      ) : null}

      <Field label={t("email")} htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
      </Field>

      <Field
        label={t("password")}
        htmlFor="password"
        hint={mode === "register" ? t("passwordHint") : undefined}
      >
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          minLength={8}
          required
        />
      </Field>

      {message ? <Notice>{message}</Notice> : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending
          ? t("loading")
          : mode === "login"
            ? t("signIn")
            : t("createAccount")}
      </Button>

      <p className="pt-1 text-center text-[13px] text-muted">
        {mode === "login" ? t("noAccount") : t("alreadyHaveAccount")}{" "}
        <Link
          href={mode === "login" ? "/register" : "/login"}
          className="font-medium text-ink underline-offset-4 hover:underline"
        >
          {mode === "login" ? t("createAccount") : t("signIn")}
        </Link>
      </p>
    </form>
  );
}
