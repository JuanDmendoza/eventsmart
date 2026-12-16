import type { Locale } from "./config";

/* =========================================================
   Mensajes de reglas de negocio de la base (raise exception …
   using errcode = 'P0001' en supabase/schema.sql). La base los
   escribe en español; aquí se traducen los que puede ver un
   cliente. Uno sin traducción se muestra tal cual (en español):
   mejor eso que un error genérico.
   ========================================================= */

type Rule = [RegExp, (...groups: string[]) => string];

const EN: Rule[] = [
  [/^Inicia sesión para reservar\.$/, () => "Sign in to book."],
  [/^Inicia sesión para cancelar\.$/, () => "Sign in to cancel."],
  [/^Inicia sesión para transferir\.$/, () => "Sign in to transfer."],
  [
    /^Hiciste varios intentos con documentos que ya tienen boleto\. Intenta de nuevo en una hora\.$/,
    () => "You made several attempts with ID documents that already have a ticket. Try again in an hour.",
  ],
  [/^El evento no existe\.$/, () => "The event doesn't exist."],
  [/^Este evento no tiene boletos a la venta\.$/, () => "This event has no tickets for sale."],
  [/^La venta de este evento está pausada en este momento\.$/, () => "Sales for this event are paused right now."],
  [/^Ese tipo de pase no está a la venta\.$/, () => "That pass type isn't for sale."],
  [/^Solicitud inválida\.$/, () => "Invalid request."],
  [/^Elige al menos un boleto\.$/, () => "Choose at least one ticket."],
  [
    /^Puedes tener máximo (\d+) boleto\(s\) para este evento \(ya tienes (\d+)\)\.$/,
    (max, mine) => `You can have at most ${max} ticket(s) for this event (you already have ${mine}).`,
  ],
  [/^Escribe el nombre de cada titular\.$/, () => "Enter the name of each holder."],
  [/^Documento inválido: (.*)$/, (doc) => `Invalid ID document: ${doc}`],
  [/^El documento (.*) está repetido en esta reserva \(un boleto por persona\)\.$/, (doc) => `ID document ${doc} is repeated in this booking (one ticket per person).`],
  [/^El evento alcanzó su aforo máximo\.$/, () => "The event has reached its maximum capacity."],
  [/^Se agotaron los boletos (.*)\.$/, (pass) => `${pass} tickets are sold out.`],
  [/^No encontramos ese boleto en tu cuenta\.$/, () => "We couldn't find that ticket in your account."],
  [/^Solo se puede cancelar un boleto sin usar\.$/, () => "Only an unused ticket can be cancelled."],
  [/^Este evento no admite cancelaciones\.$/, () => "This event doesn't allow cancellations."],
  [/^Ya no se puede cancelar: el evento comienza hoy o ya empezó\.$/, () => "It can no longer be cancelled: the event starts today or has already started."],
  [/^Solo se puede transferir un boleto sin usar\.$/, () => "Only an unused ticket can be transferred."],
  [/^Ya no se puede transferir: el evento comienza hoy o ya empezó\.$/, () => "It can no longer be transferred: the event starts today or has already started."],
  [/^Escribe el nombre de quien usará el boleto\.$/, () => "Enter the name of the person who will use the ticket."],
  [
    /^Hiciste varios intentos fallidos de transferencia\. Intenta de nuevo en una hora\.$/,
    () => "You made several failed transfer attempts. Try again in an hour.",
  ],
  [/^Ese boleto ya es tuyo: escribe el correo de otra persona\.$/, () => "That ticket is already yours: enter someone else's email."],
  [/^Esa cuenta ya tiene el máximo de boletos para este evento\.$/, () => "That account already has the maximum number of tickets for this event."],
  [/^Estamos recibiendo muchos mensajes\. Intenta de nuevo en unos minutos\.$/, () => "We're receiving a lot of messages. Try again in a few minutes."],
  [/^Has enviado varios mensajes seguidos\. Intenta de nuevo en una hora\.$/, () => "You've sent several messages in a row. Try again in an hour."],
  [/^Ya recibimos varios mensajes de este correo\. Te responderemos pronto\.$/, () => "We've already received several messages from this email. We'll reply soon."],
];

/** Traduce un mensaje P0001 de la base al idioma pedido. */
export function translateDbMessage(message: string, locale: Locale): string {
  if (locale === "es") return message;
  for (const [re, fn] of EN) {
    const m = re.exec(message);
    if (m) return fn(...m.slice(1));
  }
  return message;
}
