import { redirect } from "next/navigation";
import { getSessionUser, homeFor } from "@/lib/auth";

/** En /login y /registro: si ya hay sesión, lleva al usuario a su área en vez de pedirle entrar otra vez. */
export default async function RedirectIfSignedIn() {
  const user = await getSessionUser();
  if (user) redirect(homeFor(user.role));
  return null;
}
