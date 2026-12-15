import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  LOCALE_COOKIE,
  LOCALE_HEADER,
  isLocale,
  isUnlocalizedPath,
  localizePath,
  negotiateLocale,
  splitLocale,
  type Locale,
} from "@/lib/i18n/config";
import { SESSION_ONLY_COOKIE, authCookieOptions } from "@/lib/supabase/cookies";

/**
 * 1. Idioma: la parte pública vive bajo /es o /en. Una URL sin prefijo (enlaces viejos, correos,
 *    redirect("/login") del servidor) se redirige al idioma de la cookie NEXT_LOCALE o, si no hay,
 *    al de Accept-Language. Admin, staff, la API y el callback de Supabase no llevan idioma.
 * 2. Refresca la sesión de Supabase en cada request y hace una verificación optimista:
 *    sin sesión no se entra a las zonas privadas. El rol se comprueba en el servidor
 *    (lib/auth.ts) y, en última instancia, en las políticas RLS de la base.
 */
const PRIVATE = ["/admin", "/staff", "/mis-boletos", "/perfil"];

const ONE_YEAR = 60 * 60 * 24 * 365;

function preferredLocale(request: NextRequest): Locale {
  const fromCookie = request.cookies.get(LOCALE_COOKIE)?.value;
  return isLocale(fromCookie) ? fromCookie : negotiateLocale(request.headers.get("accept-language"));
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const { locale: urlLocale, path } = splitLocale(pathname);

  // Página pública sin idioma en la URL: a la misma página con el idioma preferido.
  if (!urlLocale && !isUnlocalizedPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = localizePath(preferredLocale(request), pathname);
    url.search = search;
    return NextResponse.redirect(url);
  }

  // Idioma de la página para las server actions y los route handlers (ver lib/i18n/server.ts).
  // Se borra siempre la que mande el navegador.
  const locale = urlLocale ?? preferredLocale(request);
  request.headers.set(LOCALE_HEADER, locale);

  let response = NextResponse.next({ request });
  const sessionOnly = request.cookies.has(SESSION_ONLY_COOKIE);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, authCookieOptions(options, sessionOnly)));
        },
      },
    },
  );

  // No poner código entre createServerClient y getClaims: es lo que refresca el token.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);

  if (!signedIn && PRIVATE.some((p) => path === p || path.startsWith(`${p}/`))) {
    const url = request.nextUrl.clone();
    url.pathname = localizePath(locale, "/login");
    // `next` va sin idioma: el login lo vuelve a localizar al redirigir (ver afterLogin en lib/auth.ts).
    url.search = `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(url);
  }

  // Recuerda el idioma elegido para las próximas URL sin prefijo (enlaces de correos, redirecciones).
  if (urlLocale && request.cookies.get(LOCALE_COOKIE)?.value !== urlLocale) {
    response.cookies.set(LOCALE_COOKIE, urlLocale, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)"],
};
