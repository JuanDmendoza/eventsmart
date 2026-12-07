import { calendarFile, ticketPdf } from "@/lib/exports/ticket";
import { getMyTicket } from "@/lib/services/tickets";

/* =========================================================
   Archivos de un boleto del usuario en sesión:
   - boleto.pdf     → boleto imprimible con su QR (el mismo que lee /staff)
   - calendario.ics → evento para Google Calendar, Apple Calendar u Outlook
   getMyTicket exige sesión y solo devuelve boletos propios.
   ========================================================= */

export async function GET(_request: Request, ctx: RouteContext<"/mis-boletos/[code]/[archivo]">) {
  const { code, archivo } = await ctx.params;
  const ticket = await getMyTicket(decodeURIComponent(code).toUpperCase());
  if (!ticket) return new Response("Boleto no encontrado.", { status: 404 });

  if (archivo === "boleto.pdf") return ticketPdf(ticket);
  if (archivo === "calendario.ics") return calendarFile(ticket);
  return new Response("Archivo no encontrado.", { status: 404 });
}
