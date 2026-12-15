import "server-only";

import { autoTable } from "jspdf-autotable";
import { BRAND, fileName, INK, MUTED, newPdf, pdfResponse, TABLE_STYLES } from "@/lib/exports/files";
import { formatDayLong } from "@/lib/dates";
import { type AdminEvent, type getReport } from "@/lib/services/admin";

type Report = Awaited<ReturnType<typeof getReport>>;

/** Informe de aforo y horas pico: indicadores, curva horaria y auditoría por intervalo. */
export function reportPdf(event: Pick<AdminEvent, "name" | "venue" | "slug">, r: Report) {
  const registered = r.capacity.reserved;
  const attended = r.capacity.checkedIn;
  const noShow = Math.max(0, registered - attended);
  const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 1000) / 10}%` : "0%");

  const { doc, y: top } = newPdf("Informe de aforo y horas pico", `${event.name} · ${event.venue}${r.day ? ` · ${formatDayLong(r.day)}` : ""}`);
  const w = doc.internal.pageSize.getWidth();
  let y = top;

  // Indicadores
  const kpis: [string, string, string][] = [
    ["TOTAL REGISTRADOS", registered.toLocaleString("es-CO"), `${pct(registered, r.capacity.max)} del aforo (${r.capacity.max.toLocaleString("es-CO")})`],
    ["ASISTIERON", attended.toLocaleString("es-CO"), `${pct(attended, registered)} de los registrados`],
    ["AUSENCIAS / NO-SHOW", noShow.toLocaleString("es-CO"), `${pct(noShow, registered)} sin ingresar`],
    ["HORA PICO", r.peak ? r.peak.range : "-", r.peak ? `${r.peak.value} ingresos en 1 hora` : "Sin ingresos"],
  ];
  const boxW = (w - 80 - 3 * 10) / 4;
  kpis.forEach(([label, value, sub], i) => {
    const x = 40 + i * (boxW + 10);
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(x, y, boxW, 66, 6, 6, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(label, x + 10, y + 16);
    doc.setFontSize(16);
    doc.setTextColor(...INK);
    doc.text(value, x + 10, y + 38);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(doc.splitTextToSize(sub, boxW - 20), x + 10, y + 52);
  });
  y += 96;

  // Curva horaria (barras)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...INK);
  doc.text("Ingresos por hora", 40, y);
  y += 12;
  const chartH = 150;
  if (r.hourly.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text("Este evento aún no registra ingresos.", 40, y + 20);
    y += 40;
  } else {
    const max = Math.max(...r.hourly.map((h) => h.value), 1);
    const slot = (w - 80) / r.hourly.length;
    const barW = Math.min(36, slot * 0.7);
    doc.setDrawColor(226, 232, 240);
    doc.line(40, y + chartH, w - 40, y + chartH);
    r.hourly.forEach((h, i) => {
      const bh = (h.value / max) * (chartH - 18);
      const x = 40 + i * slot + (slot - barW) / 2;
      const isPeak = r.peak && h.value === r.peak.value;
      doc.setFillColor(...(isPeak ? ([245, 158, 11] as [number, number, number]) : BRAND));
      doc.rect(x, y + chartH - bh, barW, bh, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(...INK);
      doc.text(String(h.value), x + barW / 2, y + chartH - bh - 4, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...MUTED);
      doc.text(h.label, x + barW / 2, y + chartH + 11, { align: "center" });
    });
    y += chartH + 30;
  }

  // Auditoría por intervalo
  autoTable(doc, {
    ...TABLE_STYLES,
    startY: y,
    head: [["Intervalo", ...r.gates, "Acumulado", "Ingresos/min"]],
    body: r.audit.map((a) => [a.range, ...a.perGate.map(String), `${a.cumulative} (${a.cumulativePct}%)`, String(a.perMin)]),
  });

  return pdfResponse(doc, fileName(event.slug, "informe", "pdf"));
}
