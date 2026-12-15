import type { AccessType, PassType } from "@/lib/types";

/* =========================================================
   Pases. Cada evento define los suyos (nombre libre, precio,
   zona y aforo opcional) en public.event_passes; los boletos
   guardan el nombre del pase con el que se emitieron.
   ========================================================= */

export const PASS_NAME_MAX = 40;

/** Tope de pases por evento (filas del formulario del admin). */
export const MAX_PASSES = 12;

/** Pases sugeridos al crear un evento (el admin los cambia, quita o agrega otros). */
export const SUGGESTED_PASSES: { pass: PassType; zone: string }[] = [
  { pass: "General", zone: "Acceso General" },
  { pass: "VIP", zone: "Zona VIP" },
  { pass: "Palco", zone: "Palcos" },
];

/** Nombre de pase válido: 1 a 40 caracteres, sin saltos de línea. */
export const isPassName = (v: unknown): v is PassType =>
  typeof v === "string" && v.trim().length > 0 && v.trim().length <= PASS_NAME_MAX && !/[\r\n]/.test(v);

/**
 * Categoría visual de un pase a partir de su nombre, para los colores del panel y del staff:
 * "VIP Gold" → VIP, "Palco Norte" → Fast-Track / Palco, el resto → General.
 */
export function passTier(pass: PassType): AccessType {
  const p = pass.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/palco|fast|box|preferencial/.test(p)) return "Fast-Track / Palco";
  if (/vip|gold|oro|platin|premium|backstage|lounge/.test(p)) return "VIP";
  return "General";
}

const cop = {
  es: new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }),
  en: new Intl.NumberFormat("en-US", { style: "currency", currency: "COP", maximumFractionDigits: 0 }),
};

/** 180000 → "$ 180.000" · 0 → "Gratis"; en inglés: "COP 180,000" · "Free". El panel de admin usa "es". */
export const formatPrice = (price: number, locale: "es" | "en" = "es") =>
  price === 0 ? (locale === "en" ? "Free" : "Gratis") : cop[locale].format(price);
