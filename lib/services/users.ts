import "server-only";

import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

/* =========================================================
   Gestión de usuarios (panel admin). Lee profiles + la vista
   profile_stats; RLS vuelve a exigir rol admin en la base.
   ========================================================= */

export type AdminUser = {
  id: string;
  name: string;
  email: string | null;
  dni: string | null;
  role: UserRole;
  /** "2026-11-30" */
  joinedOn: string;
  /** Boletos no cancelados a su nombre. */
  tickets: number;
  /** Lecturas registradas en puerta (staff/admin). */
  scans: number;
  active: boolean;
  /** "2026-12-02" si la cuenta está desactivada. */
  deactivatedOn: string | null;
};

type ProfileRow = {
  id: string;
  full_name: string;
  email: string | null;
  dni: string | null;
  role: UserRole;
  created_at: string;
  active: boolean;
  deactivated_at: string | null;
};
type StatsRow = { profile_id: string; tickets: number; scans: number };

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" });

/** Todos los usuarios, del más reciente al más antiguo. */
export async function getAdminUsers(): Promise<AdminUser[]> {
  await requireRole("admin");
  const supabase = await createClient();

  const [profiles, stats] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, dni, role, created_at, active, deactivated_at").order("created_at", { ascending: false }),
    supabase.from("profile_stats").select("profile_id, tickets, scans"),
  ]);
  if (profiles.error) throw new Error(`No se pudieron cargar los usuarios: ${profiles.error.message}`);
  if (stats.error) throw new Error(`No se pudo cargar la actividad de los usuarios: ${stats.error.message}`);

  const byId = new Map((stats.data as StatsRow[]).map((s) => [s.profile_id, s]));

  return (profiles.data as ProfileRow[]).map((p) => ({
    id: p.id,
    name: p.full_name,
    email: p.email,
    dni: p.dni,
    role: p.role,
    joinedOn: dayFmt.format(new Date(p.created_at)),
    tickets: Number(byId.get(p.id)?.tickets ?? 0),
    scans: Number(byId.get(p.id)?.scans ?? 0),
    active: p.active,
    deactivatedOn: p.deactivated_at ? dayFmt.format(new Date(p.deactivated_at)) : null,
  }));
}
