import { Suspense } from "react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { getAdminUsers } from "@/lib/services/users";
import { Badge, Kpi, PageHeader, fmt } from "../_components/ui";
import UsersTable from "./UsersTable";
import Loading from "../loading";

export const metadata: Metadata = { title: "Gestión de usuarios · EventSmart" };

async function UsuariosContent() {
  const me = await requireRole("admin");
  const users = await getAdminUsers();

  // Los conteos por rol son de cuentas activas; las desactivadas se muestran aparte.
  const active = users.filter((u) => u.active);
  const count = (role: string) => active.filter((u) => u.role === role).length;
  const clients = count("user");
  const withTickets = active.filter((u) => u.role === "user" && u.tickets > 0).length;
  const inactive = users.length - active.length;

  return (
    <>
      <PageHeader
        lead="Gestión de"
        script="usuarios"
        subtitle="Consulta las cuentas registradas y asigna quién opera las puertas (staff) o administra la plataforma."
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label="USUARIOS REGISTRADOS"
          badge={inactive > 0 ? <Badge tone="red">{fmt(inactive)} desactivadas</Badge> : undefined}
          value={fmt(users.length)}
          unit="cuentas"
        />
        <Kpi label="CLIENTES" badge={<Badge tone="blue">{fmt(withTickets)} con boletos</Badge>} value={fmt(clients)} />
        <Kpi label="STAFF DE PUERTA" badge={<Badge tone="green">Control de acceso</Badge>} value={fmt(count("staff"))} />
        <Kpi label="ADMINISTRADORES" badge={<Badge tone="purple">Panel admin</Badge>} value={fmt(count("admin"))} />
      </div>

      <UsersTable users={users} meId={me.id} />
    </>
  );
}

// La sesión y los datos se leen por request: van detrás de <Suspense> para que la navegación sea instantánea.
export default function AdminUsuarios() {
  return (
    <Suspense fallback={<Loading />}>
      <UsuariosContent />
    </Suspense>
  );
}
