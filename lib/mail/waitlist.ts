import "server-only";

import { after } from "next/server";
import { getDictionary, isLocale, type Locale } from "@/lib/i18n";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatWhen } from "@/lib/services/events";
import { mailEnabled, sendMail } from "./send";
import { button, esc, heading, layout, localeUrl, paragraph } from "./templates";

/* =========================================================
   Lista de espera (public.waitlist): cuando se libera un lugar
   (boleto cancelado), se avisa por correo a los siguientes de
   la lista. Avisar no reserva: el primero que reserve se lo lleva,
   por eso se avisa a unas pocas personas por cada lugar libre.
   Cada persona recibe un solo aviso por evento.
   Necesita SUPABASE_SECRET_KEY: la lista de otras personas no es
   visible con la sesión de quien cancela.
   ========================================================= */

/** Personas a avisar por cada lugar que se libera. */
const PER_SEAT = 3;
const MAX_PER_RUN = 30;

type Row = { user_id: string; profile: { email: string | null; full_name: string; active: boolean; locale: string } | null };

/** Avisa a los siguientes de la lista de espera. No lanza: un fallo solo queda en el log. */
async function notifyWaitlist(eventId: string, freed: number) {
  if (!mailEnabled()) return;
  if (!process.env.SUPABASE_SECRET_KEY) {
    console.warn("[lista de espera] Falta SUPABASE_SECRET_KEY: no se avisó a la lista de espera.");
    return;
  }
  const supabase = createAdminClient();

  const { data: event } = await supabase
    .from("events")
    .select("name, slug, venue, city, status, starts_on, ends_on, start_time, end_time")
    .eq("id", eventId)
    .maybeSingle();
  if (!event || event.status === "done" || event.status === "upcoming") return;

  const { data, error } = await supabase
    .from("waitlist")
    .select("user_id, profile:profiles(email, full_name, active, locale)")
    .eq("event_id", eventId)
    .is("notified_at", null)
    .order("created_at")
    .limit(Math.min(MAX_PER_RUN, Math.max(1, freed) * PER_SEAT));
  if (error) {
    console.error(`[lista de espera] No se pudo leer la lista: ${error.message}`);
    return;
  }

  const place = event.city ? `${event.venue}, ${event.city}` : event.venue;

  for (const row of (data ?? []) satisfies Row[]) {
    const p = row.profile;
    if (!p?.email || !p.active) continue;
    const locale: Locale = isLocale(p.locale) ? p.locale : "es";
    const m = getDictionary(locale).mail;
    const when = formatWhen(event.starts_on, event.ends_on, event.start_time, event.end_time, locale);
    const url = localeUrl(locale, `/eventos/${event.slug}`);
    const subject = m.waitlistSubject(event.name);
    const body =
      heading(m.waitlistHeading) +
      paragraph(m.waitlistText(m.hello(esc(p.full_name.split(/\s+/)[0] ?? p.full_name)), esc(event.name))) +
      paragraph(`📅 ${esc(when)}<br>📍 ${esc(place)}`) +
      paragraph(esc(m.waitlistRace)) +
      button(url, m.reserveNow);
    const text = `${subject}\n${event.name} · ${when} · ${place}\n${m.waitlistPlain(url)}`;
    if (!(await sendMail({ to: p.email, subject, html: layout(subject, body, locale), text }))) continue;
    const { error: markError } = await supabase
      .from("waitlist")
      .update({ notified_at: new Date().toISOString() })
      .eq("event_id", eventId)
      .eq("user_id", row.user_id);
    if (markError) console.error(`[lista de espera] Aviso enviado pero sin marcar (${row.user_id}): ${markError.message}`);
  }
}

/** Programa el aviso para después de responder (no hace esperar a quien canceló). */
export function notifyWaitlistLater(eventId: string, freed = 1) {
  after(async () => {
    try {
      await notifyWaitlist(eventId, freed);
    } catch (err) {
      console.error(`[lista de espera] ${err instanceof Error ? err.message : err}`);
    }
  });
}
