import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/types/supabase";

/**
 * Crea el cliente de Supabase para componentes Client ("use client").
 */
export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY en el entorno.");
  }

  return createBrowserClient<Database>(url, key);
}
