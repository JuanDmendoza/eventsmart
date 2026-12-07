import { autoTable } from "jspdf-autotable";
import type { NextRequest } from "next/server";
import { csvResponse, DATE_TIME_FORMAT, excelDate, fileName, localDateTime, newPdf, pdfResponse, TABLE_STYLES, xlsxResponse } from "@/lib/exports/files";
import { reportPdf } from "@/lib/exports/report";
import { getCheckins, getReport, getRoster, getSelectedEvent, type AdminEvent } from "@/lib/services/admin";

/* =========================================================
   Descargas del panel admin, siempre del evento elegido en el selector.
   - checkins.xlsx / checkins.pdf → ingresos válidos (dashboard)
   - asistentes.xlsx / asistentes.csv → padrón completo (asistentes y reportes)
   - informe.pdf?dia=YYYY-MM-DD → informe de aforo y horas pico (reportes)
   getSelectedEvent exige rol admin (redirige al login si no).
   ========================================================= */

export async function GET(request: NextRequest, ctx: RouteContext<"/admin/exportar/[archivo]">) {
  const { archivo } = await ctx.params;
  const event = await getSelectedEvent();
  if (!event) return new Response("Aún no hay eventos registrados.", { status: 404 });

  switch (archivo) {
    case "checkins.xlsx":
      return checkinsXlsx(event);
    case "checkins.pdf":
      return checkinsPdf(event);
    case "asistentes.xlsx":
      return rosterXlsx(event);
    case "asistentes.csv":
      return rosterCsv(event);
    case "informe.pdf":
      return reportPdf(event, await getReport(event, request.nextUrl.searchParams.get("dia") ?? undefined));
    default:
      return new Response("Archivo no encontrado.", { status: 404 });
  }
}

// ---------- Check-ins ----------

const CHECKIN_COLUMNS = [
  { header: "Fecha y hora", width: 18 },
  { header: "Asistente", width: 26 },
  { header: "Documento", width: 14 },
  { header: "Código", width: 12 },
  { header: "Puerta", width: 14 },
  { header: "Zona", width: 24 },
  { header: "Operador", width: 22 },
  { header: "Método", width: 10 },
];

async function checkinsXlsx(event: AdminEvent) {
  const rows = (await getCheckins(event)).map((l) => [
    { value: excelDate(new Date(l.at)), type: Date, format: DATE_TIME_FORMAT },
    l.holder ?? l.input,
    l.doc ?? "",
    l.ticketCode ?? "",
    l.gateName,
    l.gateZone,
    l.operator,
    l.method === "qr" ? "QR" : "Manual",
  ]);
  return xlsxResponse("Check-ins", CHECKIN_COLUMNS, rows, fileName(event.slug, "checkins", "xlsx"));
}

async function checkinsPdf(event: AdminEvent) {
  const logs = await getCheckins(event);
  const { doc, y } = newPdf("Registro de check-ins en puerta", `${event.name} · ${logs.length} ingresos válidos`, "landscape");
  autoTable(doc, {
    ...TABLE_STYLES,
    startY: y,
    head: [CHECKIN_COLUMNS.map((c) => c.header)],
    body: logs.map((l) => [
      localDateTime(new Date(l.at)),
      l.holder ?? l.input,
      l.doc ?? "",
      l.ticketCode ?? "",
      l.gateName,
      l.gateZone,
      l.operator,
      l.method === "qr" ? "QR" : "Manual",
    ]),
  });
  if (logs.length === 0) doc.text("Este evento aún no registra ingresos.", 40, y + 40);
  return pdfResponse(doc, fileName(event.slug, "checkins", "pdf"));
}

// ---------- Padrón ----------

const ROSTER_COLUMNS = [
  { header: "Código", width: 12 },
  { header: "Titular", width: 26 },
  { header: "Documento", width: 14 },
  { header: "Pase", width: 18 },
  { header: "Zona", width: 22 },
  { header: "Mayor de edad", width: 13 },
  { header: "Estado", width: 12 },
  { header: "Asistencia", width: 12 },
  { header: "Emitido", width: 18 },
  { header: "Puerta asignada", width: 15 },
  { header: "Ingreso", width: 18 },
  { header: "Puerta de ingreso", width: 16 },
  { header: "Operador", width: 22 },
  { header: "Método", width: 10 },
  { header: "Cuenta", width: 28 },
];

/** "Asistió" / "Ausente" / "Cancelado" */
const attendance = (r: { status: string; entryAt: Date | null }) => (r.status === "Cancelado" ? "Cancelado" : r.entryAt || r.status === "Ingresado" ? "Asistió" : "Ausente");

async function rosterXlsx(event: AdminEvent) {
  const date = (d: Date | null) => (d ? { value: excelDate(d), type: Date, format: DATE_TIME_FORMAT } : null);
  const rows = (await getRoster(event)).map((r) => [
    r.code,
    r.holder,
    r.doc,
    r.pass,
    r.zone,
    r.adult ? "Sí" : "No",
    r.status,
    attendance(r),
    date(r.issuedAt),
    r.assignedGate,
    date(r.entryAt),
    r.entryGate,
    r.entryOperator,
    r.entryMethod,
    r.ownerEmail,
  ]);
  return xlsxResponse("Padrón", ROSTER_COLUMNS, rows, fileName(event.slug, "padron", "xlsx"));
}

async function rosterCsv(event: AdminEvent) {
  const rows = (await getRoster(event)).map((r) => [
    r.code,
    r.holder,
    r.doc,
    r.pass,
    r.zone,
    r.adult ? "Sí" : "No",
    r.status,
    attendance(r),
    localDateTime(r.issuedAt),
    r.assignedGate,
    r.entryAt ? localDateTime(r.entryAt) : "",
    r.entryGate,
    r.entryOperator,
    r.entryMethod,
    r.ownerEmail,
  ]);
  return csvResponse(
    ROSTER_COLUMNS.map((c) => c.header),
    rows,
    fileName(event.slug, "padron", "csv"),
  );
}
