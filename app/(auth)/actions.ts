"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { afterLogin } from "@/lib/auth";
import { passwordErrorMessage } from "@/lib/authErrors";
import { CAPTCHA_ERROR, captchaTokenOf } from "@/lib/captcha";
import { SESSION_ONLY_COOKIE } from "@/lib/supabase/cookies";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

export type AuthState = { error?: string; info?: string; unconfirmedEmail?: string } | undefined;

/**
 * Origen público de la app ("https://eventsmart.co"), para los enlaces que Supabase envía por correo.
 * Sale de APP_URL: las cabeceras Origin y Host las controla quien hace la petición, y con ellas se
 * podría pedir un enlace de recuperación que apunte a otro dominio (hoy lo frenaría la lista de
 * Redirect URLs de Supabase; así no depende de ella). Sin APP_URL se usa el origen de la petición.
 */
async function requestOrigin() {
  if (process.env.APP_URL) return new URL(process.env.APP_URL).origin;
  if (process.env.NODE_ENV === "production") {
    console.warn("[auth] Falta APP_URL: los enlaces de los correos de la cuenta usan el origen de la petición.");
  }
  const h = await headers();
  return h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}

/** URL de regreso de los enlaces de Supabase (confirmación, recuperación, Google). */
async function callbackUrl(next: string | null) {
  const callback = new URL("/auth/callback", await requestOrigin());
  if (next) callback.searchParams.set("next", next);
  return callback.toString();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Solo rutas internas, para que `?next=` no sirva de redirección abierta. */
const safeNext = (value: FormDataEntryValue | null) => {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : null;
};

/** Guarda si la sesión debe durar 30 días o solo hasta cerrar el navegador (ver lib/supabase/cookies.ts). */
async function rememberSession(remember: boolean) {
  const store = await cookies();
  if (remember) store.delete(SESSION_ONLY_COOKIE);
  else store.set(SESSION_ONLY_COOKIE, "1", { path: "/", sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
}

export async function login(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Ingresa tu correo y contraseña." };

  const remember = formData.get("remember") === "on";
  const supabase = await createClient({ sessionOnly: !remember });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: captchaTokenOf(formData) } });
  if (error || !data.user) {
    if (error?.code === "captcha_failed") return { error: CAPTCHA_ERROR };
    if (error?.code === "email_not_confirmed") {
      return { error: "Confirma tu correo antes de iniciar sesión. Revisa tu bandeja de entrada (y spam).", unconfirmedEmail: email };
    }
    return { error: "Correo o contraseña incorrectos." };
  }

  const { data: profile, error: profileError } = await supabase.from("profiles").select("role, active").eq("id", data.user.id).single();
  if (profileError) {
    // Sin perfil legible la app no puede saber el rol: mejor avisar que redirigir en círculo al login.
    await supabase.auth.signOut();
    console.error(`[login] No se pudo leer el perfil ${data.user.id}: ${profileError.message}`);
    return { error: "No se pudo cargar tu perfil. Intenta de nuevo en unos minutos." };
  }
  if (!profile.active) {
    await supabase.auth.signOut();
    return { error: "Tu cuenta está desactivada. Escríbenos desde Contacto si crees que es un error." };
  }
  // Solo con el inicio de sesión confirmado: un intento fallido no cambia la duración de la sesión que ya hubiera.
  await rememberSession(remember);
  redirect(afterLogin((profile?.role as UserRole) ?? "user", safeNext(formData.get("next"))));
}

export async function register(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const fullName = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (!fullName || !email || !password) return { error: "Completa todos los campos." };
  if (password.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres." };
  if (password !== confirm) return { error: "Las contraseñas no coinciden." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName }, emailRedirectTo: await callbackUrl(null), captchaToken: captchaTokenOf(formData) },
  });

  if (error) {
    if (error.code === "captcha_failed") return { error: CAPTCHA_ERROR };
    return { error: error.code === "user_already_exists" ? "Ya existe una cuenta con ese correo." : "No se pudo crear la cuenta. Intenta de nuevo." };
  }

  // Si el proyecto exige confirmar el correo, Supabase no devuelve sesión todavía.
  if (!data.session) return { info: `Te enviamos un correo a ${email} para confirmar tu cuenta. Ábrelo desde este dispositivo.` };

  redirect("/mis-boletos");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  (await cookies()).delete(SESSION_ONLY_COOKIE);
  redirect("/login");
}

/**
 * Inicia sesión (o registra) con Google. Requiere activar el proveedor Google en
 * Supabase → Authentication → Sign In / Providers y agregar
 * <origen>/auth/callback en Authentication → URL Configuration → Redirect URLs.
 */
export async function loginWithGoogle(formData: FormData) {
  const callback = await callbackUrl(safeNext(formData.get("next")));

  await rememberSession(true);
  const supabase = await createClient({ sessionOnly: false });
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback } });
  if (error || !data.url) {
    console.error(`[google] No se pudo iniciar el acceso con Google: ${error?.message ?? "sin URL"}`);
    redirect("/login?error=google");
  }
  redirect(data.url);
}

/** Reenvía el correo de confirmación de una cuenta que aún no lo confirmó. */
export async function resendConfirmation(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: "Correo inválido." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: await callbackUrl(null), captchaToken: captchaTokenOf(formData) },
  });
  if (error) {
    if (error.code === "captcha_failed") return { error: CAPTCHA_ERROR };
    console.error(`[confirmación] ${error.code}: ${error.message}`);
    return { error: error.status === 429 ? "Espera un momento antes de pedir otro correo." : "No se pudo reenviar el correo. Intenta más tarde." };
  }
  return { info: `Te reenviamos el correo de confirmación a ${email}.` };
}

/**
 * Pide el enlace para crear una contraseña nueva. Siempre responde lo mismo, exista o no la cuenta,
 * para no revelar qué correos están registrados.
 */
export async function requestPasswordReset(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: "Escribe un correo válido." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: await callbackUrl("/restablecer"),
    captchaToken: captchaTokenOf(formData),
  });
  if (error) {
    if (error.code === "captcha_failed") return { error: CAPTCHA_ERROR };
    console.error(`[recuperar] ${error.code}: ${error.message}`);
    if (error.status === 429) return { error: "Ya pedimos varios enlaces seguidos. Espera unos minutos e intenta de nuevo." };
  }
  return { info: "Si hay una cuenta con ese correo, te enviamos un enlace para crear una contraseña nueva. Revisa también la carpeta de spam." };
}

/** Guarda la contraseña nueva de quien llegó desde el enlace de recuperación (ya con sesión). */
export async function resetPassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres." };
  if (password !== confirm) return { error: "Las contraseñas no coinciden." };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { error: "El enlace venció. Pide uno nuevo desde ¿Olvidaste tu contraseña?" };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: passwordErrorMessage(error.code) };

  redirect("/perfil?clave=actualizada");
}

