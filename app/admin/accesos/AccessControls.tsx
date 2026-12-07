"use client";

import { useState, useTransition } from "react";
import type { AdminIncident } from "@/lib/services/admin";
import { Badge, Button, type Tone } from "../_components/ui";
import { setIncidentResolved, setValidationPaused } from "./actions";

/** Pausa o reanuda la validación del evento en todas las puertas. */
export function PauseToggle({ eventId, eventName, paused }: { eventId: string; eventName: string; paused: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const toggle = () => {
    const msg = paused
      ? `¿Reanudar la validación de ${eventName}? Las puertas volverán a registrar ingresos.`
      : `¿Pausar la validación de ${eventName}? Ninguna puerta podrá registrar ingresos hasta que la reanudes.`;
    if (!window.confirm(msg)) return;
    setError(null);
    startTransition(async () => {
      const res = await setValidationPaused(eventId, !paused);
      if (res.error) setError(res.error);
    });
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant={paused ? "success" : "danger"} onClick={toggle} disabled={pending}>
        {pending ? "Guardando…" : paused ? "▶ Reanudar Validación" : "⏸ Pausar Validación Global"}
      </Button>
      {error && <p className="max-w-[260px] text-right text-[11px] font-semibold text-rose-600">{error}</p>}
    </div>
  );
}

const urgencyTone: Record<AdminIncident["urgency"], Tone> = { Baja: "blue", Media: "amber", Alta: "red", Crítica: "red" };

/** Incidencias reportadas por el staff, con la opción de marcarlas como resueltas. */
export function IncidentsList({ incidents }: { incidents: AdminIncident[] }) {
  if (incidents.length === 0) {
    return <p className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-[13px] text-muted">El staff no ha reportado incidencias en este evento.</p>;
  }
  return (
    <ul className="space-y-2.5">
      {incidents.map((i) => (
        <IncidentItem key={i.id} incident={i} />
      ))}
    </ul>
  );
}

function IncidentItem({ incident: i }: { incident: AdminIncident }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const toggle = () =>
    startTransition(async () => {
      setError(null);
      const res = await setIncidentResolved(i.id, !i.resolved);
      if (res.error) setError(res.error);
    });

  return (
    <li className={`rounded-xl border px-4 py-3 ${i.resolved ? "border-slate-200 bg-slate-50/60 opacity-75" : "border-amber-200 bg-amber-50/50"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-[13px]">
            <strong className="text-ink">{i.type}</strong>
            <Badge tone={urgencyTone[i.urgency]} dot={i.urgency === "Crítica"}>
              {i.urgency}
            </Badge>
            {i.resolved && <Badge tone="green">Resuelta</Badge>}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            {i.gate} • {i.staff} • {i.at}
          </p>
          {i.notes && <p className="mt-1.5 whitespace-pre-line text-[12.5px] text-ink">{i.notes}</p>}
          {i.photos.length > 0 && (
            <div className="mt-2 flex gap-2">
              {i.photos.map((p, n) => (
                <a key={p} href={p} target="_blank" rel="noreferrer" title={`Ver foto ${n + 1}`}>
                  {/* Miniatura de Cloudinary; next/image no aporta aquí y obligaría a fijar tamaños. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p} alt={`Evidencia ${n + 1}`} className="size-16 rounded-lg border border-slate-200 object-cover" />
                </a>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={toggle}
          disabled={pending}
          className="cursor-pointer text-[11.5px] font-bold text-brand hover:underline disabled:cursor-wait disabled:opacity-60"
        >
          {pending ? "Guardando…" : i.resolved ? "Reabrir" : "✓ Marcar resuelta"}
        </button>
      </div>
      {error && <p className="mt-1 text-[11px] font-semibold text-rose-600">{error}</p>}
    </li>
  );
}
