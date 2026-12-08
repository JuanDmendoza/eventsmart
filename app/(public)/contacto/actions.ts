"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { contactTopics } from "@/components/contact/contactData";
import { createClient } from "@/lib/supabase/server";

export type ContactState = { error?: string; sent?: boolean; fields?: Partial<Record<"name" | "email" | "message" | "ticket", string>> } | undefined;

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/**
 * Hash de la IP de quien envía, para el límite de envíos por IP de la base. Solo se guarda el hash.
 * En producción detrás de un proxy (Vercel, Cloudflare) la IP real llega en x-forwarded-for.
 */
async function clientIpHash() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim();
  return ip ? createHash("sha256").update(`eventsmart-contacto:${ip}`).digest("hex") : null;
}

/** Guarda el mensaje para que el equipo lo atienda desde el panel (Admin → Mensajes). */
export async function sendContactMessage(_prev: ContactState, fd: FormData): Promise<ContactState> {
  // Campo trampa invisible: los bots lo llenan, las personas no. Se responde "enviado" sin guardar.
  if (text(fd, "website")) return { sent: true };

  const input = {
    name: text(fd, "name"),
    email: text(fd, "email").toLowerCase(),
    topic: text(fd, "topic"),
    ticket_code: text(fd, "ticket").toUpperCase() || null,
    message: text(fd, "message"),
  };

  const fields: NonNullable<ContactState>["fields"] = {};
  if (!input.name || input.name.length > 120) fields.name = "Escribe tu nombre.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email) || input.email.length > 254) fields.email = "Escribe un correo válido.";
  if (!input.message || input.message.length > 4000) fields.message = "Escribe tu mensaje (máx. 4000 caracteres).";
  if (input.ticket_code && !/^[A-Z0-9-]{1,40}$/.test(input.ticket_code)) fields.ticket = "Código inválido (ej. TKT-99214).";
  if (Object.keys(fields).length > 0) return { error: "Revisa los campos marcados.", fields };
  if (!(contactTopics as readonly string[]).includes(input.topic)) return { error: "Elige un motivo de la lista." };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const { error } = await supabase
    .from("contact_messages")
    .insert({ ...input, user_id: data?.claims?.sub ?? null, ip_hash: await clientIpHash() });
  if (error) {
    // P0001: límite de envíos (public.limit_contact_messages); el mensaje ya es para el usuario.
    if (error.code === "P0001") return { error: error.message };
    console.error(`[contacto] No se pudo guardar el mensaje: ${error.message}`);
    return { error: "No pudimos enviar tu mensaje. Intenta de nuevo en unos minutos." };
  }
  return { sent: true };
}
