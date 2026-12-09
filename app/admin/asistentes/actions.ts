"use server";

import { createHash, randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { sendLater } from "@/lib/mail/send";
import { buildCancelledMails, buildIssuedMails } from "@/lib/mail/tickets";
import { notifyWaitlistLater } from "@/lib/mail/waitlist";
import { isPassName } from "@/lib/passes";
import { createClient } from "@/lib/supabase/server";
import type { PassType } from "@/lib/types";

type Field = "holder" | "doc" | "pass" | "zone" | "gateId" | "ownerEmail";
export type ReservationState = { error?: string; fields?: Partial<Record<Field, string>>; code?: string } | undefined;

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const isId = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

/**
 * "TKT-7KQ2M9XHTA": 10 caracteres al azar (sin 0/O/1/I), igual que public.new_ticket_code().
 * Un código corto (p. ej. 6 dígitos) se puede adivinar y el QR solo lleva el código.
 */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => `TKT-${Array.from({ length: 10 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("")}`;

/** Emite un boleto nuevo para el evento (venta en taquilla, cortesía, reposición…). */
export async function createReservation(_prev: ReservationState, fd: FormData): Promise<ReservationState> {
  await requireRole("admin");
  const eventId = text(fd, "eventId");
  const input = {
    holder: text(fd, "holder"),
    doc: text(fd, "doc").toUpperCase(),
    pass: text(fd, "pass").replace(/\s+/g, " ") as PassType,
    zone: text(fd, "zone"),
    gateId: text(fd, "gateId"),
    adult: fd.get("adult") === "on",
    ownerEmail: text(fd, "ownerEmail").toLowerCase(),
  };

  const fields: NonNullable<ReservationState>["fields"] = {};
  if (!input.holder || input.holder.length > 120) fields.holder = "Escribe el nombre del titular.";
  if (!/^[0-9A-Z.\-]{5,20}$/.test(input.doc)) fields.doc = "Documento inválido (solo números, letras, puntos y guiones).";
  if (!isPassName(input.pass)) fields.pass = "Escribe el tipo de pase (máx. 40 caracteres).";
  if (!input.zone || input.zone.length > 80) fields.zone = "Indica la zona.";
  if (input.gateId && !isId(input.gateId)) fields.gateId = "Puerta inválida.";
  if (input.ownerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.ownerEmail)) fields.ownerEmail = "Correo inválido.";
  if (!isId(eventId)) return { error: "Solicitud inválida." };
  if (Object.keys(fields).length > 0) return { error: "Revisa los campos marcados.", fields };

  const supabase = await createClient();
  const [eventRes, statsRes, gateRes, ownerRes] = await Promise.all([
    supabase.from("events").select("id, status, capacity").eq("id", eventId).maybeSingle(),
    supabase.from("event_stats").select("reserved").eq("event_id", eventId).maybeSingle(),
    input.gateId ? supabase.from("gates").select("id").eq("id", input.gateId).eq("event_id", eventId).maybeSingle() : Promise.resolve(null),
    input.ownerEmail ? supabase.from("profiles").select("id").eq("email", input.ownerEmail).maybeSingle() : Promise.resolve(null),
  ]);

  const event = eventRes.data;
  if (!event) return { error: "El evento ya no existe." };
  if (event.status === "done") return { error: "El evento ya finalizó: no se pueden emitir boletos." };
  if (Number(statsRes.data?.reserved ?? 0) >= event.capacity) return { error: "El evento alcanzó su aforo máximo." };
  if (gateRes && !gateRes.data) return { error: "Revisa los campos marcados.", fields: { gateId: "La puerta no pertenece a este evento." } };
  if (ownerRes && !ownerRes.data) return { error: "Revisa los campos marcados.", fields: { ownerEmail: "No hay ninguna cuenta con ese correo." } };

  // El código es único: si justo se repite, se intenta con otro.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newCode();
    const { error } = await supabase.from("tickets").insert({
      code,
      event_id: eventId,
      owner_id: ownerRes?.data?.id ?? null,
      holder_name: input.holder,
      holder_doc: input.doc,
      pass: input.pass,
      zone: input.zone,
      gate_id: input.gateId || null,
      adult: input.adult,
      qr_hash: createHash("sha256").update(code).digest("hex"),
    });
    if (!error) {
      // Si el boleto quedó a nombre de una cuenta, el cliente recibe la confirmación con su QR.
      if (ownerRes?.data) sendLater(() => buildIssuedMails(supabase, [code]));
      revalidatePath("/admin", "layout");
      return { code };
    }
    // P0001: regla de la base (p. ej. aforo lleno por una reserva simultánea); el mensaje ya es para el usuario.
    if (error.code === "P0001") return { error: error.message };
    if (error.code !== "23505") return { error: `No se pudo emitir el boleto: ${error.message}` };
  }
  return { error: "No se pudo generar un código único. Intenta de nuevo." };
}

/** Cancela o reactiva un boleto. Un boleto que ya ingresó no se toca. */
export async function setTicketCancelled(code: string, cancelled: boolean): Promise<{ error?: string }> {
  await requireRole("admin");
  if (typeof code !== "string" || !/^[A-Z0-9-]{1,40}$/.test(code) || typeof cancelled !== "boolean") return { error: "Solicitud inválida." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tickets")
    .update({ status: cancelled ? "Cancelado" : "Confirmado" })
    .eq("code", code)
    .eq("status", cancelled ? "Confirmado" : "Cancelado")
    .select("id, event_id");
  if (error) return { error: error.code === "P0001" ? error.message : `No se pudo actualizar el boleto: ${error.message}` };
  if (!data?.length) return { error: "El boleto cambió de estado mientras tanto. Recarga la página." };

  // Aviso al dueño (si tiene cuenta): cancelado, o confirmación con el QR si se reactivó.
  sendLater(() => (cancelled ? buildCancelledMails(supabase, [code]) : buildIssuedMails(supabase, [code])));
  // Se liberó un lugar: aviso a la lista de espera.
  if (cancelled) notifyWaitlistLater(data[0].event_id);

  revalidatePath("/admin", "layout");
  return {};
}
