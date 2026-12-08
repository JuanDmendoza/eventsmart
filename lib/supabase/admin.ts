import "server-only";

import { createClient } from "@supabase/supabase-js";

/**
 * Cliente con la clave secreta de Supabase (salta RLS). SOLO para tareas sin usuario en sesión,
 * como el cron de recordatorios. Nunca lo uses en acciones que dispara un usuario.
 * Clave: Supabase → Project Settings → API Keys → "secret" (o la antigua "service_role").
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY en el entorno.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
