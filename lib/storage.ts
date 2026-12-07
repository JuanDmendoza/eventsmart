/* =========================================================
   Imágenes de eventos (Cloudinary): reglas compartidas.
   Sirve en cliente y servidor (no usa nada privado).
   ========================================================= */

/** Carpeta de Cloudinary donde viven las imágenes de eventos. */
export const EVENT_IMAGES_FOLDER = "eventsmart/events";

/** Carpeta de las fotos de evidencia que adjunta el staff a una incidencia. */
export const INCIDENT_PHOTOS_FOLDER = "eventsmart/incidents";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;

/** Error legible si el archivo no se puede subir, o null si es válido. */
export function validateImage(file: File): string | null {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return "Formato no permitido. Usa JPG, PNG, WebP o AVIF.";
  if (file.size > MAX_IMAGE_BYTES) return "La imagen supera el máximo de 5 MB.";
  return null;
}
