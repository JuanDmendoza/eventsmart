import "server-only";

import QRCode from "qrcode";
import type { SupabaseClient as BaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/supabase";
import { formatPrice } from "@/lib/passes";
import { formatWhen } from "@/lib/services/events";
import { ticketQrPayload } from "@/lib/ticketQr";
import { appUrl, type OutgoingMail } from "./send";
import { button, esc, heading, layout, paragraph, ticketBlock } from "./templates";

/** Cliente con los tipos del esquema: sirve el de la sesión del usuario o el de la clave secreta. */
type SupabaseClient = BaseClient<Database>;

/* =========================================================
   Correos de boletos: confirmación, cancelación y recordatorio.
   Las funciones build* leen la base con el cliente que reciben
   (RLS decide qué puede ver) y devuelven los correos listos;
   quien las llama los envía con sendMail dentro de after(),
   para no hacer esperar al usuario.
   ========================================================= */

type MailTicketRow = {
  code: string;
  pass: string;
  zone: string;
  holder_name: string;
  price: number | null;
  owner: { email: string | null; full_name: string } | null;
  event: {
    name: string;
    slug: string;
    venue: string;
    city: string | null;
    starts_on: string;
    ends_on: string;
    start_time: string | null;
    end_time: string | null;
  } | null;
};

const COLS =
  "code, pass, zone, holder_name, price, owner:profiles!tickets_owner_id_fkey(email, full_name), event:events(name, slug, venue, city, starts_on, ends_on, start_time, end_time)";

const place = (e: NonNullable<MailTicketRow["event"]>) => (e.city ? `${e.venue}, ${e.city}` : e.venue);
const firstName = (name: string) => name.split(/\s+/)[0] ?? name;
const when = (e: NonNullable<MailTicketRow["event"]>) => formatWhen(e.starts_on, e.ends_on, e.start_time, e.end_time);

async function loadTickets(supabase: SupabaseClient, codes: string[]) {
  if (codes.length === 0) return [];
  const { data, error } = await supabase.from("tickets").select(COLS).in("code", codes);
  if (error) {
    console.error(`[correo] No se pudieron leer los boletos: ${error.message}`);
    return [];
  }
  return (data satisfies MailTicketRow[]).filter((t) => t.owner?.email && t.event);
}

/** Agrupa por dueño y evento: un correo por persona y evento. */
function groupByOwnerEvent(rows: MailTicketRow[]) {
  const groups = new Map<string, MailTicketRow[]>();
  for (const r of rows) {
    const key = `${r.owner!.email}|${r.event!.slug}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.values()];
}

async function qrAttachments(rows: MailTicketRow[]) {
  return Promise.all(
    rows.map(async (t) => ({
      filename: `qr-${t.code}.png`,
      content: await QRCode.toBuffer(ticketQrPayload(t.code), { errorCorrectionLevel: "H", width: 420, margin: 2 }),
      cid: `qr-${t.code}@eventsmart`,
      contentType: "image/png",
    })),
  );
}

/**
 * Confirmación de boletos emitidos (reserva del cliente o emisión del admin a una cuenta), con sus QR.
 * `transferredFrom`: nombre de quien transfirió el boleto, para cambiar el texto del correo.
 */
export async function buildIssuedMails(
  supabase: SupabaseClient,
  codes: string[],
  { transferredFrom }: { transferredFrom?: string } = {},
): Promise<OutgoingMail[]> {
  const rows = await loadTickets(supabase, codes);
  return Promise.all(
    groupByOwnerEvent(rows).map(async (group) => {
      const owner = group[0].owner!;
      const event = group[0].event!;
      const n = group.length;
      const subject = transferredFrom
        ? `${transferredFrom} te transfirió un boleto para ${event.name}`
        : n === 1
          ? `Tu boleto para ${event.name}`
          : `Tus ${n} boletos para ${event.name}`;
      const dates = when(event);
      const total = group.reduce((s, t) => s + (t.price ?? 0), 0);
      const hasPrice = group.some((t) => t.price !== null);

      const body =
        heading(transferredFrom ? "¡Recibiste un boleto!" : n === 1 ? "¡Tu boleto está listo!" : "¡Tus boletos están listos!") +
        paragraph(
          transferredFrom
            ? `Hola ${esc(firstName(owner.full_name))}, <strong>${esc(transferredFrom)}</strong> te transfirió un boleto para <strong>${esc(event.name)}</strong>. Ya está en tu cuenta.`
            : `Hola ${esc(firstName(owner.full_name))}, confirmamos tu reserva para <strong>${esc(event.name)}</strong>.`,
        ) +
        paragraph(`📅 ${esc(dates)}<br>📍 ${esc(place(event))}`) +
        group
          .map((t) =>
            ticketBlock({
              code: t.code,
              holder: t.holder_name,
              pass: t.pass,
              zone: t.zone,
              price: t.price === null ? null : formatPrice(t.price),
              qrCid: `qr-${t.code}@eventsmart`,
            }),
          )
          .join("") +
        (hasPrice && total > 0 ? paragraph(`<strong>Total: ${esc(formatPrice(total))}</strong> · se paga en taquilla.`) : "") +
        paragraph("Presenta el QR en la puerta. Cada boleto permite un solo ingreso: no lo compartas. Lleva tu documento de identidad.") +
        button(appUrl("/mis-boletos"), "Ver mis boletos");

      const text = [
        `${subject}`,
        `${event.name} · ${dates} · ${place(event)}`,
        ...group.map((t) => `- ${t.code} · ${t.holder_name} · ${t.pass} · ${t.zone}`),
        `Tus QR están en ${appUrl("/mis-boletos")}`,
      ].join("\n");

      return { to: owner.email!, subject, html: layout(subject, body), text, attachments: await qrAttachments(group) };
    }),
  );
}

/**
 * Constancia para quien transfiere un boleto. Se arma ANTES de transferir: después, quien lo
 * transfirió ya no puede leerlo (RLS solo muestra los boletos propios).
 */
export async function prepareTransferSentMail(supabase: SupabaseClient, code: string, toName: string): Promise<OutgoingMail | null> {
  const [t] = await loadTickets(supabase, [code]);
  if (!t) return null;
  const owner = t.owner!;
  const event = t.event!;
  const subject = `Transferiste tu boleto · ${event.name}`;
  const body =
    heading("Boleto transferido") +
    paragraph(
      `Hola ${esc(firstName(owner.full_name))}, transferiste tu boleto <strong>${esc(t.code)}</strong> para <strong>${esc(event.name)}</strong> a <strong>${esc(toName)}</strong>.`,
    ) +
    paragraph("El QR anterior ya no permite el ingreso: la persona que lo recibió tiene uno nuevo en su cuenta.") +
    paragraph("Si no reconoces esta transferencia, escríbenos desde Contacto indicando el código del boleto.") +
    button(appUrl("/mis-boletos"), "Ver mis boletos");
  const text = `${subject}
Boleto ${t.code} transferido a ${toName}. El QR anterior ya no vale.
Si no fuiste tú: ${appUrl("/contacto")}`;
  return { to: owner.email!, subject, html: layout(subject, body), text };
}

/** Aviso de boleto cancelado (por el cliente o por el admin). */
export async function buildCancelledMails(supabase: SupabaseClient, codes: string[]): Promise<OutgoingMail[]> {
  const rows = await loadTickets(supabase, codes);
  return groupByOwnerEvent(rows).map((group) => {
    const owner = group[0].owner!;
    const event = group[0].event!;
    const subject = `Boleto cancelado · ${event.name}`;
    const body =
      heading("Boleto cancelado") +
      paragraph(`Hola ${esc(firstName(owner.full_name))}, este boleto para <strong>${esc(event.name)}</strong> quedó cancelado y ya no permite el ingreso:`) +
      group.map((t) => ticketBlock({ code: t.code, holder: t.holder_name, pass: t.pass, zone: t.zone })).join("") +
      paragraph("Si no reconoces esta cancelación, escríbenos desde Contacto indicando el código del boleto.") +
      button(appUrl(`/eventos/${event.slug}`), "Ver el evento");
    const text = `${subject}\n${group.map((t) => `- ${t.code} · ${t.holder_name}`).join("\n")}\nSi no fuiste tú, escríbenos: ${appUrl("/contacto")}`;
    return { to: owner.email!, subject, html: layout(subject, body), text };
  });
}

/** Recordatorio el día antes del evento, con los QR. */
export async function buildReminderMails(supabase: SupabaseClient, codes: string[]): Promise<OutgoingMail[]> {
  const rows = await loadTickets(supabase, codes);
  return Promise.all(
    groupByOwnerEvent(rows).map(async (group) => {
      const owner = group[0].owner!;
      const event = group[0].event!;
      const subject = `Mañana es ${event.name}`;
      const body =
        heading("¡Mañana es el gran día!") +
        paragraph(`Hola ${esc(firstName(owner.full_name))}, te recordamos que <strong>${esc(event.name)}</strong> empieza mañana.`) +
        paragraph(`📅 ${esc(when(event))}<br>📍 ${esc(place(event))}`) +
        group
          .map((t) => ticketBlock({ code: t.code, holder: t.holder_name, pass: t.pass, zone: t.zone, qrCid: `qr-${t.code}@eventsmart` }))
          .join("") +
        paragraph("Llega con tiempo, sube el brillo de la pantalla al mostrar el QR y lleva tu documento de identidad.") +
        button(appUrl("/mis-boletos"), "Abrir mis boletos");
      const text = `${subject}\n${group.map((t) => `- ${t.code} · ${t.holder_name} · ${t.zone}`).join("\n")}\n${appUrl("/mis-boletos")}`;
      return { to: owner.email!, subject, html: layout(subject, body), text, attachments: await qrAttachments(group), codes: group.map((t) => t.code) };
    }),
  );
}
