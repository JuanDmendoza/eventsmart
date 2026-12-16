/* =========================================================
   Fechas y horas en hora de Colombia (America/Bogota).
   Utilidades puras: sirven en servidor, cliente y tests.
   Las fechas "YYYY-MM-DD" se separan a mano (no con `new Date`)
   para que la zona horaria del equipo no corra el día.
   ========================================================= */

/** Zona horaria en la que se muestran y comparan todas las fechas de la app. */
export const TZ = "America/Bogota";

export const MONTHS_LONG = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"] as const;

const MONTHS_LONG_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

/** Idioma de los nombres de mes (ver lib/i18n/config.ts). El panel de admin usa siempre "es". */
export type DateLocale = "es" | "en";

const monthsOf = (locale: DateLocale) => (locale === "en" ? MONTHS_LONG_EN : MONTHS_LONG);

/** "Ene", "Feb", … o "Jan", "Feb", … (mes 1–12). */
export const monthShort = (m: number, locale: DateLocale = "es") => monthsOf(locale)[m - 1].slice(0, 3);

/** "Enero", "Febrero", … o "January", … (mes 1–12). */
export const monthLong = (m: number, locale: DateLocale = "es") => monthsOf(locale)[m - 1];

/** 7 → "07" */
export const pad2 = (n: number) => String(n).padStart(2, "0");

/** "2026-11-30" → { y: 2026, m: 11, d: 30 } (mes 1–12). */
export function parseDay(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d };
}

/** "2026-10-26", 1 → "2026-10-27" (cruza meses y años). */
export function addDays(iso: string, n: number) {
  const { y, m, d } = parseDay(iso);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** "2026-11-30" → "30 Nov 2026" */
export function formatDayShort(iso: string) {
  const { y, m, d } = parseDay(iso);
  return `${d} ${monthShort(m)} ${y}`;
}

/** "2026-10-24" → "24 Octubre 2026" */
export function formatDayLong(iso: string) {
  const { y, m, d } = parseDay(iso);
  return `${d} ${monthLong(m)} ${y}`;
}

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** Fecha "YYYY-MM-DD" en Colombia de un instante (por defecto, ahora). */
export const localDay = (at: Date | string = new Date()) => dayFmt.format(new Date(at));

/** Fecha de hoy "YYYY-MM-DD" en Colombia. */
export const todayLocal = () => localDay();

/** Día, hora (0–23) y "HH:MM:SS" en Colombia de un instante. */
export function localParts(at: Date | string) {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), time: `${p.hour}:${p.minute}:${p.second}` };
}

/** Fecha y hora actuales en Colombia, "YYYY-MM-DDTHH:MM:SS" (se pueden comparar como texto). */
export function nowLocal() {
  const { day, time } = localParts(new Date());
  return `${day}T${time}`;
}

/** "19:41:50" en hora de Colombia. */
export const clockOf = (at: Date | string) => localParts(at).time;

/** "24 Oct 2026, 14:15" en hora de Colombia. */
export function formatDateTime(at: Date | string) {
  const { day, time } = localParts(at);
  const { y, m, d } = parseDay(day);
  return `${pad2(d)} ${monthShort(m)} ${y}, ${time.slice(0, 5)}`;
}
