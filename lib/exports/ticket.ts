import "server-only";

import QRCode from "qrcode";
import { addDays } from "@/lib/dates";
import { BRAND, INK, MUTED, newPdf, pdfResponse } from "@/lib/exports/files";
import { getDictionary, type Locale } from "@/lib/i18n";
import type { TicketFile } from "@/lib/services/tickets";

/* Archivos de un boleto: PDF imprimible con su QR y evento de calendario (.ics). */

export function ticketPdf(t: TicketFile, locale: Locale = "es") {
  const f = getDictionary(locale).files;
  const place = t.event.city ? `${t.event.venue}, ${t.event.city}` : t.event.venue;
  const { doc, y: top } = newPdf(t.event.name, `${place} · ${t.event.dates}`, "portrait", f);
  const w = doc.internal.pageSize.getWidth();
  let y = top + 10;

  // Marco del boleto
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(40, y, w - 80, 330, 10, 10, "S");

  // Datos (izquierda)
  const fields: [string, string][] = [
    [f.holder, t.holder],
    [f.document, t.doc],
    [f.pass, t.pass],
    [f.zone, t.zone],
    [f.gate, t.gate ?? f.gatePending],
    [f.code, t.code],
    [f.age, t.adult ? f.adult : f.minor],
  ];
  let fy = y + 34;
  for (const [label, value] of fields) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(label, 64, fy);
    doc.setFontSize(12);
    doc.setTextColor(...INK);
    doc.text(doc.splitTextToSize(value, 250), 64, fy + 15);
    fy += 40;
  }

  // QR (derecha): se dibujan los módulos como rectángulos, nítido a cualquier zoom.
  const { modules } = QRCode.create(t.qr, { errorCorrectionLevel: "H" });
  const size = 200;
  const qx = w - 40 - 24 - size;
  const qy = y + 40;
  const cell = size / modules.size;
  doc.setFillColor(255, 255, 255);
  doc.rect(qx - 8, qy - 8, size + 16, size + 16, "F");
  doc.setFillColor(...INK);
  for (let r = 0; r < modules.size; r++) {
    for (let c = 0; c < modules.size; c++) {
      if (modules.get(r, c)) doc.rect(qx + c * cell, qy + r * cell, cell + 0.2, cell + 0.2, "F");
    }
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...BRAND);
  doc.text(f.present, qx + size / 2, qy + size + 24, { align: "center" });

  if (t.status !== "Confirmado") {
    doc.setFontSize(11);
    doc.setTextColor(225, 29, 72);
    doc.text(t.status === "Cancelado" ? f.cancelled : f.used, qx + size / 2, qy + size + 44, { align: "center" });
  }

  y += 360;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(
    doc.splitTextToSize(f.disclaimer, w - 80),
    40,
    y,
  );

  return pdfResponse(doc, f.pdfName(t.code), f);
}

/** Texto de iCalendar: escapa comas, punto y coma, barras y saltos de línea. */
const ics = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Colombia no tiene horario de verano: siempre UTC−5. */
const BOGOTA_OFFSET_H = 5;

/** "2026-10-24" + "20:00:00" (hora de Colombia) → Date en UTC. */
function bogotaDate(day: string, time: string) {
  const [y, m, d] = day.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh + BOGOTA_OFFSET_H, mm));
}

/** Date → "20261025T010000Z" */
const icsUtc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/**
 * DTSTART/DTEND del evento. Con hora: inicio el primer día a esa hora; fin el último día a la hora
 * de cierre (o 23:59 si no tiene), y si eso queda antes del inicio es que termina pasada la medianoche.
 * Sin hora: evento de día completo.
 */
function icsRange(e: TicketFile["event"]): string[] {
  if (!e.startTime) return [`DTSTART;VALUE=DATE:${e.startsOn.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${addDays(e.endsOn, 1).replace(/-/g, "")}`];
  const start = bogotaDate(e.startsOn, e.startTime);
  const end = bogotaDate(e.endsOn, e.endTime ?? "23:59");
  if (end <= start) end.setUTCDate(end.getUTCDate() + 1);
  return [`DTSTART:${icsUtc(start)}`, `DTEND:${icsUtc(end)}`];
}

export function calendarFile(t: TicketFile, locale: Locale = "es") {
  const f = getDictionary(locale).files;
  const place = t.event.city ? `${t.event.venue}, ${t.event.city}` : t.event.venue;
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//EventSmart//Boletos//${locale.toUpperCase()}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${t.code}@eventsmart`,
    `DTSTAMP:${stamp}`,
    ...icsRange(t.event),
    `SUMMARY:${ics(t.event.name)}`,
    `LOCATION:${ics(place)}`,
    `DESCRIPTION:${ics(f.icsDescription(t.code, `${t.pass} · ${t.zone}${t.gate ? ` · ${t.gate}` : ""}`))}`,
    "BEGIN:VALARM",
    "TRIGGER:-P1D",
    "ACTION:DISPLAY",
    `DESCRIPTION:${ics(f.icsAlarm(t.event.name))}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return new Response(lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${t.event.slug}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
