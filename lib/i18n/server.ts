import { cookies, headers } from "next/headers";

import { LOCALE_COOKIE, resolveLocale } from "@/lib/i18n/config";
import { dictionaries, localeTags, type Dict } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/types";

export async function getLocale(): Promise<Locale> {
  const [store, hdrs] = await Promise.all([cookies(), headers()]);
  return resolveLocale(
    store.get(LOCALE_COOKIE)?.value,
    hdrs.get("accept-language"),
  );
}

export async function getDictionary(): Promise<{
  locale: Locale;
  dict: Dict;
  t: (key: keyof Dict) => string;
  tag: string;
}> {
  const locale = await getLocale();
  const dict = dictionaries[locale];
  return {
    locale,
    dict,
    t: (key: keyof Dict) => dict[key],
    tag: localeTags[locale],
  };
}
