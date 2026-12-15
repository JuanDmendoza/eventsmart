"use server";

import { getSessionUser } from "@/lib/auth";
import { captchaError, captchaTokenOf } from "@/lib/captcha";
import { translateDbMessage } from "@/lib/i18n/dbMessages";
import { revalidatePublicPath } from "@/lib/i18n/revalidate";
import { getRequestDictionary } from "@/lib/i18n/server";
import { sendLater } from "@/lib/mail/send";
import { buildIssuedMails } from "@/lib/mail/tickets";
import { isPassName } from "@/lib/passes";
import { DOC_RE } from "@/lib/text";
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
  const { locale, t } = await getRequestDictionary();
  const user = await getSessionUser();
  if (!user) return { error: t.event.loginToReserveError };

  const eventId = text(fd, "eventId");
  const slug = text(fd, "slug");
  const pass = text(fd, "pass");
  const qty = Number(text(fd, "qty"));
  if (!/^[0-9a-f-]{36}$/i.test(eventId) || !isPassName(pass)) return { error: t.common.invalidRequest };
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) return { error: t.event.invalidQty };

  const holders = [];
  for (let i = 0; i < qty; i++) {
    const name = text(fd, `holder_${i}_name`);
    const doc = text(fd, `holder_${i}_doc`).toUpperCase();
    if (!name || name.length > 120) return { error: t.event.holderNameError(i + 1) };
    if (!DOC_RE.test(doc)) return { error: t.event.holderDocError(i + 1, t.common.docHint) };
    holders.push({ name, doc, adult: fd.get(`holder_${i}_adult`) === "on" });
  }

  // Anti-bots: al final, para no gastar el token (sirve una vez) en un formulario con errores.
  const captcha = await captchaError(captchaTokenOf(fd), locale);
  if (captcha) return { error: captcha };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reserve_tickets", { p_event_id: eventId, p_pass: pass, p_holders: holders });
  if (error) {
    // P0001: regla de negocio con mensaje para el usuario (ver supabase/schema.sql).
    if (error.code === "P0001") return { error: translateDbMessage(error.message, locale) };
    console.error(`[reserva] ${error.code}: ${error.message}`);
    return { error: t.event.reserveFailed };
  }

  const codes = data as string[];
  // Arreglo vacío: algún documento ya tiene un boleto vigente para el evento. La base no lo informa como
  // error para poder contar el intento (ver abuse_strikes en supabase/schema.sql).
  if (codes.length === 0) return { error: t.event.docTaken };
  // Confirmación con los QR, después de responder (un fallo del correo no afecta la reserva).
  sendLater(() => buildIssuedMails(supabase, codes));

  revalidatePublicPath("/mis-boletos");
  revalidatePublicPath("/");
  if (/^[a-z0-9-]+$/.test(slug)) revalidatePublicPath(`/eventos/${slug}`);
  return { codes };
}

/** Anota (o quita) a quien está en sesión de la lista de espera de un evento agotado. */
export async function setWaitlisted(eventId: string, slug: string, join: boolean): Promise<{ error?: string }> {
  const { t } = await getRequestDictionary();
  const user = await getSessionUser();
  if (!user) return { error: t.event.loginToJoin };
  if (typeof eventId !== "string" || !/^[0-9a-f-]{36}$/i.test(eventId) || typeof join !== "boolean") return { error: t.common.invalidRequest };

  const supabase = await createClient();
  const { error } = join
    ? await supabase.from("waitlist").upsert({ event_id: eventId, user_id: user.id }, { onConflict: "event_id,user_id", ignoreDuplicates: true })
    : await supabase.from("waitlist").delete().eq("event_id", eventId).eq("user_id", user.id);
  if (error) {
    console.error(`[lista de espera] ${error.code}: ${error.message}`);
    return { error: join ? t.event.joinFailed : t.event.leaveFailed };
  }
  if (typeof slug === "string" && /^[a-z0-9-]+$/.test(slug)) revalidatePublicPath(`/eventos/${slug}`);
  return {};
}
