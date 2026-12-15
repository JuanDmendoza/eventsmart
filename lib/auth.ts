import "server-only";

import { connection } from "next/server";
import { redirect } from "next/navigation";
import { cache } from "react";
import { splitLocale } from "@/lib/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { initialsOf } from "@/lib/text";
import type { UserRole } from "@/lib/types";

export type SessionUser = {
  id: string;
  name: string;
  initials: string;
  role: UserRole;
};

/** Usuario en sesión con su perfil, o null. Se memoiza por request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // La sesión depende del request: se marca como dinámico antes de que el cliente de Supabase use Date.now().
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;

  const { data: profile, error } = await supabase.from("profiles").select("full_name, role, active").eq("id", userId).single();
  // Un error aquí (p. ej. la base sin las columnas de supabase/schema.sql) deja a todos "sin sesión": que quede en el log.
  if (error) console.error(`[auth] No se pudo leer el perfil ${userId}: ${error.message}`);
  // Una cuenta desactivada se trata como sin sesión: no entra a ninguna zona privada.
  if (!profile?.active) return null;

  return { id: userId, name: profile.full_name, initials: initialsOf(profile.full_name), role: profile.role as UserRole };
});

/** Ruta de inicio según el rol. */
export const homeFor = (role: UserRole) => (role === "admin" ? "/admin" : role === "staff" ? "/staff" : "/mis-boletos");

/**
 * Destino tras iniciar sesión: `next` si cae dentro de la zona del rol (un cliente no va a /admin)
 * o es una página de cualquier cuenta (ficha de un evento, perfil, nueva contraseña); si no, el inicio del rol.
 * Devuelve la ruta sin idioma: para la parte pública, quien redirige le antepone el suyo (localizePath).
 */
export const afterLogin = (role: UserRole, rawNext: string | null) => {
  // `next` se compara sin idioma ("/en/perfil" → "/perfil"); quien redirige vuelve a localizarlo.
  const next = rawNext ? splitLocale(rawNext).path : null;
  const home = homeFor(role);
  const shared = next && (next.startsWith("/eventos/") || next === "/perfil" || next === "/restablecer");
  // "/admin" o "/admin/…", nunca "/administrador" (misma regla que proxy.ts).
  const own = next === home || next?.startsWith(`${home}/`);
  return next && (own || home === "/admin" || shared) ? next : home;
};

/** Exige uno de los roles indicados; si no, redirige al login o al inicio del usuario. */
export async function requireRole(...roles: UserRole[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}
