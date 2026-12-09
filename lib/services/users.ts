import "server-only";

import { requireRole } from "@/lib/auth";
import { fetchAll } from "@/lib/supabase/fetchAll";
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

  // Paginado: Supabase corta cada respuesta en 1000 filas (ver lib/supabase/fetchAll.ts).
  const [profiles, stats] = await Promise.all([
    fetchAll((from, to) =>
      supabase
        .from("profiles")
        .select("id, full_name, email, dni, role, created_at, active, deactivated_at")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ).catch((err: Error) => {
      throw new Error(`No se pudieron cargar los usuarios: ${err.message}`);
    }),
    fetchAll((from, to) => supabase.from("profile_stats").select("profile_id, tickets, scans").order("profile_id").range(from, to)).catch((err: Error) => {
      throw new Error(`No se pudo cargar la actividad de los usuarios: ${err.message}`);
    }),
  ]);

  const byId = new Map((stats as StatsRow[]).map((s) => [s.profile_id, s]));

  return (profiles as ProfileRow[]).map((p) => ({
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
