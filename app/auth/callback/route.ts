import { NextResponse, type NextRequest } from "next/server";
import { homeFor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

/**
 * Regreso desde Google (OAuth de Supabase): cambia el código por la sesión
 * y lleva al usuario a su zona según el rol.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const nextParam = url.searchParams.get("next") ?? "";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") && !nextParam.startsWith("/\\") ? nextParam : null;
  const to = (path: string) => NextResponse.redirect(new URL(path, url.origin));

  // Google devolvió un error (p. ej. el usuario canceló) o falta el código.
  if (!code) return to("/login?error=google");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    console.error(`[google] No se pudo completar el acceso: ${error?.message ?? "sin usuario"}`);
    return to("/login?error=google");
  }

  const { data: profile } = await supabase.from("profiles").select("role, active").eq("id", data.user.id).single();
  if (!profile?.active) {
    await supabase.auth.signOut();
    return to(profile ? "/login?error=inactive" : "/login?error=google");
  }

  const home = homeFor(profile.role as UserRole);
  // Mismo criterio que el login con correo: `next` solo si cae dentro de la zona del rol.
  return to(next && (next.startsWith(home) || home === "/admin") ? next : home);
}
