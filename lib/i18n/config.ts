/* =========================================================
   Idiomas de la parte pública (catálogo, cuenta, Mis Boletos,
   correos). El panel de admin y el de staff siguen en español
   y sin prefijo en la URL.
   Utilidades puras: sirven en el proxy, el servidor, el cliente
   y los tests.
   ========================================================= */

export const locales = ["es", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "es";

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (locales as readonly string[]).includes(v);

/** Cookie con el último idioma elegido (la deja el proxy al visitar una página con prefijo). */
export const LOCALE_COOKIE = "NEXT_LOCALE";

/**
 * Cabecera con el idioma de la página desde la que llega la petición. La pone el proxy (y borra la que
 * mande el navegador); la leen las server actions y los route handlers, que no tienen `next/root-params`.
 */
export const LOCALE_HEADER = "x-eventsmart-locale";

/** Locale de Intl para fechas y números. */
export const intlLocale = (locale: Locale) => (locale === "en" ? "en-US" : "es-CO");

/** Zonas que no se traducen ni llevan prefijo de idioma. */
const UNLOCALIZED = ["/admin", "/staff", "/api", "/auth", "/_next"];

const startsWithSegment = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`);

/** Si la ruta es de las zonas sin idioma (admin, staff, API, callback de Supabase). */
export const isUnlocalizedPath = (path: string) => UNLOCALIZED.some((p) => startsWithSegment(path, p));

/** "/en/eventos/x" → { locale: "en", path: "/eventos/x" }; sin prefijo → { locale: null, path }. */
export function splitLocale(pathname: string): { locale: Locale | null; path: string } {
  const first = pathname.split("/")[1];
  if (isLocale(first)) return { locale: first, path: pathname.slice(first.length + 1) || "/" };
  return { locale: null, path: pathname };
}

/**
 * Antepone el idioma a una ruta interna de la parte pública: "/mis-boletos" → "/en/mis-boletos".
 * Deja igual las rutas sin idioma (/admin, /staff…), las que ya lo tienen y las URL externas.
 */
export function localizePath(locale: Locale, path: string): string {
  if (!path.startsWith("/") || path.startsWith("//") || isUnlocalizedPath(path)) return path;
  if (splitLocale(path).locale) return path;
  return path === "/" ? `/${locale}` : path.startsWith("/?") || path.startsWith("/#") ? `/${locale}${path.slice(1)}` : `/${locale}${path}`;
}

/** Misma página en otro idioma: "/en/eventos/x" → "/es/eventos/x". */
export function switchLocalePath(pathname: string, to: Locale): string {
  return localizePath(to, splitLocale(pathname).path);
}

/**
 * Idioma preferido según la cabecera Accept-Language ("en-US,en;q=0.9,es;q=0.8" → "en").
 * Solo se mira el idioma (no la región); sin coincidencias, el idioma por defecto.
 */
export function negotiateLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return defaultLocale;
  const ranked = acceptLanguage
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { lang: tag.trim().toLowerCase().split("-")[0], q: q ? Number(q.slice(2)) : 1, i };
    })
    .filter((x) => x.lang && Number.isFinite(x.q) && x.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i);
  return ranked.find((x) => isLocale(x.lang))?.lang as Locale | undefined ?? defaultLocale;
}
