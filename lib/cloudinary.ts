import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { EVENT_IMAGES_FOLDER, INCIDENT_PHOTOS_FOLDER, MAX_IMAGE_BYTES } from "@/lib/storage";

/* =========================================================
   Cloudinary (solo servidor): firma de subidas y borrado.
   Las credenciales salen de CLOUDINARY_URL = cloudinary://<api_key>:<api_secret>@<cloud_name>
   y nunca llegan al navegador: el cliente solo recibe una firma de un solo uso.
   ========================================================= */

const ALLOWED_FORMATS = "avif,jpg,png,webp";

function config() {
  const raw = process.env.CLOUDINARY_URL;
  if (!raw) throw new Error("Falta CLOUDINARY_URL en el entorno.");
  const url = new URL(raw);
  const cloudName = url.hostname;
  const apiKey = decodeURIComponent(url.username);
  const apiSecret = decodeURIComponent(url.password);
  if (url.protocol !== "cloudinary:" || !cloudName || !apiKey || !apiSecret) {
    throw new Error("CLOUDINARY_URL debe tener la forma cloudinary://<api_key>:<api_secret>@<cloud_name>.");
  }
  return { cloudName, apiKey, apiSecret };
}

/** Firma de Cloudinary: parámetros ordenados, unidos con &, más el secreto, en SHA-1. */
function sign(params: Record<string, string | number>, apiSecret: string) {
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(toSign + apiSecret).digest("hex");
}

export type SignedUpload = {
  uploadUrl: string;
  fields: Record<string, string>;
};

/** Respuesta de las acciones que firman subidas: la firma, o el motivo por el que no se dio. */
export type SignUploadResult = SignedUpload | { error: string };

/**
 * Parámetros para que el navegador suba UNA imagen directo a Cloudinary.
 * El public_id lo decide el servidor y va firmado: el cliente no puede elegir nombre ni carpeta.
 * `authenticated`: la imagen no se puede ver con su URL normal, solo con una firmada (ver incidentPhotoViewUrl).
 */
function signImageUpload(folder: string, authenticated = false): SignedUpload {
  const { cloudName, apiKey, apiSecret } = config();
  const params: Record<string, string | number> = {
    allowed_formats: ALLOWED_FORMATS,
    public_id: `${folder}/${randomUUID()}`,
    timestamp: Math.floor(Date.now() / 1000),
    ...(authenticated ? { type: "authenticated" } : {}),
  };
  const fields = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)]));
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    fields: { ...fields, api_key: apiKey, signature: sign(params, apiSecret) },
  };
}

export const signEventImageUpload = () => signImageUpload(EVENT_IMAGES_FOLDER);
/** Las fotos de evidencia pueden mostrar caras o documentos: se suben como "authenticated", no públicas. */
export const signIncidentPhotoUpload = () => signImageUpload(INCIDENT_PHOTOS_FOLDER, true);

type DeliveryType = "upload" | "authenticated";
type ParsedImage = { type: DeliveryType; publicId: string; format: string; version: string | null };

/**
 * Partes de una URL de entrega de nuestra cuenta, o null si es de otra cuenta, otro tipo o tiene
 * transformaciones. Acepta la firma de entrega ("s--XXXXXXXX--") que Cloudinary agrega a las URLs
 * de imágenes "authenticated". Ej.:
 *   https://res.cloudinary.com/<cloud>/image/upload/v1712345678/eventsmart/events/<uuid>.jpg
 *   https://res.cloudinary.com/<cloud>/image/authenticated/s--Ab12_-Cd--/v1712345678/eventsmart/incidents/<uuid>.jpg
 */
function parseDeliveryUrl(url: string | null | undefined): ParsedImage | null {
  if (typeof url !== "string" || !url) return null;
  const prefix = `https://res.cloudinary.com/${config().cloudName}/image/`;
  if (!url.startsWith(prefix)) return null;
  const m = url.slice(prefix.length).match(/^(upload|authenticated)\/(?:s--[A-Za-z0-9_-]{8}--\/)?(?:v(\d+)\/)?([A-Za-z0-9_/-]+)\.([a-z0-9]+)$/i);
  if (!m || m[3].includes("..")) return null;
  return { type: m[1] as DeliveryType, version: m[2] ?? null, publicId: m[3], format: m[4].toLowerCase() };
}

/** public_id de una imagen pública de esa carpeta, o null si la URL no es de nuestra cuenta y de esa carpeta. */
function publicIdIn(folder: string, url: string | null | undefined, types: DeliveryType[] = ["upload"]): string | null {
  const img = parseDeliveryUrl(url);
  return img && types.includes(img.type) && img.publicId.startsWith(`${folder}/`) ? img.publicId : null;
}

export const eventImagePublicId = (url: string | null | undefined) => publicIdIn(EVENT_IMAGES_FOLDER, url);
/** Fotos de incidencias: las nuevas son "authenticated"; las anteriores a ese cambio, públicas. */
export const incidentPhotoPublicId = (url: string | null | undefined) =>
  publicIdIn(INCIDENT_PHOTOS_FOLDER, url, ["upload", "authenticated"]);

