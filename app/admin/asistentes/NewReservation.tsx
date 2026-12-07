"use client";

import { startTransition, useActionState, useState } from "react";
import type { PassType } from "@/lib/types";
import { Button, FormError, FormField, Modal, inputCls } from "../_components/ui";
import { createReservation } from "./actions";

export type GateOption = { id: string; name: string; zone: string };

/** Zona sugerida para cada pase (la misma convención de los datos de prueba); se puede cambiar. */
const PASS_ZONE: Record<PassType, string> = {
  General: "Acceso General",
  "VIP Lounge": "VIP Lounge",
  "VIP Gold": "Platea Alta",
  "Fast-Track / Palco": "Palcos",
};

export default function NewReservation({ eventId, eventName, gates, disabledReason }: { eventId: string; eventName: string; gates: GateOption[]; disabledReason?: string }) {
  const [open, setOpen] = useState(false);
  // Cada apertura monta un formulario nuevo (sin el estado de la reserva anterior).
  const [round, setRound] = useState(0);

  return (
    <>
      <Button
        variant="primary"
        disabled={Boolean(disabledReason)}
        title={disabledReason}
        onClick={() => {
          setRound((r) => r + 1);
          setOpen(true);
        }}
      >
        ＋ Nueva Reserva
      </Button>
      {open && <ReservationForm key={round} eventId={eventId} eventName={eventName} gates={gates} onClose={() => setOpen(false)} />}
    </>
  );
}

function ReservationForm({ eventId, eventName, gates, onClose }: { eventId: string; eventName: string; gates: GateOption[]; onClose: () => void }) {
  const [state, action, saving] = useActionState(createReservation, undefined);
  const [zone, setZone] = useState(PASS_ZONE.General);
  const f = state?.fields ?? {};

  if (state?.code) {
    return (
      <Modal title="Boleto emitido" onClose={onClose}>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-5 text-center">
          <p className="text-[12px] font-bold text-emerald-700">Código del boleto</p>
          <p className="mt-1 font-mono text-[26px] font-extrabold text-ink">{state.code}</p>
          <p className="mt-2 text-[12px] text-muted">Ya aparece en el padrón. Si lo asignaste a una cuenta, el cliente lo ve en Mis Boletos con su QR.</p>
        </div>
        <div className="mt-5 flex justify-end">
          <Button variant="primary" onClick={onClose}>
            Listo
          </Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={`Nueva reserva · ${eventName}`} onClose={onClose} wide>
      {/* Envío manual: con action={…} React vacía el formulario y se perdería lo escrito si hay un error. */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          startTransition(() => action(fd));
        }}
        className="grid gap-4 sm:grid-cols-2"
      >
        <input type="hidden" name="eventId" value={eventId} />
        <div className="sm:col-span-2">
          <FormError>{state?.error}</FormError>
        </div>
        <FormField label="Nombre del titular" error={f.holder}>
          <input name="holder" required maxLength={120} placeholder="Nombre y apellido" className={inputCls} autoFocus />
        </FormField>
        <FormField label="Documento (cédula)" error={f.doc}>
          <input name="doc" required maxLength={20} placeholder="1020304050" className={`${inputCls} font-mono`} />
        </FormField>
        <FormField label="Tipo de pase" error={f.pass}>
          <select name="pass" defaultValue="General" onChange={(e) => setZone(PASS_ZONE[e.target.value as PassType])} className={`${inputCls} cursor-pointer`}>
            {(Object.keys(PASS_ZONE) as PassType[]).map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </FormField>
        <FormField label="Zona" error={f.zone}>
          <input name="zone" required maxLength={80} value={zone} onChange={(e) => setZone(e.target.value)} className={inputCls} />
        </FormField>
        <FormField label="Puerta de acceso" error={f.gateId} hint={gates.length === 0 ? "El evento aún no tiene puertas." : undefined}>
          <select name="gateId" defaultValue="" className={`${inputCls} cursor-pointer`}>
            <option value="">Por asignar</option>
            {gates.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} · {g.zone}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Cuenta del cliente (opcional)" error={f.ownerEmail} hint="Correo de una cuenta registrada: verá el boleto en Mis Boletos.">
          <input name="ownerEmail" type="email" maxLength={254} placeholder="cliente@correo.com" className={inputCls} />
        </FormField>
        <label className="flex cursor-pointer items-center gap-2 text-[12.5px] font-semibold text-ink sm:col-span-2">
          <input type="checkbox" name="adult" defaultChecked className="size-4 accent-brand" /> El titular es mayor de edad (+18)
        </label>
        <div className="flex justify-end gap-2.5 pt-2 sm:col-span-2">
          <Button onClick={onClose}>Cancelar</Button>
          <button
            type="submit"
            disabled={saving}
            className="cursor-pointer rounded-lg bg-brand px-5 py-2.5 text-[12.5px] font-bold text-white hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
          >
            {saving ? "Emitiendo…" : "Emitir boleto"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
