"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Marca un mensaje de contacto como atendido (o lo vuelve a dejar pendiente). */
export async function setMessageHandled(id: number, handled: boolean): Promise<{ error?: string }> {
  await requireRole("admin");
  if (!Number.isInteger(id) || typeof handled !== "boolean") return { error: "Solicitud inválida." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("contact_messages").update({ handled }).eq("id", id).select("id");
  if (error) return { error: `No se pudo actualizar el mensaje: ${error.message}` };
  if (!data?.length) return { error: "El mensaje ya no existe." };

  revalidatePath("/admin/mensajes");
  return {};
}
