"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { homeFor } from "@/lib/auth";
import { SESSION_ONLY_COOKIE } from "@/lib/supabase/cookies";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

export type AuthState = { error?: string; info?: string } | undefined;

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
  await rememberSession(remember);
  const supabase = await createClient({ sessionOnly: !remember });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    return { error: error?.code === "email_not_confirmed" ? "Confirma tu correo antes de iniciar sesión." : "Correo o contraseña incorrectos." };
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
  const home = homeFor((profile?.role as UserRole) ?? "user");
  const next = safeNext(formData.get("next"));

  // Solo se respeta `next` si cae dentro de la zona del rol (un cliente no va a /admin).
  redirect(next && (next.startsWith(home) || home === "/admin") ? next : home);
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
    options: { data: { full_name: fullName } },
  });

  if (error) {
    return { error: error.code === "user_already_exists" ? "Ya existe una cuenta con ese correo." : "No se pudo crear la cuenta. Intenta de nuevo." };
  }

  // Si el proyecto exige confirmar el correo, Supabase no devuelve sesión todavía.
  if (!data.session) return { info: "Te enviamos un correo para confirmar tu cuenta." };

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
  const h = await headers();
  const origin = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const next = safeNext(formData.get("next"));
  const callback = new URL("/auth/callback", origin);
  if (next) callback.searchParams.set("next", next);

  await rememberSession(true);
  const supabase = await createClient({ sessionOnly: false });
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback.toString() } });
  if (error || !data.url) {
    console.error(`[google] No se pudo iniciar el acceso con Google: ${error?.message ?? "sin URL"}`);
    redirect("/login?error=google");
  }
  redirect(data.url);
}
