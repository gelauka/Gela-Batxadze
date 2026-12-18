"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";

import { dictionaries, localeTags, type Dict } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/types";

type I18nValue = {
  locale: Locale;
  dict: Dict;
  t: (key: keyof Dict) => string;
  tag: string;
};

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const value = useMemo<I18nValue>(() => {
    const dict = dictionaries[locale];
    return {
      locale,
      dict,
      t: (key: keyof Dict) => dict[key],
      tag: localeTags[locale],
    };
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) {
    throw new Error("useI18n must be used inside I18nProvider");
  }
  return value;
}
