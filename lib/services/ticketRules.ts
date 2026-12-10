import { Ticket as TicketModel } from "@/lib/models";
import type { EventStatus } from "@/lib/types";

/* =========================================================
   Reglas puras de boletos (sin base ni sesión), compartidas por
   lib/services/tickets.ts y probadas en tests/unit.
   ========================================================= */

const TZ = "America/Bogota";

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** Fecha de hoy "YYYY-MM-DD" en Colombia. */
export const todayLocal = () => dayFmt.format(new Date());

/** Días que faltan (en Colombia) para una fecha "YYYY-MM-DD"; negativo si ya pasó. */
export function daysUntil(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const [ty, tm, td] = todayLocal().split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86_400_000);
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
 * Se admiten ingresos del primer al último día del evento (hora de Colombia), o cuando el admin
 * lo marcó "en curso". Así un boleto no se "quema" escaneándolo en la puerta de un evento futuro.
 * Mismas reglas que public.event_accepts_entries (la base las vuelve a comprobar).
 */
export function entryClosedReason(e: { status: EventStatus; starts_on: string; ends_on: string }): string | null {
  if (e.status === "done") return "El evento ya finalizó: no se registran ingresos.";
  if (e.status === "live") return null;
  const today = todayLocal();
  if (today < e.starts_on) return `El evento empieza el ${dayLabel(e.starts_on)}: los ingresos se habilitan ese día.`;
  if (today > e.ends_on) return "El evento ya terminó: no se registran ingresos.";
  return null;
}
