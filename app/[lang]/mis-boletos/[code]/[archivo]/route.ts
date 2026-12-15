import { calendarFile, ticketPdf } from "@/lib/exports/ticket";
import { defaultLocale, getDictionary, isLocale } from "@/lib/i18n";
import { getMyTicket } from "@/lib/services/tickets";

/* =========================================================
   Archivos de un boleto del usuario en sesión:
   - boleto.pdf     → boleto imprimible con su QR (el mismo que lee /staff)
   - calendario.ics → evento para Google Calendar, Apple Calendar u Outlook
   getMyTicket exige sesión y solo devuelve boletos propios.
   ========================================================= */

export async function GET(_request: Request, ctx: RouteContext<"/[lang]/mis-boletos/[code]/[archivo]">) {
  const { lang, code, archivo } = await ctx.params;
  const locale = isLocale(lang) ? lang : defaultLocale;
  const t = getDictionary(locale);
  const ticket = await getMyTicket(decodeURIComponent(code).toUpperCase(), locale);
  if (!ticket) return new Response(t.tickets.notFound, { status: 404 });

  if (archivo === "boleto.pdf") return ticketPdf(ticket, locale);
  if (archivo === "calendario.ics") return calendarFile(ticket, locale);
  return new Response(t.tickets.fileNotFound, { status: 404 });
}
