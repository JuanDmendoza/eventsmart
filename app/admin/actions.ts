"use server";

import { cookies } from "next/headers";
import { requireRole } from "@/lib/auth";
import { SELECTED_EVENT_COOKIE } from "@/lib/services/admin-constants";

/** Guarda el festival que el admin está viendo. Al escribir la cookie, Next vuelve a renderizar la ruta. */
export async function selectEvent(slug: string) {
  await requireRole("admin");
  if (typeof slug !== "string" || !/^[a-z0-9-]{1,100}$/.test(slug)) return;
  (await cookies()).set(SELECTED_EVENT_COOKIE, slug, { path: "/admin", sameSite: "lax", httpOnly: true, maxAge: 60 * 60 * 24 * 30 });
}
