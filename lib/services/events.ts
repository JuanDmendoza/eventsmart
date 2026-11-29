import { festivals } from "@/components/catalog/festivals";
import { events } from "@/app/admin/_data";
import type { EventItem } from "@/lib/types";

/**
 * Servicio de eventos.
 * Actualmente devuelve datos de ejemplo; reemplazar por consultas a Supabase.
 */
export function getCatalogFestivals() {
  return festivals;
}

export function getAdminEvents(): EventItem[] {
  return events;
}
