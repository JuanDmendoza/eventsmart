import "server-only";

import { headers } from "next/headers";
import { getDictionary, type Locale } from "@/lib/i18n";

/* =========================================================
   Verificación de Cloudflare Turnstile en el servidor.
   - Acciones propias (reserva de boletos): captchaError().
   - Cuenta (registro, login, recuperar, reenviar, cambiar clave):
     el token se pasa a Supabase Auth (options.captchaToken), que lo
     verifica si en Supabase → Authentication → Attack Protection
     está activo el captcha con la misma clave secreta. No se verifica
     aquí: cada token sirve una sola vez.
   Variables: NEXT_PUBLIC_TURNSTILE_SITE_KEY y TURNSTILE_SECRET_KEY.
   ========================================================= */

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Token que Turnstile dejó en el formulario (campo "captchaToken", ver components/ui/Captcha.tsx). */
export const captchaTokenOf = (fd: FormData) => {
  const token = fd.get("captchaToken");
  return typeof token === "string" && token ? token : undefined;
};

let warned = false;

/** Mensaje para el usuario cuando no se pudo consultar a Cloudflare (en español; ver captchaError). */
export const CAPTCHA_UNAVAILABLE = getDictionary("es").common.captchaUnavailable;

/**
 * null si el token es válido; si no, el mensaje de error para el usuario, en `locale`.
 * Sin TURNSTILE_SECRET_KEY no se exige (desarrollo) y en producción queda un aviso en el log.
 * Si Cloudflare no responde, en producción se rechaza (falla cerrado: si no, bastaría con que la
 * verificación tardase para saltarse el captcha); en desarrollo se deja pasar. Los límites de fondo
 * (aforo, máximo por cuenta, un boleto por documento, intentos con documentos ajenos) los aplica la base.
 */
export async function captchaError(token: string | undefined, locale: Locale = "es"): Promise<string | null> {
  const t = getDictionary(locale).common;
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (process.env.NODE_ENV === "production" && !warned) {
      warned = true;
      console.warn("[captcha] Falta TURNSTILE_SECRET_KEY: la reserva no exige verificación anti-bots.");
    }
    return null;
  }
  if (!token || token.length > 2048) return t.captchaError;

  const h = await headers();
  const ip = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim();
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);

  try {
    const res = await fetch(VERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(5000) });
    const data = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    if (!data.success) console.info(`[captcha] Token rechazado: ${data["error-codes"]?.join(", ") ?? "sin detalle"}`);
    return data.success ? null : t.captchaError;
  } catch (err) {
    console.error(`[captcha] No se pudo verificar con Cloudflare: ${err instanceof Error ? err.message : err}`);
    return process.env.NODE_ENV === "production" ? t.captchaUnavailable : null;
  }
}

/** Mensaje para el usuario cuando el captcha no es válido (en español; ver captchaError). */
export const CAPTCHA_ERROR = getDictionary("es").common.captchaError;
