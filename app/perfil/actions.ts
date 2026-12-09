"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { passwordErrorMessage } from "@/lib/authErrors";
import { CAPTCHA_ERROR, captchaTokenOf } from "@/lib/captcha";
import { DOC_RE } from "@/lib/passes";
import { createClient } from "@/lib/supabase/server";

export type ProfileState = { error?: string; info?: string } | undefined;

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/** Nombre y documento del perfil propio. RLS (profiles_update) impide tocar el rol o el estado. */
export async function updateProfile(_prev: ProfileState, fd: FormData): Promise<ProfileState> {
  const user = await getSessionUser();
  if (!user) return { error: "Inicia sesión de nuevo." };

  const fullName = text(fd, "name").replace(/\s+/g, " ");
  const dni = text(fd, "dni").toUpperCase();
  if (fullName.length < 2 || fullName.length > 120) return { error: "Escribe tu nombre completo." };
  if (dni && !DOC_RE.test(dni)) return { error: "Documento inválido (5 a 20 números, letras, puntos o guiones)." };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ full_name: fullName, dni: dni || null }).eq("id", user.id);
  if (error) {
    if (error.code === "23505") return { error: "Ese documento ya está registrado en otra cuenta. Escríbenos desde Contacto si es tuyo." };
    console.error(`[perfil] ${error.code}: ${error.message}`);
    return { error: "No se pudieron guardar los cambios." };
  }

  // El nombre aparece en el navbar de todas las páginas.
  revalidatePath("/", "layout");
  return { info: "Datos guardados." };
}

/**
 * Cambia la contraseña. Si la cuenta ya tiene contraseña, pide la actual (una sesión olvidada abierta
 * no basta para cambiarla); quien entró solo con Google puede crear una sin la actual.
 */
export async function changePassword(_prev: ProfileState, fd: FormData): Promise<ProfileState> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const authUser = auth.user;
  if (!authUser?.email) return { error: "Inicia sesión de nuevo." };

  const current = String(fd.get("current") ?? "");
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (password.length < 8) return { error: "La contraseña nueva debe tener al menos 8 caracteres." };
  if (password !== confirm) return { error: "Las contraseñas no coinciden." };

  const hasPassword = (authUser.app_metadata.providers as string[] | undefined)?.includes("email") ?? true;
  if (hasPassword) {
    if (!current) return { error: "Escribe tu contraseña actual." };
    const { error } = await supabase.auth.signInWithPassword({
      email: authUser.email,
      password: current,
      options: { captchaToken: captchaTokenOf(fd) },
    });
    if (error?.code === "captcha_failed") return { error: CAPTCHA_ERROR };
    if (error) return { error: "La contraseña actual no es correcta." };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: passwordErrorMessage(error.code) };
  return { info: hasPassword ? "Contraseña actualizada." : "Contraseña creada: ahora también puedes entrar con tu correo." };
}
