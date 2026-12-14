import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/supabase";

/**
 * Cliente con la clave secreta de Supabase (salta RLS). SOLO para tareas del sistema que no deciden
 * nada con datos del usuario: el cron de recordatorios y los correos que siguen a una operación que la
 * base ya validó (aviso a la lista de espera, correo a quien recibe un boleto transferido).
 * Nunca lo uses para leer o escribir lo que un usuario pidió: eso va con su sesión y RLS.
 * Clave: Supabase → Project Settings → API Keys → "secret" (o la antigua "service_role").
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY en el entorno.");
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
