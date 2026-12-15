import { Suspense } from "react";
import Link from "next/link";
import { formatDayLong } from "@/lib/dates";
import { getReport, getSelectedEvent } from "@/lib/services/admin";
import { HourlyBars } from "../_components/charts";
import { Button, Card, EmptyState, PageHeader, TableShell, fmt, pct } from "../_components/ui";
import Loading from "../loading";

async function ReportesContent({ searchParams }: Pick<PageProps<"/admin/reportes">, "searchParams">) {
  const { dia } = await searchParams;
  const event = await getSelectedEvent();
  if (!event) return <EmptyState>Aún no hay eventos registrados en la base de datos.</EmptyState>;

  const { capacity, days, day, hourly, peak, gates, audit } = await getReport(event, typeof dia === "string" ? dia : undefined);
  const registered = capacity.reserved;
  const attended = capacity.checkedIn;
  const noShow = Math.max(0, registered - attended);
  const dayHref = (d: string) => `/admin/reportes?dia=${d}`;

  return (
    <>
      <PageHeader
        lead="Generación y exportación de"
        script="reportes"
        subtitle="Descarga auditorías completas de asistencia, ausencias y métricas de aforo."
        actions={
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#2563eb" strokeWidth="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <span className="leading-tight">
              <strong className="block text-[12.5px] text-ink">{event.name}</strong>
              <span className="text-[10.5px] text-muted">Auditoría Oficial Disponible • SHA-256</span>
            </span>
          </div>
        }
      />

      <div className="mb-5 grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between">
              <span className="flex size-10 items-center justify-center rounded-xl border border-emerald-100 bg-emerald-50 text-emerald-600">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <path d="M3 9h18M3 15h18M9 3v18M15 3v18" />
                </svg>
              </span>
              <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[9.5px] font-extrabold tracking-[0.06em] text-emerald-700">
                FORMATO TABULAR EXHAUSTIVO
              </span>
            </div>
            <h4 className="mt-3 text-[16px] font-extrabold text-ink">Padrón Completo de Asistencia</h4>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
              Detalle fila por fila con 100% de asistentes, diferenciando ingresos efectivos, ausencias, cédulas y marcas de tiempo exactas.
            </p>
            <p className="mt-2 text-[11px] font-semibold text-muted">📄 {fmt(registered)} boletos vigentes • Una fila por boleto, con hora y puerta de ingreso</p>
          </div>
          <Button href="/admin/exportar/asistentes.xlsx" variant="success" className="mt-4 w-full py-3">
            ⤓ Descargar Archivo Excel (.xlsx)
          </Button>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between">
              <span className="flex size-10 items-center justify-center rounded-xl border border-rose-100 bg-rose-50 text-rose-500">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <path d="M14 2v6h6" />
                </svg>
              </span>
              <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9.5px] font-extrabold tracking-[0.06em] text-muted">
                RESUMEN GERENCIAL LISTO PARA IMPRESIÓN
              </span>
            </div>
            <h4 className="mt-3 text-[16px] font-extrabold text-ink">Informe de Aforo y Horas Pico</h4>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
              Resumen gerencial con gráficos consolidados de ocupación, curvas de horas de mayor congestión y totales generales listos para directiva.
            </p>
            <p className="mt-2 text-[11px] font-semibold text-muted">🗎 Formato A4 • Indicadores, curva horaria y auditoría {day ? `del ${formatDayLong(day)}` : "del evento"}</p>
          </div>
          <Button href={`/admin/exportar/informe.pdf${day ? `?dia=${day}` : ""}`} variant="dark" className="mt-4 w-full py-3">
            ⤓ Descargar Informe PDF
          </Button>
        </Card>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-[16px] font-extrabold text-ink">Vista Previa de Resumen de Auditoría</h3>
            <p className="mt-0.5 text-[12px] text-muted">Verifica las métricas consolidadas antes de exportar el balance definitivo.</p>
          </div>
          {days.length > 0 && (
            <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
              {[...days].reverse().map((d, i) => (
                <Link
                  key={d}
                  href={dayHref(d)}
                  className={`rounded-md px-3 py-1.5 text-[12px] font-bold transition-colors ${
                    d === day ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"
                  }`}
                >
                  {formatDayLong(d)} · Día {i + 1}
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-[10px] font-extrabold tracking-[0.06em] text-muted">TOTAL REGISTRADOS</p>
            <p className="text-[26px] font-extrabold text-ink">{fmt(registered)}</p>
            <p className="text-[11px] text-muted">{pct(registered, capacity.max)}% del aforo ({fmt(capacity.max)})</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
            <p className="text-[10px] font-extrabold tracking-[0.06em] text-emerald-700">ASISTIERON (EFECTIVOS)</p>
            <p className="text-[26px] font-extrabold text-emerald-700">{fmt(attended)}</p>
            <p className="text-[11px] text-emerald-700/80">{pct(attended, registered)}% de los registrados</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
            <p className="text-[10px] font-extrabold tracking-[0.06em] text-amber-700">AUSENCIAS / NO-SHOW</p>
            <p className="text-[26px] font-extrabold text-amber-700">{fmt(noShow)}</p>
            <p className="text-[11px] text-amber-700/80">{pct(noShow, registered)}% aún sin ingresar</p>
          </div>
          <div className="rounded-xl border border-brand-border bg-brand-surface p-3.5">
            <p className="text-[10px] font-extrabold tracking-[0.06em] text-brand">HORA PICO DE INGRESO</p>
            <p className="text-[22px] font-extrabold text-brand">{peak ? peak.range : "—"}</p>
            <p className="text-[11px] text-brand/80">{peak ? `Pico: ${fmt(peak.value)} ingresos en 1 hora` : "Sin ingresos registrados"}</p>
          </div>
        </div>

        <div className="mb-10">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13.5px] font-bold text-ink">📊 Curva de Flujo Horario y Ritmo de Ingresos por Molinetes</span>
            <div className="flex items-center gap-4 text-[11.5px] font-semibold text-muted">
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-blue-500" /> Ingresos efectivos
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-amber-500" /> Zona crítica pico
              </span>
            </div>
          </div>
          {hourly.length > 0 ? <HourlyBars data={hourly} /> : <EmptyState>Este evento aún no registra ingresos.</EmptyState>}
        </div>

        <TableShell>
          <table className="w-full min-w-[720px] overflow-hidden rounded-xl border border-slate-200 text-left text-[12.5px]">
            <thead className="bg-slate-50">
              <tr className="text-[10.5px] font-extrabold tracking-[0.06em] text-muted">
                <th className="px-4 py-2.5">INTERVALO HORARIO</th>
                {gates.map((g) => (
                  <th key={g}>{g.toUpperCase()}</th>
                ))}
                <th>FLUJO ACUMULADO</th>
                <th>VELOCIDAD PROMEDIO</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {audit.map((r) => (
                <tr key={r.range}>
                  <td className="px-4 py-3 font-bold text-ink">{r.range}</td>
                  {r.perGate.map((n, i) => (
                    <td key={gates[i]} className="text-muted">
                      {fmt(n)} ingresos
                    </td>
                  ))}
                  <td className="font-extrabold text-brand">
                    {fmt(r.cumulative)} asistentes ({r.cumulativePct}%)
                  </td>
                  <td className="font-bold text-emerald-600">{r.perMin} ingresos/min</td>
                </tr>
              ))}
              {audit.length === 0 && (
                <tr>
                  <td colSpan={gates.length + 3} className="py-8 text-center text-muted">
                    Sin datos de auditoría para este evento.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableShell>
      </Card>
    </>
  );
}

// Los datos se leen por request: van detrás de <Suspense> para que la navegación sea instantánea.
export default function AdminReportes({ searchParams }: PageProps<"/admin/reportes">) {
  return (
    <Suspense fallback={<Loading />}>
      <ReportesContent searchParams={searchParams} />
    </Suspense>
  );
}
