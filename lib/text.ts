/* =========================================================
   Utilidades puras de texto (servidor, cliente y tests).
   ========================================================= */

/** Deja solo letras y números en mayúscula: "10.892.441-k" → "10892441K". */
export const normalize = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** "Sofía Velázquez Ruiz" → "SV" (dos primeras palabras). */
export const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/**
 * Formato de documento que exige la base (public.reserve_tickets, perfiles):
 * 5 a 20 números, letras mayúsculas, puntos o guiones.
 */
export const DOC_RE = /^[0-9A-Z.\-]{5,20}$/;

/** Longitud máxima de un documento (ver DOC_RE). */
export const DOC_MAX = 20;

/** Explicación de DOC_RE para los mensajes de error. */
export const DOC_HINT = "5 a 20 números, letras, puntos o guiones";

/** Si el texto (ya sin espacios a los lados y en mayúscula) es un documento válido según DOC_RE. */
export const isDocFormat = (s: string) => DOC_RE.test(s.trim().toUpperCase());
