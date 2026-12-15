import { getDictionary, type Locale } from "@/lib/i18n";

/** Mensajes para los errores de Supabase al cambiar la contraseña. */
export function passwordErrorMessage(code: string | undefined, locale: Locale = "es") {
  const t = getDictionary(locale).auth;
  return code === "same_password"
    ? t.samePassword
    : code === "weak_password"
      ? t.weakPassword
      : code === "reauthentication_needed"
        ? t.reauthNeeded
        : t.passwordChangeFailed;
}
