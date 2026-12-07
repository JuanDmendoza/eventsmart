import type { Metadata } from "next";
import { Suspense } from "react";
import { getContactMessages } from "@/lib/services/admin";
import { Badge, Kpi, PageHeader, fmt } from "../_components/ui";
import Loading from "../loading";
import MessagesList from "./MessagesList";

export const metadata: Metadata = { title: "Mensajes de contacto · EventSmart" };

async function MensajesContent() {
  const messages = await getContactMessages();
  const pending = messages.filter((m) => !m.handled).length;

  return (
    <>
      <PageHeader lead="Mensajes de" script="contacto" subtitle="Consultas enviadas desde el formulario de Contacto. Responde por correo y márcalas como atendidas." />
      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        <Kpi label="SIN ATENDER" badge={pending > 0 ? <Badge tone="amber" dot>Pendientes</Badge> : <Badge tone="green">Al día</Badge>} value={fmt(pending)} unit="mensajes" />
        <Kpi label="TOTAL RECIBIDOS" value={fmt(messages.length)} unit="mensajes" />
      </div>
      <MessagesList messages={messages} />
    </>
  );
}

// Los datos se leen por request: van detrás de <Suspense> para que la navegación sea instantánea.
export default function MensajesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <MensajesContent />
    </Suspense>
  );
}
