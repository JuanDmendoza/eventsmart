import { activeTicket, benefits, client, pastTickets, venueCapacity } from "@/components/tickets/data";
import { findTicket, tickets } from "@/app/staff/_lib/tickets";
import type { Ticket } from "@/lib/types";

/**
 * Servicio de boletos y validación.
 * Actualmente devuelve datos de ejemplo; reemplazar por consultas a Supabase.
 */
export function getClientTicketView() {
  return { client, activeTicket, venueCapacity, pastTickets, benefits };
}

export function getStaffTicketCache(): Ticket[] {
  return tickets;
}

export function validateTicketCode(input: string): Ticket | undefined {
  return findTicket(input);
}
