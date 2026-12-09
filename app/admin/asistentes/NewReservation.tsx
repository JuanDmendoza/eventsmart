"use client";

import { startTransition, useActionState, useState } from "react";
import { PASS_NAME_MAX } from "@/lib/passes";
import { Button, FormError, FormField, Modal, inputCls } from "../_components/ui";
import { createReservation } from "./actions";

export type GateOption = { id: string; name: string; zone: string };
/** Pase del evento, para sugerirlo con su zona. */
export type PassOption = { pass: string; zone: string };

type FormProps = { eventId: string; eventName: string; gates: GateOption[]; passes: PassOption[] };

export default function NewReservation({ disabledReason, ...props }: FormProps & { disabledReason?: string }) {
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
      {open && <ReservationForm key={round} {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function ReservationForm({ eventId, eventName, gates, passes, onClose }: FormProps & { onClose: () => void }) {
  const [state, action, saving] = useActionState(createReservation, undefined);
  const first = passes[0] ?? { pass: "General", zone: "Acceso General" };
  const [pass, setPass] = useState(first.pass);
  const [zone, setZone] = useState(first.zone);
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
        <FormField label="Tipo de pase" error={f.pass} hint="Un pase del evento u otro (p. ej. Cortesía, Prensa).">
          <input
            name="pass"
            required
            list="event-passes"
            maxLength={PASS_NAME_MAX}
            value={pass}
            onChange={(e) => {
              setPass(e.target.value);
              // Al elegir un pase del evento se propone su zona.
              const known = passes.find((p) => p.pass === e.target.value);
              if (known) setZone(known.zone);
            }}
            className={inputCls}
          />
          <datalist id="event-passes">
            {passes.map((p) => (
              <option key={p.pass} value={p.pass} />
            ))}
          </datalist>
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
