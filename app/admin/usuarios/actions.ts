"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

const ROLES: UserRole[] = ["admin", "staff", "user"];

export type RoleResult = { error?: string };

/** Cambia el rol de un usuario. Un admin no puede cambiarse el suyo (evita quedarse sin acceso al panel). */
export async function updateUserRole(userId: string, role: UserRole): Promise<RoleResult> {
  const me = await requireRole("admin");
  if (typeof userId !== "string") return { error: "Solicitud inválida." };
  if (!ROLES.includes(role)) return { error: "Rol inválido." };
  if (userId === me.id) return { error: "No puedes cambiar tu propio rol." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").update({ role }).eq("id", userId).select("id");
  if (error) return { error: `No se pudo cambiar el rol: ${error.message}` };
  if (!data?.length) return { error: "El usuario ya no existe o no tienes permiso para editarlo." };

  revalidatePath("/admin/usuarios");
  return {};
}

/**
 * Desactiva o reactiva una cuenta. Las cuentas nunca se borran: así sus boletos y lecturas
 * en puerta conservan a quién pertenecen. Una cuenta desactivada no puede iniciar sesión
 * y pierde sus permisos en la base (ver app_role() en supabase/schema.sql).
 */
export async function setUserActive(userId: string, active: boolean): Promise<RoleResult> {
  const me = await requireRole("admin");
  // Los argumentos llegan del navegador: "false" (texto) sería verdadero y haría lo contrario.
  if (typeof userId !== "string" || typeof active !== "boolean") return { error: "Solicitud inválida." };
  if (userId === me.id) return { error: "No puedes desactivar tu propia cuenta." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ active, deactivated_at: active ? null : new Date().toISOString() })
    .eq("id", userId)
    .select("id");
  if (error) return { error: `No se pudo ${active ? "reactivar" : "desactivar"} la cuenta: ${error.message}` };
  if (!data?.length) return { error: "El usuario ya no existe o no tienes permiso para editarlo." };

  revalidatePath("/admin/usuarios");
  return {};
}
