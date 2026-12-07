import { Suspense } from "react";
import { getLiveAccess, getSelectedEvent } from "@/lib/services/admin";
import { Badge, Button, Card, EmptyState, Kpi, PageHeader, Progress, fmt, pct } from "../_components/ui";
import { IncidentsList, PauseToggle } from "./AccessControls";
import ValidationFeed from "./ValidationFeed";
import Loading from "../loading";

async function AccesosContent() {
  const event = await getSelectedEvent();
  if (!event) return <EmptyState>Aún no hay eventos registrados en la base de datos.</EmptyState>;

  const { capacity, gates, validations, incidents, counts } = await getLiveAccess(event);
  const activeGates = gates.filter((g) => g.scans + g.rejected > 0).length;
  const openIncidents = incidents.filter((i) => !i.resolved).length;

  return (
    <>
      <PageHeader
        lead="Monitoreo de"
        script="accesos en vivo"
        subtitle="Supervisión de puntos de control, operadores y flujo de asistentes en cada puerta de ingreso."
        actions={
          <>
            <Button href="/admin/accesos/puertas">⚙ Configurar Puertas</Button>
            <PauseToggle key={event.id} eventId={event.id} eventName={event.name} paused={event.validation_paused} />
          </>
        }
      />

      {event.validation_paused && (
        <p role="alert" className="mb-5 rounded-xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-[13px] font-bold text-rose-700">
          ⏸ La validación de este evento está en pausa: ninguna puerta registra ingresos.
        </p>
      )}

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Kpi
          label="INGRESOS VALIDADOS"
          badge={<Badge tone="green">{pct(capacity.checkedIn, capacity.max)}% Aforo</Badge>}
          value={fmt(counts.ok)}
          unit={`/ ${fmt(capacity.reserved)} boletos`}
        >
          <p className="text-[11.5px] text-muted">
            <strong className="text-brand">{fmt(counts.all)} escaneos</strong> registrados en total
          </p>
        </Kpi>
        <Kpi
          label="PUERTAS CON ACTIVIDAD"
          badge={<Badge tone="blue">{gates.length} asignadas</Badge>}
          value={String(activeGates)}
          unit={`de ${gates.length} puertas`}
        >
          <p className="text-[11.5px] text-muted">Puertas que ya registraron al menos un escaneo</p>
        </Kpi>
        <Kpi
          label="ALERTAS / RECHAZOS"
          badge={counts.alert > 0 ? <Badge tone="amber">Atención</Badge> : <Badge tone="green">Sin alertas</Badge>}
          value={String(counts.alert)}
          valueClass={counts.alert > 0 ? "text-rose-500" : "text-ink"}
          unit="incidentes prevenidos"
        >
          <p className="text-[11.5px] text-muted">
            🛡 {pct(counts.alert, counts.all)}% de los escaneos ·{" "}
            <a href="#registro" className="font-bold text-brand hover:underline">
              Ver detalle
            </a>
          </p>
        </Kpi>
      </div>

      <section className="mb-6">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[15px] font-extrabold text-ink">▣ Estado de Puntos de Control</h3>
          <span className="text-[11.5px] font-semibold text-muted">{gates.length} Puertas Asignadas al Festival</span>
        </div>
        {gates.length === 0 ? (
          <EmptyState>Este evento todavía no tiene puertas configuradas.</EmptyState>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {gates.map((g) => (
              <div key={g.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[16px] font-extrabold text-ink">{g.name}</p>
                    <p className="text-[11.5px] text-muted">{g.zone}</p>
                  </div>
                  {g.lastScan ? (
                    <span className="text-[10px] font-bold text-emerald-600">Último: {g.lastScan}</span>
                  ) : (
                    <span className="text-[10px] font-bold text-faint">Sin actividad</span>
                  )}
                </div>
                <div className="mt-3 flex justify-between gap-2 text-[11.5px] text-muted">
                  <span className="truncate">
                    Operador: <strong className="text-ink">{g.operator ?? "—"}</strong>
                  </span>
                  {g.terminal && (
                    <span>
                      Terminal: <strong className="text-ink">{g.terminal}</strong>
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-[28px] font-extrabold text-ink">
                    {fmt(g.scans)} <span className="text-[12px] font-semibold text-muted">ingresos</span>
                  </span>
                  <span className={`text-[13px] font-extrabold ${g.rejected > 0 ? "text-rose-500" : "text-muted"}`}>
                    {g.rejected} <span className="text-[11px] font-semibold text-muted">rechazos</span>
                  </span>
                </div>
                <div className="mt-2 space-y-1">
                  <div className="flex justify-between text-[10.5px] font-bold text-muted">
                    <span>Participación en el flujo</span>
                    <span>{g.share}%</span>
                  </div>
                  <Progress value={g.share} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <Card className="mb-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-[16px] font-extrabold text-ink">Incidencias Reportadas por el Staff</h3>
            <p className="mt-0.5 text-[12px] text-muted">Alertas enviadas desde los puestos de control, con evidencia fotográfica.</p>
          </div>
          {openIncidents > 0 ? <Badge tone="amber" dot>{openIncidents} sin resolver</Badge> : <Badge tone="green">Todo resuelto</Badge>}
        </div>
        <IncidentsList incidents={incidents} />
      </Card>

      <Card>
        <div id="registro">
          <ValidationFeed key={event.id} validations={validations} counts={counts} />
        </div>
      </Card>
    </>
  );
}

// Los datos se leen por request: van detrás de <Suspense> para que la navegación sea instantánea.
export default function AdminAccesos() {
  return (
    <Suspense fallback={<Loading />}>
      <AccesosContent />
    </Suspense>
  );
}
