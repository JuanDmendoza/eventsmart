import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/lib/types/supabase";
import { SESSION_ONLY_COOKIE, authCookieOptions } from "./cookies";

/**
 * Crea el cliente de Supabase para Server Components, Server Actions y Route Handlers.
 * `sessionOnly` fuerza la duración de las cookies de sesión (por defecto, la que eligió el usuario al entrar).
 */
export async function createClient(opts?: { sessionOnly?: boolean }) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY en el entorno.");
  }

  const cookieStore = await cookies();
  const sessionOnly = opts?.sessionOnly ?? cookieStore.has(SESSION_ONLY_COOKIE);

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, authCookieOptions(options, sessionOnly));
          });
        } catch {
          // En Server Components de solo lectura `cookies().set` lanza error; es seguro ignorarlo.
        }
      },
    },
  });
}
