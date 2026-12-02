import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth";
import { getEventForEdit } from "@/lib/services/events";
import { PageHeader } from "../../../_components/ui";
import EventForm from "../../EventForm";

export const metadata: Metadata = { title: "Editar evento · EventSmart" };

// Los datos del evento se leen por request: van detrás de <Suspense> para que el título
// y el esqueleto se pinten al instante mientras llega el formulario.
async function EditContent({ params }: { params: PageProps<"/admin/eventos/[slug]/editar">["params"] }) {
  await requireRole("admin");
  const { slug } = await params;
  const event = await getEventForEdit(slug);
  if (!event) notFound();

  return (
    <>
      <p className="-mt-5 mb-6 text-[13px] text-muted">{event.name}</p>
      {/* Con cacheComponents, Next conserva el estado del formulario (useState, inputs) al salir y volver.
          La key sale de los datos guardados: si cambian (p. ej. se quitó la imagen), el formulario se
          monta de nuevo con lo que hay en la base en vez de mostrar el estado anterior. */}
      <EventForm key={JSON.stringify(event)} initial={event} />
    </>
  );
}

function EditFallback() {
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]" aria-busy="true" aria-label="Cargando evento">
      <div className="h-[520px] animate-pulse rounded-2xl border border-slate-200 bg-white" />
      <div className="h-[420px] animate-pulse rounded-2xl border border-slate-200 bg-white" />
    </div>
  );
}

export default function EditarEvento({ params }: PageProps<"/admin/eventos/[slug]/editar">) {
  return (
    <>
      <PageHeader lead="Editar" script="evento" subtitle={null} />
      <Suspense fallback={<EditFallback />}>
        <EditContent params={params} />
      </Suspense>
    </>
  );
}
