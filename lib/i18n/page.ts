import { lang } from "next/root-params";
import { defaultLocale, getDictionary, isLocale, type Locale } from "@/lib/i18n";

/* =========================================================
   Idioma en los Server Components de app/[lang]: lo da el
   segmento raíz [lang] (next/root-params), sin pasarlo por props
   y sin volver dinámica la página. No sirve en Client Components,
   server actions ni route handlers (ver lib/i18n/server.ts).
   ========================================================= */

export async function getLocale(): Promise<Locale> {
  const value = await lang();
  return isLocale(value) ? value : defaultLocale;
}

/** Idioma y textos de la página en curso. */
export async function getPageDictionary() {
  const locale = await getLocale();
  return { locale, t: getDictionary(locale) };
}
