import "server-only";

import { after } from "next/server";
import nodemailer, { type Transporter } from "nodemailer";
import type Mail from "nodemailer/lib/mailer";

/* =========================================================
   Envío de correos de la app por SMTP (nodemailer).
   Variables (ver .env.example): SMTP_HOST, SMTP_PORT, SMTP_SECURE,
   SMTP_USER, SMTP_PASS y MAIL_FROM. Con Gmail: SMTP_PASS es una
   "contraseña de aplicación" (requiere verificación en 2 pasos).
   Sin SMTP configurado no se envía nada y solo queda un aviso en
   el log: la app sigue funcionando igual.
   ========================================================= */

let transporter: Transporter | null = null;

export const mailEnabled = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

/** En producción, sin APP_URL los enlaces de los correos apuntarían a localhost: mejor no enviar. */
const appUrlMissing = () => process.env.NODE_ENV === "production" && !process.env.APP_URL;

function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      // 465 = TLS directo; 587 = STARTTLS. Se puede forzar con SMTP_SECURE=true/false.
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

export type OutgoingMail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: Mail.Attachment[];
  /** Boletos a los que se refiere el correo (para marcarlos como avisados); no se envía. */
  codes?: string[];
};

/** Envía un correo. Nunca lanza: un fallo del SMTP no debe romper la reserva ni la cancelación. */
export async function sendMail(outgoing: OutgoingMail): Promise<boolean> {
  const { to, subject, html, text, attachments } = outgoing; // `codes` no se envía
  const mail = { to, subject, html, text, attachments };
  if (!mailEnabled()) {
    console.info(`[correo] SMTP sin configurar: no se envió "${mail.subject}".`);
    return false;
  }
  if (appUrlMissing()) {
    console.error(`[correo] Falta APP_URL en producción: no se envió "${mail.subject}" (sus enlaces irían a localhost).`);
    return false;
  }
  try {
    await getTransporter().sendMail({
      from: process.env.MAIL_FROM || `EventSmart <${process.env.SMTP_USER}>`,
      ...mail,
    });
    return true;
  } catch (err) {
    console.error(`[correo] No se pudo enviar "${mail.subject}": ${err instanceof Error ? err.message : err}`);
    return false;
  }
}

/**
 * Arma y envía correos DESPUÉS de responder. Armarlos lee la base y genera los QR, y eso puede fallar
 * (p. ej. sin TICKET_QR_SECRET): aquí el fallo solo queda en el log y nunca cambia el resultado de la
 * acción, que ya guardó la reserva o la cancelación. En server actions, after() aún puede leer las cookies.
 */
export function sendLater(build: () => Promise<OutgoingMail[]>) {
  after(async () => {
    try {
      const mails = await build();
      await Promise.all(mails.map(sendMail));
    } catch (err) {
      console.error(`[correo] No se pudieron preparar los correos: ${err instanceof Error ? err.message : err}`);
    }
  });
}

/** URL pública de la app, para los enlaces de los correos. */
export const appUrl = (path = "/") => new URL(path, process.env.APP_URL || "http://localhost:3000").toString();
