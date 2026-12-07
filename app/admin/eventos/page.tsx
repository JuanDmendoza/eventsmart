import { Suspense } from "react";
import { requireRole } from "@/lib/auth";
import { getAdminEvents } from "@/lib/services/events";
import Link from "next/link";
import { PageHeader } from "../_components/ui";
import EventsList from "./EventsList";
import Loading from "./loading";

async function EventosContent() {
  await requireRole("admin");
  const events = await getAdminEvents();

  return (
    <>
      <PageHeader
        lead="Gestión de"
        script="eventos y festivales"
        subtitle="Administra las fechas, sedes y límites estrictos de aforo global"
        actions={
          <Link
            href="/admin/eventos/nuevo"
            className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-[12.5px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] transition-colors hover:bg-brand-dark"
          >
            ＋ Crear Nuevo Evento
          </Link>
        }
      />
      <EventsList events={events} />
    </>
  );
}

// La sesión y los datos se leen por request: van detrás de <Suspense> para que la navegación sea instantánea.
export default function AdminEventos() {
  return (
    <Suspense fallback={<Loading />}>
      <EventosContent />
    </Suspense>
  );
}
