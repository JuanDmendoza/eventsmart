import "server-only";

import QRCode from "qrcode";
import type { SupabaseClient as BaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/supabase";
import { getDictionary, isLocale, type Locale } from "@/lib/i18n";
import { formatPrice } from "@/lib/passes";
import { formatWhen } from "@/lib/services/events";
import { ticketQrPayload } from "@/lib/ticketQr";
import type { OutgoingMail } from "./send";
import { button, esc, heading, layout, localeUrl, paragraph, ticketBlock } from "./templates";

/** Cliente con los tipos del esquema: sirve el de la sesión del usuario o el de la clave secreta. */
type SupabaseClient = BaseClient<Database>;

/* =========================================================
   Correos de boletos: confirmación, cancelación y recordatorio,
   en el idioma de la cuenta que los recibe (profiles.locale).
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
  owner: { email: string | null; full_name: string; locale: string } | null;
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
  "code, pass, zone, holder_name, price, owner:profiles!tickets_owner_id_fkey(email, full_name, locale), event:events(name, slug, venue, city, starts_on, ends_on, start_time, end_time)";

type MailEvent = NonNullable<MailTicketRow["event"]>;

const place = (e: MailEvent) => (e.city ? `${e.venue}, ${e.city}` : e.venue);
const firstName = (name: string) => name.split(/\s+/)[0] ?? name;
const when = (e: MailEvent, locale: Locale) => formatWhen(e.starts_on, e.ends_on, e.start_time, e.end_time, locale);
const ownerLocale = (row: MailTicketRow): Locale => (row.owner && isLocale(row.owner.locale) ? row.owner.locale : "es");
/** "Hola Ana" / "Hi Ana", con el nombre ya escapado. */
const hello = (locale: Locale, name: string) => getDictionary(locale).mail.hello(esc(firstName(name)));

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
      const locale = ownerLocale(group[0]);
      const m = getDictionary(locale).mail;
      const n = group.length;
      const subject = m.issuedSubject(event.name, n, transferredFrom);
      const dates = when(event, locale);
      const total = group.reduce((s, t) => s + (t.price ?? 0), 0);
      const hasPrice = group.some((t) => t.price !== null);
      const ticketsUrl = localeUrl(locale, "/mis-boletos");

      const html =
        heading(m.issuedHeading(n, !!transferredFrom)) +
        paragraph(
          transferredFrom
            ? m.issuedTransferred(hello(locale, owner.full_name), esc(transferredFrom), esc(event.name))
            : m.issuedConfirmed(hello(locale, owner.full_name), esc(event.name)),
        ) +
        paragraph(`📅 ${esc(dates)}<br>📍 ${esc(place(event))}`) +
        group
          .map((t) =>
            ticketBlock(
              {
                code: t.code,
                holder: t.holder_name,
                pass: t.pass,
                zone: t.zone,
                price: t.price === null ? null : formatPrice(t.price, locale),
                qrCid: `qr-${t.code}@eventsmart`,
              },
              locale,
            ),
          )
          .join("") +
        (hasPrice && total > 0 ? paragraph(m.total(esc(formatPrice(total, locale)))) : "") +
        paragraph(esc(m.present)) +
        button(ticketsUrl, m.seeTickets);

      const text = [
        subject,
        `${event.name} · ${dates} · ${place(event)}`,
        ...group.map((t) => `- ${t.code} · ${t.holder_name} · ${t.pass} · ${t.zone}`),
        m.qrAt(ticketsUrl),
      ].join("\n");

      return { to: owner.email!, subject, html: layout(subject, html, locale), text, attachments: await qrAttachments(group) };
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
  const locale = ownerLocale(t);
  const m = getDictionary(locale).mail;
  const subject = m.transferSubject(event.name);
  const html =
    heading(m.transferHeading) +
    paragraph(m.transferText(hello(locale, owner.full_name), esc(t.code), esc(event.name), esc(toName))) +
    paragraph(esc(m.transferOldQr)) +
    paragraph(esc(m.notYou)) +
    button(localeUrl(locale, "/mis-boletos"), m.seeTickets);
  const text = [subject, m.transferPlain(t.code, toName), m.notYouPlain(localeUrl(locale, "/contacto"))].join("\n");
  return { to: owner.email!, subject, html: layout(subject, html, locale), text };
}

/** Aviso de boleto cancelado (por el cliente o por el admin). */
export async function buildCancelledMails(supabase: SupabaseClient, codes: string[]): Promise<OutgoingMail[]> {
  const rows = await loadTickets(supabase, codes);
  return groupByOwnerEvent(rows).map((group) => {
    const owner = group[0].owner!;
    const event = group[0].event!;
    const locale = ownerLocale(group[0]);
    const m = getDictionary(locale).mail;
    const subject = m.cancelSubject(event.name);
    const html =
      heading(m.cancelHeading) +
      paragraph(m.cancelText(hello(locale, owner.full_name), esc(event.name))) +
      group.map((t) => ticketBlock({ code: t.code, holder: t.holder_name, pass: t.pass, zone: t.zone }, locale)).join("") +
      paragraph(esc(m.cancelNotYou)) +
      button(localeUrl(locale, `/eventos/${event.slug}`), m.seeEvent);
    const text = [
      subject,
      ...group.map((t) => `- ${t.code} · ${t.holder_name}`),
      m.cancelNotYouPlain(localeUrl(locale, "/contacto")),
    ].join("\n");
    return { to: owner.email!, subject, html: layout(subject, html, locale), text };
  });
}

/** Recordatorio el día antes del evento, con los QR. */
export async function buildReminderMails(supabase: SupabaseClient, codes: string[]): Promise<OutgoingMail[]> {
  const rows = await loadTickets(supabase, codes);
  return Promise.all(
    groupByOwnerEvent(rows).map(async (group) => {
      const owner = group[0].owner!;
      const event = group[0].event!;
      const locale = ownerLocale(group[0]);
      const m = getDictionary(locale).mail;
      const subject = m.reminderSubject(event.name);
      const ticketsUrl = localeUrl(locale, "/mis-boletos");
      const html =
        heading(m.reminderHeading) +
        paragraph(m.reminderText(hello(locale, owner.full_name), esc(event.name))) +
        paragraph(`📅 ${esc(when(event, locale))}<br>📍 ${esc(place(event))}`) +
        group
          .map((t) => ticketBlock({ code: t.code, holder: t.holder_name, pass: t.pass, zone: t.zone, qrCid: `qr-${t.code}@eventsmart` }, locale))
          .join("") +
        paragraph(esc(m.reminderTips)) +
        button(ticketsUrl, m.openTickets);
      const text = [subject, ...group.map((t) => `- ${t.code} · ${t.holder_name} · ${t.zone}`), ticketsUrl].join("\n");
      return {
        to: owner.email!,
        subject,
        html: layout(subject, html, locale),
        text,
        attachments: await qrAttachments(group),
        codes: group.map((t) => t.code),
      };
    }),
  );
}
