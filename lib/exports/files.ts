import "server-only";

import { jsPDF } from "jspdf";
import writeXlsxFile, { type Row } from "write-excel-file/node";
import { TZ, todayLocal } from "@/lib/dates";

/* =========================================================
   Generación de archivos descargables (Excel, CSV y PDF).
   Todo corre en el servidor, dentro de route handlers.
   ========================================================= */

/** Colombia no tiene horario de verano: UTC-5 todo el año. */
const BOGOTA_OFFSET_MS = 5 * 3_600_000;

/**
 * Excel guarda las fechas sin zona horaria y write-excel-file las escribe en UTC:
 * se corren a la hora de Colombia para que la celda muestre la hora local.
 */
export const excelDate = (d: Date) => new Date(d.getTime() - BOGOTA_OFFSET_MS);

const dateTimeFmt = new Intl.DateTimeFormat("es-CO", {
  timeZone: TZ,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "24/10/2026, 19:41" en hora de Colombia. */
export const localDateTime = (d: Date) => dateTimeFmt.format(d);

/** "festival-sunset-2026-padron-2026-12-06.xlsx" */
export const fileName = (slug: string, kind: string, ext: string) =>
  `${slug}-${kind}-${todayLocal()}.${ext}`;

function download(body: BodyInit, name: string, type: string) {
  return new Response(body, {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="${name.replace(/[^\w.\-]/g, "_")}"`,
      // Datos personales: que ningún proxy ni el navegador guarden copia.
      "Cache-Control": "private, no-store",
    },
  });
}

// ---------- Excel ----------

export type XlsxColumn = { header: string; width?: number };

const HEADER_STYLE = { fontWeight: "bold", textColor: "#FFFFFF", backgroundColor: "#2563EB", height: 22, alignVertical: "center" } as const;

/** Una hoja con encabezado azul y columnas con ancho fijo. */
export async function xlsxResponse(sheet: string, columns: XlsxColumn[], rows: Row[], name: string) {
  const data: Row[] = [columns.map((c) => ({ value: c.header, ...HEADER_STYLE })), ...rows];
  const buffer = await writeXlsxFile(data, {
    sheet: sheet.slice(0, 31), // límite de Excel
    columns: columns.map((c) => ({ width: c.width ?? 16 })),
    stickyRowsCount: 1,
  }).toBuffer();
  return download(new Uint8Array(buffer), name, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}

/** Formato de fecha y hora para las celdas Date. */
export const DATE_TIME_FORMAT = "dd/mm/yyyy hh:mm";

// ---------- CSV ----------

/**
 * CSV separado por punto y coma (lo que espera Excel en español) y con BOM,
 * para que las tildes se vean bien al abrirlo con doble clic.
 */
export function csvResponse(header: string[], rows: (string | number)[][], name: string) {
  const cell = (v: string | number) => {
    const s = String(v);
    // Evita que una celda que empieza por = + - @ se ejecute como fórmula al abrirla.
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const text = [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");
  return download(`﻿${text}`, name, "text/csv; charset=utf-8");
}

// ---------- PDF ----------

export const BRAND: [number, number, number] = [37, 99, 235];
export const INK: [number, number, number] = [15, 23, 42];
export const MUTED: [number, number, number] = [100, 116, 139];

/** Rótulos fijos del PDF. Por defecto en español (exportes del panel); el boleto del cliente pasa los de su idioma. */
export type PdfLabels = { generated: (when: string) => string; page: (p: number, of: number) => string };
const PDF_ES: PdfLabels = { generated: (when) => `Generado: ${when}`, page: (p, of) => `Página ${p} de ${of}` };

/** Documento con la cabecera de EventSmart. Devuelve la coordenada Y donde empieza el contenido. */
export function newPdf(title: string, subtitle: string, orientation: "portrait" | "landscape" = "portrait", labels: PdfLabels = PDF_ES) {
  const doc = new jsPDF({ orientation, unit: "pt", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(...BRAND);
  doc.rect(0, 0, w, 64, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("EventSmart", 40, 40);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(labels.generated(localDateTime(new Date())), w - 40, 40, { align: "right" });

  doc.setTextColor(...INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(title, 40, 98);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  doc.text(subtitle, 40, 116);
  return { doc, y: 140 };
}

/** Numera las páginas al pie. Llamar justo antes de enviar. */
export function pdfResponse(doc: jsPDF, name: string, labels: PdfLabels = PDF_ES) {
  const pages = doc.getNumberOfPages();
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(`EventSmart · ${labels.page(p, pages)}`, w / 2, h - 20, { align: "center" });
  }
  return download(new Uint8Array(doc.output("arraybuffer")), name, "application/pdf");
}

/** Estilos comunes de las tablas de jspdf-autotable. */
export const TABLE_STYLES = {
  styles: { font: "helvetica", fontSize: 8.5, cellPadding: 5, textColor: INK },
  headStyles: { fillColor: BRAND, textColor: [255, 255, 255] as [number, number, number], fontStyle: "bold" as const },
  alternateRowStyles: { fillColor: [248, 250, 252] as [number, number, number] },
  margin: { left: 40, right: 40, bottom: 40 },
};
