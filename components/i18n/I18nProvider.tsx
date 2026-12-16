"use client";

import { createContext, use } from "react";
import { defaultLocale, getDictionary, localizePath, type Locale } from "@/lib/i18n";

/* =========================================================
   Idioma de la página para los Client Components. Lo pone el
   layout de app/[lang]; los Server Components usan en cambio
   getPageDictionary() (lib/i18n/page.ts).
   ========================================================= */

const LocaleContext = createContext<Locale>(defaultLocale);

export default function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

export const useLocale = () => use(LocaleContext);

/** Textos del idioma de la página. */
export const useT = () => getDictionary(use(LocaleContext));

/** Ruta interna con el prefijo del idioma de la página ("/mis-boletos" → "/en/mis-boletos"). */
export function useLocalePath() {
  const locale = use(LocaleContext);
  return (path: string) => localizePath(locale, path);
}
