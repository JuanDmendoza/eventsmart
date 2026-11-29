import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

export type SessionUser = {
  id: string;
  name: string;
  initials: string;
  role: UserRole;
};

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/** Usuario en sesión con su perfil, o null. Se memoiza por request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;

  const { data: profile } = await supabase.from("profiles").select("full_name, role").eq("id", userId).single();
  if (!profile) return null;

  return { id: userId, name: profile.full_name, initials: initialsOf(profile.full_name), role: profile.role as UserRole };
});

/** Ruta de inicio según el rol. */
export const homeFor = (role: UserRole) => (role === "admin" ? "/admin" : role === "staff" ? "/staff" : "/mis-boletos");

/** Exige uno de los roles indicados; si no, redirige al login o al inicio del usuario. */
export async function requireRole(...roles: UserRole[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}
