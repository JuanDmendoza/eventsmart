import "server-only";

import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, LOCALE_HEADER, defaultLocale, getDictionary, isLocale, type Locale } from "@/lib/i18n";

/* =========================================================
   Idioma en el servidor fuera de los Server Components de app/[lang]
   (que lo leen con `lang` de next/root-params, ver lib/i18n/page.ts):
   server actions y route handlers. El proxy deja el idioma de la
   página en la cabecera LOCALE_HEADER; si falta (p. ej. una acción
   llamada desde /admin), se usa la cookie y luego el idioma por defecto.
   ========================================================= */

export async function getRequestLocale(): Promise<Locale> {
  const fromHeader = (await headers()).get(LOCALE_HEADER);
  if (isLocale(fromHeader)) return fromHeader;
  const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(fromCookie) ? fromCookie : defaultLocale;
}

/** Idioma y textos de la petición en curso (server actions, route handlers). */
export async function getRequestDictionary() {
  const locale = await getRequestLocale();
  return { locale, t: getDictionary(locale) };
}
