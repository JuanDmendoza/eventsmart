import type { CookieOptions } from "@supabase/ssr";

/* =========================================================
   Duración de la sesión ("Recordarme por 30 días" del login).
   - Con la casilla: las cookies de sesión duran 30 días desde la última
     actividad (cada refresco del token las vuelve a extender).
   - Sin ella: cookies de sesión del navegador, se borran al cerrarlo.
   La elección se guarda en una cookie marcadora que leen el proxy
   y el cliente de Supabase del servidor.
   ========================================================= */

export const SESSION_ONLY_COOKIE = "es-session-only";

export const REMEMBER_MAX_AGE = 60 * 60 * 24 * 30;

export function authCookieOptions(options: CookieOptions, sessionOnly: boolean): CookieOptions {
  // maxAge 0 / fecha pasada = borrar la cookie (cerrar sesión): se respeta tal cual.
  if (options.maxAge === 0) return options;
  if (sessionOnly) return { ...options, maxAge: undefined, expires: undefined };
  return { ...options, maxAge: Math.min(options.maxAge ?? REMEMBER_MAX_AGE, REMEMBER_MAX_AGE), expires: undefined };
}
