"use client";

import { useState, useTransition } from "react";
import { Badge, Button, Card, Modal, Pagination, TableShell, fmt, type Tone } from "../_components/ui";
import type { AccessType, Attendee, AttendeeStatus } from "@/lib/types";
import { setTicketCancelled } from "./actions";

type Filter = "all" | AttendeeStatus;
type Totals = { all: number; pending: number; checkedIn: number; cancelled: number };

const PAGE_SIZE = 20;

const accessTone: Record<AccessType, Tone> = { VIP: "purple", General: "blue", "Fast-Track / Palco": "amber" };

export default function AttendeesTable({ eventName, attendees, totals }: { eventName: string; attendees: Attendee[]; totals: Totals }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  // Se guarda el código (no el objeto): tras cancelar, el detalle muestra los datos ya actualizados.
  const [detail, setDetail] = useState<string | null>(null);
  const query = q.trim().toLowerCase();
  const selected = attendees.find((a) => a.code === detail);

  const filters: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: "Todos", count: totals.all },
    { id: "Confirmado", label: "Pendiente de Ingreso", count: totals.pending },
    { id: "Ingresado", label: "Ingresado en Puerta", count: totals.checkedIn },
    { id: "Cancelado", label: "Cancelado / No Asistió", count: totals.cancelled },
  ];

  const matching = attendees.filter(
    (a) =>
      (filter === "all" || a.status === filter) &&
      (!query || `${a.name} ${a.doc} ${a.code}`.toLowerCase().includes(query)),
  );
  const pageCount = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const from = (current - 1) * PAGE_SIZE;
  const rows = matching.slice(from, from + PAGE_SIZE);

  return (
    <>
      <Card className="mb-5">
        <div className="flex flex-wrap gap-3">
          <label className="relative flex min-w-[240px] flex-1 items-center">
            <svg className="pointer-events-none absolute left-3.5 text-faint" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por nombre, documento de identidad o código de boleto..."
              className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-3 text-[12.5px] outline-none placeholder:text-faint focus:border-brand focus:ring-3 focus:ring-brand/12"
            />
          </label>
          <span className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12.5px] text-muted">
            Evento: <strong className="text-ink">{eventName}</strong>
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setFilter(f.id);
                  setPage(1);
                }}
                className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-colors ${
                  filter === f.id ? "border-brand bg-brand text-white" : "border-slate-200 bg-slate-50 text-ink hover:bg-slate-100"
                }`}
              >
                {f.label} ({fmt(f.count)})
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Card>
        <TableShell>
          <table className="w-full min-w-[860px] text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-slate-200 text-[10.5px] font-extrabold tracking-[0.06em] text-muted">
                <th className="py-2.5">CÓDIGO DE BOLETO</th>
                <th>NOMBRE DEL TITULAR</th>
                <th>DOCUMENTO (CÉDULA)</th>
                <th>TIPO DE ACCESO</th>
                <th>FECHA DE EMISIÓN</th>
                <th>ESTADO</th>
                <th className="text-center">ACCIONES</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((a) => (
                <tr key={a.code} className="transition-colors hover:bg-slate-50/70">
                  <td className="py-3">
                    <p className="font-extrabold text-brand">{a.code}</p>
                    <span className="mt-0.5 inline-block rounded bg-slate-100 px-1.5 font-mono text-[10px] text-muted">{a.hash}</span>
                  </td>
                  <td className="font-bold text-ink">{a.name}</td>
                  <td className="font-mono text-slate-600">{a.doc}</td>
                  <td>
                    <Badge tone={accessTone[a.access]}>{a.access}</Badge>
                  </td>
                  <td className="text-[12px] text-muted">{a.issued}</td>
                  <td>
                    <Badge tone={a.status === "Ingresado" ? "green" : a.status === "Confirmado" ? "blue" : "red"} dot={a.status === "Ingresado"}>
                      {a.status}
                    </Badge>
                  </td>
                  <td className="text-center">
                    <button
                      type="button"
                      title="Ver detalles"
                      aria-label={`Ver detalles de ${a.code}`}
                      onClick={() => setDetail(a.code)}
                      className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full bg-slate-100 text-muted transition-colors hover:bg-brand-surface hover:text-brand"
                    >
                      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    </button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted">
                    {attendees.length === 0 ? "Este evento aún no tiene boletos emitidos." : "Ningún boleto coincide con la búsqueda."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableShell>
        <Pagination
          page={current}
          pageCount={pageCount}
          onPage={setPage}
          summary={
            matching.length === 0 ? (
              "Sin registros"
            ) : (
              <>
                Mostrando{" "}
                <strong className="text-ink">
                  {from + 1} - {from + rows.length}
                </strong>{" "}
                de <strong className="text-ink">{fmt(matching.length)}</strong> registros
              </>
            )
          }
        />
      </Card>

      {selected && <AttendeeDetail attendee={selected} onClose={() => setDetail(null)} />}
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[10px] font-extrabold tracking-[0.06em] text-faint">{label}</dt>
      <dd className="mt-0.5 text-[13px] font-bold text-ink">{children}</dd>
    </div>
  );
}

function AttendeeDetail({ attendee: a, onClose }: { attendee: Attendee; onClose: () => void }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const toggle = () => {
    const cancel = a.status === "Confirmado";
    const msg = cancel
      ? `¿Cancelar el boleto ${a.code} de ${a.name}? No podrá ingresar y se libera su cupo.`
      : `¿Reactivar el boleto ${a.code}? Volverá a ser válido para ingresar.`;
    if (!window.confirm(msg)) return;
    startTransition(async () => {
      setError(null);
      const res = await setTicketCancelled(a.code, cancel);
      if (res.error) setError(res.error);
    });
  };

  return (
    <Modal title={`Boleto ${a.code}`} onClose={onClose} wide>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
        <Row label="TITULAR">{a.name}</Row>
        <Row label="DOCUMENTO">
          <span className="font-mono">{a.doc}</span>
        </Row>
        <Row label="PASE">{a.pass}</Row>
        <Row label="ZONA">{a.zone}</Row>
        <Row label="PUERTA">{a.gate ?? "Por asignar"}</Row>
        <Row label="EDAD">{a.adult ? "Mayor de edad (+18)" : "Menor de edad"}</Row>
        <Row label="CUENTA">{a.ownerEmail ?? "Sin cuenta (venta en taquilla)"}</Row>
        <Row label="EMITIDO">{a.issued}</Row>
        <Row label="HUELLA QR">
          <span className="font-mono text-[12px]">{a.hash}</span>
        </Row>
        <Row label="ESTADO">
          <Badge tone={a.status === "Ingresado" ? "green" : a.status === "Confirmado" ? "blue" : "red"} dot={a.status === "Ingresado"}>
            {a.status}
          </Badge>
        </Row>
      </dl>

      {error && <p className="mt-3 text-[12px] font-semibold text-rose-600">{error}</p>}
      {a.status === "Ingresado" && <p className="mt-3 text-[12px] text-muted">El titular ya ingresó: el boleto no se puede cancelar.</p>}

      <div className="mt-5 flex justify-end gap-2.5">
        <Button onClick={onClose}>Cerrar</Button>
        {a.status !== "Ingresado" && (
          <Button variant={a.status === "Confirmado" ? "danger" : "success"} onClick={toggle} disabled={pending}>
            {pending ? "Guardando…" : a.status === "Confirmado" ? "Cancelar boleto" : "Reactivar boleto"}
          </Button>
        )}
      </div>
    </Modal>
  );
}
