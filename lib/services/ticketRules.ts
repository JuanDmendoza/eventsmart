import { addDays, nowLocal, parseDay, todayLocal } from "@/lib/dates";
import { Ticket as TicketModel } from "@/lib/models";
import type { EventStatus } from "@/lib/types";

/* =========================================================
   Reglas puras de boletos (sin base ni sesión), compartidas por
   lib/services/tickets.ts y probadas en tests/unit.
   ========================================================= */

/** Horario de un evento tal como lo guarda la base (horas "HH:MM:SS") o lo envía el formulario ("HH:MM"). */
export type EventSchedule = { ends_on: string; start_time: string | null; end_time: string | null };

/** "20:00" → "20:00:00"; "20:00:00" se deja igual. */
const hms = (time: string) => (time.length === 5 ? `${time}:00` : time.slice(0, 8));

/**
 * Cuándo termina el evento (hora de Colombia, "YYYY-MM-DDTHH:MM:SS"): al acabar su último día o, si
 * termina pasada la medianoche (hora de cierre menor que la de inicio), a la hora de cierre del día
 * siguiente. Así una fiesta de 8:00 p. m. a 2:00 a. m. sigue admitiendo ingresos hasta las 2:00.
 * Misma regla que en supabase/schema.sql (event_accepts_entries, finalize_past_events, reserve_tickets).
 */
export function eventEndsAt(e: EventSchedule) {
  const overnight = e.start_time && e.end_time && hms(e.end_time) < hms(e.start_time);
  return `${addDays(e.ends_on, 1)}T${overnight ? hms(e.end_time!) : "00:00:00"}`;
}

/** Si el evento ya terminó (ver eventEndsAt). */
export const eventOver = (e: EventSchedule) => nowLocal() >= eventEndsAt(e);

/** Días que faltan (en Colombia) para una fecha "YYYY-MM-DD"; negativo si ya pasó. */
export function daysUntil(iso: string) {
  const { y, m, d } = parseDay(iso);
  const t = parseDay(todayLocal());
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(t.y, t.m - 1, t.d)) / 86_400_000);
}

/** Variantes con las que puede estar guardado lo leído: "TKT-99214", "4892104K", "4892104-K", "4.892.104-K". */
export function lookupVariants(input: string) {
  const raw = input.trim().toUpperCase();
  const stripped = raw.startsWith(TicketModel.QR_PREFIX) ? raw.slice(TicketModel.QR_PREFIX.length) : raw;
  const key = TicketModel.keyFromInput(input);
  if (!key || key.length > 40) return [];
  const out = new Set([key]);
  if (/^[A-Z0-9.\-]{1,40}$/.test(stripped)) out.add(stripped);
  if (key.length >= 2) {
    out.add(`${key.slice(0, -1)}-${key.slice(-1)}`);
    out.add(`${key.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-${key.slice(-1)}`);
  }
  return [...out];
}

const dayLabel = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("es-CO", { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(Date.UTC(y, m - 1, d)));
};

/**
 * Si hoy se puede dejar entrar a este evento; si no, el motivo para el staff.
 * Se admiten ingresos desde el primer día del evento hasta que termina (hora de Colombia; si termina
 * pasada la medianoche, hasta su hora de cierre del día siguiente), o cuando el admin lo marcó
 * "en curso". Así un boleto no se "quema" escaneándolo en la puerta de un evento futuro.
 * Mismas reglas que public.event_accepts_entries (la base las vuelve a comprobar).
 */
export function entryClosedReason(e: EventSchedule & { status: EventStatus; starts_on: string }): string | null {
  if (e.status === "done") return "El evento ya finalizó: no se registran ingresos.";
  if (e.status === "live") return null;
  if (todayLocal() < e.starts_on) return `El evento empieza el ${dayLabel(e.starts_on)}: los ingresos se habilitan ese día.`;
  if (eventOver(e)) return "El evento ya terminó: no se registran ingresos.";
  return null;
}
