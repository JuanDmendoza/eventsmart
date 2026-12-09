import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { Ticket } from "@/lib/models";

/* =========================================================
   QR firmados de los boletos.
   Contenido: "EVENTSMART:<código>.<firma>", donde la firma es
   HMAC-SHA256(TICKET_QR_SECRET, código) en hex (96 bits).
   Sin la clave (solo servidor) nadie puede fabricar un QR
   válido, aunque conozca o adivine un código de boleto.
   La firma va en hex para que un lector USB con mayúsculas
   activadas no la estropee.
   ========================================================= */

const SIG_HEX = 24;

function secret() {
  const s = process.env.TICKET_QR_SECRET;
  if (!s || s.length < 32) throw new Error("Falta TICKET_QR_SECRET (mínimo 32 caracteres) en el entorno: ver .env.example.");
  return s;
}

const sign = (code: string) => createHmac("sha256", secret()).update(code).digest("hex").slice(0, SIG_HEX);

/** Contenido del QR de un boleto. */
export const ticketQrPayload = (code: string) => `${Ticket.QR_PREFIX}${code}.${sign(code)}`;

/**
 * SHA-256 (hex) del contenido del QR de un boleto, para el modo sin conexión del staff: el dispositivo
 * compara el hash de lo que lee con esta lista. Del hash no se puede sacar el QR ni la clave.
 */
export const ticketQrHash = (code: string) => createHash("sha256").update(ticketQrPayload(code)).digest("hex");

export type QrRead =
  /** No es un QR de EventSmart (código o documento tecleado, u otro QR). */
  | { kind: "plain" }
  /** QR de EventSmart con firma válida. */
  | { kind: "signed"; code: string }
  /** Tiene el prefijo de EventSmart pero la firma falta o no coincide: QR falsificado o antiguo. */
  | { kind: "forged" };

/** Interpreta una lectura en puerta. */
export function readTicketQr(input: string): QrRead {
  const raw = input.trim();
  if (!raw.toUpperCase().startsWith(Ticket.QR_PREFIX)) return { kind: "plain" };

  const body = raw.slice(Ticket.QR_PREFIX.length);
  const dot = body.lastIndexOf(".");
  if (dot <= 0) return { kind: "forged" };
  const code = body.slice(0, dot).toUpperCase();
  const given = body.slice(dot + 1).toLowerCase();
  if (!/^[A-Z0-9-]{1,40}$/.test(code) || !/^[0-9a-f]+$/.test(given) || given.length !== SIG_HEX) return { kind: "forged" };

  const ok = timingSafeEqual(Buffer.from(given), Buffer.from(sign(code)));
  return ok ? { kind: "signed", code } : { kind: "forged" };
}
