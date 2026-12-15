import type { Metadata } from "next";
import { defaultLocale, getDictionary, isLocale, localizePath, locales, type Dictionary, type Locale } from "@/lib/i18n";

/* =========================================================
   Metadata de las páginas de app/[lang]: título traducido y
   enlaces alternos (hreflang) a la misma página en cada idioma,
   para que los buscadores muestren la versión correcta.
   ========================================================= */

export const toLocale = (value: string): Locale => (isLocale(value) ? value : defaultLocale);

/** Título y enlaces alternos de `path` (ruta sin idioma, p. ej. "/contacto"). */
export function localizedMetadata(locale: Locale, path: string, title?: string): Metadata {
  const t = getDictionary(locale);
  return {
    ...(title ? { title: t.meta.title(title) } : {}),
    alternates: {
      canonical: localizePath(locale, path),
      languages: {
        ...Object.fromEntries(locales.map((l) => [l, localizePath(l, path)])),
        "x-default": localizePath(defaultLocale, path),
      },
    },
  };
}

/**
 * generateMetadata listo para una página fija:
 *   export const generateMetadata = metadataFor("/contacto", (t) => t.meta.contact);
 */
export const metadataFor =
  (path: string, title?: (t: Dictionary) => string) =>
  async ({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> => {
    const locale = toLocale((await params).lang);
    return localizedMetadata(locale, path, title?.(getDictionary(locale)));
  };
