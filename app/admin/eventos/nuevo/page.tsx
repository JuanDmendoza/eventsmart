import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "../../_components/ui";
import EventForm from "../EventForm";

export const metadata: Metadata = { title: "Nuevo evento · EventSmart" };

export default async function NuevoEvento() {
  await requireRole("admin");
  return (
    <>
      <PageHeader lead="Crear nuevo" script="evento" subtitle="Registra el evento (festival, concierto o deportivo), su sede, fechas, aforo e imagen para el catálogo." />
      <EventForm />
    </>
  );
}