/**
 * Forma en que se guarda una foto de incidencia: la URL sin la firma de entrega. Así lo que queda en la
 * base no sirve para ver la foto (una URL "authenticated" sin firma responde 401), solo para firmarla.
 * null si la URL no es una foto de incidencia de nuestra cuenta.
 */
export function storedIncidentPhoto(url: string): string | null {
  const img = parseDeliveryUrl(url);
  if (!img || !img.publicId.startsWith(`${INCIDENT_PHOTOS_FOLDER}/`)) return null;
  const version = img.version ? `v${img.version}/` : "";
  return `https://res.cloudinary.com/${config().cloudName}/image/${img.type}/${version}${img.publicId}.${img.format}`;
}

/** Cuánto dura, como mínimo, un enlace para ver una foto de incidencia. */
const PHOTO_LINK_SECONDS = 60 * 60;

/**
 * URL para ver una foto de incidencia guardada. Las públicas (anteriores al cambio) se devuelven igual.
 * Las "authenticated" se entregan con un enlace de descarga firmado que caduca: quien no tiene acceso al
 * panel no puede verlas, aunque consiga el enlace más tarde. El enlace se fija por franjas de una hora
 * (vale entre 1 y 2 horas) para que cada recarga del panel no cambie la URL y vuelva a bajar la imagen.
 * Usa el endpoint "download" de Cloudinary, que no tiene CDN: está pensado para pocas fotos por incidencia.
 */
export function incidentPhotoViewUrl(stored: string): string | null {
  const img = parseDeliveryUrl(stored);
  if (!img || !img.publicId.startsWith(`${INCIDENT_PHOTOS_FOLDER}/`)) return null;
  if (img.type === "upload") return stored;

  const { cloudName, apiKey, apiSecret } = config();
  const bucket = Math.floor(Date.now() / 1000 / PHOTO_LINK_SECONDS) * PHOTO_LINK_SECONDS;
  const params = {
    expires_at: bucket + 2 * PHOTO_LINK_SECONDS,
    format: img.format,
    public_id: img.publicId,
    timestamp: bucket,
    type: "authenticated",
  };
  const query = new URLSearchParams({
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
    api_key: apiKey,
    signature: sign(params, apiSecret),
  });
  return `https://api.cloudinary.com/v1_1/${cloudName}/image/download?${query}`;
}

/**
 * Resultado de comprobar en Cloudinary una imagen recién subida:
 * - ok: existe y pesa como máximo MAX_IMAGE_BYTES.
 * - too_big: pesa más (ya se borró de Cloudinary).
 * - missing: no existe (o no es de nuestra carpeta).
 * - unknown: Cloudinary no respondió.
 */
export type UploadCheck = "ok" | "too_big" | "missing" | "unknown";

/**
 * El límite de 5 MB del navegador (validateImage) se puede saltar subiendo directo con la firma, y la
 * subida firmada de Cloudinary no admite un tope de peso. Por eso, antes de guardar la URL, el servidor
 * consulta el peso real con la Admin API y borra la imagen si se pasa.
 */
async function checkUpload(publicId: string, type: DeliveryType): Promise<UploadCheck> {
  const { cloudName, apiKey, apiSecret } = config();
  const path = publicId.split("/").map(encodeURIComponent).join("/");
  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/resources/image/${type}/${path}`, {
      headers: { Authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}` },
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (res.status === 404) return "missing";
    if (!res.ok) {
      console.error("Cloudinary resource:", res.status, await res.text());
      return "unknown";
    }
    const { bytes } = (await res.json()) as { bytes?: number };
    if (typeof bytes !== "number") return "unknown";
    if (bytes <= MAX_IMAGE_BYTES) return "ok";
    await destroyImage(publicId, type);
    return "too_big";
  } catch (err) {
    console.error("Cloudinary resource:", err);
    return "unknown";
  }
}

/** Comprueba una imagen de evento recién subida (ver checkUpload). */
export function checkEventImage(url: string): Promise<UploadCheck> {
  const publicId = eventImagePublicId(url);
  return publicId ? checkUpload(publicId, "upload") : Promise.resolve("missing");
}

/** Comprueba una foto de incidencia recién subida (ver checkUpload). */
export function checkIncidentPhoto(url: string): Promise<UploadCheck> {
  const img = parseDeliveryUrl(url);
  if (!img || !img.publicId.startsWith(`${INCIDENT_PHOTOS_FOLDER}/`)) return Promise.resolve("missing");
  return checkUpload(img.publicId, img.type);
}

/** Borra una imagen de Cloudinary. No lanza: un archivo huérfano no debe romper el guardado. */
export async function destroyImage(publicId: string, type: DeliveryType = "upload") {
  const { cloudName, apiKey, apiSecret } = config();
  const params: Record<string, string | number> = { public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  if (type !== "upload") params.type = type;
  const body = new URLSearchParams({
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
    api_key: apiKey,
    signature: sign(params, apiSecret),
  });
  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, { method: "POST", body });
    if (!res.ok) console.error("Cloudinary destroy:", res.status, await res.text());
  } catch (err) {
    console.error("Cloudinary destroy:", err);
  }
}
