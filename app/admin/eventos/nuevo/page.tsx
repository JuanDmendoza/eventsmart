import { Suspense } from "react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "../../_components/ui";
import EventForm from "../EventForm";
import Loading from "../../loading";

export const metadata: Metadata = { title: "Nuevo evento · EventSmart" };

async function NuevoEventoContent() {
  await requireRole("admin");
  return (
    <>
      <PageHeader lead="Crear nuevo" script="evento" subtitle="Registra el evento (festival, concierto o deportivo), su sede, fechas, aforo e imagen para el catálogo." />
      <EventForm />
    </>
  );
}

// La sesión y los datos se leen por request: van detrás de <Suspense> para que la navegación sea instantánea.
export default function NuevoEvento() {
  return (
    <Suspense fallback={<Loading />}>
      <NuevoEventoContent />
    </Suspense>
  );
}
