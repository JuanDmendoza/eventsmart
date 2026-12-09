import type { PassType } from "@/lib/types";

/** Tipos de pase, del más sencillo al más exclusivo (mismo orden que el enum pass_type). */
export const PASS_TYPES: PassType[] = ["General", "VIP Lounge", "VIP Gold", "Fast-Track / Palco"];

/** Zona sugerida para cada pase (la misma convención de los datos de prueba); se puede cambiar. */
export const DEFAULT_PASS_ZONE: Record<PassType, string> = {
  General: "Acceso General",
  "VIP Lounge": "VIP Lounge",
  "VIP Gold": "Platea Alta",
  "Fast-Track / Palco": "Palcos",
};

export const isPassType = (v: unknown): v is PassType => typeof v === "string" && (PASS_TYPES as string[]).includes(v);

const cop = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

/** 180000 → "$ 180.000" · 0 → "Gratis" */
export const formatPrice = (price: number) => (price === 0 ? "Gratis" : cop.format(price));

/** Mismo formato de documento que exige la base (public.reserve_tickets). */
export const DOC_RE = /^[0-9A-Z.\-]{5,20}$/;
