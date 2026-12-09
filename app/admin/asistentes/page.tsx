import { Suspense } from "react";
import { getAttendees, getEventPasses, getGates, getSelectedEvent } from "@/lib/services/admin";
import { Badge, Button, EmptyState, Kpi, PageHeader, Progress, fmt, pct } from "../_components/ui";
import AttendeesTable from "./AttendeesTable";
import NewReservation from "./NewReservation";
import Loading from "../loading";

async function AsistentesContent() {
  const event = await getSelectedEvent();
  if (!event) return <EmptyState>Aún no hay eventos registrados en la base de datos.</EmptyState>;

  const [{ attendees, totals, capacity }, gates, passes] = await Promise.all([getAttendees(event), getGates(event), getEventPasses(event)]);
  const issuedPct = pct(capacity.reserved, capacity.max);
  const remaining = Math.max(0, capacity.max - capacity.reserved);
  const checkedPct = pct(capacity.checkedIn, capacity.reserved);

  return (
    <>
      <PageHeader
        lead="Control de"
        script="asistentes y reservas"
        subtitle="Supervisa el padrón oficial de tickets emitidos, verificación de identidad y estado de ingreso en tiempo real."
        actions={
          <>
            <Button href="/admin/exportar/asistentes.csv">⤓ Exportar CSV</Button>
            <Button href="/admin/exportar/asistentes.xlsx">⤓ Exportar Excel (.xlsx)</Button>
            <NewReservation
              key={event.id}
              eventId={event.id}
              eventName={event.name}
              gates={gates.map(({ id, name, zone }) => ({ id, name, zone }))}
              passes={passes}
              disabledReason={
                event.status === "done" ? "El evento ya finalizó." : capacity.reserved >= capacity.max ? "El evento alcanzó su aforo máximo." : undefined
              }
            />
          </>
        }
      />

      <div className="mb-5 grid gap-4 md:grid-cols-3">
        <Kpi label="TOTAL BOLETOS EMITIDOS" badge={<Badge tone="blue">{issuedPct}% asignado</Badge>} value={fmt(capacity.reserved)} unit={`/ ${fmt(capacity.max)}`}>
          <Progress value={issuedPct} />
          <p className="text-right text-[11.5px] font-semibold text-muted">Meta: {fmt(capacity.max)} cupos</p>
        </Kpi>
        <Kpi label="AFORO RESTANTE" badge={event.status === "live" ? <Badge tone="amber" dot>En Vivo</Badge> : undefined} value={fmt(remaining)} unit="cupos disponibles">
          <Progress value={100 - issuedPct} color="bg-amber-500" />
          <p className="text-right text-[11.5px] font-bold text-amber-700">{Math.round((100 - issuedPct) * 10) / 10}% remanente</p>
        </Kpi>
        <Kpi label="INGRESADOS EN PUERTA" badge={<Badge tone="green">{checkedPct}%</Badge>} value={fmt(capacity.checkedIn)} unit={`/ ${fmt(capacity.reserved)} boletos`}>
          <Progress value={checkedPct} color="bg-emerald-500" />
          <p className="text-right text-[11.5px] font-bold text-emerald-600">{fmt(totals.cancelled)} cancelados</p>
        </Kpi>
      </div>

      {/* key: al cambiar de evento se reinician filtros y página */}
      <AttendeesTable key={event.id} eventName={event.name} attendees={attendees} totals={totals} />
    </>
  );
}

// Los datos se leen por request: van detrás de <Suspense> para que la navegación sea instantánea.
export default function AdminAsistentes() {
  return (
    <Suspense fallback={<Loading />}>
      <AsistentesContent />
    </Suspense>
  );
}
