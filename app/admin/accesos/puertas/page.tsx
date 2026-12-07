import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getGates, getSelectedEvent } from "@/lib/services/admin";
import { EmptyState, PageHeader } from "../../_components/ui";
import Loading from "../../loading";
import GatesManager from "./GatesManager";

export const metadata: Metadata = { title: "Configurar puertas · EventSmart" };

async function GatesContent() {
  const event = await getSelectedEvent();
  if (!event) return <EmptyState>Aún no hay eventos registrados en la base de datos.</EmptyState>;
  const gates = await getGates(event);

  return (
    <>
      <PageHeader
        lead="Configurar"
        script="puertas"
        subtitle={
          <>
            Puntos de control de <strong className="text-ink">{event.name}</strong>. El staff elige una de estas puertas al abrir su puesto.
          </>
        }
        actions={
          <Link href="/admin/accesos" className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-[12.5px] font-bold text-ink hover:bg-slate-50">
            ← Volver a accesos en vivo
          </Link>
        }
      />
      {/* key: al cambiar de evento se cierra cualquier edición abierta */}
      <GatesManager key={event.id} eventId={event.id} gates={gates} />
    </>
  );
}

// Los datos se leen por request: van detrás de <Suspense> para que la navegación sea instantánea.
export default function PuertasPage() {
  return (
    <Suspense fallback={<Loading />}>
      <GatesContent />
    </Suspense>
  );
}
