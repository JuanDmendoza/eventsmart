import type { SignUploadResult } from "@/lib/cloudinary";

/**
 * Sube una imagen directo del navegador a Cloudinary con una firma emitida por el servidor
 * (así no pasa por el límite de tamaño de las server actions). Devuelve su URL https.
 */
export async function uploadImage(file: File, sign: () => Promise<SignUploadResult>): Promise<string> {
  const signed = await sign();
  if ("error" in signed) throw new Error(signed.error);
  const { uploadUrl, fields } = signed;
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.append(k, v);
  body.append("file", file);
  const res = await fetch(uploadUrl, { method: "POST", body });
  const json = (await res.json().catch(() => null)) as { secure_url?: string; error?: { message?: string } } | null;
  if (!res.ok || !json?.secure_url) throw new Error(json?.error?.message ?? `Cloudinary respondió ${res.status}`);
  return json.secure_url;
}
