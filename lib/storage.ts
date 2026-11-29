/* =========================================================
   Supabase Storage: imágenes de eventos.
   Sirve en cliente y servidor (no usa nada privado).
   ========================================================= */

export const EVENT_IMAGES_BUCKET = "event-images";

/** Deben coincidir con file_size_limit / allowed_mime_types del bucket (supabase/schema.sql). */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;

const EXT: Record<(typeof IMAGE_TYPES)[number], string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

/** Error legible si el archivo no se puede subir, o null si es válido. */
export function validateImage(file: File): string | null {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return "Formato no permitido. Usa JPG, PNG, WebP o AVIF.";
  if (file.size > MAX_IMAGE_BYTES) return "La imagen supera el máximo de 5 MB.";
  return null;
}

/** Ruta única dentro del bucket: el nombre original nunca se usa (evita choques y caracteres raros). */
export function newImagePath(file: File) {
  return `events/${crypto.randomUUID()}.${EXT[file.type as keyof typeof EXT] ?? "jpg"}`;
}

/** Prefijo de las URLs públicas del bucket en este proyecto. */
export function publicPrefix() {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${EVENT_IMAGES_BUCKET}/`;
}

/** Ruta del objeto dentro del bucket a partir de su URL pública, o null si la URL no es de nuestro bucket. */
export function pathFromPublicUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const prefix = publicPrefix();
  return url.startsWith(prefix) ? decodeURIComponent(url.slice(prefix.length)) : null;
}
