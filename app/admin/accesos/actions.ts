"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { error?: string };

const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

/** Detiene o reanuda todas las validaciones del evento en todas sus puertas. */
export async function setValidationPaused(eventId: string, paused: boolean): Promise<ActionResult> {
  await requireRole("admin");
  if (!isId(eventId) || typeof paused !== "boolean") return { error: "Solicitud inválida." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("events").update({ validation_paused: paused }).eq("id", eventId).select("id");
  if (error) return { error: `No se pudo ${paused ? "pausar" : "reanudar"} la validación: ${error.message}` };
  if (!data?.length) return { error: "El evento ya no existe." };

  revalidatePath("/admin", "layout");
  return {};
}

// ---------- Puertas ----------

export type GateFormState = { error?: string; ok?: boolean; fields?: Partial<Record<"name" | "zone" | "terminal", string>> } | undefined;

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/** Crea o edita una puerta del evento. */
export async function saveGate(_prev: GateFormState, fd: FormData): Promise<GateFormState> {
  await requireRole("admin");
  const id = text(fd, "id") || null;
  const eventId = text(fd, "eventId");
  const input = { name: text(fd, "name"), zone: text(fd, "zone"), terminal: text(fd, "terminal") || null };

  const fields: NonNullable<GateFormState>["fields"] = {};
  if (!input.name || input.name.length > 60) fields.name = "Escribe un nombre (máx. 60 caracteres).";
  if (!input.zone || input.zone.length > 80) fields.zone = "Indica la zona o acceso (máx. 80 caracteres).";
  if (input.terminal && input.terminal.length > 20) fields.terminal = "Máximo 20 caracteres.";
  if (!isId(eventId) || (id && !isId(id))) return { error: "Solicitud inválida." };
  if (Object.keys(fields).length > 0) return { error: "Revisa los campos marcados.", fields };

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("gates").update(input).eq("id", id).eq("event_id", eventId)
    : await supabase.from("gates").insert({ ...input, event_id: eventId });
  if (error) {
    if (error.code === "23505") return { error: "Ya existe una puerta con ese nombre en este evento.", fields: { name: "Elige otro nombre." } };
    return { error: `No se pudo guardar la puerta: ${error.message}` };
  }

  revalidatePath("/admin", "layout");
  return { ok: true };
}

/**
 * Borra una puerta. Sus boletos quedan "por asignar" y el historial de accesos se conserva
 * sin puerta (llaves foráneas "on delete set null"). La interfaz pide confirmación antes.
 */
export async function deleteGate(gateId: string): Promise<ActionResult> {
  await requireRole("admin");
  if (!isId(gateId)) return { error: "Solicitud inválida." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("gates").delete().eq("id", gateId).select("id");
  if (error) return { error: `No se pudo borrar la puerta: ${error.message}` };
  if (!data?.length) return { error: "La puerta ya no existe." };

  revalidatePath("/admin", "layout");
  return {};
}

// ---------- Incidencias ----------

export async function setIncidentResolved(id: number, resolved: boolean): Promise<ActionResult> {
  await requireRole("admin");
  if (!Number.isInteger(id) || typeof resolved !== "boolean") return { error: "Solicitud inválida." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("incidents").update({ resolved }).eq("id", id).select("id");
  if (error) return { error: `No se pudo actualizar la incidencia: ${error.message}` };
  if (!data?.length) return { error: "La incidencia ya no existe." };

  revalidatePath("/admin/accesos");
  return {};
}
