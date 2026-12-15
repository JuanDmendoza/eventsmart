import { Suspense } from "react";
import { FlowLegend, FlowLineChart } from "./_components/charts";
import { formatDayLong } from "@/lib/dates";
import { getDashboard, getSelectedEvent } from "@/lib/services/admin";
import { Badge, Button, Card, CardTitle, EmptyState, Kpi, Pagination, PageHeader, Progress, TableShell, fmt, pct } from "./_components/ui";
import Loading from "./loading";

async function DashboardContent() {
  const event = await getSelectedEvent();
  if (!event) return <EmptyState>Aún no hay eventos registrados en la base de datos.</EmptyState>;

  const { capacity, alerts, flow, flowDay, recent, totalCheckins } = await getDashboard(event);
  // Pendientes = boletos vendidos (no cancelados) que todavía no ingresan.
  const pending = Math.max(0, capacity.reserved - capacity.checkedIn);
  const inPct = pct(capacity.checkedIn, capacity.max);
  const pendingPct = pct(pending, capacity.reserved);

  return (
    <>
      <PageHeader lead="Resumen de" script="acceso y aforo" subtitle="Métricas de validación en tiempo real en los molinetes del recinto" />

      <div className="mb-5 grid gap-4 md:grid-cols-3">
        <Kpi
          label="AFORO EN VIVO"
          badge={<span className="flex size-7 items-center justify-center rounded-lg bg-brand-surface text-brand"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg></span>}
          value={fmt(capacity.checkedIn)}
          unit={`/ ${fmt(capacity.max)} ingresados`}
        >
          <Progress value={inPct} />
          <div className="flex justify-between text-[11.5px] font-semibold text-muted">
            <span>Capacidad máxima: {fmt(capacity.max)} personas</span>
            <span className="font-bold text-brand">{inPct}%</span>
          </div>
        </Kpi>

        <Kpi
          label="BOLETOS POR INGRESAR"
          badge={<span className="flex size-7 items-center justify-center rounded-lg bg-slate-100 text-muted"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 5h16a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4V7a2 2 0 0 1 2-2z" /></svg></span>}
          value={fmt(pending)}
          unit="asistentes pendientes"
        >
          <Progress value={pendingPct} color="bg-slate-500" />
          <div className="flex justify-between text-[11.5px] font-semibold text-muted">
            <span>{pendingPct}% de {fmt(capacity.reserved)} boletos vendidos</span>
          </div>
        </Kpi>

        <Kpi
          label="ALERTAS DE FRAUDE"
          badge={<span className="flex size-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><polyline points="9 12 11 14 15 10" /></svg></span>}
          value={String(alerts)}
          valueClass={alerts > 0 ? "text-rose-500" : "text-ink"}
          unit="reingresos o códigos inválidos"
        >
          {alerts === 0 ? (
            <Badge tone="green" dot>
              100% de entradas válidas
            </Badge>
          ) : (
            <Badge tone="amber" dot>
              {pct(alerts, alerts + totalCheckins)}% de los escaneos rechazados
            </Badge>
          )}
        </Kpi>
      </div>

      <Card className="mb-5">
        <CardTitle
          title="Curva de Flujo de Ingresos por Hora"
          subtitle={
            flow.length > 0
              ? `Asistentes ingresados por hora · ${formatDayLong(flowDay!)} (${flow[0].label} a ${flow[flow.length - 1].label} hrs)`
              : "Asistentes ingresados por hora"
          }
          right={flow.length > 1 ? <FlowLegend /> : undefined}
        />
        {flow.length > 1 ? (
          <FlowLineChart data={flow} />
        ) : (
          <EmptyState>
            {flow.length === 1 ? `Todos los ingresos ocurrieron entre las ${flow[0].label} y la hora siguiente (${flow[0].value}).` : "Este evento aún no registra ingresos."}
          </EmptyState>
        )}
      </Card>

      <Card>
        <CardTitle
          title="Últimos Check-ins en Puerta"
          subtitle="Registro auditado de accesos por molinete y operador"
          right={
            <div className="flex gap-2">
              <Button href="/admin/exportar/checkins.xlsx" className="border-emerald-200! text-emerald-700!">
                📊 Descargar Excel (.xlsx)
              </Button>
              <Button href="/admin/exportar/checkins.pdf" className="border-rose-200! text-rose-600!">
                📄 Descargar PDF
              </Button>
            </div>
          }
        />
        <TableShell>
          <table className="w-full min-w-[720px] text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-slate-200 text-[10.5px] font-extrabold tracking-[0.06em] text-muted">
                <th className="py-2.5">ASISTENTE</th>
                <th>PUERTA / OPERADOR</th>
                <th>HORA EXACTA</th>
                <th className="text-center">ESTADO</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recent.map((c) => (
                <tr key={c.id}>
                  <td className="py-3">
                    <p className="font-bold text-ink">{c.name}</p>
                    <p className="text-[11px] text-faint">Documento: {c.doc}</p>
                  </td>
                  <td>
                    <p className="font-bold text-ink">{c.gate}</p>
                    <p className="text-[11px] text-faint">({c.operator})</p>
                  </td>
                  <td className="font-mono font-bold text-ink">{c.time}</td>
                  <td className="text-center">
                    <Badge tone="green" dot>
                      Ingresado
                    </Badge>
                  </td>
                </tr>
              ))}
              {recent.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-muted">
                    Todavía no hay check-ins registrados para este evento.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableShell>
        <Pagination
          summary={
            <>
              Mostrando los <strong className="text-ink">{recent.length}</strong> más recientes de <strong className="text-ink">{fmt(totalCheckins)}</strong> ingresos registrados
            </>
          }
        />
      </Card>
    </>
  );
}

// Los datos se leen por request: van detrás de <Suspense> para que la navegación sea instantánea.
export default function AdminDashboard() {
  return (
    <Suspense fallback={<Loading />}>
      <DashboardContent />
    </Suspense>
  );
}
