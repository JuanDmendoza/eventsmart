import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getEventForEdit } from "@/lib/services/events";
import { PageHeader } from "../../../_components/ui";
import EventForm from "../../EventForm";

export const metadata: Metadata = { title: "Editar evento · EventSmart" };

export default async function EditarEvento({ params }: PageProps<"/admin/eventos/[slug]/editar">) {
  await requireRole("admin");
  const { slug } = await params;
  const event = await getEventForEdit(slug);
  if (!event) notFound();

  return (
    <>
      <PageHeader lead="Editar" script="evento" subtitle={event.name} />
      <EventForm key={event.id} initial={event} />
    </>
  );
}
