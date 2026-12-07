import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { EVENT_IMAGES_FOLDER, INCIDENT_PHOTOS_FOLDER } from "@/lib/storage";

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

/**
 * Parámetros para que el navegador suba UNA imagen directo a Cloudinary.
 * El public_id lo decide el servidor y va firmado: el cliente no puede elegir nombre ni carpeta.
 */
function signImageUpload(folder: string): SignedUpload {
  const { cloudName, apiKey, apiSecret } = config();
  const params = {
    allowed_formats: ALLOWED_FORMATS,
    public_id: `${folder}/${randomUUID()}`,
    timestamp: Math.floor(Date.now() / 1000),
  };
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    fields: { ...params, timestamp: String(params.timestamp), api_key: apiKey, signature: sign(params, apiSecret) },
  };
}

export const signEventImageUpload = () => signImageUpload(EVENT_IMAGES_FOLDER);
export const signIncidentPhotoUpload = () => signImageUpload(INCIDENT_PHOTOS_FOLDER);

/**
 * public_id de una imagen a partir de su URL de entrega,
 * o null si la URL no es de nuestra cuenta y de esa carpeta.
 * Ej.: https://res.cloudinary.com/<cloud>/image/upload/v1712345678/eventsmart/events/<uuid>.jpg
 */
function publicIdIn(folder: string, url: string | null | undefined): string | null {
  if (typeof url !== "string" || !url) return null;
  const prefix = `https://res.cloudinary.com/${config().cloudName}/image/upload/`;
  if (!url.startsWith(prefix)) return null;
  const publicId = url
    .slice(prefix.length)
    .replace(/^v\d+\//, "")
    .replace(/\.[a-z0-9]+$/i, "");
  return publicId.startsWith(`${folder}/`) && !publicId.includes("..") ? publicId : null;
}

export const eventImagePublicId = (url: string | null | undefined) => publicIdIn(EVENT_IMAGES_FOLDER, url);
export const incidentPhotoPublicId = (url: string | null | undefined) => publicIdIn(INCIDENT_PHOTOS_FOLDER, url);

/** Borra una imagen de Cloudinary. No lanza: un archivo huérfano no debe romper el guardado. */
export async function destroyImage(publicId: string) {
  const { cloudName, apiKey, apiSecret } = config();
  const params = { public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const body = new URLSearchParams({
    public_id: publicId,
    timestamp: String(params.timestamp),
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
