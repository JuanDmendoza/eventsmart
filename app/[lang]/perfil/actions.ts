"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { passwordErrorMessage } from "@/lib/authErrors";
import { captchaTokenOf } from "@/lib/captcha";
import { isLocale } from "@/lib/i18n";
import { getRequestDictionary } from "@/lib/i18n/server";
import { DOC_RE } from "@/lib/text";
import { createClient } from "@/lib/supabase/server";

export type ProfileState = { error?: string; info?: string } | undefined;

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/**
 * Nombre, documento e idioma de los correos del perfil propio.
 * RLS (profiles_update) impide tocar el rol o el estado.
 */
export async function updateProfile(_prev: ProfileState, fd: FormData): Promise<ProfileState> {
  const { t } = await getRequestDictionary();
  const user = await getSessionUser();
  if (!user) return { error: t.common.signInAgain };

  const fullName = text(fd, "name").replace(/\s+/g, " ");
  const dni = text(fd, "dni").toUpperCase();
  const mailLocale = text(fd, "locale");
  if (fullName.length < 2 || fullName.length > 120) return { error: t.profile.nameError };
  if (dni && !DOC_RE.test(dni)) return { error: t.profile.docError(t.common.docHint) };
  if (!isLocale(mailLocale)) return { error: t.common.invalidRequest };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ full_name: fullName, dni: dni || null, locale: mailLocale }).eq("id", user.id);
  if (error) {
    if (error.code === "23505") return { error: t.profile.docTaken };
    console.error(`[perfil] ${error.code}: ${error.message}`);
    return { error: t.profile.saveFailed };
  }

  // El nombre aparece en el navbar de todas las páginas.
  revalidatePath("/", "layout");
  return { info: t.profile.saved };
}

/**
 * Cambia la contraseña. Si la cuenta ya tiene contraseña, pide la actual (una sesión olvidada abierta
 * no basta para cambiarla); quien entró solo con Google puede crear una sin la actual.
 */
export async function changePassword(_prev: ProfileState, fd: FormData): Promise<ProfileState> {
  const { locale, t } = await getRequestDictionary();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const authUser = auth.user;
  if (!authUser?.email) return { error: t.common.signInAgain };

  const current = String(fd.get("current") ?? "");
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (password.length < 8) return { error: t.profile.newPasswordMin };
  if (password !== confirm) return { error: t.common.passwordMismatch };

  const hasPassword = (authUser.app_metadata.providers as string[] | undefined)?.includes("email") ?? true;
  if (hasPassword) {
    if (!current) return { error: t.profile.currentRequired };
    const { error } = await supabase.auth.signInWithPassword({
      email: authUser.email,
      password: current,
      options: { captchaToken: captchaTokenOf(fd) },
    });
    if (error?.code === "captcha_failed") return { error: t.common.captchaError };
    if (error) return { error: t.profile.currentWrong };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: passwordErrorMessage(error.code, locale) };
  return { info: hasPassword ? t.profile.passwordChanged : t.profile.passwordCreated };
}
