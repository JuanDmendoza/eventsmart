import { redirect } from "next/navigation";
import { getSessionUser, homeFor } from "@/lib/auth";
import { localizePath } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n/page";

/** En /login y /registro: si ya hay sesión, lleva al usuario a su área en vez de pedirle entrar otra vez. */
export default async function RedirectIfSignedIn() {
  const user = await getSessionUser();
  if (user) redirect(localizePath(await getLocale(), homeFor(user.role)));
  return null;
}
