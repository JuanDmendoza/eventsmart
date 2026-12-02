import "server-only";

import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { NavSession } from "@/components/layout/SessionProvider";

/** Boletos vigentes del usuario: de eventos que no finalizaron y no cancelados. */
async function getActiveTicketCount(userId: string) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("tickets")
    .select("id, event:events!inner(status)", { count: "exact", head: true })
    .eq("owner_id", userId)
    .neq("status", "Cancelado")
    .neq("event.status", "done");
  return count ?? 0;
}

/**
 * Sesión + contador de boletos para el navbar. Nunca rechaza: si Supabase falla,
 * el navbar cae a "invitado" en lugar de romper toda la página.
 */
export async function getNavSession(): Promise<NavSession> {
  // Fuera del try: es lo que marca la parte como dinámica y no debe quedar atrapado.
  await connection();
  try {
    const user = await getSessionUser();
    if (!user) return { user: null, ticketCount: 0 };
    const ticketCount = user.role === "user" ? await getActiveTicketCount(user.id) : 0;
    return { user, ticketCount };
  } catch {
    return { user: null, ticketCount: 0 };
  }
}
