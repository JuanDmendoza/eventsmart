import { NextResponse, type NextRequest } from "next/server";
import { afterLogin } from "@/lib/auth";
import { LOCALE_COOKIE, defaultLocale, isLocale, localizePath } from "@/lib/i18n/config";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

/**
 * Regreso de los enlaces de Supabase: acceso con Google, confirmación de correo y
 * recuperación de contraseña (next=/restablecer). Cambia el código por la sesión
 * y lleva al usuario a `next` o a su zona según el rol, en el idioma en que pidió el enlace
 * (`lang`, que agregan las acciones de app/[lang]/(auth)/actions.ts).
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const nextParam = url.searchParams.get("next") ?? "";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") && !nextParam.startsWith("/\\") ? nextParam : null;
  const langParam = url.searchParams.get("lang");
  const cookieLang = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(langParam) ? langParam : isLocale(cookieLang) ? cookieLang : defaultLocale;
  const to = (path: string) => NextResponse.redirect(new URL(localizePath(locale, path), url.origin));

  // Enlace de correo vencido o ya usado (Supabase lo informa en la URL) vs. error del acceso con Google.
  const failed = next === "/restablecer" ? "/recuperar?error=link" : url.searchParams.has("error_code") ? "/login?error=link" : "/login?error=google";

  // Google devolvió un error (p. ej. el usuario canceló), el enlace venció o falta el código.
  if (!code) return to(failed);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    console.error(`[callback] No se pudo completar el acceso: ${error?.message ?? "sin usuario"}`);
    // Un enlace de correo (confirmación) que falla aquí casi siempre es uno vencido o abierto en otro navegador.
    return to(next === "/restablecer" ? failed : "/login?error=link");
  }

  const { data: profile } = await supabase.from("profiles").select("role, active").eq("id", data.user.id).single();
  if (!profile?.active) {
    await supabase.auth.signOut();
    return to(profile ? "/login?error=inactive" : "/login?error=google");
  }

  // Mismo criterio que el login con correo (ver afterLogin en lib/auth.ts).
  return to(afterLogin(profile.role as UserRole, next));
}
