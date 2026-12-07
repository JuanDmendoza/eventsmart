"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { sendMail } from "@/lib/mail/send";
import { buildIssuedMails } from "@/lib/mail/tickets";
import { DOC_RE, isPassType } from "@/lib/passes";
import { createClient } from "@/lib/supabase/server";

export type ReserveState = { error?: string; codes?: string[] } | undefined;

const MAX_QTY = 20; // tope absoluto; el real (max_per_user del evento) lo aplica la base
const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/**
 * Reserva boletos a nombre de quien está en sesión. Todas las reglas (venta abierta, pase a la venta,
 * aforo, máximo por cuenta) se comprueban en public.reserve_tickets, en una sola transacción:
 * aquí solo se valida la forma de los datos para dar mensajes claros.
 */
export async function reserveTickets(_prev: ReserveState, fd: FormData): Promise<ReserveState> {
  const user = await getSessionUser();
  if (!user) return { error: "Inicia sesión para reservar." };

  const eventId = text(fd, "eventId");
  const slug = text(fd, "slug");
  const pass = text(fd, "pass");
  const qty = Number(text(fd, "qty"));
  if (!/^[0-9a-f-]{36}$/i.test(eventId) || !isPassType(pass)) return { error: "Solicitud inválida." };
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) return { error: "Cantidad inválida." };

  const holders = [];
  for (let i = 0; i < qty; i++) {
    const name = text(fd, `holder_${i}_name`);
    const doc = text(fd, `holder_${i}_doc`).toUpperCase();
    if (!name || name.length > 120) return { error: `Escribe el nombre del titular del boleto ${i + 1}.` };
    if (!DOC_RE.test(doc)) return { error: `Documento inválido en el boleto ${i + 1} (5 a 20 números, letras, puntos o guiones).` };
    holders.push({ name, doc, adult: fd.get(`holder_${i}_adult`) === "on" });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reserve_tickets", { p_event_id: eventId, p_pass: pass, p_holders: holders });
  if (error) {
    // P0001: regla de negocio con mensaje para el usuario (ver supabase/schema.sql).
    if (error.code === "P0001") return { error: error.message };
    console.error(`[reserva] ${error.code}: ${error.message}`);
    return { error: "No se pudo completar la reserva. Intenta de nuevo." };
  }

  const codes = data as string[];
  // Confirmación con los QR: se arma ahora (con la sesión del cliente) y se envía después de responder.
  const mails = await buildIssuedMails(supabase, codes);
  after(() => Promise.all(mails.map(sendMail)));

  revalidatePath("/mis-boletos");
  revalidatePath("/");
  if (/^[a-z0-9-]+$/.test(slug)) revalidatePath(`/eventos/${slug}`);
  return { codes };
}
